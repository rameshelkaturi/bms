package com.threadsandknots.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Throttles password guessing per account+client and per client address. State is per node; with several backend
 * nodes each enforces its own limit, which still bounds attempts linearly.
 */
@Service
public class LoginAttemptService {

    private static final int IP_LIMIT_MULTIPLIER = 6;

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final int maxFailures;
    private final Duration lockout;
    private final Clock clock;

    @Autowired
    public LoginAttemptService(@Value("${tnk.security.max-failed-logins:5}") int maxFailures,
                               @Value("${tnk.security.lockout-minutes:15}") int lockoutMinutes) {
        this(maxFailures, Duration.ofMinutes(lockoutMinutes), Clock.systemUTC());
    }

    LoginAttemptService(int maxFailures, Duration lockout, Clock clock) {
        this.maxFailures = maxFailures;
        this.lockout = lockout;
        this.clock = clock;
    }

    public boolean isBlocked(String email, String clientIp) {
        Instant now = clock.instant();
        return exceeded(accountKey(email, clientIp), maxFailures, now)
                || exceeded(ipKey(clientIp), maxFailures * IP_LIMIT_MULTIPLIER, now);
    }

    public void recordFailure(String email, String clientIp) {
        Instant now = clock.instant();
        increment(accountKey(email, clientIp), now);
        increment(ipKey(clientIp), now);
    }

    public void recordSuccess(String email, String clientIp) {
        windows.remove(accountKey(email, clientIp));
    }

    /** Lifts the account's lockout for every client, once the owner of the mailbox has reset the password. */
    void clearAccount(String email) {
        String prefix = accountKey(email, "");
        windows.keySet().removeIf(key -> key.startsWith(prefix));
    }

    @Scheduled(fixedDelay = 600_000)
    void evictExpired() {
        Instant now = clock.instant();
        windows.entrySet().removeIf(e -> e.getValue().expiresAt().isBefore(now));
    }

    private boolean exceeded(String key, int limit, Instant now) {
        Window window = windows.get(key);
        return window != null && window.expiresAt().isAfter(now) && window.failures() >= limit;
    }

    private void increment(String key, Instant now) {
        windows.compute(key, (k, existing) -> existing == null || existing.expiresAt().isBefore(now)
                ? new Window(1, now.plus(lockout))
                : new Window(existing.failures() + 1, now.plus(lockout)));
    }

    private static String accountKey(String email, String ip) {
        return "a:" + (email == null ? "" : email.toLowerCase(Locale.ROOT)) + "|" + ip;
    }

    private static String ipKey(String ip) {
        return "i:" + ip;
    }

    private record Window(int failures, Instant expiresAt) {
    }
}
