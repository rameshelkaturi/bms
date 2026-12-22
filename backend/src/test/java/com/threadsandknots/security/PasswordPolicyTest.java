package com.threadsandknots.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PasswordPolicyTest {

    @Test
    void acceptsLongMixedPassword() {
        assertThat(PasswordPolicy.violation("Needle-And-Thread-7", "ravi@tnk.local")).isNull();
    }

    @Test
    void rejectsWeakPasswords() {
        assertThat(PasswordPolicy.violation("Short-1", null)).isEqualTo("PASSWORD_TOO_SHORT");
        assertThat(PasswordPolicy.violation("onlylettersandmore", null)).isEqualTo("PASSWORD_TOO_SIMPLE");
        assertThat(PasswordPolicy.violation("a1".repeat(37), null)).isEqualTo("PASSWORD_TOO_LONG");
    }

    @Test
    void rejectsPasswordsBuiltFromTheEmailName() {
        assertThat(PasswordPolicy.violation("Lakshmi-2025-pass", "lakshmi@tnk.local"))
                .isEqualTo("PASSWORD_CONTAINS_EMAIL");
    }

    @Test
    void measuresLengthInUtf8BytesBecauseBcryptTruncates() {
        // 40 two-byte characters + digit = 81 bytes in UTF-8 (only 41 characters), over the 72-byte BCrypt limit.
        assertThat(PasswordPolicy.violation("é".repeat(40) + "1", null)).isEqualTo("PASSWORD_TOO_LONG");
    }
}
