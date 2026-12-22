package com.threadsandknots.audit;

import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records sensitive business events (NFR-04) inside the caller's transaction, so audit and change commit together.
 */
@Service
public class AuditService {

    private final AuditEventRepository repository;

    public AuditService(AuditEventRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(String action, String entityType, Object entityId, String summary,
                       Map<String, Object> before, Map<String, Object> after) {
        recordForCustomer(null, action, entityType, entityId, summary, before, after);
    }

    /** Records an event that also appears on the customer's activity timeline. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordForCustomer(Long customerId, String action, String entityType, Object entityId, String summary,
                                  Map<String, Object> before, Map<String, Object> after) {
        CurrentStaff actor = CurrentUser.find().orElse(null);
        repository.save(new AuditEvent(actor == null ? null : actor.id(), actor == null ? "system" : actor.fullName(),
                action, entityType, String.valueOf(entityId), customerId, summary, before, after));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordAs(Long actorId, String actorName, String action, String entityType, Object entityId,
                         String summary) {
        repository.save(new AuditEvent(actorId, actorName, action, entityType, String.valueOf(entityId), null, summary,
                null, null));
    }

    @Transactional(readOnly = true)
    public Page<AuditEvent> customerActivity(long customerId, Pageable pageable) {
        return repository.findByCustomerId(customerId, pageable);
    }
}
