package com.example.spotify;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;

import javax.crypto.SecretKey;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

@Component
public class JwtService {

    private static final long SEVEN_DAYS_MS = 1000L * 60 * 60 * 24 * 7;

    private final SecretKey key;

    // The secret comes from application.properties (app.jwt.secret).
    // If there is none, a random one is made the first time and kept in data/jwt-secret.txt,
    // so every installation of Martify gets its own secret.
    public JwtService(@Value("${app.jwt.secret:}") String configuredSecret,
                      @Value("${app.data.dir:data}") String dataDir) throws IOException {
        String secret = configuredSecret;
        if (secret == null || secret.length() < 32) {
            secret = loadOrCreateSecret(Paths.get(dataDir).toAbsolutePath().normalize());
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    private static String loadOrCreateSecret(Path folder) throws IOException {
        Files.createDirectories(folder);
        Path file = folder.resolve("jwt-secret.txt");

        if (Files.exists(file)) {
            String saved = Files.readString(file).trim();
            if (saved.length() >= 32) return saved;
        }

        byte[] random = new byte[48];
        new SecureRandom().nextBytes(random);
        String secret = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        Files.writeString(file, secret);
        return secret;
    }

    // Make a signed token that says "this is user 5"
    public String createToken(Long userId) {
        Date now = new Date();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .issuedAt(now)
                .expiration(new Date(now.getTime() + SEVEN_DAYS_MS))
                .signWith(key)
                .compact();
    }

    // Check the signature and expiry. Returns the user id, or empty if the token is bad.
    public Optional<Long> parseUserId(String token) {
        try {
            String subject = Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload()
                    .getSubject();
            return Optional.of(Long.parseLong(subject));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
