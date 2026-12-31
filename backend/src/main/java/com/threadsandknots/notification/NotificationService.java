package com.threadsandknots.notification;

import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * In-app notifications (FR-023). They are computed from live data, so they disappear once the condition is
 * resolved; only read state is stored. A key embeds what makes the condition new (due date, trial time, balance,
 * low-stock episode), so a changed condition shows as unread again.
 */
@Service
public class NotificationService {

    /** Per query. */
    private static final int LIMIT = 50;
    private static final int DUE_SOON_DAYS = 2;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("d MMM, h:mm a", Locale.ENGLISH);

    private static final String OPEN_GARMENT = " o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY') AND i.status IN"
            + " ('RECEIVED', 'CUTTING', 'STITCHING', 'EMBROIDERY', 'TRIAL', 'ALTERATION', 'QUALITY_CHECK')";

    public enum Type {
        TASK_OVERDUE, TASK_ASSIGNED, GARMENT_OVERDUE, GARMENT_DUE_SOON, WORK_DELAYED, TRIAL_DUE, GARMENT_READY,
        PAYMENT_PENDING, LOW_STOCK
    }

    public enum Severity { DANGER, WARNING, INFO }

    public record Notification(String key, Type type, Severity severity, String title, String message, String href,
                               boolean read) {
    }

    public record Feed(List<Notification> items, long unreadCount) {
    }

    private record Alert(String key, Type type, Severity severity, String title, String message, String href) {
    }

    private final NamedParameterJdbcTemplate jdbc;
    private final ZoneId zone;

    public NotificationService(NamedParameterJdbcTemplate jdbc,
                               @Value("${tnk.business-zone:Asia/Kolkata}") String zone) {
        this.jdbc = jdbc;
        this.zone = ZoneId.of(zone);
    }

    @Transactional(readOnly = true)
    public Feed feed() {
        CurrentStaff me = CurrentUser.require();
        List<Alert> alerts = alerts(me);
        Set<String> read = new HashSet<>();
        if (!alerts.isEmpty()) {
            read.addAll(jdbc.queryForList(
                    "SELECT notification_key FROM notification_reads WHERE staff_id = :me AND notification_key IN (:keys)",
                    new MapSqlParameterSource("me", me.id()).addValue("keys", alerts.stream().map(Alert::key).toList()),
                    String.class));
        }
        List<Notification> items = alerts.stream()
                .map(a -> new Notification(a.key(), a.type(), a.severity(), a.title(), a.message(), a.href(),
                        read.contains(a.key())))
                .toList();
        return new Feed(items, items.stream().filter(n -> !n.read()).count());
    }

    /** Only keys the user can currently see are stored. */
    @Transactional
    public void markRead(List<String> keys) {
        CurrentStaff me = CurrentUser.require();
        Set<String> wanted = new HashSet<>(keys);
        store(me, alerts(me).stream().map(Alert::key).filter(wanted::contains).toList());
    }

    @Transactional
    public void markAllRead() {
        CurrentStaff me = CurrentUser.require();
        store(me, alerts(me).stream().map(Alert::key).toList());
    }

    private void store(CurrentStaff me, List<String> keys) {
        if (keys.isEmpty()) {
            return;
        }
        jdbc.batchUpdate("INSERT INTO notification_reads (staff_id, notification_key) VALUES (:me, :key)"
                        + " ON CONFLICT DO NOTHING",
                keys.stream().map(k -> new MapSqlParameterSource("me", me.id()).addValue("key", k))
                        .toArray(MapSqlParameterSource[]::new));
    }

    /** Most severe first; within a severity, in type order and then by the date that matters. */
    private List<Alert> alerts(CurrentStaff me) {
        LocalDate today = LocalDate.now(zone);
        MapSqlParameterSource args = new MapSqlParameterSource("me", me.id())
                .addValue("today", java.sql.Date.valueOf(today))
                .addValue("soon", java.sql.Date.valueOf(today.plusDays(DUE_SOON_DAYS)))
                .addValue("trialCutoff", java.sql.Timestamp.from(today.plusDays(2).atStartOfDay(zone).toInstant()))
                .addValue("limit", LIMIT);
        List<Alert> alerts = new ArrayList<>();
        if (me.has(Permissions.PRODUCTION_OWN_WORK)) {
            alerts.addAll(ownTasks(args, today));
        }
        if (me.has(Permissions.ORDER_VIEW)) {
            alerts.addAll(garments(args, today));
            alerts.addAll(readyGarments(args));
            if (me.has(Permissions.PAYMENT_MANAGE)) {
                alerts.addAll(pendingPayments(args));
            }
        }
        if (me.has(Permissions.PRODUCTION_VIEW)) {
            alerts.addAll(delayedWork(args, me.has(Permissions.ORDER_VIEW)));
            alerts.addAll(trials(args, me.has(Permissions.ORDER_VIEW)));
        }
        if (me.has(Permissions.INVENTORY_VIEW)) {
            alerts.addAll(lowStock(args));
        }
        // List.sort is stable, so each query's date order is kept.
        alerts.sort(Comparator.comparing(Alert::severity).thenComparing(Alert::type));
        return alerts;
    }

