package com.example.spotify;

import java.time.LocalDateTime;

import jakarta.persistence.*;

// One row every time someone listens to a song
@Entity
@Table(name = "play_events")
public class PlayEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Who listened
    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    // What they listened to
    @ManyToOne(optional = false)
    @JoinColumn(name = "song_id")
    private Song song;

    private LocalDateTime playedAt = LocalDateTime.now();

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Song getSong() { return song; }
    public void setSong(Song song) { this.song = song; }
    public LocalDateTime getPlayedAt() { return playedAt; }
}
