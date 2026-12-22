package com.threadsandknots.security;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Loads the authoritative access state (active flag, session version, role permissions) for a staff member.
 */
@Component
public class StaffAccessLoader {

    private final JdbcTemplate jdbc;

    public StaffAccessLoader(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<CurrentStaff> load(StaffPrincipal principal) {
        List<Row> rows = jdbc.query("""
                        SELECT id, email, full_name, role_code, active, session_version, must_change_password
                        FROM staff_users WHERE id = ?""",
                (rs, n) -> new Row(rs.getLong("id"), rs.getString("email"), rs.getString("full_name"),
                        rs.getString("role_code"), rs.getBoolean("active"), rs.getInt("session_version"),
                        rs.getBoolean("must_change_password")),
                principal.id());
        if (rows.isEmpty()) {
            return Optional.empty();
        }
        Row row = rows.getFirst();
        if (!row.active() || row.sessionVersion() != principal.sessionVersion()) {
            return Optional.empty();
        }
        Set<String> permissions = new HashSet<>(jdbc.queryForList(
                "SELECT permission_code FROM role_permissions WHERE role_code = ?", String.class, row.roleCode()));
        return Optional.of(new CurrentStaff(row.id(), row.email(), row.fullName(), row.roleCode(),
                row.mustChangePassword(), Set.copyOf(permissions)));
    }

    private record Row(long id, String email, String fullName, String roleCode, boolean active, int sessionVersion,
                       boolean mustChangePassword) {
    }
}
