package com.hotel.RuSiri.Repository.Room;

import com.hotel.RuSiri.Entity.Room.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RoomRepository extends JpaRepository<Room, Long> {

    // Find room by number
    Optional<Room> findByRoomNumber(String roomNumber);

    // Get rooms by status
    List<Room> findByStatusOrderByRoomNumberAsc(RoomStatus status);

    List<Room> findAllByOrderByRoomNumberAsc();
}
