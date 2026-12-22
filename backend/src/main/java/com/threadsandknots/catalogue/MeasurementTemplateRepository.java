package com.threadsandknots.catalogue;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MeasurementTemplateRepository extends JpaRepository<MeasurementTemplate, Long> {

    @EntityGraph(attributePaths = "fields")
    Optional<MeasurementTemplate> findByGarmentTypeId(Long garmentTypeId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from MeasurementTemplate t where t.garmentTypeId = :garmentTypeId")
    Optional<MeasurementTemplate> lockByGarmentTypeId(@Param("garmentTypeId") Long garmentTypeId);
}
