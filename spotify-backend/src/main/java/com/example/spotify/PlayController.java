package com.example.spotify;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users/{userId}")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API
public class PlayController {

    private static final int LIST_SIZE = 30; // how many songs the history pages show

    private final PlayEventRepository plays;
    private final UserRepository users;
    private final SongRepository songs;

    public PlayController(PlayEventRepository plays, UserRepository users, SongRepository songs) {
        this.plays = plays;
        this.users = users;
        this.songs = songs;
    }

    // A song together with how many times it was played
    public record TopSong(Song song, long plays) {}

    // POST /api/users/1/plays/3  -> user 1 listened to song 3
    @PostMapping("/plays/{songId}")
    public ResponseEntity<Void> recordPlay(@RequestAttribute("userId") Long authUserId,
                                           @PathVariable Long userId,
                                           @PathVariable Long songId) {
        // You can only record plays for yourself
        if (!authUserId.equals(userId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Optional<User> user = users.findById(userId);
        Optional<Song> song = songs.findById(songId);
        if (user.isEmpty() || song.isEmpty()) return ResponseEntity.notFound().build();

        PlayEvent event = new PlayEvent();
        event.setUser(user.get());
        event.setSong(song.get());
        plays.save(event);
        return ResponseEntity.noContent().build();
    }

    // GET /api/users/1/recent  -> recently played songs, newest first
    @GetMapping("/recent")
    public ResponseEntity<List<Song>> recent(@RequestAttribute("userId") Long authUserId,
                                             @PathVariable Long userId) {
        if (!authUserId.equals(userId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        List<Long> ids = plays.findRecentSongIds(userId, PageRequest.of(0, LIST_SIZE));
        return ResponseEntity.ok(songsInOrder(ids));
    }

    // GET /api/users/1/top  -> most played songs, with their play counts
    @GetMapping("/top")
    public ResponseEntity<List<TopSong>> top(@RequestAttribute("userId") Long authUserId,
                                             @PathVariable Long userId) {
        if (!authUserId.equals(userId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        List<Object[]> rows = plays.findTopSongs(userId, PageRequest.of(0, LIST_SIZE));

        List<Long> ids = new ArrayList<>();
        for (Object[] row : rows) ids.add((Long) row[0]);
        Map<Long, Song> byId = songsById(ids);

        List<TopSong> result = new ArrayList<>();
        for (Object[] row : rows) {
            Song song = byId.get((Long) row[0]);
            if (song != null) result.add(new TopSong(song, (Long) row[1]));
        }
        return ResponseEntity.ok(result);
    }

    // Loads the songs for these ids, in the same order as the ids
    private List<Song> songsInOrder(List<Long> ids) {
        Map<Long, Song> byId = songsById(ids);
        List<Song> result = new ArrayList<>();
        for (Long id : ids) {
            Song song = byId.get(id);
            if (song != null) result.add(song);
        }
        return result;
    }

    private Map<Long, Song> songsById(List<Long> ids) {
        Map<Long, Song> byId = new HashMap<>();
        for (Song song : songs.findAllById(ids)) byId.put(song.getId(), song);
        return byId;
    }
}
