package com.hotel.RuSiri.DTO.Room;

import com.hotel.RuSiri.Entity.Room.AcType;
import com.hotel.RuSiri.Entity.Room.RoomStatus;
import com.hotel.RuSiri.Entity.Room.RoomType;
import com.hotel.RuSiri.Entity.Room.RoomView;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class RoomRequestDTO {

    @NotBlank(message = "Room number is required")
    private String roomNumber;

    @NotNull(message = "Room type is required")
    private RoomType type;

    @Min(value = 1, message = "Price must be at least 1")
    private double price;

    @Min(value = 1, message = "Capacity must be at least 1")
    private int capacity;

    @Size(max = 200, message = "Description must be 200 characters or less")
    private String description;

    // optional on create (defaults to AVAILABLE), optional on update (keeps current)
    private RoomStatus status;

    @NotNull(message = "View is required")
    private RoomView view;

    @NotNull(message = "AC type is required")
    private AcType acType;
}
