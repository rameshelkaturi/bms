package com.threadsandknots.staff;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.PasswordPolicy;
import com.threadsandknots.security.Permissions;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StaffService {

    private static final Set<String> SORTS = Set.of("fullName", "email", "roleCode", "createdAt", "lastLoginAt");

    private final StaffUserRepository repository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder encoder;
    private final AuditService audit;

    public StaffService(StaffUserRepository repository, RoleRepository roleRepository, PasswordEncoder encoder,
                        AuditService audit) {
        this.repository = repository;
        this.roleRepository = roleRepository;
        this.encoder = encoder;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public PageResponse<StaffDtos.StaffResponse> search(String q, String role, Boolean active, int page, int size,
                                                        String sort) {
        String query = Normalizers.trimToNull(q);
        String like = query == null ? null : "%" + query.toLowerCase().replace("%", "\\%").replace("_", "\\_") + "%";
        return PageResponse.of(repository.search(like, Normalizers.trimToNull(role), active,
                Normalizers.page(page, size, sort, SORTS, "fullName")), StaffDtos.StaffResponse::from);
    }

    @Transactional(readOnly = true)
    public StaffDtos.StaffResponse get(long id) {
        return StaffDtos.StaffResponse.from(load(id));
    }

    @Transactional
    public StaffDtos.StaffResponse create(StaffDtos.CreateStaffRequest req) {
        String email = Normalizers.email(req.email());
        requireRole(req.role());
        if (repository.existsByEmail(email)) {
            throw ApiException.conflict("STAFF_EMAIL_EXISTS", "A staff account already uses this email.");
        }
        PasswordPolicy.validate("temporaryPassword", req.temporaryPassword(), email);
        StaffUser user = new StaffUser();
        user.setEmail(email);
        user.setFullName(req.fullName().strip());
        user.setPhone(phone(req.phone()));
        user.setRoleCode(req.role());
        user.setPasswordHash(encoder.encode(req.temporaryPassword()));
        user.setMustChangePassword(true);
        repository.save(user);
        audit.record("STAFF_CREATED", "STAFF", user.getId(), "Created staff account " + email, null, snapshot(user));
        return StaffDtos.StaffResponse.from(user);
    }

    @Transactional
    public StaffDtos.StaffResponse update(long id, StaffDtos.UpdateStaffRequest req) {
        CurrentStaff actor = CurrentUser.require();
        StaffUser user = load(id);
        if (user.getRowVersion() != req.rowVersion()) {
            throw ApiException.stale();
        }
        requireRole(req.role());
        String email = Normalizers.email(req.email());
        boolean roleChanged = !user.getRoleCode().equals(req.role());
        boolean deactivating = user.isActive() && !req.active();
        if (user.getId() == actor.id() && (roleChanged || deactivating)) {
            throw ApiException.rule("STAFF_SELF_LOCKOUT", "You cannot change your own role or deactivate yourself.");
        }
        if (Permissions.OWNER_ROLE.equals(user.getRoleCode()) && user.isActive() && (roleChanged || deactivating)) {
            List<StaffUser> owners = repository.lockActiveOwners();
            if (owners.size() <= 1) {
                throw ApiException.rule("LAST_OWNER", "At least one active owner is required.");
            }
        }
        if (!email.equals(user.getEmail()) && repository.existsByEmail(email)) {
            throw ApiException.conflict("STAFF_EMAIL_EXISTS", "A staff account already uses this email.");
        }
        Map<String, Object> before = snapshot(user);
        boolean revoke = roleChanged || deactivating || !email.equals(user.getEmail());
        user.setEmail(email);
        user.setFullName(req.fullName().strip());
        user.setPhone(phone(req.phone()));
        user.setRoleCode(req.role());
        user.setActive(req.active());
        if (revoke) {
            user.revokeSessions();
        }
        Map<String, Object> after = snapshot(user);
        if (!Objects.equals(before, after)) {
            audit.record(roleChanged ? "STAFF_ROLE_CHANGED" : deactivating ? "STAFF_DEACTIVATED" : "STAFF_UPDATED",
                    "STAFF", user.getId(), "Updated staff account " + email, before, after);
        }
        repository.flush();
        return StaffDtos.StaffResponse.from(user);
    }

    @Transactional
    public void resetPassword(long id, StaffDtos.ResetPasswordRequest req) {
        CurrentStaff actor = CurrentUser.require();
        StaffUser user = load(id);
        if (user.getId() == actor.id()) {
            throw ApiException.rule("STAFF_RESET_SELF", "Use change password for your own account.");
        }
        PasswordPolicy.validate("temporaryPassword", req.temporaryPassword(), user.getEmail());
        user.setPasswordHash(encoder.encode(req.temporaryPassword()));
        user.setMustChangePassword(true);
        user.revokeSessions();
        audit.record("STAFF_PASSWORD_RESET", "STAFF", user.getId(), "Reset password for " + user.getEmail(), null,
                Map.of("resetAt", Instant.now().toString()));
    }

    private StaffUser load(long id) {
        return repository.findById(id)
                .orElseThrow(() -> ApiException.notFound("STAFF_NOT_FOUND", "Staff member not found."));
    }

    private void requireRole(String role) {
        if (!roleRepository.existsById(role)) {
            throw ApiException.validation(List.of(new ApiException.FieldError("role", "INVALID", "Unknown role.")));
        }
    }

    private static String phone(String raw) {
        String normalized = Normalizers.mobile(raw);
        if (normalized != null && !Normalizers.isValidMobile(normalized)) {
            throw ApiException.validation(List.of(new ApiException.FieldError("phone", "FORMAT", "Invalid mobile.")));
        }
        return normalized;
    }

    private static Map<String, Object> snapshot(StaffUser u) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("email", u.getEmail());
        map.put("fullName", u.getFullName());
        map.put("phone", u.getPhone());
        map.put("role", u.getRoleCode());
        map.put("active", u.isActive());
        return map;
    }
}
