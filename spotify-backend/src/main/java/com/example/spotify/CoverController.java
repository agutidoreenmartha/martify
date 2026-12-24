package com.example.spotify;

import java.io.IOException;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

// Upload or remove the cover picture of a song or a playlist
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API
public class CoverController {

    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024; // 5 MB

    private final SongRepository songs;
    private final PlaylistRepository playlists;
    private final FileStorageService storage;

    public CoverController(SongRepository songs, PlaylistRepository playlists, FileStorageService storage) {
        this.songs = songs;
        this.playlists = playlists;
        this.storage = storage;
    }

    // Returns what is wrong with the picture, or null if it is fine
    private HttpStatus problemWith(MultipartFile image) {
        if (image.isEmpty()) return HttpStatus.BAD_REQUEST;
        if (image.getSize() > MAX_IMAGE_BYTES) return HttpStatus.PAYLOAD_TOO_LARGE;
        String ext = FileStorageService.extensionOf(image.getOriginalFilename());
        if (!storage.isAllowedImageExtension(ext)) return HttpStatus.BAD_REQUEST;
        return null;
    }

    private boolean ownsSong(Song song, Long authUserId) {
        return song.getUploadedById() != null && song.getUploadedById().equals(authUserId);
    }

    // POST /api/songs/5/cover  (a form with the picture in a field called "cover")
    @PostMapping(value = "/songs/{id}/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Song> setSongCover(@RequestAttribute("userId") Long authUserId,
                                             @PathVariable Long id,
                                             @RequestParam("cover") MultipartFile cover) throws IOException {
        Optional<Song> found = songs.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        Song song = found.get();
        if (!ownsSong(song, authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        HttpStatus problem = problemWith(cover);
        if (problem != null) return ResponseEntity.status(problem).build();

        String oldUrl = song.getCoverUrl();
        String ext = FileStorageService.extensionOf(cover.getOriginalFilename());
        song.setCoverUrl(storage.urlFor(storage.store(cover, ext)));
        Song saved = songs.save(song);

        storage.deleteByUrl(oldUrl); // the old picture is no longer needed
        return ResponseEntity.ok(saved);
    }

    // DELETE /api/songs/5/cover
    @DeleteMapping("/songs/{id}/cover")
    public ResponseEntity<Song> removeSongCover(@RequestAttribute("userId") Long authUserId,
                                                @PathVariable Long id) {
        Optional<Song> found = songs.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        Song song = found.get();
        if (!ownsSong(song, authUserId)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        String oldUrl = song.getCoverUrl();
        song.setCoverUrl(null);
        Song saved = songs.save(song);

        storage.deleteByUrl(oldUrl);
        return ResponseEntity.ok(saved);
    }

    // POST /api/playlists/5/cover
    @PostMapping(value = "/playlists/{id}/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Playlist> setPlaylistCover(@RequestAttribute("userId") Long authUserId,
                                                     @PathVariable Long id,
                                                     @RequestParam("cover") MultipartFile cover) throws IOException {
        Optional<Playlist> found = playlists.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        Playlist playlist = found.get();
        if (!playlist.getUser().getId().equals(authUserId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        HttpStatus problem = problemWith(cover);
        if (problem != null) return ResponseEntity.status(problem).build();

        String oldUrl = playlist.getCoverUrl();
        String ext = FileStorageService.extensionOf(cover.getOriginalFilename());
        playlist.setCoverUrl(storage.urlFor(storage.store(cover, ext)));
        Playlist saved = playlists.save(playlist);

        storage.deleteByUrl(oldUrl);
        return ResponseEntity.ok(saved);
    }

    // DELETE /api/playlists/5/cover
    @DeleteMapping("/playlists/{id}/cover")
    public ResponseEntity<Playlist> removePlaylistCover(@RequestAttribute("userId") Long authUserId,
                                                        @PathVariable Long id) {
        Optional<Playlist> found = playlists.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        Playlist playlist = found.get();
        if (!playlist.getUser().getId().equals(authUserId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        String oldUrl = playlist.getCoverUrl();
        playlist.setCoverUrl(null);
        Playlist saved = playlists.save(playlist);

        storage.deleteByUrl(oldUrl);
        return ResponseEntity.ok(saved);
    }
}
