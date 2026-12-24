package com.example.spotify;

import java.time.LocalDateTime;

import jakarta.persistence.*;

@Entity
@Table(
    name = "liked_songs",
    uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "song_id"})
)
public class LikedSong {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Who liked it
    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    // Which song was liked
    @ManyToOne(optional = false)
    @JoinColumn(name = "song_id")
    private Song song;

    private LocalDateTime likedAt = LocalDateTime.now();

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Song getSong() { return song; }
    public void setSong(Song song) { this.song = song; }
    public LocalDateTime getLikedAt() { return likedAt; }
}
