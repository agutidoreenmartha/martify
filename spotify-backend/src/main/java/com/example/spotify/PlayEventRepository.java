package com.example.spotify;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlayEventRepository extends JpaRepository<PlayEvent, Long> {

    // The songs this user played, newest first, each song only once
    @Query("select p.song.id from PlayEvent p where p.user.id = :userId "
            + "group by p.song.id order by max(p.playedAt) desc")
    List<Long> findRecentSongIds(@Param("userId") Long userId, Pageable pageable);

    // The songs this user played most: each row is [song id, number of plays]
    @Query("select p.song.id, count(p) from PlayEvent p where p.user.id = :userId "
            + "group by p.song.id order by count(p) desc, max(p.playedAt) desc")
    List<Object[]> findTopSongs(@Param("userId") Long userId, Pageable pageable);

    // Used when a song or an account is deleted
    void deleteBySongId(Long songId);
    void deleteByUserId(Long userId);
}
