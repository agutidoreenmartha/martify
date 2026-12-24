package com.example.spotify;

import java.util.List;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users/{userId}/likes")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API
public class LikeController {

    private final LikedSongRepository likes;
    private final UserRepository users;
    private final SongRepository songs;

    public LikeController(LikedSongRepository likes, UserRepository users, SongRepository songs) {
        this.likes = likes;
        this.users = users;
        this.songs = songs;
    }

    // GET /api/users/1/likes  -> the songs this user has liked
    @GetMapping
    public ResponseEntity<List<Song>> getLikedSongs(@RequestAttribute("userId") Long authUserId,
                                                    @PathVariable Long userId) {
        // You can only see YOUR OWN likes
        if (!authUserId.equals(userId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        if (!users.existsById(userId)) return ResponseEntity.notFound().build();

        List<Song> liked = likes.findByUserId(userId).stream()
                .map(LikedSong::getSong)
                .toList();
        return ResponseEntity.ok(liked);
    }

    // POST /api/users/1/likes/3  -> user 1 likes song 3
    @PostMapping("/{songId}")
    public ResponseEntity<Void> likeSong(@RequestAttribute("userId") Long authUserId,
                                         @PathVariable Long userId,
                                         @PathVariable Long songId) {
        if (!authUserId.equals(userId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Optional<User> user = users.findById(userId);
        Optional<Song> song = songs.findById(songId);
        if (user.isEmpty() || song.isEmpty()) return ResponseEntity.notFound().build();

        // Already liked? Do nothing, still a success
        if (likes.existsByUserIdAndSongId(userId, songId)) {
            return ResponseEntity.noContent().build();
        }

        LikedSong like = new LikedSong();
        like.setUser(user.get());
        like.setSong(song.get());
        likes.save(like);
        return ResponseEntity.noContent().build();
    }

    // DELETE /api/users/1/likes/3  -> user 1 unlikes song 3
    @DeleteMapping("/{songId}")
    public ResponseEntity<Void> unlikeSong(@RequestAttribute("userId") Long authUserId,
                                           @PathVariable Long userId,
                                           @PathVariable Long songId) {
        if (!authUserId.equals(userId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Optional<LikedSong> like = likes.findByUserIdAndSongId(userId, songId);
        if (like.isEmpty()) return ResponseEntity.notFound().build();

        likes.delete(like.get());
        return ResponseEntity.noContent().build();
    }
}
