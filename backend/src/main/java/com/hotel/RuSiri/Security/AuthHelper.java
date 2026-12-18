package com.hotel.RuSiri.Security;

import com.hotel.RuSiri.Entity.User.User;
import com.hotel.RuSiri.Exception.ForbiddenException;
import com.hotel.RuSiri.Repository.User.UserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

// Small helper so every service reads the logged-in user the same way
@Component
public class AuthHelper {

    private final UserRepository userRepository;

    public AuthHelper(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public String currentEmail() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            throw new ForbiddenException("Please log in first");
        }
        return auth.getName();
    }

    public User currentUser() {
        return userRepository.findByEmail(currentEmail())
                .orElseThrow(() -> new ForbiddenException("Please log in first"));
    }

    public boolean isAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
    }
}
