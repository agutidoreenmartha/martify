package com.example.spotify;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/playlists")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API
public class PlaylistController {

    private final PlaylistRepository playlists;
    private final UserRepository users;
    private final SongRepository songs;
    private final FileStorageService storage;

    public PlaylistController(PlaylistRepository playlists, UserRepository users,
                              SongRepository songs, FileStorageService storage) {
        this.playlists = playlists;
        this.users = users;
        this.songs = songs;
        this.storage = storage;
    }

    // What the client sends when creating a playlist.
    // The owner is no longer sent: the server takes it from the login token.
    public record PlaylistRequest(String name, boolean isPublic) {}

    // Is this playlist owned by the logged-in user?
    private boolean isOwner(Playlist playlist, Long authUserId) {
        return playlist.getUser().getId().equals(authUserId);
    }

    // GET /api/playlists  -> the logged-in user's playlists
    @GetMapping
    public List<Playlist> getPlaylists(@RequestAttribute("userId") Long authUserId) {
        return playlists.findByUserId(authUserId);
    }

    // POST /api/playlists
    @PostMapping
    public ResponseEntity<Playlist> addPlaylist(@RequestAttribute("userId") Long authUserId,
                                                @RequestBody PlaylistRequest req) {
        return users.findById(authUserId)
                .map(user -> {
                    Playlist playlist = new Playlist();
                    playlist.setName(req.name());
                    playlist.setPublic(req.isPublic());
                    playlist.setUser(user);
                    return ResponseEntity.status(HttpStatus.CREATED).body(playlists.save(playlist));
                })
                .orElse(ResponseEntity.status(HttpStatus.UNAUTHORIZED).build());
    }

    // DELETE /api/playlists/5
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deletePlaylist(@RequestAttribute("userId") Long authUserId,
                                               @PathVariable Long id) {
        Optional<Playlist> found = playlists.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        if (!isOwner(found.get(), authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        playlists.delete(found.get());
        storage.deleteByUrl(found.get().getCoverUrl());
        return ResponseEntity.noContent().build();
    }

    // GET /api/playlists/5/songs
    @GetMapping("/{id}/songs")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Song>> getPlaylistSongs(@RequestAttribute("userId") Long authUserId,
                                                       @PathVariable Long id) {
        Optional<Playlist> found = playlists.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        if (!isOwner(found.get(), authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        List<Song> result = new ArrayList<>(found.get().getSongs());
        return ResponseEntity.ok(result);
    }

    // POST /api/playlists/5/songs/3  (add song 3 to playlist 5)
    @PostMapping("/{id}/songs/{songId}")
    @Transactional
    public ResponseEntity<Void> addSongToPlaylist(@RequestAttribute("userId") Long authUserId,
                                                  @PathVariable Long id,
                                                  @PathVariable Long songId) {
        Optional<Playlist> playlist = playlists.findById(id);
        Optional<Song> song = songs.findById(songId);
        if (playlist.isEmpty() || song.isEmpty()) return ResponseEntity.notFound().build();
        if (!isOwner(playlist.get(), authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        playlist.get().getSongs().add(song.get());
        playlists.save(playlist.get());
        return ResponseEntity.noContent().build();
    }

    // DELETE /api/playlists/5/songs/3  (remove song 3 from playlist 5)
    @DeleteMapping("/{id}/songs/{songId}")
    @Transactional
    public ResponseEntity<Void> removeSongFromPlaylist(@RequestAttribute("userId") Long authUserId,
                                                       @PathVariable Long id,
                                                       @PathVariable Long songId) {
        Optional<Playlist> playlist = playlists.findById(id);
        Optional<Song> song = songs.findById(songId);
        if (playlist.isEmpty() || song.isEmpty()) return ResponseEntity.notFound().build();
        if (!isOwner(playlist.get(), authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        playlist.get().getSongs().remove(song.get());
        playlists.save(playlist.get());
        return ResponseEntity.noContent().build();
    }
}