    /** Tailors see only their own tasks, without customer names or prices. */
    private List<Alert> ownTasks(MapSqlParameterSource args, LocalDate today) {
        return jdbc.query("""
                SELECT t.id, t.task_type, t.due_date, t.assigned_at, i.garment_code, i.garment_type_name
                FROM production_tasks t JOIN order_items i ON i.id = t.order_item_id
                JOIN orders o ON o.id = i.order_id
                WHERE t.assigned_to = :me AND t.status IN ('PENDING', 'IN_PROGRESS', 'ON_HOLD')
                  AND o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')
                  AND i.status NOT IN ('CANCELLED', 'DELIVERED')
                  AND (t.status = 'PENDING' OR t.due_date < :today)
                ORDER BY t.due_date NULLS LAST, t.id LIMIT :limit""", args, (rs, n) -> {
            LocalDate due = rs.getObject("due_date", LocalDate.class);
            String work = label(rs.getString("task_type")) + " · " + rs.getString("garment_type_name") + " "
                    + rs.getString("garment_code");
            String href = "/my-work/" + rs.getLong("id");
            if (due != null && due.isBefore(today)) {
                return new Alert("TASK_OVERDUE:" + rs.getLong("id") + ":" + due, Type.TASK_OVERDUE, Severity.DANGER,
                        "Your task is overdue", work + " was due " + DATE.format(due), href);
            }
            return new Alert("TASK_ASSIGNED:" + rs.getLong("id") + ":" + millis(rs, "assigned_at"),
                    Type.TASK_ASSIGNED, Severity.INFO, "Task waiting to start",
                    work + (due == null ? "" : ", due " + DATE.format(due)), href);
        });
    }

    private List<Alert> garments(MapSqlParameterSource args, LocalDate today) {
        String select = """
                SELECT i.id, i.order_id, i.garment_code, i.garment_type_name, i.due_date, c.full_name
                FROM order_items i JOIN orders o ON o.id = i.order_id JOIN customers c ON c.id = o.customer_id
                WHERE""" + OPEN_GARMENT;
        RowMapper<Alert> mapper = (rs, n) -> {
            LocalDate due = rs.getObject("due_date", LocalDate.class);
            boolean overdue = due.isBefore(today);
            Type type = overdue ? Type.GARMENT_OVERDUE : Type.GARMENT_DUE_SOON;
            return new Alert(type + ":" + rs.getLong("id") + ":" + due, type,
                    overdue ? Severity.DANGER : Severity.WARNING,
                    overdue ? "Garment overdue" : due.equals(today) ? "Garment due today" : "Garment due soon",
                    rs.getString("garment_type_name") + " " + rs.getString("garment_code") + " for "
                            + rs.getString("full_name") + (overdue ? " was due " : " is due ") + DATE.format(due),
                    "/orders/" + rs.getLong("order_id") + "/items/" + rs.getLong("id"));
        };
        List<Alert> alerts = new ArrayList<>(jdbc.query(select + " AND i.due_date < :today"
                + " ORDER BY i.due_date, i.id LIMIT :limit", args, mapper));
        alerts.addAll(jdbc.query(select + " AND i.due_date BETWEEN :today AND :soon"
                + " ORDER BY i.due_date, i.id LIMIT :limit", args, mapper));
        return alerts;
    }

    private List<Alert> readyGarments(MapSqlParameterSource args) {
        return jdbc.query("""
                SELECT i.id, i.order_id, i.garment_code, i.garment_type_name, i.status_changed_at, c.full_name
                FROM order_items i JOIN orders o ON o.id = i.order_id JOIN customers c ON c.id = o.customer_id
                WHERE i.status = 'READY' AND o.status <> 'CANCELLED'
                ORDER BY i.status_changed_at, i.id LIMIT :limit""", args,
                (rs, n) -> new Alert("GARMENT_READY:" + rs.getLong("id") + ":" + millis(rs, "status_changed_at"),
                        Type.GARMENT_READY, Severity.INFO, "Garment ready for delivery",
                        rs.getString("garment_type_name") + " " + rs.getString("garment_code") + " for "
                                + rs.getString("full_name"),
                        "/orders/" + rs.getLong("order_id") + "/items/" + rs.getLong("id")));
    }

