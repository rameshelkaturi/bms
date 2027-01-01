package com.threadsandknots.customer;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.FileStorage;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Files attached to a customer (FR-028) and, when a {@code profileId} is given, reference images of one of the
 * customer's measurement profiles (FR-004). Callers check permissions and that the profile belongs to the customer.
 */
@Service
public class CustomerAttachmentService {

    static final int MAX_PER_CUSTOMER = 20;
    static final int MAX_PER_PROFILE = 10;

    private final CustomerRepository customers;
    private final CustomerAttachmentRepository attachments;
    private final AuditService audit;
    private final FileStorage storage;

    public CustomerAttachmentService(CustomerRepository customers, CustomerAttachmentRepository attachments,
                                     AuditService audit, FileStorage storage) {
        this.customers = customers;
        this.attachments = attachments;
        this.audit = audit;
        this.storage = storage;
    }

    @Transactional(readOnly = true)
    public List<CustomerDtos.AttachmentResponse> list(long customerId, Long profileId) {
        if (!customers.existsById(customerId)) {
            throw customerNotFound();
        }
        return attachments.findByCustomerIdAndProfileIdOrderByIdDesc(customerId, profileId).stream()
                .map(CustomerDtos.AttachmentResponse::from).toList();
    }

    @Transactional
    public CustomerDtos.AttachmentResponse upload(long customerId, Long profileId, MultipartFile file,
                                                  String caption) {
        CurrentStaff actor = CurrentUser.require();
        lockActive(customerId);
        FileStorage.requireFile(file);
        String safeCaption = FileStorage.caption(caption);
        int max = profileId == null ? MAX_PER_CUSTOMER : MAX_PER_PROFILE;
        if (attachments.countByCustomerIdAndProfileId(customerId, profileId) >= max) {
            throw ApiException.rule("TOO_MANY_FILES", "At most " + max + " files can be attached here.");
        }
        Set<String> allowed = profileId == null ? FileStorage.ALL_TYPES : FileStorage.IMAGE_TYPES;
        FileStorage.StoredFile stored = storage.store(file, allowed);
        CustomerAttachment saved = attachments.saveAndFlush(new CustomerAttachment(customerId, profileId,
                stored.fileName(), stored.contentType(), stored.sizeBytes(), stored.storageKey(), safeCaption,
                actor.id(), actor.fullName()));
        audit(customerId, profileId, "ADDED", "Attached '" + saved.getFileName() + "'",
                null, Map.of("fileName", saved.getFileName(), "contentType", saved.getContentType()));
        return CustomerDtos.AttachmentResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> content(long customerId, Long profileId, long attachmentId) {
        CustomerAttachment a = load(customerId, profileId, attachmentId);
        byte[] bytes = storage.read(a.getStorageKey()).orElseThrow(CustomerAttachmentService::notFound);
        return FileStorage.response(a.getFileName(), a.getContentType(), bytes);
    }

    @Transactional
    public void delete(long customerId, Long profileId, long attachmentId) {
        lockActive(customerId);
        CustomerAttachment a = load(customerId, profileId, attachmentId);
        attachments.delete(a);
        storage.deleteAfterCommit(a.getStorageKey());
        audit(customerId, profileId, "REMOVED", "Removed '" + a.getFileName() + "'",
                Map.of("fileName", a.getFileName()), null);
    }

    private void audit(long customerId, Long profileId, String change, String summary, Map<String, Object> before,
                       Map<String, Object> after) {
        if (profileId == null) {
            audit.recordForCustomer(customerId, "CUSTOMER_ATTACHMENT_" + change, "CUSTOMER", customerId, summary,
                    before, after);
        } else {
            audit.recordForCustomer(customerId, "MEASUREMENT_IMAGE_" + change, "MEASUREMENT_PROFILE", profileId,
                    summary + " (measurement reference)", before, after);
        }
    }

    private void lockActive(long customerId) {
        Customer customer = customers.lockById(customerId).orElseThrow(CustomerAttachmentService::customerNotFound);
        if (!customer.isActive()) {
            throw ApiException.rule("CUSTOMER_INACTIVE", "Reactivate the customer before making changes.");
        }
    }

    private CustomerAttachment load(long customerId, Long profileId, long attachmentId) {
        return attachments.findByIdAndCustomerIdAndProfileId(attachmentId, customerId, profileId)
                .orElseThrow(CustomerAttachmentService::notFound);
    }

    private static ApiException customerNotFound() {
        return ApiException.notFound("CUSTOMER_NOT_FOUND", "Customer not found.");
    }

    private static ApiException notFound() {
        return ApiException.notFound("ATTACHMENT_NOT_FOUND", "Attachment not found.");
    }
}
