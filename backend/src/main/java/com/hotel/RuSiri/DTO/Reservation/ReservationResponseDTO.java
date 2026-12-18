package com.hotel.RuSiri.DTO.Reservation;

import lombok.Builder;
import lombok.Data;

import java.time.LocalDate;

@Data
@Builder
public class ReservationResponseDTO {
    private Long id;
    private Long roomId;
    private String roomNumber;
    private String roomType;
    private double pricePerNight;
    private LocalDate checkInDate;
    private LocalDate checkOutDate;
    private long nights;
    private double totalPrice;
    private double bookingFee;
    private double paidAmount;
    private double balanceDue;
    private String status;
    // guest details (useful for admin view)
    private Long userId;
    private String username;
    private String guestName;
    private String guestEmail;
}
