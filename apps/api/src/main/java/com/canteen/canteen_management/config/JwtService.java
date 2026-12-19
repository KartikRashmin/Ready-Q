package com.canteen.canteen_management.config;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Service
public class JwtService {

    @Value("${jwt.secret}")
    private String secretKey;

    @Value("${jwt.expiration}")
    private long expiration;

    // Fail fast on boot (L-R4): a missing/short secret must crash startup with a clear
    // error instead of passing health checks and 500-ing on the first login/register.
    @PostConstruct
    void validateSecretStrength() {
        if (secretKey == null || secretKey.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException(
                    "jwt.secret must be set to at least 32 UTF-8 bytes "
                            + "(generate one with: openssl rand -hex 32)");
        }
    }

    private SecretKey getSigningKey() {
        return Keys.hmacShaKeyFor(secretKey.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(UserDetails userDetails) {
        return Jwts.builder()
                .subject(userDetails.getUsername())
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + expiration))
                .signWith(getSigningKey())
                .compact();
    }

    // Single parse: parseSignedClaims verifies the signature AND expiry, so callers
    // get the subject from one parse instead of re-parsing per check.
    // Throws JwtException (expired/malformed/bad signature) on invalid tokens.
    private Claims extractClaims(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
        // L-R3: JJWT 0.12's requireExpiration(Date) asserts a specific date, so reject
        // exp-less tokens explicitly instead of accepting them indefinitely.
        // MalformedJwtException is a JwtException, so JwtAuthFilter maps it to a clean 401.
        if (claims.getExpiration() == null) {
            throw new MalformedJwtException("Token has no expiration claim");
        }
        return claims;
    }

    public String extractEmail(String token) {
        return extractClaims(token).getSubject();
    }
}
