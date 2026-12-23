package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.AlterationStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AlterationRecordRepository extends JpaRepository<AlterationRecord, Long> {

    List<AlterationRecord> findByOrderItemIdOrderByAlterationNoAsc(Long orderItemId);

    Optional<AlterationRecord> findByOrderItemIdAndStatus(Long orderItemId, AlterationStatus status);

    @Query("select coalesce(max(a.alterationNo), 0) from AlterationRecord a where a.orderItemId = :itemId")
    int maxAlterationNo(@Param("itemId") Long itemId);
}