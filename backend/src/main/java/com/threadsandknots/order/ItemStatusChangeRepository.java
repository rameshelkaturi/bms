package com.threadsandknots.order;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ItemStatusChangeRepository extends JpaRepository<ItemStatusChange, Long> {

    List<ItemStatusChange> findByOrderItemIdOrderByChangedAtAscIdAsc(Long orderItemId);
}
