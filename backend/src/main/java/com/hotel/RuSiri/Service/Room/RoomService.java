package com.hotel.RuSiri.Service.Room;

import com.hotel.RuSiri.DTO.Room.RoomRequestDTO;
import com.hotel.RuSiri.DTO.Room.RoomResponseDTO;
import com.hotel.RuSiri.Entity.Reservation.ReservationStatus;
import com.hotel.RuSiri.Entity.Room.*;
import com.hotel.RuSiri.Exception.NotFoundException;
import com.hotel.RuSiri.Repository.Reservation.ReservationRepository;
import com.hotel.RuSiri.Repository.Room.RoomRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;

@Service
public class RoomService {

    // Reservations in these statuses block the room for their dates
    public static final List<ReservationStatus> BLOCKING_STATUSES =
            List.of(ReservationStatus.PENDING, ReservationStatus.CONFIRMED);

    private final RoomRepository roomRepository;
    private final ReservationRepository reservationRepository;

    public RoomService(RoomRepository roomRepository,
                       ReservationRepository reservationRepository) {
        this.roomRepository = roomRepository;
        this.reservationRepository = reservationRepository;
    }

    // MAP
    private RoomResponseDTO mapToDTO(Room room) {
        return RoomResponseDTO.builder()
                .id(room.getId())
                .roomNumber(room.getRoomNumber())
                .type(room.getType())
                .view(room.getView())
                .acType(room.getAcType())
                .price(room.getPrice())
                .capacity(room.getCapacity())
                .description(room.getDescription())
                .status(room.getStatus())
                .build();
    }

    // ================= CREATE ROOM =================
    public RoomResponseDTO createRoom(RoomRequestDTO dto) {

        String number = dto.getRoomNumber().trim().toUpperCase();

        roomRepository.findByRoomNumber(number)
                .ifPresent(r -> { throw new RuntimeException("Room number already exists"); });

        Room room = Room.builder()
                .roomNumber(number)
                .type(dto.getType())
                .view(dto.getView())
                .acType(dto.getAcType())
                .price(dto.getPrice())
                .capacity(dto.getCapacity())
                .description(dto.getDescription())
                .status(dto.getStatus() == null ? RoomStatus.AVAILABLE : dto.getStatus())
                .build();

        return mapToDTO(roomRepository.save(room));
    }

    // ================= GET ONE ROOM =================
    public RoomResponseDTO getRoomById(Long id) {
        return mapToDTO(findRoom(id));
    }

    private Room findRoom(Long id) {
        return roomRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Room not found"));
    }

    // ================= UPDATE ROOM =================
    public RoomResponseDTO updateRoom(Long id, RoomRequestDTO dto) {

        Room room = findRoom(id);
        String number = dto.getRoomNumber().trim().toUpperCase();

        // FIX: stop two rooms sharing one number
        roomRepository.findByRoomNumber(number)
                .filter(r -> !r.getId().equals(id))
                .ifPresent(r -> { throw new RuntimeException("Room number already exists"); });

        room.setRoomNumber(number);
        room.setType(dto.getType());
        room.setPrice(dto.getPrice());
        room.setCapacity(dto.getCapacity());
        room.setDescription(dto.getDescription());
        room.setView(dto.getView());
        room.setAcType(dto.getAcType());

        // FIX: status was set to null when not sent
        if (dto.getStatus() != null) {
            room.setStatus(dto.getStatus());
        }

        return mapToDTO(roomRepository.save(room));
    }

    // ================= DEACTIVATE ROOM (soft delete) =================
    public void deactivateRoom(Long id) {
        Room room = findRoom(id);
        room.setStatus(RoomStatus.INACTIVE);
        roomRepository.save(room);
    }

    // ================= GET ALL AVAILABLE ROOMS =================
    public List<RoomResponseDTO> getAllAvailableRooms() {
        return roomRepository.findByStatusOrderByRoomNumberAsc(RoomStatus.AVAILABLE)
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= GET ALL ROOMS (ADMIN) =================
    public List<RoomResponseDTO> getAllRooms() {
        return roomRepository.findAllByOrderByRoomNumberAsc()
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= FILTER =================
    // FIX: all three filters now work together (before, "type" was ignored
    // whenever view or AC was also selected)
    public List<RoomResponseDTO> filterRooms(RoomView view, AcType acType, RoomType type) {
        return roomRepository.findByStatusOrderByRoomNumberAsc(RoomStatus.AVAILABLE)
                .stream()
                .filter(r -> view == null || r.getView() == view)
                .filter(r -> acType == null || r.getAcType() == acType)
                .filter(r -> type == null || r.getType() == type)
                .map(this::mapToDTO)
                .toList();
    }

    // ================= AVAILABLE FOR DATES =================
    public List<RoomResponseDTO> getAvailableRooms(LocalDate checkIn, LocalDate checkOut) {

        validateDates(checkIn, checkOut);

        return roomRepository.findByStatusOrderByRoomNumberAsc(RoomStatus.AVAILABLE)
                .stream()
                .filter(room -> isFree(room, checkIn, checkOut))
                .map(this::mapToDTO)
                .toList();
    }

    // ================= CHECK ONE ROOM =================
    public boolean isRoomAvailable(Long roomId, LocalDate checkIn, LocalDate checkOut) {
        validateDates(checkIn, checkOut);
        Room room = findRoom(roomId);
        return room.getStatus() == RoomStatus.AVAILABLE && isFree(room, checkIn, checkOut);
    }

    // FIX: cancelled reservations no longer block a room, and pending ones do
    // (same rule the booking uses, so "available" and "book" always agree)
    private boolean isFree(Room room, LocalDate checkIn, LocalDate checkOut) {
        return reservationRepository
                .findByRoomAndStatusInAndCheckInDateLessThanAndCheckOutDateGreaterThan(
                        room, BLOCKING_STATUSES, checkOut, checkIn)
                .isEmpty();
    }

    private void validateDates(LocalDate checkIn, LocalDate checkOut) {
        if (checkIn == null || checkOut == null || !checkOut.isAfter(checkIn)) {
            throw new RuntimeException("Check-out must be after check-in");
        }
    }
}
