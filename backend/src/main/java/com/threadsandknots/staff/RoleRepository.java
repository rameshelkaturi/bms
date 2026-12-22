package com.threadsandknots.staff;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleRepository extends JpaRepository<Role, String> {

    List<Role> findAllByOrderByDisplayOrder();
}
