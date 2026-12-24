package com.example.spotify;

import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;

import jakarta.persistence.*;

@Entity
@Table(name = "playlists")
public class Playlist {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    private boolean isPublic;

    // Link to a cover picture chosen by the owner, if there is one
    private String coverUrl;

    // Link Playlist to User (the owner)
    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    // Many playlists <-> many songs, through the middle table "playlist_songs"
    @ManyToMany
    @JoinTable(
        name = "playlist_songs",
        joinColumns = @JoinColumn(name = "playlist_id"),
        inverseJoinColumns = @JoinColumn(name = "song_id")
    )
    private Set<Song> songs = new LinkedHashSet<>();

    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public boolean isPublic() { return isPublic; }
    public void setPublic(boolean isPublic) { this.isPublic = isPublic; }
    public String getCoverUrl() { return coverUrl; }
    public void setCoverUrl(String coverUrl) { this.coverUrl = coverUrl; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Set<Song> getSongs() { return songs; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
