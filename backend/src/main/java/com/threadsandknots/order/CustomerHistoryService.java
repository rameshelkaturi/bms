package com.threadsandknots.order;

import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.OrderStatus;
import com.threadsandknots.order.OrderEnums.PaymentMethod;
import com.threadsandknots.order.OrderEnums.PaymentType;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-only Customer 360 views built from order history (FR-002, UX-05). */
@Service
public class CustomerHistoryService {

    private static final int MAX_DESIGNS = 50;
    private static final int TOP_VALUES = 3;

    private final JdbcTemplate jdbc;

    public CustomerHistoryService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record CustomerPayment(long id, long orderId, String orderNumber, OrderStatus orderStatus,
                                  PaymentType type, BigDecimal amount, PaymentMethod method, String reference,
                                  Instant receivedAt, String recordedByName) {
    }

    /** Billed and balance cover confirmed, uncancelled orders; paid covers every payment received. */
    public record CustomerPayments(BigDecimal billedAmount, BigDecimal paidAmount, BigDecimal balanceDue,
                                   PageResponse<CustomerPayment> payments) {
    }

    public record ValueCount(String value, int count) {
    }

    public record Preference(String attribute, List<ValueCount> values) {
    }

    public record PastDesign(long orderId, long itemId, String orderNumber, String garmentCode,
                             String garmentTypeName, LocalDate orderDate, ItemStatus status,
                             OrderDtos.DesignResponse design, int fileCount) {
    }

    public record DesignPreferences(List<Preference> preferences, List<PastDesign> designs) {
    }

