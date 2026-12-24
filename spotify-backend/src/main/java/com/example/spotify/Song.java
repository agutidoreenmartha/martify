package com.example.spotify;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonIgnore;

import jakarta.persistence.*;

@Entity
@Table(name = "songs")
public class Song {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    private int durationSeconds;

    // Link to the file in cloud storage or in the uploads folder, not the file itself
    @Column(nullable = false)
    private String audioUrl;

    // Link to the cover picture, if there is one
    private String coverUrl;

    // Optional lyrics that the owner types or pastes in.
    // Plain text, or lines that start with [mm:ss.xx] for synced lyrics.
    @Column(columnDefinition = "TEXT")
    private String lyrics;

    @ManyToOne(optional = false)
    @JoinColumn(name = "artist_id")
    private Artist artist;

    // Who uploaded the song. Only that person can edit or delete it.
    // @JsonIgnore keeps the whole user object out of the JSON; the app only gets the id.
    @JsonIgnore
    @ManyToOne
    @JoinColumn(name = "uploaded_by_id")
    private User uploadedBy;

    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public int getDurationSeconds() { return durationSeconds; }
    public void setDurationSeconds(int d) { this.durationSeconds = d; }
    public String getAudioUrl() { return audioUrl; }
    public void setAudioUrl(String audioUrl) { this.audioUrl = audioUrl; }
    public Artist getArtist() { return artist; }
    public void setArtist(Artist artist) { this.artist = artist; }
    public String getCoverUrl() { return coverUrl; }
    public void setCoverUrl(String coverUrl) { this.coverUrl = coverUrl; }
    public String getLyrics() { return lyrics; }
    public void setLyrics(String lyrics) { this.lyrics = lyrics; }
    public void setUploadedBy(User uploadedBy) { this.uploadedBy = uploadedBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }

    // Sent to the app as "uploadedById"
    public Long getUploadedById() {
        return uploadedBy == null ? null : uploadedBy.getId();
    }
}
