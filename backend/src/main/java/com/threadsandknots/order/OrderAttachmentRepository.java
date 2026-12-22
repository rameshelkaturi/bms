package com.threadsandknots.order;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderAttachmentRepository extends JpaRepository<OrderAttachment, Long> {

    List<OrderAttachment> findByOrderIdOrderByUploadedAtAscIdAsc(Long orderId);

    List<OrderAttachment> findByOrderItemId(Long orderItemId);

    Optional<OrderAttachment> findByIdAndOrderId(Long id, Long orderId);

    long countByOrderId(Long orderId);
}
