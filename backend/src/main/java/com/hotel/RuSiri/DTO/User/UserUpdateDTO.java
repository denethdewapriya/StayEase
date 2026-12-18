package com.hotel.RuSiri.DTO.User;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

// Used for profile / admin user updates (no password here - use change-password)
@Data
public class UserUpdateDTO {

    @NotBlank(message = "Username is required")
    private String username;

    @Email(message = "Invalid email format")
    @NotBlank(message = "Email is required")
    private String email;

    @NotBlank(message = "Phone number is required")
    private String phoneNumber;

    @NotBlank(message = "NIC is required")
    private String nic;

    private String firstName;
    private String lastName;
}
