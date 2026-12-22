package com.threadsandknots.security;

import com.threadsandknots.common.ApiException;
import java.util.List;
import java.util.Locale;

public final class PasswordPolicy {

    public static final int MIN_LENGTH = 12;
    /** BCrypt only uses the first 72 bytes; longer passwords would silently lose entropy. */
    public static final int MAX_BYTES = 72;

    private PasswordPolicy() {
    }

    public static void validate(String field, String password, String email) {
        String code = violation(password, email);
        if (code != null) {
            throw ApiException.validation(List.of(new ApiException.FieldError(field, code,
                    "Use 12+ characters with letters and numbers, not based on the email address.")));
        }
    }

    static String violation(String password, String email) {
        if (password == null || password.length() < MIN_LENGTH) {
            return "PASSWORD_TOO_SHORT";
        }
        if (password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_BYTES) {
            return "PASSWORD_TOO_LONG";
        }
        if (!password.chars().anyMatch(Character::isLetter) || !password.chars().anyMatch(Character::isDigit)) {
            return "PASSWORD_TOO_SIMPLE";
        }
        if (email != null) {
            String local = email.toLowerCase(Locale.ROOT).split("@")[0];
            if (local.length() >= 4 && password.toLowerCase(Locale.ROOT).contains(local)) {
                return "PASSWORD_CONTAINS_EMAIL";
            }
        }
        return null;
    }
}
