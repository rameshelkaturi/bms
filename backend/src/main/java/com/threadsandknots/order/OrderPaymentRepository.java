package com.threadsandknots.order;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderPaymentRepository extends JpaRepository<OrderPayment, Long> {

    List<OrderPayment> findByOrderIdOrderByReceivedAtAscIdAsc(Long orderId);

    @Query("select coalesce(sum(p.amount), 0) from OrderPayment p where p.orderId = :orderId")
    BigDecimal totalPaid(@Param("orderId") Long orderId);
}
