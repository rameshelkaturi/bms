package com.threadsandknots.customer;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerAddressRepository extends JpaRepository<CustomerAddress, Long> {

    List<CustomerAddress> findByCustomerIdOrderByDefaultAddressDescIdAsc(Long customerId);

    Optional<CustomerAddress> findByIdAndCustomerId(Long id, Long customerId);

    /**
     * Clears the default flag on other addresses so the partial unique index allows a new default. Versions and
     * timestamps advance so editors holding the old default state get STALE_RECORD instead of silently restoring it.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update CustomerAddress a set a.defaultAddress = false, a.rowVersion = a.rowVersion + 1,
                a.updatedAt = CURRENT_TIMESTAMP
            where a.customerId = :customerId and a.id <> :keepId and a.defaultAddress = true""")
    int clearOtherDefaults(@Param("customerId") Long customerId, @Param("keepId") Long keepId);
}
