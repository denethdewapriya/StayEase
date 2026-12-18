package com.hotel.RuSiri.Controller.Room;

import com.hotel.RuSiri.DTO.Room.RoomRequestDTO;
import com.hotel.RuSiri.DTO.Room.RoomResponseDTO;
import com.hotel.RuSiri.Entity.Room.AcType;
import com.hotel.RuSiri.Entity.Room.RoomType;
import com.hotel.RuSiri.Entity.Room.RoomView;
import com.hotel.RuSiri.Service.Room.RoomService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/rooms")
public class RoomController {

    private final RoomService roomService;

    public RoomController(RoomService roomService) {
        this.roomService = roomService;
    }

    // CREATE ROOM (ADMIN)
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<RoomResponseDTO> createRoom(@Valid @RequestBody RoomRequestDTO dto) {
        return ResponseEntity.ok(roomService.createRoom(dto));
    }

    // UPDATE ROOM (ADMIN)
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<RoomResponseDTO> updateRoom(@PathVariable Long id,
                                                      @Valid @RequestBody RoomRequestDTO dto) {
        return ResponseEntity.ok(roomService.updateRoom(id, dto));
    }

    // DEACTIVATE ROOM (ADMIN) - soft delete
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deactivateRoom(@PathVariable Long id) {
        roomService.deactivateRoom(id);
        return ResponseEntity.ok(Map.of("message", "Room deactivated"));
    }

    // GET AVAILABLE ROOMS (public)
    @GetMapping
    public ResponseEntity<List<RoomResponseDTO>> getAvailableRooms() {
        return ResponseEntity.ok(roomService.getAllAvailableRooms());
    }

    // GET ALL ROOMS (ADMIN)
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/all")
    public ResponseEntity<List<RoomResponseDTO>> getAllRooms() {
        return ResponseEntity.ok(roomService.getAllRooms());
    }

    // GET ROOMS BY FILTER (public)
    @GetMapping("/filter")
    public ResponseEntity<List<RoomResponseDTO>> getRooms(
            @RequestParam(required = false) RoomView view,
            @RequestParam(required = false) AcType acType,
            @RequestParam(required = false) RoomType type) {
        return ResponseEntity.ok(roomService.filterRooms(view, acType, type));
    }

    // GET ROOMS FREE FOR THESE DATES (public)
    @GetMapping("/available")
    public ResponseEntity<List<RoomResponseDTO>> getAvailableRoomsForDates(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut) {
        return ResponseEntity.ok(roomService.getAvailableRooms(checkIn, checkOut));
    }

    // GET ONE ROOM (public)
    @GetMapping("/{id}")
    public ResponseEntity<RoomResponseDTO> getRoom(@PathVariable Long id) {
        return ResponseEntity.ok(roomService.getRoomById(id));
    }

    // CHECK ONE ROOM FOR THESE DATES (public)
    @GetMapping("/{id}/check")
    public ResponseEntity<Boolean> checkAvailability(
            @PathVariable Long id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut) {
        return ResponseEntity.ok(roomService.isRoomAvailable(id, checkIn, checkOut));
    }
}
