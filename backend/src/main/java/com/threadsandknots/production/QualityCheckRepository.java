package com.threadsandknots.production;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface QualityCheckRepository extends JpaRepository<QualityCheck, Long> {

    List<QualityCheck> findByOrderItemIdOrderByCheckNoAsc(Long orderItemId);

    Optional<QualityCheck> findFirstByOrderItemIdOrderByCheckNoDesc(Long orderItemId);

    @Query("select coalesce(max(q.checkNo), 0) from QualityCheck q where q.orderItemId = :itemId")
    int maxCheckNo(@Param("itemId") Long itemId);
}