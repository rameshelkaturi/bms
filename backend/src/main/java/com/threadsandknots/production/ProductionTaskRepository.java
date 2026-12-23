package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductionTaskRepository extends JpaRepository<ProductionTask, Long> {

    List<ProductionTask> findByOrderItemIdOrderByCreatedAtAscIdAsc(Long orderItemId);

    List<ProductionTask> findByOrderItemIdAndStatusIn(Long orderItemId, Collection<TaskStatus> statuses);

    boolean existsByOrderItemIdAndTypeAndStatusIn(Long orderItemId, TaskType type, Collection<TaskStatus> statuses);
}