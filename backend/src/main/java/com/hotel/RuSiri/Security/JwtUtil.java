package com.hotel.RuSiri.Security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Date;
import java.util.Base64;
import org.springframework.beans.factory.annotation.Value;

@Component
public class JwtUtil {

    private final SecretKey key;

    public JwtUtil(@Value("${STAYEASE_JWT_SECRET}") String secret) {
        byte[] bytes = Base64.getDecoder().decode(secret);
        if (bytes.length < 32) {
            throw new IllegalArgumentException("STAYEASE_JWT_SECRET must encode at least 32 random bytes");
        }
        key = Keys.hmacShaKeyFor(bytes);
    }

    public SecretKey getSignKey() {
        return key;
    }

    //  Generate token
    public String generateToken(String email, String role) {
        return Jwts.builder()
                .subject(email)
                .claim("role", role)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 1000 * 60 * 60))
                .signWith(getSignKey())
                .compact();
    }

    //  Extract email
    public String extractEmail(String token) {
        return Jwts.parser()
                .verifyWith(getSignKey())
                .build()
                .parseSignedClaims(token)
                .getPayload()
                .getSubject();
    }

    //  Extract role (NEW)
    public String extractRole(String token) {
        return Jwts.parser()
                .verifyWith(getSignKey())
                .build()
                .parseSignedClaims(token)
                .getPayload()
                .get("role", String.class);
    }

    // Validate token
    public boolean validateToken(String token) {
        try {
            Jwts.parser().verifyWith(getSignKey()).build().parse(token);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}