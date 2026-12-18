package com.hotel.RuSiri.Repository.Reservation;

import com.hotel.RuSiri.Entity.Reservation.Reservation;
import com.hotel.RuSiri.Entity.Reservation.ReservationStatus;
import com.hotel.RuSiri.Entity.Room.Room;
import com.hotel.RuSiri.Entity.User.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    // Reservations of a user (newest first)
    List<Reservation> findByUserOrderByIdDesc(User user);

    // All reservations (newest first) - admin
    List<Reservation> findAllByOrderByIdDesc();

    // Reservations of a room
    List<Reservation> findByRoom(Room room);

    // CHECK OVERLAPPING BOOKINGS for the given statuses
    // overlap rule: existing.checkIn < newCheckOut AND existing.checkOut > newCheckIn
    List<Reservation> findByRoomAndStatusInAndCheckInDateLessThanAndCheckOutDateGreaterThan(
            Room room,
            Collection<ReservationStatus> statuses,
            LocalDate checkOut,
            LocalDate checkIn
    );

    boolean existsByUserAndRoomAndStatus(
            User user,
            Room room,
            ReservationStatus status
    );

    long countByStatus(ReservationStatus status);
}
