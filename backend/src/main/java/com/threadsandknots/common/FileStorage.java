package com.threadsandknots.common;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * Uploaded file contents (FR-028). The file type is detected from the content, never from the name or the
 * browser-supplied content type, and files are stored under random keys outside any web root.
 */
@Component
public class FileStorage {

    public static final long MAX_BYTES = 10L * 1024 * 1024;
    public static final Set<String> IMAGE_TYPES = Set.of("image/jpeg", "image/png", "image/webp");
    public static final Set<String> ALL_TYPES = Set.of("image/jpeg", "image/png", "image/webp", "application/pdf");
    private static final int MAX_CAPTION = 200;
    private static final Logger log = LoggerFactory.getLogger(FileStorage.class);

    private final Path root;

    public FileStorage(@Value("${tnk.storage.attachments-dir:./data/attachments}") String root) {
        this.root = Path.of(root).toAbsolutePath().normalize();
    }

    public record StoredFile(String fileName, String contentType, long sizeBytes, String storageKey) {
    }

    public static void requireFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.validation(List.of(new ApiException.FieldError("file", "REQUIRED",
                    "Choose a file to upload.")));
        }
        if (file.getSize() > MAX_BYTES) {
            throw ApiException.rule("FILE_TOO_LARGE", "Files must be 10 MB or smaller.");
        }
    }

    public static String caption(String raw) {
        String caption = Normalizers.trimToNull(raw);
        if (caption != null && caption.length() > MAX_CAPTION) {
            throw ApiException.validation(List.of(new ApiException.FieldError("caption", "LENGTH",
                    "Use at most 200 characters.")));
        }
        return caption;
    }

    /** Writes the file; it is removed again if the surrounding database transaction does not commit. */
    public StoredFile store(MultipartFile file, Set<String> allowedTypes) {
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        String type = detectType(bytes);
        if (type == null || !allowedTypes.contains(type)) {
            throw ApiException.rule("UNSUPPORTED_FILE_TYPE", allowedTypes.contains("application/pdf")
                    ? "Upload a JPG, PNG or WebP image, or a PDF." : "Upload a JPG, PNG or WebP image.");
        }
        String key = UUID.randomUUID().toString().replace("-", "");
        Path target = resolve(key);
        try {
            Files.createDirectories(root);
            Files.write(target, bytes, StandardOpenOption.CREATE_NEW);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    deleteQuietly(target);
                }
            }
        });
        return new StoredFile(safeFileName(file.getOriginalFilename(), type), type, bytes.length, key);
    }

    /** Empty when the file is missing from storage. */
    public Optional<byte[]> read(String key) {
        try {
            return Optional.of(Files.readAllBytes(resolve(key)));
        } catch (IOException e) {
            return Optional.empty();
        }
    }

    public void deleteAfterCommit(String key) {
        Path path = resolve(key);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                deleteQuietly(path);
            }
        });
    }

    public static boolean isImage(String contentType) {
        return IMAGE_TYPES.contains(contentType);
    }

    public static ResponseEntity<byte[]> response(String fileName, String contentType, byte[] bytes) {
        // Images display inline; PDFs download so no viewer runs under the API's restrictive CSP.
        ContentDisposition disposition =
                (isImage(contentType) ? ContentDisposition.inline() : ContentDisposition.attachment())
                        .filename(fileName, StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate())
                .body(bytes);
    }

    private Path resolve(String key) {
        if (!key.matches("^[a-f0-9]{32}$")) {
            throw new IllegalStateException("Invalid storage key");
        }
        Path path = root.resolve(key).normalize();
        if (!path.startsWith(root)) {
            throw new IllegalStateException("Invalid storage path");
        }
        return path;
    }

    private static void deleteQuietly(Path path) {
        try {
            Files.deleteIfExists(path);
        } catch (IOException e) {
            log.warn("Could not delete attachment file {}", path.getFileName());
        }
    }

    /** Identifies supported files by their signature bytes. */
    static String detectType(byte[] b) {
        if (startsWith(b, 0, 0xFF, 0xD8, 0xFF)) {
            return "image/jpeg";
        }
        if (startsWith(b, 0, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) {
            return "image/png";
        }
        if (startsWith(b, 0, 'R', 'I', 'F', 'F') && startsWith(b, 8, 'W', 'E', 'B', 'P')) {
            return "image/webp";
        }
        if (startsWith(b, 0, '%', 'P', 'D', 'F', '-')) {
            return "application/pdf";
        }
        return null;
    }

    private static boolean startsWith(byte[] bytes, int offset, int... expected) {
        if (bytes.length < offset + expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if ((bytes[offset + i] & 0xFF) != expected[i]) {
                return false;
            }
        }
        return true;
    }

    /** Keeps a readable base name without path segments or control characters, with an extension matching type. */
    static String safeFileName(String original, String type) {
        String name = original == null ? "" : original;
        name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);
        name = name.replaceAll("[\\p{Cntrl}\"<>|:*?]", "").strip();
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name;
        if (base.isBlank()) {
            base = "attachment";
        }
        String extension = switch (type) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> ".pdf";
        };
        byte[] utf8 = base.getBytes(StandardCharsets.UTF_8);
        if (base.length() > 150 || utf8.length > 300) {
            base = base.substring(0, Math.min(base.length(), 150));
        }
        return base + extension;
    }
}
