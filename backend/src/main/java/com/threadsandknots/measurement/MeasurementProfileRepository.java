package com.threadsandknots.measurement;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MeasurementProfileRepository extends JpaRepository<MeasurementProfile, Long> {

    List<MeasurementProfile> findByCustomerIdOrderByActiveDescUpdatedAtDesc(Long customerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from MeasurementProfile p where p.id = :id")
    Optional<MeasurementProfile> lockById(@Param("id") Long id);

    @Query("select count(p) > 0 from MeasurementProfile p where p.customerId = :customerId "
            + "and p.garmentTypeId = :garmentTypeId and lower(p.label) = lower(:label) and p.id <> :excludeId")
    boolean labelTaken(@Param("customerId") Long customerId, @Param("garmentTypeId") Long garmentTypeId,
                       @Param("label") String label, @Param("excludeId") Long excludeId);
}
