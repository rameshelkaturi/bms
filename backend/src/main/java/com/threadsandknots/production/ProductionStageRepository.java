package com.threadsandknots.production;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductionStageRepository extends JpaRepository<ProductionStage, ItemStatus> {

    List<ProductionStage> findAllByOrderByDisplayOrderAsc();
}