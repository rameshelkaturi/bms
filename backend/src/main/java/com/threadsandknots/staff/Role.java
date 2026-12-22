package com.threadsandknots.staff;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "roles")
public class Role {

    @Id
    private String code;

    @Column(name = "name", nullable = false)
    private String name;

    @Column(name = "system_locked", nullable = false)
    private boolean systemLocked;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "role_permissions", joinColumns = @JoinColumn(name = "role_code"))
    @Column(name = "permission_code")
    private Set<String> permissions = new HashSet<>();

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public boolean isSystemLocked() {
        return systemLocked;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }

    public Set<String> getPermissions() {
        return permissions;
    }
}