    @Transactional(readOnly = true)
    public CustomerPayments payments(long customerId, int page, int size) {
        requireCustomer(customerId);
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), Normalizers.MAX_PAGE_SIZE);
        Long count = jdbc.queryForObject(
                "SELECT count(*) FROM order_payments p JOIN orders o ON o.id = p.order_id WHERE o.customer_id = ?",
                Long.class, customerId);
        long total = count == null ? 0 : count;
        List<CustomerPayment> items = jdbc.query("""
                SELECT p.id, p.order_id, o.order_number, o.status, p.payment_type, p.amount, p.method, p.reference,
                       p.received_at, p.recorded_by_name
                FROM order_payments p JOIN orders o ON o.id = p.order_id
                WHERE o.customer_id = ?
                ORDER BY p.received_at DESC, p.id DESC LIMIT ? OFFSET ?""",
                (rs, n) -> new CustomerPayment(rs.getLong("id"), rs.getLong("order_id"), rs.getString("order_number"),
                        OrderStatus.valueOf(rs.getString("status")), PaymentType.valueOf(rs.getString("payment_type")),
                        rs.getBigDecimal("amount"), PaymentMethod.valueOf(rs.getString("method")),
                        rs.getString("reference"), rs.getTimestamp("received_at").toInstant(),
                        rs.getString("recorded_by_name")),
                customerId, safeSize, (long) safePage * safeSize);
        PageResponse<CustomerPayment> payments = new PageResponse<>(items, safePage, safeSize, total,
                (int) Math.ceilDiv(total, safeSize));
        return jdbc.queryForObject("""
                SELECT COALESCE(sum(o.total_amount) FILTER (WHERE o.status NOT IN ('DRAFT', 'CANCELLED')), 0),
                       COALESCE(sum(p.paid), 0),
                       COALESCE(sum(GREATEST(o.total_amount - COALESCE(p.paid, 0), 0))
                                FILTER (WHERE o.status NOT IN ('DRAFT', 'CANCELLED')), 0)
                FROM orders o
                LEFT JOIN (SELECT order_id, sum(amount) AS paid FROM order_payments GROUP BY order_id) p
                  ON p.order_id = o.id
                WHERE o.customer_id = ?""",
                (rs, n) -> new CustomerPayments(rs.getBigDecimal(1).setScale(2), rs.getBigDecimal(2).setScale(2),
                        rs.getBigDecimal(3).setScale(2), payments),
                customerId);
    }

    /** Garments of confirmed orders that were not cancelled, newest first, and the most chosen design values. */
    @Transactional(readOnly = true)
    public DesignPreferences designPreferences(long customerId) {
        requireCustomer(customerId);
        List<PastDesign> designs = jdbc.query("""
                SELECT i.id, i.order_id, o.order_number, i.garment_code, i.garment_type_name, o.order_date, i.status,
                       i.style, i.fabric, i.colour, i.neckline, i.sleeve, i.lining, i.embellishment,
                       i.design_instructions,
                       (SELECT count(*) FROM order_attachments a WHERE a.order_item_id = i.id) AS files
                FROM order_items i JOIN orders o ON o.id = i.order_id
                WHERE o.customer_id = ? AND o.status NOT IN ('DRAFT', 'CANCELLED') AND i.status <> 'CANCELLED'
                  AND (num_nonnulls(i.style, i.fabric, i.colour, i.neckline, i.sleeve, i.lining, i.embellishment,
                                    i.design_instructions) > 0
                       OR EXISTS (SELECT 1 FROM order_attachments a WHERE a.order_item_id = i.id))
                ORDER BY o.order_date DESC, o.id DESC, i.item_no""",
                (rs, n) -> new PastDesign(rs.getLong("order_id"), rs.getLong("id"), rs.getString("order_number"),
                        rs.getString("garment_code"), rs.getString("garment_type_name"),
                        rs.getObject("order_date", LocalDate.class), ItemStatus.valueOf(rs.getString("status")),
                        new OrderDtos.DesignResponse(rs.getString("style"), rs.getString("fabric"),
                                rs.getString("colour"), rs.getString("neckline"), rs.getString("sleeve"),
                                rs.getString("lining"), rs.getString("embellishment"),
                                rs.getString("design_instructions")),
                        rs.getInt("files")),
                customerId);

        Map<String, Function<OrderDtos.DesignResponse, String>> attributes = new LinkedHashMap<>();
        attributes.put("style", OrderDtos.DesignResponse::style);
        attributes.put("fabric", OrderDtos.DesignResponse::fabric);
        attributes.put("colour", OrderDtos.DesignResponse::colour);
        attributes.put("neckline", OrderDtos.DesignResponse::neckline);
        attributes.put("sleeve", OrderDtos.DesignResponse::sleeve);
        attributes.put("lining", OrderDtos.DesignResponse::lining);
        attributes.put("embellishment", OrderDtos.DesignResponse::embellishment);

        List<Preference> preferences = new ArrayList<>();
        attributes.forEach((name, getter) -> {
            List<ValueCount> values = topValues(designs.stream().map(d -> getter.apply(d.design())).toList());
            if (!values.isEmpty()) {
                preferences.add(new Preference(name, values));
            }
        });
        return new DesignPreferences(preferences, designs.stream().limit(MAX_DESIGNS).toList());
    }

    /** Counts values ignoring case, keeping the most recent spelling; ties keep the most recent value first. */
    static List<ValueCount> topValues(List<String> newestFirst) {
        Map<String, ValueCount> counts = new LinkedHashMap<>();
        for (String value : newestFirst) {
            if (value != null) {
                counts.merge(value.toLowerCase(Locale.ROOT), new ValueCount(value, 1),
                        (seen, one) -> new ValueCount(seen.value(), seen.count() + 1));
            }
        }
        return counts.values().stream()
                .sorted(Comparator.comparingInt(ValueCount::count).reversed())
                .limit(TOP_VALUES)
                .toList();
    }

    private void requireCustomer(long customerId) {
        if (!Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM customers WHERE id = ?)",
                Boolean.class, customerId))) {
            throw ApiException.notFound("CUSTOMER_NOT_FOUND", "Customer not found.");
        }
    }
}
