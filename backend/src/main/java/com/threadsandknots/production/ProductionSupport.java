package com.threadsandknots.production;

import com.threadsandknots.common.ApiException;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.OrderStatus;
import com.threadsandknots.order.OrderEnums.Priority;
import com.threadsandknots.order.OrderRules;
import com.threadsandknots.production.ProductionDtos.GarmentRef;
import com.threadsandknots.production.ProductionDtos.TaskResponse;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.Permissions;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/** Shared lookups and mapping for the production services. */
@Component
public class ProductionSupport {

    /** Staff who can be given tailoring work: active, with a role that has the own-work permission. */
    static final String ASSIGNABLE_JOIN = " JOIN role_permissions rp ON rp.role_code = s.role_code"
            + " AND rp.permission_code = '" + Permissions.PRODUCTION_OWN_WORK + "'";

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;
    private final ZoneId zone;

    public ProductionSupport(JdbcTemplate jdbc, @Value("${tnk.business-zone:Asia/Kolkata}") String zone) {
        this.jdbc = jdbc;
        this.named = new NamedParameterJdbcTemplate(jdbc);
        this.zone = ZoneId.of(zone);
    }

    public ZoneId zone() {
        return zone;
    }

    public LocalDate today() {
        return LocalDate.now(zone);
    }

    public record StaffRef(long id, String fullName) {
    }

    /** The staff member to assign, who must be active and allowed to take tailoring work. */
    public StaffRef requireAssignee(long staffId) {
        List<StaffRef> rows = jdbc.query("SELECT s.id, s.full_name FROM staff_users s" + ASSIGNABLE_JOIN
                        + " WHERE s.active AND s.id = ?", (rs, n) -> new StaffRef(rs.getLong(1), rs.getString(2)),
                staffId);
        if (rows.isEmpty()) {
            throw ApiException.validation(List.of(new ApiException.FieldError("assigneeId", "NOT_ASSIGNABLE",
                    "Choose an active staff member who takes tailoring work.")));
        }
        return rows.getFirst();
    }

    public Map<Long, String> staffNames(Collection<Long> ids) {
        Set<Long> wanted = new HashSet<>(ids);
        wanted.remove(null);
        Map<Long, String> names = new HashMap<>();
        if (wanted.isEmpty()) {
            return names;
        }
        named.query("SELECT id, full_name FROM staff_users WHERE id IN (:ids)", Map.of("ids", wanted),
                rs -> {
                    names.put(rs.getLong(1), rs.getString(2));
                });
        return names;
    }

    public GarmentRef garment(long itemId, CurrentStaff viewer) {
        GarmentRef ref = garments(List.of(itemId), viewer).get(itemId);
        if (ref == null) {
            throw ApiException.notFound("ITEM_NOT_FOUND", "Garment not found.");
        }
        return ref;
    }

    public Map<Long, GarmentRef> garments(Collection<Long> itemIds, CurrentStaff viewer) {
        Map<Long, GarmentRef> refs = new HashMap<>();
        if (itemIds.isEmpty()) {
            return refs;
        }
        boolean showNames = viewer.has(Permissions.CUSTOMER_VIEW);
        LocalDate today = today();
        named.query("""
                SELECT i.id, i.order_id, o.order_number, i.garment_code, i.garment_type_id, i.garment_type_name,
                       i.quantity, i.status,
                       i.due_date, o.priority, o.status AS order_status, o.customer_id, c.customer_code, c.full_name
                FROM order_items i
                JOIN orders o ON o.id = i.order_id
                JOIN customers c ON c.id = o.customer_id
                WHERE i.id IN (:ids)""", new MapSqlParameterSource("ids", new HashSet<>(itemIds)), rs -> {
            ItemStatus status = ItemStatus.valueOf(rs.getString("status"));
            LocalDate due = rs.getObject("due_date", LocalDate.class);
            boolean overdue = !OrderStatus.CANCELLED.name().equals(rs.getString("order_status"))
                    && OrderRules.isOverdue(status, due, today);
            refs.put(rs.getLong("id"), new GarmentRef(rs.getLong("order_id"), rs.getString("order_number"),
                    rs.getLong("id"), rs.getString("garment_code"), rs.getLong("garment_type_id"),
                    rs.getString("garment_type_name"),
                    rs.getInt("quantity"), status, due, Priority.valueOf(rs.getString("priority")), overdue,
                    rs.getLong("customer_id"), rs.getString("customer_code"),
                    showNames ? rs.getString("full_name") : null));
        });
        return refs;
    }

    public List<TaskResponse> tasks(List<ProductionTask> tasks, CurrentStaff viewer) {
        Map<Long, GarmentRef> refs = garments(tasks.stream().map(ProductionTask::getOrderItemId).toList(), viewer);
        Map<Long, String> names = staffNames(tasks.stream().map(ProductionTask::getAssignedTo)
                .filter(Objects::nonNull).toList());
        LocalDate today = today();
        return tasks.stream().map(t -> task(t, refs.get(t.getOrderItemId()), names, viewer, today)).toList();
    }

    public TaskResponse task(ProductionTask t, CurrentStaff viewer) {
        return tasks(List.of(t), viewer).getFirst();
    }

    private static TaskResponse task(ProductionTask t, GarmentRef garment, Map<Long, String> names,
                                     CurrentStaff viewer, LocalDate today) {
        boolean manager = viewer.has(Permissions.PRODUCTION_MANAGE);
        boolean own = viewer.has(Permissions.PRODUCTION_OWN_WORK) && Objects.equals(t.getAssignedTo(), viewer.id());
        List<ProductionEnums.TaskStatus> next = manager || own
                ? ProductionRules.nextStatuses(t.getStatus(), manager) : List.of();
        return new TaskResponse(t.getId(), t.getType(), t.getStatus(), t.getAssignedTo(),
                t.getAssignedTo() == null ? null : names.get(t.getAssignedTo()), t.getAssignedAt(), t.getDueDate(),
                ProductionRules.isOverdue(t.getStatus(), t.getDueDate(), today), t.getInstructions(),
                t.getAlterationId(), t.getStartedAt(), t.getCompletedAt(), t.getCreatedByName(), t.getCreatedAt(),
                next, t.getRowVersion(), garment);
    }

    public static ProductionDtos.TaskEventResponse event(ProductionTaskEvent e, ProductionEnums.TaskType type) {
        return new ProductionDtos.TaskEventResponse(e.getId(), e.getTaskId(), type, e.getType(), e.getFromStatus(),
                e.getToStatus(), e.getFromAssigneeName(), e.getToAssigneeName(), e.getNote(), e.getActorName(),
                e.getOccurredAt());
    }

    public NamedParameterJdbcTemplate named() {
        return named;
    }
}
