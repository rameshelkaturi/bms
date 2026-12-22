package com.threadsandknots.customer;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerRepository extends JpaRepository<Customer, Long>, JpaSpecificationExecutor<Customer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Customer c where c.id = :id")
    Optional<Customer> lockById(@Param("id") Long id);

    @Query("select c from Customer c where c.mobile = :mobile or c.alternateMobile = :mobile order by c.fullName")
    List<Customer> findByAnyMobile(@Param("mobile") String mobile);

    long countByActiveTrue();

    long countByCreatedAtGreaterThanEqual(java.time.Instant since);

    List<Customer> findTop5ByOrderByCreatedAtDesc();
}
