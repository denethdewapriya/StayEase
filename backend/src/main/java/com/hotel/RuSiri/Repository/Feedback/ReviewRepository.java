package com.hotel.RuSiri.Repository.Feedback;

import com.hotel.RuSiri.Entity.Feedback.Review;
import com.hotel.RuSiri.Entity.Room.Room;
import com.hotel.RuSiri.Entity.User.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    List<Review> findAllByRoomOrderByCreatedAtDesc(Room room);

    List<Review> findAllByUserOrderByCreatedAtDesc(User user);

    List<Review> findAllByOrderByCreatedAtDesc();

    boolean existsByUserAndRoom(User user, Room room);
}
