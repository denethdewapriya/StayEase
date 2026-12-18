package com.hotel.RuSiri.Service.Reservation;

import com.hotel.RuSiri.DTO.Reservation.ReservationResponseDTO;
import com.hotel.RuSiri.Entity.Notification.NotificationType;
import com.hotel.RuSiri.Entity.Payment.Payment;
import com.hotel.RuSiri.Entity.Payment.PaymentStatus;
import com.hotel.RuSiri.Entity.Reservation.Reservation;
import com.hotel.RuSiri.Entity.Reservation.ReservationStatus;
import com.hotel.RuSiri.Entity.Room.Room;
import com.hotel.RuSiri.Entity.Room.RoomStatus;
import com.hotel.RuSiri.Entity.User.User;
import com.hotel.RuSiri.Exception.ForbiddenException;
import com.hotel.RuSiri.Exception.NotFoundException;
import com.hotel.RuSiri.Repository.Payment.PaymentRepository;
import com.hotel.RuSiri.Repository.Reservation.ReservationRepository;
import com.hotel.RuSiri.Repository.Room.RoomRepository;
import com.hotel.RuSiri.Security.AuthHelper;
import com.hotel.RuSiri.Service.Notification.NotificationService;
import com.hotel.RuSiri.Service.Room.RoomService;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class ReservationService {

    private final ReservationRepository reservationRepository;
    private final RoomRepository roomRepository;
    private final PaymentRepository paymentRepository;
    private final NotificationService notificationService;
    private final AuthHelper authHelper;

    public ReservationService(ReservationRepository reservationRepository,
                              RoomRepository roomRepository,
                              PaymentRepository paymentRepository,
                              NotificationService notificationService,
                              AuthHelper authHelper) {
        this.reservationRepository = reservationRepository;
        this.roomRepository = roomRepository;
        this.paymentRepository = paymentRepository;
        this.notificationService = notificationService;
        this.authHelper = authHelper;
    }

    private ReservationResponseDTO mapToDTO(Reservation r) {

        double paid = paymentRepository.findAllByReservation(r).stream()
                .filter(p -> p.getStatus() == PaymentStatus.SUCCESS)
                .mapToDouble(Payment::getAmount)
                .sum();

        User u = r.getUser();
        String fullName = ((u.getFirstName() == null ? "" : u.getFirstName()) + " " +
                (u.getLastName() == null ? "" : u.getLastName())).trim();

        return ReservationResponseDTO.builder()
                .id(r.getId())
                .roomId(r.getRoom().getId())
                .roomNumber(r.getRoom().getRoomNumber())
                .roomType(r.getRoom().getType().name())
                .pricePerNight(r.getRoom().getPrice())
                .checkInDate(r.getCheckInDate())
                .checkOutDate(r.getCheckOutDate())
                .nights(ChronoUnit.DAYS.between(r.getCheckInDate(), r.getCheckOutDate()))
                .totalPrice(r.getTotalPrice())
                .bookingFee(r.getBookingFee())
                .paidAmount(paid)
                .balanceDue(Math.max(0, r.getTotalPrice() - paid))
                .status(r.getStatus().name())
                .userId(u.getId())
                .username(u.getUsername())
                .guestName(fullName.isEmpty() ? u.getUsername() : fullName)
                .guestEmail(u.getEmail())
                .build();
    }

    private Reservation findReservation(Long id) {
        return reservationRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Reservation not found"));
    }

    // Owner or admin only
    private void checkAccess(Reservation reservation) {
        if (!authHelper.isAdmin() &&
                !reservation.getUser().getEmail().equals(authHelper.currentEmail())) {
            throw new ForbiddenException("Access denied");
        }
    }

    private void validateDates(LocalDate checkIn, LocalDate checkOut) {
        if (checkIn == null || checkOut == null) {
            throw new RuntimeException("Check-in and check-out dates are required");
        }
        if (!checkOut.isAfter(checkIn)) {
            throw new RuntimeException("Check-out must be after check-in");
        }
        if (checkIn.isBefore(LocalDate.now())) {
            throw new RuntimeException("Check-in date cannot be in the past");
        }
    }

    // true if another PENDING/CONFIRMED reservation overlaps (ignoring "ignoreId")
    private boolean hasConflict(Room room, LocalDate checkIn, LocalDate checkOut, Long ignoreId) {
        return reservationRepository
                .findByRoomAndStatusInAndCheckInDateLessThanAndCheckOutDateGreaterThan(
                        room, RoomService.BLOCKING_STATUSES, checkOut, checkIn)
                .stream()
                .anyMatch(r -> !r.getId().equals(ignoreId));
    }

    // ================= BOOK ROOM (CREATE) =================
    public ReservationResponseDTO bookRoom(Long roomId, LocalDate checkIn, LocalDate checkOut) {

        User user = authHelper.currentUser();

        if (roomId == null) {
            throw new RuntimeException("Room is required");
        }

        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new NotFoundException("Room not found"));

        if (room.getStatus() != RoomStatus.AVAILABLE) {
            throw new RuntimeException("Room is not available");
        }

        validateDates(checkIn, checkOut);

        if (hasConflict(room, checkIn, checkOut, null)) {
            throw new RuntimeException("Room already booked for these dates");
        }

        long nights = ChronoUnit.DAYS.between(checkIn, checkOut);

        Reservation reservation = Reservation.builder()
                .user(user)
                .room(room)
                .checkInDate(checkIn)
                .checkOutDate(checkOut)
                .totalPrice(nights * room.getPrice())
                .bookingFee(0)
                .status(ReservationStatus.PENDING)
                .build();

        Reservation saved = reservationRepository.save(reservation);

        notificationService.createNotification(user,
                "Room " + room.getRoomNumber() + " reserved (#" + saved.getId() + "). Pay the booking fee to confirm.",
                NotificationType.BOOKING);

        return mapToDTO(saved);
    }

    // ================= MY RESERVATIONS =================
    public List<ReservationResponseDTO> getMyReservations() {
        return reservationRepository.findByUserOrderByIdDesc(authHelper.currentUser())
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= ALL RESERVATIONS (ADMIN) =================
    public List<ReservationResponseDTO> getAllReservations() {
        return reservationRepository.findAllByOrderByIdDesc()
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= GET ONE (owner or admin) =================
    public ReservationResponseDTO getReservationById(Long id) {
        Reservation reservation = findReservation(id);
        checkAccess(reservation);
        return mapToDTO(reservation);
    }

    // ================= UPDATE DATES (owner, while PENDING) =================
    public ReservationResponseDTO updateReservation(Long id, LocalDate checkIn, LocalDate checkOut) {

        Reservation reservation = findReservation(id);
        checkAccess(reservation);

        if (reservation.getStatus() != ReservationStatus.PENDING) {
            throw new RuntimeException("Only pending reservations can be changed");
        }

        validateDates(checkIn, checkOut);

        if (hasConflict(reservation.getRoom(), checkIn, checkOut, reservation.getId())) {
            throw new RuntimeException("Room already booked for these dates");
        }

        long nights = ChronoUnit.DAYS.between(checkIn, checkOut);
        reservation.setCheckInDate(checkIn);
        reservation.setCheckOutDate(checkOut);
        reservation.setTotalPrice(nights * reservation.getRoom().getPrice());

        Reservation saved = reservationRepository.save(reservation);

        notificationService.createNotification(reservation.getUser(),
                "Reservation #" + id + " dates updated",
                NotificationType.BOOKING);

        return mapToDTO(saved);
    }

    // ================= CHANGE STATUS (ADMIN) =================
    public ReservationResponseDTO updateStatus(Long id, ReservationStatus status) {

        if (status == null) {
            throw new RuntimeException("Status is required");
        }

        Reservation reservation = findReservation(id);

        if (reservation.getStatus() == ReservationStatus.CANCELLED && status != ReservationStatus.CANCELLED
                && hasConflict(reservation.getRoom(), reservation.getCheckInDate(), reservation.getCheckOutDate(), id)) {
            throw new RuntimeException("Room is already booked by someone else for these dates");
        }

        reservation.setStatus(status);
        Reservation saved = reservationRepository.save(reservation);

        notificationService.createNotification(reservation.getUser(),
                "Reservation #" + id + " is now " + status.name().toLowerCase(),
                status == ReservationStatus.CANCELLED ? NotificationType.CANCELLATION : NotificationType.BOOKING);

        return mapToDTO(saved);
    }

    // ================= CANCEL (owner or admin) =================
    public void cancelReservation(Long id) {

        Reservation reservation = findReservation(id);

        // FIX: admins were allowed by the controller but blocked here
        checkAccess(reservation);

        if (reservation.getStatus() == ReservationStatus.CANCELLED) {
            throw new RuntimeException("Reservation already cancelled");
        }

        reservation.setStatus(ReservationStatus.CANCELLED);
        reservationRepository.save(reservation);

        notificationService.createNotification(reservation.getUser(),
                "Reservation #" + id + " (Room " + reservation.getRoom().getRoomNumber() + ") cancelled",
                NotificationType.CANCELLATION);
    }
}
