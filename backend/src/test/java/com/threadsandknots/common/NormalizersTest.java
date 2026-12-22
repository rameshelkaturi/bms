package com.threadsandknots.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class NormalizersTest {

    @ParameterizedTest
    @CsvSource({
            "'98480 22334', 9848022334",
            "'+91 98480-22334', 9848022334",
            "'0091 9848022334', 9848022334",
            "'09848022334', 9848022334",
            "'+44 20 7946 0958', +442079460958"
    })
    void normalizesMobilesSoDuplicatesMatch(String input, String expected) {
        String normalized = Normalizers.mobile(input);
        assertThat(normalized).isEqualTo(expected);
        assertThat(Normalizers.isValidMobile(normalized)).isTrue();
    }

    @ParameterizedTest
    @CsvSource({"12345", "5848022334", "abcdefghij"})
    void rejectsInvalidMobiles(String input) {
        assertThat(Normalizers.isValidMobile(Normalizers.mobile(input))).isFalse();
    }
}
