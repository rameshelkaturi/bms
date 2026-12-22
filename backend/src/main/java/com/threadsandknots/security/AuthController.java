package com.threadsandknots.security;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.staff.StaffUser;
import com.threadsandknots.staff.StaffUserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final StaffUserRepository staffRepository;
    private final PasswordEncoder passwordEncoder;
    private final SecurityContextRepository contextRepository;
    private final CsrfTokenRepository csrfTokenRepository;
    private final LoginAttemptService attempts;
    private final StaffAccessLoader accessLoader;
    private final AuditService audit;
    private final TransactionTemplate tx;
    private final String dummyHash;

    public AuthController(StaffUserRepository staffRepository, PasswordEncoder passwordEncoder,
                          SecurityContextRepository contextRepository, CsrfTokenRepository csrfTokenRepository,
                          LoginAttemptService attempts, StaffAccessLoader accessLoader, AuditService audit,
                          TransactionTemplate tx) {
        this.staffRepository = staffRepository;
        this.passwordEncoder = passwordEncoder;
        this.contextRepository = contextRepository;
        this.csrfTokenRepository = csrfTokenRepository;
        this.attempts = attempts;
        this.accessLoader = accessLoader;
        this.audit = audit;
        this.tx = tx;
        this.dummyHash = passwordEncoder.encode("timing-equaliser-not-a-real-password-1");
    }

    /** Issues the CSRF cookie; the SPA calls this before its first state-changing request. */
    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName());
    }

    @PostMapping("/login")
    public MeResponse login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
                            HttpServletResponse response) {
        String email = Normalizers.email(body.email());
        String clientIp = request.getRemoteAddr();
        if (attempts.isBlocked(email, clientIp)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LOGIN_LOCKED",
                    "Too many failed attempts. Wait a few minutes and try again.");
        }
        Optional<StaffUser> found = staffRepository.findByEmail(email);
        boolean passwordOk = passwordEncoder.matches(body.password(),
                found.map(StaffUser::getPasswordHash).orElse(dummyHash));
        if (found.isEmpty() || !passwordOk || !found.get().isActive()) {
            attempts.recordFailure(email, clientIp);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Email or password is incorrect.");
        }
        attempts.recordSuccess(email, clientIp);
        String verifiedHash = found.get().getPasswordHash();
        int verifiedSessionVersion = found.get().getSessionVersion();
        StaffUser user = tx.execute(status -> {
            StaffUser u = staffRepository.lockById(found.get().getId()).orElseThrow();
            // The password was verified against an earlier read. If it changed, or sessions were revoked meanwhile,
            // that verification no longer proves anything about the current credentials.
            if (!u.isActive() || !u.getPasswordHash().equals(verifiedHash)
                    || u.getSessionVersion() != verifiedSessionVersion) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS",
                        "Email or password is incorrect.");
            }
            u.setLastLoginAt(Instant.now());
            if (passwordEncoder.upgradeEncoding(u.getPasswordHash())) {
                u.setPasswordHash(passwordEncoder.encode(body.password()));
            }
            audit.recordAs(u.getId(), u.getFullName(), "AUTH_LOGIN", "STAFF", u.getId(), "Signed in");
            return u;
        });

        // Session fixation protection: always issue a fresh session id and CSRF token at login.
        if (request.getSession(false) != null) {
            request.changeSessionId();
        } else {
            request.getSession(true);
        }
        StaffPrincipal principal = new StaffPrincipal(user.getId(), user.getEmail(), user.getSessionVersion());
        CurrentStaff staff = accessLoader.load(principal).orElseThrow();
        UsernamePasswordAuthenticationToken auth = UsernamePasswordAuthenticationToken.authenticated(principal, null,
                staff.permissions().stream().map(SimpleGrantedAuthority::new).toList());
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, request, response);

        csrfTokenRepository.saveToken(null, request, response);
        csrfTokenRepository.saveToken(csrfTokenRepository.generateToken(request), request, response);
        return MeResponse.from(staff);
    }

    @GetMapping("/me")
    public MeResponse me() {
        return MeResponse.from(CurrentUser.require());
    }

    /** Changes the caller's password and ends every other session for the account. */
    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody ChangePasswordRequest body, HttpServletRequest request,
                               HttpServletResponse response) {
        CurrentStaff current = CurrentUser.require();
        StaffUser updated = tx.execute(status -> {
            StaffUser user = staffRepository.lockById(current.id()).orElseThrow();
            if (!passwordEncoder.matches(body.currentPassword(), user.getPasswordHash())) {
                throw ApiException.validation(List.of(new ApiException.FieldError("currentPassword",
                        "PASSWORD_INCORRECT", "Current password is incorrect.")));
            }
            if (body.currentPassword().equals(body.newPassword())) {
                throw ApiException.validation(List.of(new ApiException.FieldError("newPassword",
                        "PASSWORD_REUSED", "Choose a different password.")));
            }
            PasswordPolicy.validate("newPassword", body.newPassword(), user.getEmail());
            user.setPasswordHash(passwordEncoder.encode(body.newPassword()));
            user.setMustChangePassword(false);
            user.revokeSessions();
            audit.record("STAFF_PASSWORD_CHANGED", "STAFF", user.getId(), "Changed own password", null, null);
            return user;
        });
        // Keep the current browser signed in on the new session version; other sessions are revoked.
        request.changeSessionId();
        StaffPrincipal principal = new StaffPrincipal(updated.getId(), updated.getEmail(), updated.getSessionVersion());
        UsernamePasswordAuthenticationToken auth = UsernamePasswordAuthenticationToken.authenticated(principal, null,
                current.permissions().stream().map(SimpleGrantedAuthority::new).toList());
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        contextRepository.saveContext(context, request, response);
    }

    public record LoginRequest(@NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 200) String password) {
    }

    public record ChangePasswordRequest(@NotBlank @Size(max = 200) String currentPassword,
                                        @NotBlank @Size(max = 200) String newPassword) {
    }

    public record MeResponse(long id, String email, String fullName, String role, boolean mustChangePassword,
                             Set<String> permissions) {
        static MeResponse from(CurrentStaff s) {
            return new MeResponse(s.id(), s.email(), s.fullName(), s.roleCode(), s.mustChangePassword(),
                    s.permissions());
        }
    }
}
