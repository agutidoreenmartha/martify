package com.example.spotify;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/artists")
@CrossOrigin(origins = "http://localhost:3000") // allows your React app to call this API

public class ArtistController {

    private final ArtistRepository artists;

    public ArtistController(ArtistRepository artists) {
        this.artists = artists;
    } 

    // GET /api/artists
    @GetMapping
    public List<Artist> getArtists() {
        return artists.findAll();
    }

    // GET /api/artists/5
    @GetMapping("/{id}")
    public ResponseEntity<Artist> getArtist(@PathVariable Long id) {
        return artists.findById(id)
            .map(ResponseEntity::ok)
            .orElse(ResponseEntity.notFound().build());
    }

    // POST /api/artists
    @PostMapping
    public ResponseEntity<Artist> addArtist(@RequestBody Artist artist) {
        Artist saved = artists.save(artist);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    // DELETE /api/artists/5
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteArtist(@PathVariable Long id) {
        if (!artists.existsById(id)) return ResponseEntity.notFound().build();
        artists.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}