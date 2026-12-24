package com.example.spotify;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LikedSongRepository extends JpaRepository<LikedSong, Long> {
    List<LikedSong> findByUserId(Long userId);
    Optional<LikedSong> findByUserIdAndSongId(Long userId, Long songId);
    boolean existsByUserIdAndSongId(Long userId, Long songId);

    // Remove every like of this song (used when a song is deleted)
    void deleteBySongId(Long songId);
}
