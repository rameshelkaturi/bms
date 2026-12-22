package com.threadsandknots.audit;

import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/audit-events")
public class AuditController {

    private final AuditEventRepository repository;

    public AuditController(AuditEventRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('AUDIT_VIEW')")
    @Transactional(readOnly = true)
    public PageResponse<AuditEventResponse> search(
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String entityId,
            @RequestParam(required = false) Long actorId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        var pageable = Normalizers.page(page, size, "occurredAt,desc", Set.of("occurredAt"), "occurredAt,desc");
        return PageResponse.of(repository.search(Normalizers.trimToNull(entityType), Normalizers.trimToNull(entityId),
                actorId, from == null ? Instant.EPOCH : from, to == null ? Instant.parse("9999-01-01T00:00:00Z") : to,
                pageable), AuditEventResponse::from);
    }

    public record AuditEventResponse(long id, Instant occurredAt, Long actorId, String actorName, String action,
                                     String entityType, String entityId, Long customerId, String summary,
                                     Map<String, Object> before, Map<String, Object> after) {
        public static AuditEventResponse from(AuditEvent e) {
            return new AuditEventResponse(e.getId(), e.getOccurredAt(), e.getActorId(), e.getActorName(), e.getAction(),
                    e.getEntityType(), e.getEntityId(), e.getCustomerId(), e.getSummary(), e.getBefore(), e.getAfter());
        }
    }
}
