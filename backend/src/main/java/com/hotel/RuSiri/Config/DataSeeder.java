package com.hotel.RuSiri.Config;

import com.hotel.RuSiri.Entity.Room.*;
import com.hotel.RuSiri.Entity.User.Role;
import com.hotel.RuSiri.Entity.User.User;
import com.hotel.RuSiri.Repository.Room.RoomRepository;
import com.hotel.RuSiri.Repository.User.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.annotation.Value;
import java.nio.charset.StandardCharsets;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class DataSeeder {

    @Bean
    CommandLineRunner seed(UserRepository users, RoomRepository rooms, PasswordEncoder encoder,
            @Value("${STAYEASE_ADMIN_EMAIL:}") String email,
            @Value("${STAYEASE_ADMIN_PASSWORD:}") String password,
            @Value("${STAYEASE_RESET_ADMIN:false}") boolean reset) {
        return args -> {

            if (reset || users.findAll().stream().noneMatch(u -> u.getRole() == Role.ADMIN)) {
                configureAdmin(users, encoder, email, password, reset);
            }

            if (rooms.count() == 0) {
                for (String wing : new String[]{"A", "B"}) {
                    RoomView view = wing.equals("A") ? RoomView.SUNRISE : RoomView.SUNSET;
                    for (int i = 1; i <= 5; i++) {
                        rooms.save(room(wing + "-10" + i, RoomType.STANDARD, view,
                                i <= 3 ? AcType.NON_AC : AcType.AC, i <= 3 ? 12000 : 14500, 2,
                                "Cosy standard room with a queen bed, work desk and rain shower."));
                        rooms.save(room(wing + "-11" + i, RoomType.SUPERIOR, view, AcType.AC, 18500, 3,
                                "Spacious superior room with a private balcony and lounge corner."));
                        rooms.save(room(wing + "-12" + i, RoomType.DELUXE, view, AcType.AC, 26000, 4,
                                "Deluxe suite with king bed, soaking tub and panoramic tea-country views."));
                    }
                }
                System.out.println(">>> 30 sample rooms created");
            }
        };
    }

    private Room room(String no, RoomType type, RoomView view, AcType ac, double price, int cap, String desc) {
        return Room.builder().roomNumber(no).type(type).view(view).acType(ac)
                .price(price).capacity(cap).description(desc).status(RoomStatus.AVAILABLE).build();
    }

    private void configureAdmin(UserRepository users, PasswordEncoder encoder,
                                String email, String password, boolean reset) {
        if (email.isBlank() || !email.contains("@") || password.isBlank() ||
                password.length() < 16 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalStateException("Set STAYEASE_ADMIN_EMAIL and STAYEASE_ADMIN_PASSWORD (16+ characters, max 72 bytes)");
        }
        if (reset) {
            User admin = users.findByEmail(email)
                    .filter(user -> user.getRole() == Role.ADMIN)
                    .orElseThrow(() -> new IllegalStateException("No matching administrator to reset"));
            admin.setPassword(encoder.encode(password));
            users.save(admin);
            return;
        }
        users.save(User.builder()
                .username("admin")
                .email(email)
                .password(encoder.encode(password))
                .phoneNumber("0770000000")
                .nic("000000000V")
                .firstName("StayEase")
                .lastName("Admin")
                .role(Role.ADMIN)
                .active(true)
                .build());
    }
}
