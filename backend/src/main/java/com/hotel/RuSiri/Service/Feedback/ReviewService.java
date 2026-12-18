package com.hotel.RuSiri.Service.Feedback;

import com.hotel.RuSiri.DTO.Feedback.ReviewRequestDTO;
import com.hotel.RuSiri.DTO.Feedback.ReviewResponseDTO;
import com.hotel.RuSiri.Entity.Feedback.Review;
import com.hotel.RuSiri.Entity.Reservation.ReservationStatus;
import com.hotel.RuSiri.Entity.Room.Room;
import com.hotel.RuSiri.Entity.User.User;
import com.hotel.RuSiri.Exception.ForbiddenException;
import com.hotel.RuSiri.Exception.NotFoundException;
import com.hotel.RuSiri.Repository.Feedback.ReviewRepository;
import com.hotel.RuSiri.Repository.Reservation.ReservationRepository;
import com.hotel.RuSiri.Repository.Room.RoomRepository;
import com.hotel.RuSiri.Security.AuthHelper;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ReviewService {

    private final ReviewRepository reviewRepository;
    private final RoomRepository roomRepository;
    private final ReservationRepository reservationRepository;
    private final AuthHelper authHelper;

    public ReviewService(ReviewRepository reviewRepository,
                         RoomRepository roomRepository,
                         ReservationRepository reservationRepository,
                         AuthHelper authHelper) {
        this.reviewRepository = reviewRepository;
        this.roomRepository = roomRepository;
        this.reservationRepository = reservationRepository;
        this.authHelper = authHelper;
    }

    private ReviewResponseDTO mapToDTO(Review review) {
        return ReviewResponseDTO.builder()
                .id(review.getId())
                .userId(review.getUser().getId())
                .userName(review.getUser().getUsername())
                .roomId(review.getRoom().getId())
                .roomNumber(review.getRoom().getRoomNumber())
                .roomType(review.getRoom().getType().name())
                .rating(review.getRating())
                .comment(review.getComment())
                .createdAt(review.getCreatedAt())
                .build();
    }

    private void validate(ReviewRequestDTO dto) {
        if (dto.getRating() < 1 || dto.getRating() > 5) {
            throw new RuntimeException("Rating must be between 1 and 5");
        }
    }

    private Review findReview(Long id) {
        return reviewRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Review not found"));
    }

    // ================= ADD REVIEW (CREATE) =================
    public ReviewResponseDTO addReview(ReviewRequestDTO dto) {

        User user = authHelper.currentUser();

        if (dto.getRoomId() == null) {
            throw new RuntimeException("Room is required");
        }

        Room room = roomRepository.findById(dto.getRoomId())
                .orElseThrow(() -> new NotFoundException("Room not found"));

        validate(dto);

        // only guests with a confirmed booking of this room can review
        if (!reservationRepository.existsByUserAndRoomAndStatus(user, room, ReservationStatus.CONFIRMED)) {
            throw new RuntimeException("You can only review rooms you have booked");
        }

        // FIX: one review per guest per room (edit it instead)
        if (reviewRepository.existsByUserAndRoom(user, room)) {
            throw new RuntimeException("You already reviewed this room - edit your review instead");
        }

        Review review = Review.builder()
                .user(user)
                .room(room)
                .rating(dto.getRating())
                .comment(dto.getComment())
                .build();

        return mapToDTO(reviewRepository.save(review));
    }

    // ================= READ =================
    public List<ReviewResponseDTO> getRoomReviews(Long roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new NotFoundException("Room not found"));
        return reviewRepository.findAllByRoomOrderByCreatedAtDesc(room)
                .stream().map(this::mapToDTO).toList();
    }

    public List<ReviewResponseDTO> getAllReviews() {
        return reviewRepository.findAllByOrderByCreatedAtDesc()
                .stream().map(this::mapToDTO).toList();
    }

    public List<ReviewResponseDTO> getMyReviews() {
        return reviewRepository.findAllByUserOrderByCreatedAtDesc(authHelper.currentUser())
                .stream().map(this::mapToDTO).toList();
    }

    // ================= UPDATE (owner) =================
    public ReviewResponseDTO updateReview(Long reviewId, ReviewRequestDTO dto) {

        User user = authHelper.currentUser();
        Review review = findReview(reviewId);

        if (!review.getUser().getId().equals(user.getId())) {
            throw new ForbiddenException("You can only update your own review");
        }

        validate(dto);

        review.setRating(dto.getRating());
        review.setComment(dto.getComment());

        return mapToDTO(reviewRepository.save(review));
    }

    // ================= DELETE (owner or admin) =================
    public void deleteReview(Long reviewId) {

        Review review = findReview(reviewId);

        // FIX: admin was allowed by the controller but blocked here
        if (!authHelper.isAdmin() &&
                !review.getUser().getEmail().equals(authHelper.currentEmail())) {
            throw new ForbiddenException("You can only delete your own review");
        }

        reviewRepository.delete(review);
    }
}
