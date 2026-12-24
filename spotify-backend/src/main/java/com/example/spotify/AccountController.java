package com.example.spotify;

import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users/{id}")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API
public class AccountController {

    private final UserRepository users;
    private final PlaylistRepository playlists;
    private final LikedSongRepository likes;
    private final PlayEventRepository plays;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public AccountController(UserRepository users, PlaylistRepository playlists,
                             LikedSongRepository likes, PlayEventRepository plays) {
        this.users = users;
        this.playlists = playlists;
        this.likes = likes;
        this.plays = plays;
    }

    // What the client sends
    public record UpdateProfileRequest(String username, String email) {}
    public record ChangePasswordRequest(String currentPassword, String newPassword) {}
    public record DeleteAccountRequest(String password) {}

    // PUT /api/users/1/profile  -> change username and/or email
    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(@RequestAttribute("userId") Long authUserId,
                                           @PathVariable Long id,
                                           @RequestBody UpdateProfileRequest req) {
        // You can only change your OWN account
        if (!authUserId.equals(id)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Optional<User> found = users.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();

        if (req.username() == null || req.username().isBlank()
                || req.email() == null || req.email().isBlank()) {
            return ResponseEntity.badRequest().build();
        }

        // Is the username or email already used by a DIFFERENT user?
        Optional<User> sameUsername = users.findByUsername(req.username());
        if (sameUsername.isPresent() && !sameUsername.get().getId().equals(id)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        }
        Optional<User> sameEmail = users.findByEmail(req.email());
        if (sameEmail.isPresent() && !sameEmail.get().getId().equals(id)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        }

        User user = found.get();
        user.setUsername(req.username());
        user.setEmail(req.email());
        User saved = users.save(user);

        return ResponseEntity.ok(
                new AuthController.UserResponse(saved.getId(), saved.getUsername(), saved.getEmail()));
    }

    // PUT /api/users/1/password  -> change password (must know the current one)
    // A wrong current password now returns 403, so 401 always means "not logged in"
    @PutMapping("/password")
    public ResponseEntity<Void> changePassword(@RequestAttribute("userId") Long authUserId,
                                               @PathVariable Long id,
                                               @RequestBody ChangePasswordRequest req) {
        if (!authUserId.equals(id)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Optional<User> found = users.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();

        User user = found.get();
        if (!encoder.matches(req.currentPassword(), user.getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (req.newPassword() == null || req.newPassword().length() < 8) {
            return ResponseEntity.badRequest().build();
        }

        user.setPasswordHash(encoder.encode(req.newPassword()));
        users.save(user);
        return ResponseEntity.noContent().build();
    }

    // DELETE /api/users/1  -> delete the account (must confirm with the password)
    @DeleteMapping
    @Transactional
    public ResponseEntity<Void> deleteAccount(@RequestAttribute("userId") Long authUserId,
                                              @PathVariable Long id,
                                              @RequestBody DeleteAccountRequest req) {
        if (!authUserId.equals(id)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Optional<User> found = users.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();

        User user = found.get();
        if (!encoder.matches(req.password(), user.getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        // Remove everything that points to this user first, or the database refuses the delete
        playlists.deleteAll(playlists.findByUserId(id));
        likes.deleteAll(likes.findByUserId(id));
        plays.deleteByUserId(id);
        users.delete(user);
        return ResponseEntity.noContent().build();
    }
}
