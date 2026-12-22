package com.threadsandknots.catalogue;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GarmentTypeRepository extends JpaRepository<GarmentType, Long> {

    List<GarmentType> findAllByOrderByDisplayOrderAscNameAsc();

    List<GarmentType> findByActiveTrueOrderByDisplayOrderAscNameAsc();

    boolean existsByCode(String code);

    default Optional<GarmentType> findActive(long id) {
        return findById(id).filter(GarmentType::isActive);
    }
}
