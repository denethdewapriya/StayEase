package com.hotel.RuSiri.Controller.Reservation;

import com.hotel.RuSiri.DTO.Reservation.ReservationRequestDTO;
import com.hotel.RuSiri.DTO.Reservation.ReservationResponseDTO;
import com.hotel.RuSiri.DTO.Reservation.ReservationStatusDTO;
import com.hotel.RuSiri.Service.Reservation.ReservationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reservations")
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    // BOOK ROOM (CREATE)
    @PreAuthorize("hasRole('USER')")
    @PostMapping
    public ResponseEntity<ReservationResponseDTO> bookRoom(@RequestBody ReservationRequestDTO dto) {
        return ResponseEntity.ok(reservationService.bookRoom(
                dto.getRoomId(), dto.getCheckInDate(), dto.getCheckOutDate()));
    }

    // MY RESERVATIONS (READ)
    @PreAuthorize("hasRole('USER')")
    @GetMapping("/my")
    public ResponseEntity<List<ReservationResponseDTO>> getMyReservations() {
        return ResponseEntity.ok(reservationService.getMyReservations());
    }

    // ALL RESERVATIONS (ADMIN)
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public ResponseEntity<List<ReservationResponseDTO>> getAllReservations() {
        return ResponseEntity.ok(reservationService.getAllReservations());
    }

    // GET ONE (owner or admin)
    @PreAuthorize("hasAnyRole('ADMIN','USER')")
    @GetMapping("/{id}")
    public ResponseEntity<ReservationResponseDTO> getReservationById(@PathVariable Long id) {
        return ResponseEntity.ok(reservationService.getReservationById(id));
    }

    // CHANGE DATES (owner, while pending) (UPDATE)
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<ReservationResponseDTO> updateReservation(@PathVariable Long id,
                                                                    @RequestBody ReservationRequestDTO dto) {
        return ResponseEntity.ok(reservationService.updateReservation(
                id, dto.getCheckInDate(), dto.getCheckOutDate()));
    }

    // CHANGE STATUS (ADMIN)
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}/status")
    public ResponseEntity<ReservationResponseDTO> updateStatus(@PathVariable Long id,
                                                               @RequestBody ReservationStatusDTO dto) {
        return ResponseEntity.ok(reservationService.updateStatus(id, dto.getStatus()));
    }

    // CANCEL (owner or admin) (DELETE = soft cancel)
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @DeleteMapping("/{id}/cancel")
    public ResponseEntity<Map<String, String>> cancelReservation(@PathVariable Long id) {
        reservationService.cancelReservation(id);
        return ResponseEntity.ok(Map.of("message", "Reservation cancelled"));
    }
}
