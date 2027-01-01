package com.threadsandknots.customer;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/** A null {@code profileId} selects the customer's own files, never measurement reference images. */
public interface CustomerAttachmentRepository extends JpaRepository<CustomerAttachment, Long> {

    List<CustomerAttachment> findByCustomerIdAndProfileIdOrderByIdDesc(Long customerId, Long profileId);

    long countByCustomerIdAndProfileId(Long customerId, Long profileId);

    Optional<CustomerAttachment> findByIdAndCustomerIdAndProfileId(Long id, Long customerId, Long profileId);
}
