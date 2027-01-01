package com.threadsandknots.customer;

import com.threadsandknots.audit.AuditController.AuditEventResponse;
import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/customers")
public class CustomerController {

    private final CustomerService service;
    private final CustomerAttachmentService files;
    private final AuditService audit;

    public CustomerController(CustomerService service, CustomerAttachmentService files, AuditService audit) {
        this.service = service;
        this.files = files;
        this.audit = audit;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('CUSTOMER_VIEW')")
    public PageResponse<CustomerDtos.CustomerSummary> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) CustomerService.StatusFilter status,
            @RequestParam(required = false) Customer.Source source,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort) {
        return service.search(q, status, source, page, size, sort);
    }

    @GetMapping("/mobile-matches")
    @PreAuthorize("hasAuthority('CUSTOMER_VIEW')")
    public List<CustomerDtos.CustomerSummary> mobileMatches(@RequestParam String mobile) {
        return service.mobileMatches(mobile);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public CustomerDtos.CustomerResponse create(@Valid @RequestBody CustomerDtos.CustomerRequest body) {
        return service.create(body);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('CUSTOMER_VIEW')")
    public CustomerDtos.CustomerResponse get(@PathVariable long id) {
        return service.get(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public CustomerDtos.CustomerResponse update(@PathVariable long id,
                                                @Valid @RequestBody CustomerDtos.CustomerRequest body) {
        return service.update(id, body);
    }

    @PostMapping("/{id}/deactivate")
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public CustomerDtos.CustomerResponse deactivate(@PathVariable long id,
                                                    @Valid @RequestBody CustomerDtos.StatusRequest body) {
        return service.deactivate(id, body);
    }

    @PostMapping("/{id}/reactivate")
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public CustomerDtos.CustomerResponse reactivate(@PathVariable long id,
                                                    @Valid @RequestBody CustomerDtos.StatusRequest body) {
        return service.reactivate(id, body);
    }

    @PostMapping("/{id}/addresses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public CustomerDtos.AddressResponse addAddress(@PathVariable long id,
                                                   @Valid @RequestBody CustomerDtos.AddressRequest body) {
        return service.addAddress(id, body);
    }

    @PutMapping("/{id}/addresses/{addressId}")
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public CustomerDtos.AddressResponse updateAddress(@PathVariable long id, @PathVariable long addressId,
                                                      @Valid @RequestBody CustomerDtos.AddressRequest body) {
        return service.updateAddress(id, addressId, body);
    }

    @DeleteMapping("/{id}/addresses/{addressId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public void deleteAddress(@PathVariable long id, @PathVariable long addressId) {
        service.deleteAddress(id, addressId);
    }

    @GetMapping("/{id}/attachments")
    @PreAuthorize("hasAuthority('CUSTOMER_VIEW')")
    public List<CustomerDtos.AttachmentResponse> attachments(@PathVariable long id) {
        return files.list(id, null);
    }

    @PostMapping(value = "/{id}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public CustomerDtos.AttachmentResponse upload(@PathVariable long id, @RequestPart("file") MultipartFile file,
                                                  @RequestParam(required = false) String caption) {
        return files.upload(id, null, file, caption);
    }

    @GetMapping("/{id}/attachments/{attachmentId}/content")
    @PreAuthorize("hasAuthority('CUSTOMER_VIEW')")
    public ResponseEntity<byte[]> attachment(@PathVariable long id, @PathVariable long attachmentId) {
        return files.content(id, null, attachmentId);
    }

    @DeleteMapping("/{id}/attachments/{attachmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('CUSTOMER_MANAGE')")
    public void deleteAttachment(@PathVariable long id, @PathVariable long attachmentId) {
        files.delete(id, null, attachmentId);
    }

    /** Customer activity timeline: customer, address and measurement events. */
    @GetMapping("/{id}/activity")
    @PreAuthorize("hasAuthority('CUSTOMER_VIEW')")
    public PageResponse<AuditEventResponse> activity(@PathVariable long id,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "20") int size) {
        service.get(id);
        var pageable = Normalizers.page(page, size, "occurredAt,desc", Set.of("occurredAt"), "occurredAt,desc");
        return PageResponse.of(audit.customerActivity(id, pageable), e -> {
            AuditEventResponse full = AuditEventResponse.from(e);
            // Field-level before/after values are restricted to the audit log (AUDIT_VIEW).
            return new AuditEventResponse(full.id(), full.occurredAt(), full.actorId(), full.actorName(),
                    full.action(), full.entityType(), full.entityId(), full.customerId(), full.summary(), null, null);
        });
    }
}
