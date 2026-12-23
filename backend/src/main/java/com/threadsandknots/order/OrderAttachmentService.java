package com.threadsandknots.order;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * Design reference files (FR-028). The file type is detected from the content, never from the name or the
 * browser-supplied content type, and files are stored under random keys outside any web root.
 */
@Service
public class OrderAttachmentService {

    public static final long MAX_BYTES = 10L * 1024 * 1024;
    public static final int MAX_PER_ORDER = 40;
    private static final Logger log = LoggerFactory.getLogger(OrderAttachmentService.class);

    private final OrderRepository orders;
    private final OrderItemRepository items;
    private final OrderAttachmentRepository attachments;
    private final AuditService audit;
    private final Path root;

    public OrderAttachmentService(OrderRepository orders, OrderItemRepository items,
                                  OrderAttachmentRepository attachments, AuditService audit,
                                  @Value("${tnk.storage.attachments-dir:./data/attachments}") String root) {
        this.orders = orders;
        this.items = items;
        this.attachments = attachments;
        this.audit = audit;
        this.root = Path.of(root).toAbsolutePath().normalize();
    }

    public record Content(OrderAttachment attachment, byte[] bytes) {
    }

    @Transactional
    public OrderDtos.AttachmentResponse upload(long orderId, Long itemId, MultipartFile file, String caption) {
        CurrentStaff actor = CurrentUser.require();
        Order order = orders.lockById(orderId).orElseThrow(OrderService::orderNotFound);
        OrderService.requireOpen(order);
        OrderItem item = itemId == null ? null : items.findByIdAndOrderId(itemId, orderId)
                .orElseThrow(() -> ApiException.notFound("ITEM_NOT_FOUND", "Garment not found in this order."));
        if (file == null || file.isEmpty()) {
            throw ApiException.validation(List.of(new ApiException.FieldError("file", "REQUIRED",
                    "Choose a file to upload.")));
        }
        if (file.getSize() > MAX_BYTES) {
            throw ApiException.rule("FILE_TOO_LARGE", "Files must be 10 MB or smaller.");
        }
        String safeCaption = Normalizers.trimToNull(caption);
        if (safeCaption != null && safeCaption.length() > 200) {
            throw ApiException.validation(List.of(new ApiException.FieldError("caption", "LENGTH",
                    "Use at most 200 characters.")));
        }
        if (attachments.countByOrderId(orderId) >= MAX_PER_ORDER) {
            throw ApiException.rule("TOO_MANY_ATTACHMENTS",
                    "An order can have at most " + MAX_PER_ORDER + " attachments.");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        String type = detectType(bytes);
        if (type == null) {
            throw ApiException.rule("UNSUPPORTED_FILE_TYPE", "Upload a JPG, PNG or WebP image, or a PDF.");
        }
        String key = UUID.randomUUID().toString().replace("-", "");
        Path target = resolve(key);
        try {
            Files.createDirectories(root);
            Files.write(target, bytes, StandardOpenOption.CREATE_NEW);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        // Remove the file again if the database transaction does not commit.
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    deleteQuietly(target);
                }
            }
        });
        OrderAttachment saved = attachments.saveAndFlush(new OrderAttachment(orderId,
                item == null ? null : item.getId(), safeFileName(file.getOriginalFilename(), type), type,
                bytes.length, key, safeCaption, actor.id(), actor.fullName()));
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("fileName", saved.getFileName());
        after.put("contentType", type);
        after.put("garment", item == null ? null : item.getGarmentCode());
        audit.recordForCustomer(order.getCustomerId(), "ORDER_ATTACHMENT_ADDED", "ORDER", orderId,
                "Attached '" + saved.getFileName() + "'" + (item == null ? "" : " to " + item.getGarmentCode()),
                null, after);
        return OrderDtos.AttachmentResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public Content content(long orderId, long attachmentId) {
        OrderAttachment a = attachments.findByIdAndOrderId(attachmentId, orderId)
                .orElseThrow(OrderAttachmentService::notFound);
        try {
            return new Content(a, Files.readAllBytes(resolve(a.getStorageKey())));
        } catch (IOException e) {
            log.warn("Attachment {} is missing from storage", a.getId());
            throw notFound();
        }
    }

    @Transactional
    public void delete(long orderId, long attachmentId) {
        Order order = orders.lockById(orderId).orElseThrow(OrderService::orderNotFound);
        OrderService.requireOpen(order);
        OrderAttachment a = attachments.findByIdAndOrderId(attachmentId, orderId)
                .orElseThrow(OrderAttachmentService::notFound);
        remove(a);
        audit.recordForCustomer(order.getCustomerId(), "ORDER_ATTACHMENT_REMOVED", "ORDER", orderId,
                "Removed attachment '" + a.getFileName() + "'", Map.of("fileName", a.getFileName()), null);
    }

    /** Used when a draft garment is removed. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void deleteAllForItem(Order order, long itemId) {
        attachments.findByOrderItemId(itemId).forEach(this::remove);
    }

    private void remove(OrderAttachment a) {
        attachments.delete(a);
        attachments.flush();
        Path path = resolve(a.getStorageKey());
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                deleteQuietly(path);
            }
        });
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

    public static boolean isImage(String contentType) {
        return Arrays.asList("image/jpeg", "image/png", "image/webp").contains(contentType);
    }

    private static ApiException notFound() {
        return ApiException.notFound("ATTACHMENT_NOT_FOUND", "Attachment not found.");
    }
}
