package com.threadsandknots.security;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.staff.StaffUser;
import com.threadsandknots.staff.StaffUserRepository;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Self-service password reset by email (UX-01). Links are single-use, expire after 30 minutes and stop working once
 * the account's sessions are revoked for any other reason.
 */
@Service
public class PasswordResetService {

    static final int VALID_MINUTES = 30;
    private static final int MAX_LINKS_PER_15_MINUTES = 3;
    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    private final StaffUserRepository staff;
    private final PasswordEncoder passwordEncoder;
    private final LoginAttemptService attempts;
    private final AuditService audit;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final JavaMailSender mail;
    private final String from;
    private final String appUrl;
    private final boolean enabled;
    private final SecureRandom random = new SecureRandom();
    // Sending happens off the request thread so response times don't reveal which addresses have accounts.
    private final ExecutorService sender = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(100), new ThreadPoolExecutor.DiscardPolicy());

    public PasswordResetService(StaffUserRepository staff, PasswordEncoder passwordEncoder,
                                LoginAttemptService attempts, AuditService audit, JdbcTemplate jdbc,
                                TransactionTemplate tx, ObjectProvider<JavaMailSender> mail,
                                @Value("${spring.mail.host:}") String host,
                                @Value("${tnk.mail.from:}") String from,
                                @Value("${tnk.app-url:}") String appUrl) {
        this.staff = staff;
        this.passwordEncoder = passwordEncoder;
        this.attempts = attempts;
        this.audit = audit;
        this.jdbc = jdbc;
        this.tx = tx;
        this.mail = mail.getIfAvailable();
        this.from = from.strip();
        this.appUrl = appUrl.strip().replaceAll("/+$", "");
        this.enabled = this.mail != null && !host.isBlank() && !this.from.isEmpty()
                && this.appUrl.matches("^https?://.+");
        if (!enabled && !host.isBlank()) {
            log.warn("Password reset emails are off: set TNK_MAIL_FROM and an http(s) TNK_APP_URL");
        }
    }

    public boolean isEnabled() {
        return enabled;
    }

    @PreDestroy
    void shutdown() {
        sender.shutdown();
    }

    /** Emails a reset link if the address belongs to an active account. Callers can't tell whether it did. */
    public void requestReset(String rawEmail) {
        if (enabled) {
            String email = Normalizers.email(rawEmail);
            sender.execute(() -> sendLink(email));
        }
    }

    public void reset(String token, String newPassword) {
        String email = tx.execute(status -> {
            List<long[]> rows = jdbc.query("""
                    SELECT staff_id, session_version FROM password_reset_tokens
                    WHERE token_hash = ? AND used_at IS NULL AND expires_at > now() FOR UPDATE""",
                    (rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)}, hash(token));
            if (rows.isEmpty()) {
                throw invalidToken();
            }
            StaffUser user = staff.lockById(rows.get(0)[0]).orElseThrow(PasswordResetService::invalidToken);
            if (!user.isActive() || user.getSessionVersion() != rows.get(0)[1]) {
                throw invalidToken();
            }
            PasswordPolicy.validate("newPassword", newPassword, user.getEmail());
            user.setPasswordHash(passwordEncoder.encode(newPassword));
            user.setMustChangePassword(false);
            user.revokeSessions();
            jdbc.update("UPDATE password_reset_tokens SET used_at = now() WHERE staff_id = ? AND used_at IS NULL",
                    user.getId());
            audit.recordAs(user.getId(), user.getFullName(), "STAFF_PASSWORD_SELF_RESET", "STAFF", user.getId(),
                    "Reset own password with an email link");
            return user.getEmail();
        });
        attempts.clearAccount(email);
    }

    private record Link(String email, String fullName, String token) {
    }

    private void sendLink(String email) {
        try {
            Link link = tx.execute(status -> issue(email));
            if (link == null) {
                return;
            }
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(link.email());
            message.setSubject("Reset your Threads & Knots password");
            // The token is in the URL fragment, which browsers don't send to servers or proxies.
            message.setText("""
                    Hello %s,

                    A password reset was requested for your Threads & Knots staff account.
                    Open this link within %d minutes to choose a new password:

                    %s/reset-password#token=%s

                    If you didn't ask for this, ignore this email. Your password hasn't changed.
                    """.formatted(link.fullName(), VALID_MINUTES, appUrl, link.token()));
            mail.send(message);
        } catch (RuntimeException e) {
            log.warn("Could not send a password reset email: {}", e.getMessage());
        }
    }

    private Link issue(String email) {
        StaffUser found = staff.findByEmail(email).orElse(null);
        if (found == null || !found.isActive()) {
            return null;
        }
        StaffUser user = staff.lockById(found.getId()).orElseThrow();
        Integer recent = jdbc.queryForObject("""
                SELECT count(*) FROM password_reset_tokens
                WHERE staff_id = ? AND created_at > now() - interval '15 minutes'""", Integer.class, user.getId());
        if (recent != null && recent >= MAX_LINKS_PER_15_MINUTES) {
            return null;
        }
        jdbc.update("DELETE FROM password_reset_tokens WHERE staff_id = ? AND created_at < now() - interval '1 day'",
                user.getId());
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        jdbc.update("""
                INSERT INTO password_reset_tokens (staff_id, token_hash, session_version, expires_at)
                VALUES (?, ?, ?, now() + make_interval(mins => ?))""",
                user.getId(), hash(token), user.getSessionVersion(), VALID_MINUTES);
        return new Link(user.getEmail(), user.getFullName(), token);
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ApiException invalidToken() {
        return ApiException.rule("INVALID_RESET_TOKEN",
                "This reset link is invalid or has expired. Request a new one.");
    }
}
