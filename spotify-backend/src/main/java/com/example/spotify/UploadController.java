package com.example.spotify;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Optional;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API
public class UploadController {

    private final SongRepository songs;
    private final ArtistRepository artists;
    private final UserRepository users;
    private final FileStorageService storage;

    public UploadController(SongRepository songs, ArtistRepository artists,
                            UserRepository users, FileStorageService storage) {
        this.songs = songs;
        this.artists = artists;
        this.users = users;
        this.storage = storage;
    }

    // POST /api/songs/upload  (a form with a file, not JSON)
    @PostMapping(value = "/songs/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Song> uploadSong(@RequestAttribute("userId") Long authUserId,
                                           @RequestParam String title,
                                           @RequestParam String artistName,
                                           @RequestParam int durationSeconds,
                                           @RequestParam(required = false) String lyrics,
                                           @RequestParam("file") MultipartFile file,
                                           @RequestParam(value = "cover", required = false) MultipartFile cover) throws IOException {
        Optional<User> uploader = users.findById(authUserId);
        if (uploader.isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();

        String cleanTitle = title.trim();
        String cleanArtist = artistName.trim();
        String ext = FileStorageService.extensionOf(file.getOriginalFilename());
        String cleanLyrics = lyrics == null ? "" : lyrics.strip();

        // Reject bad input before saving anything
        if (cleanTitle.isEmpty() || cleanArtist.isEmpty() || durationSeconds <= 0
                || file.isEmpty() || !storage.isAllowedExtension(ext)
                || cleanLyrics.length() > 20000) {
            return ResponseEntity.badRequest().build();
        }

        // The cover picture is optional, but if there is one it must be a small JPG, PNG or WEBP
        boolean hasCover = cover != null && !cover.isEmpty();
        String coverExt = hasCover ? FileStorageService.extensionOf(cover.getOriginalFilename()) : "";
        if (hasCover && (cover.getSize() > 5L * 1024 * 1024 || !storage.isAllowedImageExtension(coverExt))) {
            return ResponseEntity.badRequest().build();
        }

        // Use the artist if the name already exists, otherwise create it
        Artist artist = artists.findByNameIgnoreCase(cleanArtist).orElseGet(() -> {
            Artist created = new Artist();
            created.setName(cleanArtist);
            return artists.save(created);
        });

        String filename = storage.store(file, ext);

        // The link the player will use, for example http://localhost:8080/api/files/3f2a....mp3
        String audioUrl = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/files/")
                .path(filename)
                .toUriString();

        String coverUrl = null;
        if (hasCover) {
            coverUrl = storage.urlFor(storage.store(cover, coverExt));
        }

        Song song = new Song();
        song.setTitle(cleanTitle);
        song.setDurationSeconds(durationSeconds);
        song.setAudioUrl(audioUrl);
        song.setArtist(artist);
        song.setUploadedBy(uploader.get()); // this person owns the song
        song.setLyrics(cleanLyrics.isEmpty() ? null : cleanLyrics);
        song.setCoverUrl(coverUrl);

        return ResponseEntity.status(HttpStatus.CREATED).body(songs.save(song));
    }

    // GET /api/files/3f2a....mp3  -> the audio file itself.
    // Spring answers "Range" requests too, which is what lets you jump around a song.
    @GetMapping("/files/{filename}")
    public ResponseEntity<Resource> getFile(@PathVariable String filename) {
        Optional<Path> path = storage.find(filename);
        if (path.isEmpty()) return ResponseEntity.notFound().build();

        Resource resource = new FileSystemResource(path.get());
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(storage.contentTypeFor(filename)))
                .body(resource);
    }
}
