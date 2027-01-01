package com.threadsandknots.security;

import com.threadsandknots.common.Problems;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Re-validates the session on every request: deactivated staff, role changes and password resets revoke sessions
 * immediately (via {@code session_version}), and permissions always reflect the current role configuration.
 */
public class SessionRefreshFilter extends OncePerRequestFilter {

    private static final Set<String> PASSWORD_CHANGE_PATHS = Set.of(
            "/api/v1/auth/me", "/api/v1/auth/password", "/api/v1/auth/logout", "/api/v1/auth/csrf",
            "/api/v1/auth/password-reset", "/api/v1/auth/password-reset/request",
            "/api/v1/auth/password-reset/confirm");

    private final StaffAccessLoader loader;
    private final Problems problems;

    public SessionRefreshFilter(StaffAccessLoader loader, Problems problems) {
        this.loader = loader;
        this.problems = problems;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                    @NonNull FilterChain chain) throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof StaffPrincipal principal) {
            Optional<CurrentStaff> current = loader.load(principal);
            if (current.isEmpty()) {
                HttpSession session = request.getSession(false);
                if (session != null) {
                    session.invalidate();
                }
                SecurityContextHolder.clearContext();
                problems.write(response, HttpStatus.UNAUTHORIZED, "SESSION_REVOKED",
                        "Your session has ended. Sign in again.");
                return;
            }
            CurrentStaff staff = current.get();
            UsernamePasswordAuthenticationToken fresh = UsernamePasswordAuthenticationToken.authenticated(principal, null,
                    staff.permissions().stream().map(SimpleGrantedAuthority::new).toList());
            fresh.setDetails(staff);
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(fresh);
            SecurityContextHolder.setContext(context);

            String path = request.getRequestURI().substring(request.getContextPath().length());
            if (staff.mustChangePassword() && !PASSWORD_CHANGE_PATHS.contains(path)) {
                problems.write(response, HttpStatus.FORBIDDEN, "PASSWORD_CHANGE_REQUIRED",
                        "Change your temporary password to continue.");
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
