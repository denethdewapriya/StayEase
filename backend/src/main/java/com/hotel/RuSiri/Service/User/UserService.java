package com.hotel.RuSiri.Service.User;

import com.hotel.RuSiri.DTO.User.*;
import com.hotel.RuSiri.Entity.Notification.NotificationType;
import com.hotel.RuSiri.Entity.User.Role;
import com.hotel.RuSiri.Entity.User.User;
import com.hotel.RuSiri.Exception.ForbiddenException;
import com.hotel.RuSiri.Exception.NotFoundException;
import com.hotel.RuSiri.Repository.User.UserRepository;
import com.hotel.RuSiri.Security.AuthHelper;
import com.hotel.RuSiri.Security.JwtUtil;
import com.hotel.RuSiri.Service.Notification.NotificationService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final NotificationService notificationService;
    private final AuthHelper authHelper;

    public UserService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtUtil jwtUtil,
                       NotificationService notificationService,
                       AuthHelper authHelper) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
        this.notificationService = notificationService;
        this.authHelper = authHelper;
    }

    private UserResponseDTO mapToDTO(User user) {
        return UserResponseDTO.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .phoneNumber(user.getPhoneNumber())
                .nic(user.getNic())
                .role(user.getRole() == null ? Role.USER.name() : user.getRole().name())
                .active(user.isActive())
                .build();
    }

    // ================= REGISTER =================
    public UserResponseDTO registerUser(UserRegisterDTO dto) {

        String email = dto.getEmail().trim().toLowerCase();

        if (userRepository.existsByEmail(email)) {
            throw new RuntimeException("Email already exists");
        }
        if (userRepository.existsByUsername(dto.getUsername().trim())) {
            throw new RuntimeException("Username already exists");
        }
        if (userRepository.existsByNic(dto.getNic().trim())) {
            throw new RuntimeException("NIC already exists");
        }

        // FIX: active is now set before saving (previously users were saved as inactive
        // because @Builder ignored the "= true" default, so new users could not log in)
        User user = User.builder()
                .username(dto.getUsername().trim())
                .email(email)
                .password(passwordEncoder.encode(dto.getPassword()))
                .phoneNumber(dto.getPhoneNumber().trim())
                .nic(dto.getNic().trim())
                .firstName(dto.getFirstName())
                .lastName(dto.getLastName())
                .role(Role.USER)
                .active(true)
                .build();

        User saved = userRepository.save(user);

        notificationService.createNotification(saved,
                "Welcome to StayEase Hotel!",
                NotificationType.REGISTER);

        return mapToDTO(saved);
    }

    // ================= LOGIN =================
    public AuthResponseDTO loginUser(UserLoginDTO dto) {

        if (dto.getEmail() == null || dto.getPassword() == null) {
            throw new RuntimeException("Email and password are required");
        }

        User user = userRepository.findByEmail(dto.getEmail().trim().toLowerCase())
                .orElseThrow(() -> new RuntimeException("Invalid email or password"));

        if (!passwordEncoder.matches(dto.getPassword(), user.getPassword())) {
            throw new RuntimeException("Invalid email or password");
        }

        if (!user.isActive()) {
            throw new RuntimeException("User account is deactivated");
        }

        notificationService.createNotification(user, "Login successful", NotificationType.LOGIN);

        String token = jwtUtil.generateToken(user.getEmail(), user.getRole().name());

        return new AuthResponseDTO(token, user.getRole().name());
    }

    // ================= GET ALL USERS (ADMIN) =================
    // Returns active AND inactive users so the admin can re-activate accounts
    public List<UserResponseDTO> getAllUsers() {
        return userRepository.findAll()
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // ================= GET ONE USER (ADMIN) =================
    public UserResponseDTO getUserById(Long id) {
        return mapToDTO(userRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("User not found")));
    }

    // ================= UPDATE USER =================
    public UserResponseDTO updateUser(Long id, UserUpdateDTO dto) {

        String loggedEmail = authHelper.currentEmail();

        User user = userRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("User not found"));

        if (!authHelper.isAdmin() && !user.getEmail().equals(loggedEmail)) {
            throw new ForbiddenException("You can update only your own profile");
        }

        String email = dto.getEmail().trim().toLowerCase();
        String username = dto.getUsername().trim();
        String nic = dto.getNic().trim();

        // FIX: uniqueness checks on update (previously caused a DB error)
        userRepository.findByEmail(email)
                .filter(u -> !u.getId().equals(id))
                .ifPresent(u -> { throw new RuntimeException("Email already exists"); });
        userRepository.findByUsername(username)
                .filter(u -> !u.getId().equals(id))
                .ifPresent(u -> { throw new RuntimeException("Username already exists"); });
        userRepository.findByNic(nic)
                .filter(u -> !u.getId().equals(id))
                .ifPresent(u -> { throw new RuntimeException("NIC already exists"); });

        user.setUsername(username);
        user.setEmail(email);
        user.setPhoneNumber(dto.getPhoneNumber().trim());
        user.setFirstName(dto.getFirstName());
        user.setLastName(dto.getLastName());
        user.setNic(nic);

        return mapToDTO(userRepository.save(user));
    }

    // ================= DELETE (DEACTIVATE) USER =================
    public void deleteUser(Long id) {

        User user = userRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("User not found"));

        if (user.getEmail().equals(authHelper.currentEmail())) {
            throw new RuntimeException("You cannot deactivate your own account");
        }

        user.setActive(false); // soft delete
        userRepository.save(user);
    }

    // ================= ACTIVATE USER =================
    public void activateUser(Long id) {

        User user = userRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("User not found"));

        user.setActive(true);
        userRepository.save(user);
    }

    // ================= MY PROFILE =================
    public MyProfileDTO getMyProfile() {

        User user = authHelper.currentUser();

        return MyProfileDTO.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .phoneNumber(user.getPhoneNumber())
                .nic(user.getNic())
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .role(user.getRole().name())
                .build();
    }

    // ================= CHANGE PASSWORD =================
    public void changePassword(ChangePasswordDTO dto) {

        User user = authHelper.currentUser();

        if (!passwordEncoder.matches(dto.getCurrentPassword(), user.getPassword())) {
            throw new RuntimeException("Current password is incorrect");
        }

        user.setPassword(passwordEncoder.encode(dto.getNewPassword()));
        userRepository.save(user);
    }
}
