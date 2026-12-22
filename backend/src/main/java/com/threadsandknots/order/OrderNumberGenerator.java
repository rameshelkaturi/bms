package com.threadsandknots.order;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Allocates order numbers such as TN-2026-00001; the counter row lock makes allocation safe under concurrency. */
@Component
public class OrderNumberGenerator {

    private final JdbcTemplate jdbc;

    public OrderNumberGenerator(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String next(int year) {
        Integer value = jdbc.queryForObject("""
                INSERT INTO order_number_counters (year, last_value) VALUES (?, 1)
                ON CONFLICT (year) DO UPDATE SET last_value = order_number_counters.last_value + 1
                RETURNING last_value""", Integer.class, year);
        return format(year, value == null ? 1 : value);
    }

    static String format(int year, int value) {
        return "TN-" + year + "-" + String.format("%05d", value);
    }

    static String garmentCode(String orderNumber, int itemNo) {
        return orderNumber + "-" + String.format("%02d", itemNo);
    }
}
