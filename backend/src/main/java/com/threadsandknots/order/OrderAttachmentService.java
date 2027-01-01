package com.threadsandknots.order;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.FileStorage;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/** Design reference files of orders and garments (FR-028). */
@Service
public class OrderAttachmentService {

    public static final int MAX_PER_ORDER = 40;
    private static final Logger log = LoggerFactory.getLogger(OrderAttachmentService.class);

    private final OrderRepository orders;
    private final OrderItemRepository items;
    private final OrderAttachmentRepository attachments;
    private final AuditService audit;
    private final FileStorage storage;

    public OrderAttachmentService(OrderRepository orders, OrderItemRepository items,
                                  OrderAttachmentRepository attachments, AuditService audit, FileStorage storage) {
        this.orders = orders;
        this.items = items;
        this.attachments = attachments;
        this.audit = audit;
        this.storage = storage;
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
        FileStorage.requireFile(file);
        String safeCaption = FileStorage.caption(caption);
        if (attachments.countByOrderId(orderId) >= MAX_PER_ORDER) {
            throw ApiException.rule("TOO_MANY_ATTACHMENTS",
                    "An order can have at most " + MAX_PER_ORDER + " attachments.");
        }
        FileStorage.StoredFile stored = storage.store(file, FileStorage.ALL_TYPES);
        OrderAttachment saved = attachments.saveAndFlush(new OrderAttachment(orderId,
                item == null ? null : item.getId(), stored.fileName(), stored.contentType(),
                stored.sizeBytes(), stored.storageKey(), safeCaption, actor.id(), actor.fullName()));
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("fileName", saved.getFileName());
        after.put("contentType", stored.contentType());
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
        return new Content(a, storage.read(a.getStorageKey()).orElseThrow(() -> {
            log.warn("Attachment {} is missing from storage", a.getId());
            return notFound();
        }));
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
        storage.deleteAfterCommit(a.getStorageKey());
    }

    private static ApiException notFound() {
        return ApiException.notFound("ATTACHMENT_NOT_FOUND", "Attachment not found.");
    }
}
