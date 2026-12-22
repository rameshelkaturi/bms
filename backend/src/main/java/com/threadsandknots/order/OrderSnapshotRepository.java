package com.threadsandknots.order;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderSnapshotRepository extends JpaRepository<OrderSnapshot, Long> {

    List<OrderSnapshot> findByOrderItemIdOrderByCreatedAtDescIdDesc(Long orderItemId);
}
