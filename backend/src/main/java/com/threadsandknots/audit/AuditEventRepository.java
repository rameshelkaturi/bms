package com.threadsandknots.audit;

import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditEventRepository extends JpaRepository<AuditEvent, Long> {

    Page<AuditEvent> findByCustomerId(Long customerId, Pageable pageable);

    Page<AuditEvent> findByEntityTypeAndEntityId(String entityType, String entityId, Pageable pageable);

    @Query("""
            select e from AuditEvent e
            where (:entityType is null or e.entityType = :entityType)
              and (:entityId is null or e.entityId = :entityId)
              and (:actorId is null or e.actorId = :actorId)
              and e.occurredAt >= :from
              and e.occurredAt < :to""")
    Page<AuditEvent> search(@Param("entityType") String entityType, @Param("entityId") String entityId,
                            @Param("actorId") Long actorId, @Param("from") Instant from, @Param("to") Instant to,
                            Pageable pageable);
}
