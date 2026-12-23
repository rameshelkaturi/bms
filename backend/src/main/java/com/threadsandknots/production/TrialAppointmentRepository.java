package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.TrialStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TrialAppointmentRepository extends JpaRepository<TrialAppointment, Long> {

    List<TrialAppointment> findByOrderItemIdOrderByTrialNoAsc(Long orderItemId);

    Optional<TrialAppointment> findByIdAndOrderItemId(Long id, Long orderItemId);

    List<TrialAppointment> findByOrderItemIdAndStatus(Long orderItemId, TrialStatus status);

    @Query("select coalesce(max(t.trialNo), 0) from TrialAppointment t where t.orderItemId = :itemId")
    int maxTrialNo(@Param("itemId") Long itemId);
}