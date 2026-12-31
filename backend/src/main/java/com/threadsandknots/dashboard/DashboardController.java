package com.threadsandknots.dashboard;

import com.threadsandknots.production.ProductionQueryService;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dashboard: only metrics backed by real data the user may see. Order metrics need ORDER_VIEW.
 */
@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {

    private final JdbcTemplate jdbc;
    private final ProductionQueryService production;
    private final ZoneId zone;

    public DashboardController(JdbcTemplate jdbc, ProductionQueryService production,
                               @Value("${tnk.business-zone:Asia/Kolkata}") String zone) {
        this.jdbc = jdbc;
        this.production = production;
        this.zone = ZoneId.of(zone);
    }

    public record RecentCustomer(long id, String customerCode, String fullName, String mobile, Instant createdAt) {
    }

    public record RecentVersion(long profileId, String profileLabel, int versionNo, long customerId,
                                String customerName, String garmentTypeName,
                                String capturedByName, Instant createdAt) {
    }

    public record Summary(Long activeCustomers, Long newCustomersLast30Days, Long measurementVersionsLast30Days,
                          List<RecentCustomer> recentCustomers, List<RecentVersion> recentMeasurements,
                          OrderKpis orders, List<RecentOrder> recentOrders,
                          ProductionQueryService.ProductionKpis production, ProductionQueryService.MyWorkKpis myWork,
                          Long lowStockItems) {
    }

    public record OrderKpis(long activeOrders, long draftOrders, long dueNext7Days, long overdueOrders,
                            long overdueGarments, long garmentsReady, BigDecimal balanceDue) {
    }

    public record RecentOrder(long id, String orderNumber, String customerName, String status,
                              LocalDate promisedDate, Instant createdAt) {
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('DASHBOARD_VIEW')")
    @Transactional(readOnly = true)
    public Summary summary() {
        CurrentStaff me = CurrentUser.require();
        Instant since = LocalDate.now(zone).minus(30, ChronoUnit.DAYS).atStartOfDay(zone).toInstant();
        Long active = null;
        Long newCustomers = null;
        List<RecentCustomer> recentCustomers = null;
        if (me.has(Permissions.CUSTOMER_VIEW)) {
            active = jdbc.queryForObject("SELECT count(*) FROM customers WHERE active", Long.class);
            newCustomers = jdbc.queryForObject("SELECT count(*) FROM customers WHERE created_at >= ?", Long.class,
                    java.sql.Timestamp.from(since));
            recentCustomers = jdbc.query("""
                    SELECT id, customer_code, full_name, mobile, created_at FROM customers
                    ORDER BY created_at DESC LIMIT 5""", (rs, i) -> new RecentCustomer(rs.getLong(1),
                    rs.getString(2), rs.getString(3), rs.getString(4), rs.getTimestamp(5).toInstant()));
        }
        Long versions = null;
        List<RecentVersion> recentVersions = null;
        if (me.has(Permissions.MEASUREMENT_VIEW)) {
            versions = jdbc.queryForObject("SELECT count(*) FROM measurement_versions WHERE created_at >= ?",
                    Long.class, java.sql.Timestamp.from(since));
            recentVersions = jdbc.query("""
                    SELECT p.id, p.label, v.version_no, c.id, c.full_name, g.name,
                           v.captured_by_name, v.created_at
                    FROM measurement_versions v
                    JOIN measurement_profiles p ON p.id = v.profile_id
                    JOIN customers c ON c.id = p.customer_id
                    JOIN garment_types g ON g.id = p.garment_type_id
                    ORDER BY v.created_at DESC LIMIT 5""", (rs, i) -> new RecentVersion(rs.getLong(1),
                    rs.getString(2), rs.getInt(3), rs.getLong(4), rs.getString(5), rs.getString(6),
                    rs.getString(7), rs.getTimestamp(8).toInstant()));
        }
        OrderKpis orderKpis = null;
        List<RecentOrder> recentOrders = null;
        if (me.has(Permissions.ORDER_VIEW)) {
            java.sql.Date today = java.sql.Date.valueOf(LocalDate.now(zone));
            java.sql.Date weekAhead = java.sql.Date.valueOf(LocalDate.now(zone).plusDays(7));
            orderKpis = jdbc.queryForObject("""
                    SELECT
                      (SELECT count(*) FROM orders WHERE status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')),
                      (SELECT count(*) FROM orders WHERE status = 'DRAFT'),
                      (SELECT count(*) FROM orders WHERE status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')
                         AND promised_date >= ? AND promised_date <= ?),
                      (SELECT count(*) FROM orders WHERE status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')
                         AND promised_date < ?),
                      (SELECT count(*) FROM order_items i JOIN orders o ON o.id = i.order_id
                         WHERE o.status <> 'CANCELLED' AND i.status IN ('RECEIVED', 'CUTTING', 'STITCHING',
                         'EMBROIDERY', 'TRIAL', 'ALTERATION', 'QUALITY_CHECK') AND i.due_date < ?),
                      (SELECT count(*) FROM order_items i JOIN orders o ON o.id = i.order_id
                         WHERE o.status <> 'CANCELLED' AND i.status = 'READY'),
                      (SELECT COALESCE(sum(GREATEST(o.total_amount - COALESCE(p.paid, 0), 0)), 0)
                         FROM orders o
                         LEFT JOIN (SELECT order_id, sum(amount) AS paid FROM order_payments GROUP BY order_id) p
                           ON p.order_id = o.id
                         WHERE o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY', 'DELIVERED'))
                    """, (rs, i) -> new OrderKpis(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4),
                    rs.getLong(5), rs.getLong(6), rs.getBigDecimal(7)), today, weekAhead, today, today);
            recentOrders = jdbc.query("""
                    SELECT o.id, o.order_number, c.full_name, o.status, o.promised_date, o.created_at
                    FROM orders o JOIN customers c ON c.id = o.customer_id
                    ORDER BY o.created_at DESC, o.id DESC LIMIT 5""", (rs, i) -> new RecentOrder(rs.getLong(1),
                    rs.getString(2), rs.getString(3), rs.getString(4), rs.getObject(5, LocalDate.class),
                    rs.getTimestamp(6).toInstant()));
        }
        return new Summary(active, newCustomers, versions, recentCustomers, recentVersions, orderKpis, recentOrders,
                me.has(Permissions.PRODUCTION_VIEW) ? production.kpis() : null,
                me.has(Permissions.PRODUCTION_OWN_WORK) ? production.myWorkKpis(me.id()) : null,
                me.has(Permissions.INVENTORY_VIEW) ? jdbc.queryForObject(
                        "SELECT count(*) FROM inventory_items WHERE active AND low_stock_since IS NOT NULL",
                        Long.class) : null);
    }
}
