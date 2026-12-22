package com.threadsandknots.staff;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Role/permission matrix (UX-16). The Owner role is locked to all permissions; owner-only permissions cannot be
 * granted to other roles. Changes take effect on each affected user's next request.
 */
@RestController
@RequestMapping("/api/v1/roles")
public class RoleController {

    private final RoleRepository roles;
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public RoleController(RoleRepository roles, JdbcTemplate jdbc, AuditService audit) {
        this.roles = roles;
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @GetMapping
    @PreAuthorize("hasAnyAuthority('STAFF_VIEW', 'ROLE_MANAGE')")
    @Transactional(readOnly = true)
    public RoleMatrix matrix() {
        List<PermissionDef> permissions = jdbc.query(
                "SELECT code, module, owner_only FROM permissions ORDER BY display_order",
                (rs, n) -> new PermissionDef(rs.getString("code"), rs.getString("module"), rs.getBoolean("owner_only")));
        List<RoleResponse> roleList = roles.findAllByOrderByDisplayOrder().stream()
                .map(r -> new RoleResponse(r.getCode(), r.getName(), r.isSystemLocked(),
                        new TreeSet<>(r.getPermissions())))
                .toList();
        return new RoleMatrix(roleList, permissions);
    }

    @PutMapping("/{code}/permissions")
    @PreAuthorize("hasAuthority('ROLE_MANAGE')")
    @Transactional
    public RoleResponse updatePermissions(@PathVariable String code, @Valid @RequestBody UpdatePermissionsRequest body) {
        Role role = roles.findById(code)
                .orElseThrow(() -> ApiException.notFound("ROLE_NOT_FOUND", "Role not found."));
        if (role.isSystemLocked()) {
            throw ApiException.rule("ROLE_LOCKED", "This role's permissions cannot be changed.");
        }
        Map<String, Boolean> known = new java.util.HashMap<>();
        jdbc.query("SELECT code, owner_only FROM permissions",
                rs -> {
                    known.put(rs.getString("code"), rs.getBoolean("owner_only"));
                });
        for (String p : body.permissions()) {
            Boolean ownerOnly = known.get(p);
            if (ownerOnly == null) {
                throw ApiException.badRequest("UNKNOWN_PERMISSION", "Unknown permission " + p);
            }
            if (ownerOnly) {
                throw ApiException.rule("PERMISSION_OWNER_ONLY", "Permission " + p + " is reserved for the owner.");
            }
        }
        Set<String> before = new TreeSet<>(role.getPermissions());
        role.getPermissions().clear();
        role.getPermissions().addAll(new HashSet<>(body.permissions()));
        Set<String> after = new TreeSet<>(role.getPermissions());
        if (!before.equals(after)) {
            audit.record("ROLE_PERMISSIONS_CHANGED", "ROLE", code, "Changed permissions for role " + code,
                    Map.of("permissions", before), Map.of("permissions", after));
        }
        return new RoleResponse(role.getCode(), role.getName(), role.isSystemLocked(), after);
    }

    public record PermissionDef(String code, String module, boolean ownerOnly) {
    }

    public record RoleResponse(String code, String name, boolean systemLocked, Set<String> permissions) {
    }

    public record RoleMatrix(List<RoleResponse> roles, List<PermissionDef> permissions) {
    }

    public record UpdatePermissionsRequest(@NotNull Set<String> permissions) {
    }
}
