package com.example.spotify;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

// Saves uploaded audio files and cover images into a folder on your computer and finds them again
@Service
public class FileStorageService {

    // The file types we accept, and the type to tell the browser for each
    private static final Map<String, String> TYPES = Map.ofEntries(
            Map.entry("mp3", "audio/mpeg"),
            Map.entry("mpeg", "audio/mpeg"),
            Map.entry("mpg", "audio/mpeg"),
            Map.entry("m4a", "audio/mp4"),
            Map.entry("wav", "audio/wav"),
            Map.entry("ogg", "audio/ogg"),
            Map.entry("aac", "audio/aac"),
            Map.entry("flac", "audio/flac"),
            Map.entry("jpg", "image/jpeg"),
            Map.entry("jpeg", "image/jpeg"),
            Map.entry("png", "image/png"),
            Map.entry("webp", "image/webp"));

    // Which of those are pictures (SVG is left out on purpose: it can carry scripts)
    private static final Set<String> IMAGE_TYPES = Set.of("jpg", "jpeg", "png", "webp");

    // Our own generated names look like 3f2a...-....mp3, nothing else is allowed
    private static final Pattern SAFE_NAME = Pattern.compile("^[a-f0-9\\-]{36}\\.[a-z0-9]{2,5}$");

    private static final String FILES_PATH = "/api/files/";

    private final Path root;

    // The folder is "uploads" inside the backend project, unless app.upload.dir says otherwise
    public FileStorageService(@Value("${app.upload.dir:uploads}") String dir) throws IOException {
        this.root = Paths.get(dir).toAbsolutePath().normalize();
        Files.createDirectories(root);
    }

    // "My Song.MP3" -> "mp3"
    public static String extensionOf(String originalName) {
        if (originalName == null) return "";
        int dot = originalName.lastIndexOf('.');
        if (dot < 0 || dot == originalName.length() - 1) return "";
        return originalName.substring(dot + 1).toLowerCase();
    }

    // Audio files only
    public boolean isAllowedExtension(String ext) {
        return TYPES.containsKey(ext) && !IMAGE_TYPES.contains(ext);
    }

    // Cover pictures only
    public boolean isAllowedImageExtension(String ext) {
        return IMAGE_TYPES.contains(ext);
    }

    // Saves the file under a random name and returns that name
    public String store(MultipartFile file, String ext) throws IOException {
        String filename = UUID.randomUUID() + "." + ext;
        Files.copy(file.getInputStream(), root.resolve(filename), StandardCopyOption.REPLACE_EXISTING);
        return filename;
    }

    // The link the browser uses, for example http://localhost:8080/api/files/3f2a....png
    public String urlFor(String filename) {
        return ServletUriComponentsBuilder.fromCurrentContextPath()
                .path(FILES_PATH)
                .path(filename)
                .toUriString();
    }

    // Finds a stored file. Refuses anything that is not one of our own names.
    public Optional<Path> find(String filename) {
        if (!SAFE_NAME.matcher(filename).matches()) return Optional.empty();
        Path path = root.resolve(filename).normalize();
        if (!path.startsWith(root) || !Files.isRegularFile(path)) return Optional.empty();
        return Optional.of(path);
    }

    // Deletes a stored file. Does nothing if it is not one of ours or is already gone.
    public void delete(String filename) {
        find(filename).ifPresent(path -> {
            try {
                Files.deleteIfExists(path);
            } catch (IOException e) {
                // the record is already gone from the database; a leftover file is harmless
            }
        });
    }

    // "http://localhost:8080/api/files/3f2a....png" -> deletes 3f2a....png
    public void deleteByUrl(String url) {
        if (url == null) return;
        int index = url.lastIndexOf(FILES_PATH);
        if (index >= 0) {
            delete(url.substring(index + FILES_PATH.length()));
        }
    }

    public String contentTypeFor(String filename) {
        return TYPES.getOrDefault(extensionOf(filename), "application/octet-stream");
    }
}
