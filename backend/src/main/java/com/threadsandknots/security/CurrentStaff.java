package com.threadsandknots.security;

import java.util.Set;

/**
 * Fresh, per-request view of the signed-in staff member, loaded by {@link SessionRefreshFilter}.
 */
public record CurrentStaff(long id, String email, String fullName, String roleCode, boolean mustChangePassword,
                           Set<String> permissions) {

    public boolean has(String permission) {
        return permissions.contains(permission);
    }

    public boolean isOwner() {
        return Permissions.OWNER_ROLE.equals(roleCode);
    }
}
