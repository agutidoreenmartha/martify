package com.example.spotify;

import java.util.List;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/songs")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API
public class SongController {

    private static final int MAX_LYRICS_LENGTH = 20000;

    private final SongRepository songs;
    private final ArtistRepository artists;
    private final UserRepository users;
    private final PlaylistRepository playlists;
    private final LikedSongRepository likes;
    private final PlayEventRepository plays;
    private final FileStorageService storage;

    public SongController(SongRepository songs, ArtistRepository artists, UserRepository users,
                          PlaylistRepository playlists, LikedSongRepository likes,
                          PlayEventRepository plays, FileStorageService storage) {
        this.songs = songs;
        this.artists = artists;
        this.users = users;
        this.playlists = playlists;
        this.likes = likes;
        this.plays = plays;
        this.storage = storage;
    }

    // What the client sends
    public record SongRequest(String title, int durationSeconds, String audioUrl, Long artistId) {}
    public record UpdateSongRequest(String title, String artistName, String lyrics) {}

    // Only the person who uploaded a song may change or delete it
    private boolean isOwner(Song song, Long authUserId) {
        return song.getUploadedById() != null && song.getUploadedById().equals(authUserId);
    }

    // GET /api/songs or GET /api/songs?search=love
    @GetMapping
    public List<Song> getSongs(@RequestParam(required = false) String search) {
        if (search == null || search.isBlank()) {
            return songs.findAll();
        }
        return songs.findByTitleContainingIgnoreCaseOrArtistNameContainingIgnoreCase(search, search);
    }

    // GET /api/songs/5
    @GetMapping("/{id}")
    public ResponseEntity<Song> getSong(@PathVariable Long id) {
        return songs.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // POST /api/songs  (JSON version, for a song whose audio is already hosted somewhere)
    @PostMapping
    public ResponseEntity<Song> addSong(@RequestAttribute("userId") Long authUserId,
                                        @RequestBody SongRequest req) {
        Optional<Artist> artist = artists.findById(req.artistId());
        Optional<User> uploader = users.findById(authUserId);
        if (artist.isEmpty() || uploader.isEmpty()) return ResponseEntity.badRequest().build();

        Song song = new Song();
        song.setTitle(req.title());
        song.setDurationSeconds(req.durationSeconds());
        song.setAudioUrl(req.audioUrl());
        song.setArtist(artist.get());
        song.setUploadedBy(uploader.get());
        return ResponseEntity.status(HttpStatus.CREATED).body(songs.save(song));
    }

    // PUT /api/songs/5  -> change the title and/or artist
    @PutMapping("/{id}")
    public ResponseEntity<Song> updateSong(@RequestAttribute("userId") Long authUserId,
                                           @PathVariable Long id,
                                           @RequestBody UpdateSongRequest req) {
        Optional<Song> found = songs.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();

        Song song = found.get();
        if (!isOwner(song, authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        if (req.title() == null || req.title().isBlank()
                || req.artistName() == null || req.artistName().isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        String cleanTitle = req.title().trim();
        String cleanArtist = req.artistName().trim();
        String cleanLyrics = req.lyrics() == null ? "" : req.lyrics().strip();
        if (cleanLyrics.length() > MAX_LYRICS_LENGTH) return ResponseEntity.badRequest().build();

        // Use the artist if the name already exists, otherwise create it
        Artist artist = artists.findByNameIgnoreCase(cleanArtist).orElseGet(() -> {
            Artist created = new Artist();
            created.setName(cleanArtist);
            return artists.save(created);
        });

        song.setTitle(cleanTitle);
        song.setArtist(artist);
        song.setLyrics(cleanLyrics.isEmpty() ? null : cleanLyrics); // empty means "no lyrics"
        return ResponseEntity.ok(songs.save(song));
    }

    // DELETE /api/songs/5  -> delete the song and everything that points to it
    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> deleteSong(@RequestAttribute("userId") Long authUserId,
                                           @PathVariable Long id) {
        Optional<Song> found = songs.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();

        Song song = found.get();
        if (!isOwner(song, authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        // 1. Take the song out of every playlist that has it
        for (Playlist playlist : playlists.findBySongsId(id)) {
            playlist.getSongs().remove(song);
            playlists.save(playlist);
        }

        // 2. Remove everyone's likes of it
        likes.deleteBySongId(id);
        plays.deleteBySongId(id); // and the listening history of it
        songs.flush(); // make the database apply steps 1 and 2 before the song itself goes

        // 3. Delete the song, then its audio file if it is one we stored
        songs.delete(song);
        deleteStoredFile(song.getAudioUrl());
        storage.deleteByUrl(song.getCoverUrl());

        return ResponseEntity.noContent().build();
    }

    // "http://localhost:8080/api/files/3f2a....mp3" -> deletes 3f2a....mp3 from the uploads folder
    private void deleteStoredFile(String audioUrl) {
        String marker = "/api/files/";
        int index = audioUrl.lastIndexOf(marker);
        if (index >= 0) {
            storage.delete(audioUrl.substring(index + marker.length()));
        }
    }
}
