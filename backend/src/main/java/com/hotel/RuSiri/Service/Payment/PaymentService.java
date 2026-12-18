package com.hotel.RuSiri.Service.Payment;

import com.hotel.RuSiri.DTO.Payment.PaymentRequestDTO;
import com.hotel.RuSiri.DTO.Payment.PaymentResponseDTO;
import com.hotel.RuSiri.Entity.Notification.NotificationType;
import com.hotel.RuSiri.Entity.Payment.Payment;
import com.hotel.RuSiri.Entity.Payment.PaymentStatus;
import com.hotel.RuSiri.Entity.Payment.PaymentType;
import com.hotel.RuSiri.Entity.Reservation.Reservation;
import com.hotel.RuSiri.Entity.Reservation.ReservationStatus;
import com.hotel.RuSiri.Entity.User.User;
import com.hotel.RuSiri.Exception.ForbiddenException;
import com.hotel.RuSiri.Exception.NotFoundException;
import com.hotel.RuSiri.Repository.Payment.PaymentRepository;
import com.hotel.RuSiri.Repository.Reservation.ReservationRepository;
import com.hotel.RuSiri.Security.AuthHelper;
import com.hotel.RuSiri.Service.Notification.NotificationService;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class PaymentService {

    // Booking fee = 20% of the room's nightly price (original project rule)
    public static final double BOOKING_FEE_RATE = 0.20;

    private final PaymentRepository paymentRepository;
    private final ReservationRepository reservationRepository;
    private final NotificationService notificationService;
    private final AuthHelper authHelper;

    public PaymentService(PaymentRepository paymentRepository,
                          ReservationRepository reservationRepository,
                          NotificationService notificationService,
                          AuthHelper authHelper) {
        this.paymentRepository = paymentRepository;
        this.reservationRepository = reservationRepository;
        this.notificationService = notificationService;
        this.authHelper = authHelper;
    }

    private PaymentResponseDTO mapToDTO(Payment p) {
        User u = p.getReservation().getUser();
        String name = ((u.getFirstName() == null ? "" : u.getFirstName()) + " " +
                (u.getLastName() == null ? "" : u.getLastName())).trim();
        return PaymentResponseDTO.builder()
                .id(p.getId())
                .reservationId(p.getReservation().getId())
                .roomNumber(p.getReservation().getRoom().getRoomNumber())
                .guestName(name.isEmpty() ? u.getUsername() : name)
                .amount(p.getAmount())
                .paymentMethod(p.getPaymentMethod() == null ? null : p.getPaymentMethod().name())
                .type(p.getType() == null ? null : p.getType().name())
                .status(p.getStatus() == null ? null : p.getStatus().name())
                .paymentDate(p.getPaymentDate())
                .build();
    }

    private Reservation findReservation(Long id) {
        if (id == null) throw new RuntimeException("Reservation is required");
        return reservationRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Reservation not found"));
    }

    private void checkAccess(Reservation reservation) {
        if (!authHelper.isAdmin() &&
                !reservation.getUser().getEmail().equals(authHelper.currentEmail())) {
            throw new ForbiddenException("Access denied");
        }
    }

    // ================= MAKE A PAYMENT (CREATE) =================
    public PaymentResponseDTO makePayment(PaymentRequestDTO dto) {

        Reservation reservation = findReservation(dto.getReservationId());

        // FIX: users could pay for someone else's reservation
        checkAccess(reservation);

        if (dto.getMethod() == null) {
            throw new RuntimeException("Payment method is required");
        }

        // FIX: block payments on cancelled reservations
        if (reservation.getStatus() == ReservationStatus.CANCELLED) {
            throw new RuntimeException("This reservation is cancelled");
        }

        double amount;

        if (dto.getType() == PaymentType.BOOKING_FEE) {

            if (paymentRepository.existsByReservationAndType(reservation, PaymentType.BOOKING_FEE)) {
                throw new RuntimeException("Booking fee already paid");
            }

            amount = round(reservation.getRoom().getPrice() * BOOKING_FEE_RATE);

            reservation.setBookingFee(amount);
            reservation.setStatus(ReservationStatus.CONFIRMED);

        } else if (dto.getType() == PaymentType.FINAL_PAYMENT) {

            // FIX: final payment needs the booking fee first and can only be paid once
            if (!paymentRepository.existsByReservationAndType(reservation, PaymentType.BOOKING_FEE)) {
                throw new RuntimeException("Please pay the booking fee first");
            }
            if (paymentRepository.existsByReservationAndType(reservation, PaymentType.FINAL_PAYMENT)) {
                throw new RuntimeException("Final payment already made");
            }

            double remaining = round(reservation.getTotalPrice() - reservation.getBookingFee());
            if (remaining <= 0) {
                throw new RuntimeException("Nothing left to pay");
            }
            amount = remaining;

        } else {
            throw new RuntimeException("Invalid payment type");
        }

        Payment payment = Payment.builder()
                .reservation(reservation)
                .amount(amount)
                .paymentMethod(dto.getMethod())
                .type(dto.getType())
                .status(PaymentStatus.SUCCESS)
                .paymentDate(LocalDateTime.now())
                .build();

        paymentRepository.save(payment);
        reservationRepository.save(reservation);

        notificationService.createNotification(reservation.getUser(),
                (dto.getType() == PaymentType.BOOKING_FEE ? "Booking fee" : "Final payment") +
                        " of LKR " + String.format("%,.2f", amount) +
                        " received for reservation #" + reservation.getId(),
                NotificationType.PAYMENT);

        return mapToDTO(payment);
    }

    // ================= PAYMENTS OF ONE RESERVATION =================
    // FIX: returns an empty list instead of an error when nothing is paid yet
    public List<PaymentResponseDTO> getPaymentByReservation(Long reservationId) {
        Reservation reservation = findReservation(reservationId);
        checkAccess(reservation);
        return paymentRepository.findAllByReservation(reservation)
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= MY PAYMENTS =================
    public List<PaymentResponseDTO> getMyPayments() {
        return paymentRepository.findAllByReservation_UserOrderByPaymentDateDesc(authHelper.currentUser())
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= ALL PAYMENTS (ADMIN) =================
    public List<PaymentResponseDTO> getAllPayments() {
        return paymentRepository.findAllByOrderByPaymentDateDesc()
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= DELETE PAYMENT (ADMIN) =================
    public void deletePayment(Long id) {

        Payment payment = paymentRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Payment not found"));

        Reservation reservation = payment.getReservation();

        // FIX: keep the reservation consistent when a booking fee is removed
        if (payment.getType() == PaymentType.BOOKING_FEE) {
            paymentRepository.findByReservationAndType(reservation, PaymentType.FINAL_PAYMENT)
                    .ifPresent(p -> { throw new RuntimeException("Delete the final payment first"); });

            reservation.setBookingFee(0);
            if (reservation.getStatus() == ReservationStatus.CONFIRMED) {
                reservation.setStatus(ReservationStatus.PENDING);
            }
            reservationRepository.save(reservation);
        }

        paymentRepository.delete(payment);
    }

    private double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