    /** Late tasks on garments that aren't themselves overdue yet (those already have their own alert). */
    private List<Alert> delayedWork(MapSqlParameterSource args, boolean canOpenOrders) {
        return jdbc.query("""
                SELECT t.id, t.task_type, t.due_date, i.id AS item_id, i.order_id, i.garment_code, i.garment_type_name
                FROM production_tasks t JOIN order_items i ON i.id = t.order_item_id
                JOIN orders o ON o.id = i.order_id
                WHERE t.status IN ('PENDING', 'IN_PROGRESS', 'ON_HOLD') AND t.due_date < :today
                  AND t.assigned_to IS DISTINCT FROM :me
                  AND (i.due_date IS NULL OR i.due_date >= :today)
                  AND o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')
                  AND i.status NOT IN ('CANCELLED', 'DELIVERED')
                ORDER BY t.due_date, t.id LIMIT :limit""", args, (rs, n) -> {
            LocalDate due = rs.getObject("due_date", LocalDate.class);
            return new Alert("WORK_DELAYED:" + rs.getLong("id") + ":" + due, Type.WORK_DELAYED, Severity.WARNING,
                    "Production work delayed",
                    label(rs.getString("task_type")) + " · " + rs.getString("garment_type_name") + " "
                            + rs.getString("garment_code") + " was due " + DATE.format(due),
                    canOpenOrders ? "/orders/" + rs.getLong("order_id") + "/items/" + rs.getLong("item_id")
                            : "/production/tasks?overdue=true");
        });
    }

    private List<Alert> pendingPayments(MapSqlParameterSource args) {
        return jdbc.query("""
                SELECT o.id, o.order_number, c.full_name, o.total_amount - COALESCE(p.paid, 0) AS balance
                FROM orders o JOIN customers c ON c.id = o.customer_id
                LEFT JOIN (SELECT order_id, sum(amount) AS paid FROM order_payments GROUP BY order_id) p
                  ON p.order_id = o.id
                WHERE o.status IN ('READY', 'DELIVERED') AND o.total_amount - COALESCE(p.paid, 0) > 0
                ORDER BY o.promised_date, o.id LIMIT :limit""", args,
                (rs, n) -> {
                    String balance = rs.getBigDecimal("balance").toPlainString();
                    return new Alert("PAYMENT_PENDING:" + rs.getLong("id") + ":" + balance, Type.PAYMENT_PENDING,
                            Severity.WARNING, "Payment pending", "₹" + balance + " due on "
                            + rs.getString("order_number") + " for " + rs.getString("full_name"),
                            "/orders/" + rs.getLong("id"));
                });
    }

    private List<Alert> trials(MapSqlParameterSource args, boolean canOpenOrders) {
        Instant now = Instant.now();
        return jdbc.query("""
                SELECT t.id, t.scheduled_at, i.id AS item_id, i.order_id, i.garment_code, i.garment_type_name
                FROM trial_appointments t JOIN order_items i ON i.id = t.order_item_id
                JOIN orders o ON o.id = i.order_id
                WHERE t.status = 'SCHEDULED' AND t.scheduled_at < :trialCutoff
                  AND o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY') AND i.status NOT IN ('CANCELLED', 'DELIVERED')
                ORDER BY t.scheduled_at, t.id LIMIT :limit""", args, (rs, n) -> {
            Instant at = rs.getTimestamp("scheduled_at").toInstant();
            return new Alert("TRIAL_DUE:" + rs.getLong("id") + ":" + at.toEpochMilli(), Type.TRIAL_DUE,
                    Severity.WARNING, at.isBefore(now) ? "Trial result not recorded" : "Upcoming trial",
                    rs.getString("garment_type_name") + " " + rs.getString("garment_code") + " · "
                            + DATE_TIME.format(at.atZone(zone)),
                    canOpenOrders ? "/orders/" + rs.getLong("order_id") + "/items/" + rs.getLong("item_id")
                            : "/production/trials");
        });
    }

    private List<Alert> lowStock(MapSqlParameterSource args) {
        return jdbc.query("""
                SELECT id, sku, name, unit, stock_quantity, reorder_level, low_stock_since FROM inventory_items
                WHERE active AND low_stock_since IS NOT NULL ORDER BY low_stock_since, id LIMIT :limit""", args,
                (rs, n) -> {
                    boolean out = rs.getBigDecimal("stock_quantity").signum() == 0;
                    return new Alert("LOW_STOCK:" + rs.getLong("id") + ":" + millis(rs, "low_stock_since"),
                            Type.LOW_STOCK, out ? Severity.DANGER : Severity.WARNING,
                            out ? "Out of stock" : "Low stock",
                            rs.getString("name") + " (" + rs.getString("sku") + "): "
                                    + rs.getBigDecimal("stock_quantity").stripTrailingZeros().toPlainString() + " "
                                    + rs.getString("unit").toLowerCase(Locale.ROOT) + "(s) left, reorder level "
                                    + rs.getBigDecimal("reorder_level").stripTrailingZeros().toPlainString(),
                            "/inventory/items/" + rs.getLong("id"));
                });
    }

    private static long millis(ResultSet rs, String column) throws SQLException {
        var value = rs.getTimestamp(column);
        return value == null ? 0 : value.getTime();
    }

    private static String label(String code) {
        return code.charAt(0) + code.substring(1).toLowerCase(Locale.ROOT);
    }
}
