package com.threadsandknots.staff;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StaffUserRepository extends JpaRepository<StaffUser, Long> {

    Optional<StaffUser> findByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from StaffUser s where s.id = :id")
    Optional<StaffUser> lockById(@org.springframework.data.repository.query.Param("id") long id);

    boolean existsByEmail(String email);

    long countByActiveTrue();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from StaffUser s where s.roleCode = 'OWNER' and s.active = true")
    List<StaffUser> lockActiveOwners();

    @Query("""
            select s from StaffUser s
            where (:q is null or lower(s.fullName) like :q or s.email like :q)
              and (:role is null or s.roleCode = :role)
              and (:active is null or s.active = :active)""")
    Page<StaffUser> search(@Param("q") String q, @Param("role") String role, @Param("active") Boolean active,
                           Pageable pageable);
}
