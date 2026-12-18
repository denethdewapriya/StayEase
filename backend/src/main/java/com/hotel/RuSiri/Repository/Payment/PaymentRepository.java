package com.hotel.RuSiri.Repository.Payment;

import com.hotel.RuSiri.Entity.Payment.Payment;
import com.hotel.RuSiri.Entity.Payment.PaymentType;
import com.hotel.RuSiri.Entity.Reservation.Reservation;
import com.hotel.RuSiri.Entity.User.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    // All payments for a reservation
    List<Payment> findAllByReservation(Reservation reservation);

    Optional<Payment> findByReservationAndType(Reservation reservation, PaymentType type);

    boolean existsByReservationAndType(Reservation reservation, PaymentType type);

    // All payments made by a user (newest first)
    List<Payment> findAllByReservation_UserOrderByPaymentDateDesc(User user);

    List<Payment> findAllByOrderByPaymentDateDesc();
}
