package com.threadsandknots.common;

import java.util.Locale;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

public final class Normalizers {

    public static final String MOBILE_PATTERN = "^(\\+[1-9][0-9]{7,14}|[6-9][0-9]{9})$";
    public static final int MAX_PAGE_SIZE = 100;

    private Normalizers() {
    }

    public static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.strip();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public static String email(String value) {
        String trimmed = trimToNull(value);
        return trimmed == null ? null : trimmed.toLowerCase(Locale.ROOT);
    }

    /**
     * Normalizes Indian mobile numbers to 10 digits and keeps other numbers in +E.164 form.
     */
    public static String mobile(String value) {
        String trimmed = trimToNull(value);
        if (trimmed == null) {
            return null;
        }
        String compact = trimmed.replaceAll("[\\s\\-().]", "");
        if (compact.startsWith("00")) {
            compact = "+" + compact.substring(2);
        }
        if (compact.startsWith("+91") && compact.length() == 13) {
            return compact.substring(3);
        }
        if (compact.startsWith("0") && compact.length() == 11) {
            return compact.substring(1);
        }
        return compact;
    }

    public static boolean isValidMobile(String normalized) {
        return normalized != null && normalized.matches(MOBILE_PATTERN);
    }

    public static Pageable page(int page, int size, String sort, Set<String> allowedSort, String defaultSort) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        String requested = sort == null || sort.isBlank() ? defaultSort : sort;
        String[] parts = requested.split(",");
        String property = parts[0].strip();
        if (!allowedSort.contains(property)) {
            throw ApiException.badRequest("INVALID_SORT", "Unsupported sort property");
        }
        Sort.Direction direction = parts.length > 1 && parts[1].strip().equalsIgnoreCase("desc")
                ? Sort.Direction.DESC : Sort.Direction.ASC;
        return PageRequest.of(safePage, safeSize, Sort.by(direction, property).and(Sort.by("id")));
    }
}
