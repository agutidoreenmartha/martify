package com.example.spotify;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PlaylistRepository extends JpaRepository<Playlist, Long> {
    List<Playlist> findByUserId(Long userId);

    // Every playlist that contains this song (used when a song is deleted)
    List<Playlist> findBySongsId(Long songId);
}
