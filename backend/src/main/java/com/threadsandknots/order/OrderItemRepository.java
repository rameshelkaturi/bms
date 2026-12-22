package com.threadsandknots.order;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {

    List<OrderItem> findByOrderIdOrderByItemNoAsc(Long orderId);

    Optional<OrderItem> findByIdAndOrderId(Long id, Long orderId);
}
