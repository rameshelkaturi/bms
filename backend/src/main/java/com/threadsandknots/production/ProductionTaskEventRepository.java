package com.threadsandknots.production;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductionTaskEventRepository extends JpaRepository<ProductionTaskEvent, Long> {

    @Query("select e from ProductionTaskEvent e where e.taskId in :taskIds order by e.occurredAt asc, e.id asc")
    List<ProductionTaskEvent> findForTasks(@Param("taskIds") Collection<Long> taskIds);
}