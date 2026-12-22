package com.threadsandknots.measurement;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeasurementVersionRepository extends JpaRepository<MeasurementVersion, Long> {

    List<MeasurementVersion> findByProfileIdOrderByVersionNoDesc(Long profileId);

    @EntityGraph(attributePaths = "values")
    Optional<MeasurementVersion> findByProfileIdAndVersionNo(Long profileId, int versionNo);
}
