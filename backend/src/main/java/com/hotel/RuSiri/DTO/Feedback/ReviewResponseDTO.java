package com.hotel.RuSiri.DTO.Feedback;

import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Builder
public class ReviewResponseDTO {
    private Long id;
    private Long userId;
    private String userName;
    private Long roomId;
    private String roomNumber;
    private String roomType;
    private int rating;
    private String comment;
    private LocalDateTime createdAt;
}
