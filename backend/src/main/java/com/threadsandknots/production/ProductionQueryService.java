package com.threadsandknots.production;

import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import com.threadsandknots.order.OrderAttachment;
import com.threadsandknots.order.OrderAttachmentRepository;
import com.threadsandknots.order.OrderAttachmentService;
import com.threadsandknots.order.OrderDtos;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.Priority;
import com.threadsandknots.order.OrderItem;
import com.threadsandknots.order.OrderItemRepository;
import com.threadsandknots.order.OrderRules;
import com.threadsandknots.order.OrderSnapshot;
import com.threadsandknots.order.OrderSnapshotRepository;
import com.threadsandknots.order.OrderSnapshotValue;
import com.threadsandknots.production.ProductionDtos.Board;
import com.threadsandknots.production.ProductionDtos.BoardCard;
import com.threadsandknots.production.ProductionDtos.BoardColumn;
import com.threadsandknots.production.ProductionDtos.CardTask;
import com.threadsandknots.production.ProductionDtos.GarmentRef;
import com.threadsandknots.production.ProductionDtos.TaskResponse;
import com.threadsandknots.production.ProductionDtos.TrialResponse;
import com.threadsandknots.production.ProductionDtos.WorkloadSummary;
import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
import com.threadsandknots.production.ProductionEnums.TrialStatus;
import com.threadsandknots.production.ProductionEnums.WorkView;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read side of production: board (UX-10), task lists, workloads, trial calendar (UX-12) and tailor workspace. */
@Service
public class ProductionQueryService {

    static final int BOARD_LIMIT = 500;
    private static final String OPEN_SQL = "('PENDING', 'IN_PROGRESS', 'ON_HOLD')";
    /** Board columns: garments that are confirmed and not yet delivered. */
    private static final List<ItemStatus> BOARD_STAGES = List.of(ItemStatus.RECEIVED, ItemStatus.CUTTING,
            ItemStatus.STITCHING, ItemStatus.EMBROIDERY, ItemStatus.TRIAL, ItemStatus.ALTERATION,
            ItemStatus.QUALITY_CHECK, ItemStatus.READY);
    private static final String LIVE_GARMENT = " o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')"
            + " AND i.status NOT IN ('DRAFT', 'CANCELLED')";

    private final ProductionTaskRepository tasks;
    private final ProductionTaskEventRepository events;
    private final AlterationRecordRepository alterations;
    private final TrialAppointmentRepository trials;
    private final OrderItemRepository items;
    private final OrderSnapshotRepository snapshots;
    private final OrderAttachmentRepository attachments;
    private final OrderAttachmentService attachmentService;
    private final ProductionGuard guard;
    private final ProductionSupport support;
    private final NamedParameterJdbcTemplate named;

    public ProductionQueryService(ProductionTaskRepository tasks, ProductionTaskEventRepository events,
                                  AlterationRecordRepository alterations, TrialAppointmentRepository trials,
                                  OrderItemRepository items, OrderSnapshotRepository snapshots,
                                  OrderAttachmentRepository attachments, OrderAttachmentService attachmentService,
                                  ProductionGuard guard, ProductionSupport support) {
        this.tasks = tasks;
        this.events = events;
        this.alterations = alterations;
        this.trials = trials;
        this.items = items;
        this.snapshots = snapshots;
        this.attachments = attachments;
        this.attachmentService = attachmentService;
        this.guard = guard;
        this.support = support;
        this.named = support.named();
    }

    // ------------------------------------------------------------------ board

    @Transactional(readOnly = true)
    public Board board(Long garmentTypeId, Priority priority, Long assigneeId, boolean overdue, LocalDate dueBy,
                       String q) {
        CurrentStaff viewer = CurrentUser.require();
        LocalDate today = support.today();
        StringBuilder where = new StringBuilder(" WHERE" + LIVE_GARMENT + " AND i.status <> 'DELIVERED'");
        MapSqlParameterSource args = new MapSqlParameterSource();
        if (garmentTypeId != null) {
            where.append(" AND i.garment_type_id = :type");
            args.addValue("type", garmentTypeId);
        }
        if (priority != null) {
            where.append(" AND o.priority = :priority");
            args.addValue("priority", priority.name());
        }
        if (assigneeId != null) {
            where.append(" AND EXISTS (SELECT 1 FROM production_tasks t WHERE t.order_item_id = i.id")
                    .append(" AND t.assigned_to = :assignee AND t.status IN ").append(OPEN_SQL).append(")");
            args.addValue("assignee", assigneeId);
        }
        if (overdue) {
            where.append(" AND i.due_date < :today AND i.status <> 'READY'");
            args.addValue("today", Date.valueOf(today));
        }
        if (dueBy != null) {
            where.append(" AND i.due_date <= :dueBy");
            args.addValue("dueBy", Date.valueOf(dueBy));
        }
        String query = Normalizers.trimToNull(q);
        if (query != null) {
            where.append(" AND (lower(i.garment_code) LIKE :q ESCAPE '\\' OR lower(o.order_number) LIKE :q ESCAPE '\\'"
                    + " OR lower(c.customer_code) LIKE :q ESCAPE '\\'");
            if (viewer.has(Permissions.CUSTOMER_VIEW)) {
                where.append(" OR lower(c.full_name) LIKE :q ESCAPE '\\'");
            }
            where.append(")");
            args.addValue("q", "%" + escapeLike(query.toLowerCase(Locale.ROOT)) + "%");
        }
        args.addValue("limit", BOARD_LIMIT + 1);
        List<Row> rows = named.query("""
                SELECT i.id, i.status, i.status_changed_at, i.row_version
                FROM order_items i JOIN orders o ON o.id = i.order_id JOIN customers c ON c.id = o.customer_id
                """ + where
                + " ORDER BY CASE o.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 ELSE 2 END, i.due_date NULLS LAST,"
                + " i.id LIMIT :limit", args, (rs, n) -> new Row(rs.getLong("id"),
                ItemStatus.valueOf(rs.getString("status")),
                rs.getTimestamp("status_changed_at") == null ? null : rs.getTimestamp("status_changed_at").toInstant(),
                rs.getLong("row_version")));
        boolean truncated = rows.size() > BOARD_LIMIT;
        if (truncated) {
            rows = rows.subList(0, BOARD_LIMIT);
        }
        List<Long> ids = rows.stream().map(Row::id).toList();
        Map<Long, GarmentRef> refs = support.garments(ids, viewer);
        Map<Long, List<CardTask>> openTasks = openTasks(ids);
        Map<Long, Instant> nextTrials = nextTrials(ids);
        Set<ItemStatus> disabled = guard.disabledStages();

        Map<ItemStatus, List<BoardCard>> byStage = new EnumMap<>(ItemStatus.class);
        for (Row r : rows) {
            byStage.computeIfAbsent(r.status(), s -> new ArrayList<>()).add(new BoardCard(refs.get(r.id()),
                    r.statusChangedAt(), OrderRules.nextStatuses(r.status(), disabled), r.rowVersion(),
                    openTasks.getOrDefault(r.id(), List.of()), nextTrials.get(r.id())));
        }
        List<BoardColumn> columns = new ArrayList<>();
        for (ItemStatus stage : BOARD_STAGES) {
            List<BoardCard> cards = byStage.getOrDefault(stage, List.of());
            if (disabled.contains(stage) && cards.isEmpty()) {
                continue;
            }
            columns.add(new BoardColumn(stage, cards.size(), cards));
        }
        return new Board(columns, rows.size(), truncated);
    }

    private record Row(long id, ItemStatus status, Instant statusChangedAt, long rowVersion) {
    }

    private Map<Long, List<CardTask>> openTasks(List<Long> itemIds) {
        Map<Long, List<CardTask>> map = new HashMap<>();
        if (itemIds.isEmpty()) {
            return map;
        }
        named.query("SELECT t.id, t.order_item_id, t.task_type, t.status, s.full_name FROM production_tasks t"
                        + " LEFT JOIN staff_users s ON s.id = t.assigned_to"
                        + " WHERE t.order_item_id IN (:ids) AND t.status IN " + OPEN_SQL + " ORDER BY t.id",
                Map.of("ids", itemIds), rs -> {
                    map.computeIfAbsent(rs.getLong(2), k -> new ArrayList<>()).add(new CardTask(rs.getLong(1),
                            TaskType.valueOf(rs.getString(3)), TaskStatus.valueOf(rs.getString(4)),
                            rs.getString(5)));
                });
        return map;
    }

    private Map<Long, Instant> nextTrials(List<Long> itemIds) {
        Map<Long, Instant> map = new HashMap<>();
        if (itemIds.isEmpty()) {
            return map;
        }
        named.query("SELECT order_item_id, min(scheduled_at) FROM trial_appointments"
                        + " WHERE status = 'SCHEDULED' AND order_item_id IN (:ids) GROUP BY order_item_id",
                Map.of("ids", itemIds), rs -> {
                    map.put(rs.getLong(1), rs.getTimestamp(2).toInstant());
                });
        return map;
    }

    // ------------------------------------------------------------------ tasks

    /**
     * Tasks across garments. {@code status} is a task status or {@code OPEN}; tasks of cancelled garments or orders
     * are listed only when asking for cancelled tasks.
     */
    @Transactional(readOnly = true)
    public PageResponse<TaskResponse> tasks(String status, TaskType type, Long assigneeId, boolean unassigned,
                                            boolean overdue, Long itemId, int page, int size) {
        CurrentStaff viewer = CurrentUser.require();
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        MapSqlParameterSource args = new MapSqlParameterSource();
        String wanted = status == null || status.isBlank() ? "OPEN" : status;
        if (wanted.equals("OPEN")) {
            where.append(" AND t.status IN ").append(OPEN_SQL);
        } else if (!wanted.equals("ALL")) {
            TaskStatus parsed;
            try {
                parsed = TaskStatus.valueOf(wanted);
            } catch (IllegalArgumentException e) {
                throw ApiException.badRequest("INVALID_PARAMETER", "Invalid value for parameter status");
            }
            where.append(" AND t.status = :status");
            args.addValue("status", parsed.name());
        }
        if (!wanted.equals("CANCELLED") && !wanted.equals("ALL")) {
            where.append(" AND o.status <> 'CANCELLED' AND i.status <> 'CANCELLED'");
        }
        if (type != null) {
            where.append(" AND t.task_type = :type");
            args.addValue("type", type.name());
        }
        if (assigneeId != null) {
            where.append(" AND t.assigned_to = :assignee");
            args.addValue("assignee", assigneeId);
        }
        if (unassigned) {
            where.append(" AND t.assigned_to IS NULL");
        }
        if (overdue) {
            where.append(" AND t.due_date < :today AND t.status IN ").append(OPEN_SQL);
            args.addValue("today", Date.valueOf(support.today()));
        }
        if (itemId != null) {
            where.append(" AND t.order_item_id = :item");
            args.addValue("item", itemId);
        }
        int safeSize = Math.min(Math.max(size, 1), Normalizers.MAX_PAGE_SIZE);
        int safePage = Math.max(page, 0);
        String from = " FROM production_tasks t JOIN order_items i ON i.id = t.order_item_id"
                + " JOIN orders o ON o.id = i.order_id";
        Long total = named.queryForObject("SELECT count(*)" + from + where, args, Long.class);
        args.addValue("limit", safeSize);
        args.addValue("offset", (long) safePage * safeSize);
        List<Long> ids = named.queryForList("SELECT t.id" + from + where
                + " ORDER BY t.due_date NULLS LAST, CASE o.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 ELSE 2 END,"
                + " t.id LIMIT :limit OFFSET :offset", args, Long.class);
        long totalItems = total == null ? 0 : total;
        return new PageResponse<>(load(ids, viewer), safePage, safeSize, totalItems,
                (int) Math.ceil(totalItems / (double) safeSize));
    }

    private List<TaskResponse> load(List<Long> ids, CurrentStaff viewer) {
        Map<Long, ProductionTask> byId = tasks.findAllById(ids).stream()
                .collect(Collectors.toMap(ProductionTask::getId, Function.identity()));
        return support.tasks(ids.stream().map(byId::get).toList(), viewer);
    }

    // ------------------------------------------------------------------ workload

    /** Everyone who takes tailoring work, with their current load (FR-014 workload, SRS 2.6). */
    @Transactional(readOnly = true)
    public List<WorkloadSummary> workload() {
        return workloadRows(null);
    }

    @Transactional(readOnly = true)
    public ProductionDtos.WorkloadDetail tailorWorkload(long staffId) {
        CurrentStaff viewer = CurrentUser.require();
        boolean self = viewer.id() == staffId && viewer.has(Permissions.PRODUCTION_OWN_WORK);
        if (!self && !viewer.has(Permissions.PRODUCTION_VIEW)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "You do not have permission for this action.");
        }
        List<WorkloadSummary> rows = workloadRows(staffId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("STAFF_NOT_FOUND", "Staff member not found.");
        }
        List<Long> openIds = named.queryForList("SELECT t.id FROM production_tasks t"
                + " JOIN order_items i ON i.id = t.order_item_id JOIN orders o ON o.id = i.order_id"
                + " WHERE t.assigned_to = :staff AND t.status IN " + OPEN_SQL + " AND " + LIVE_GARMENT
                + " ORDER BY t.due_date NULLS LAST, t.id", Map.of("staff", staffId), Long.class);
        List<Long> doneIds = named.queryForList("SELECT t.id FROM production_tasks t WHERE t.assigned_to = :staff"
                + " AND t.status = 'DONE' ORDER BY t.completed_at DESC, t.id DESC LIMIT 20", Map.of("staff", staffId),
                Long.class);
        return new ProductionDtos.WorkloadDetail(rows.getFirst(), load(openIds, viewer), load(doneIds, viewer));
    }

    private List<WorkloadSummary> workloadRows(Long staffId) {
        LocalDate today = support.today();
        MapSqlParameterSource args = new MapSqlParameterSource()
                .addValue("today", Date.valueOf(today))
                .addValue("since7", Timestamp.from(Instant.now().minus(7, ChronoUnit.DAYS)))
                .addValue("since30", Timestamp.from(Instant.now().minus(30, ChronoUnit.DAYS)));
        String filter;
        if (staffId == null) {
            filter = ProductionSupport.ASSIGNABLE_JOIN + " WHERE s.active";
        } else {
            filter = " WHERE s.id = :staff";
            args.addValue("staff", staffId);
        }
        String open = "t.status IN " + OPEN_SQL + " AND live";
        return named.query("""
                SELECT s.id, s.full_name, s.role_code,
                       count(*) FILTER (WHERE %1$s) AS open,
                       count(*) FILTER (WHERE t.status = 'PENDING' AND live) AS pending,
                       count(*) FILTER (WHERE t.status = 'IN_PROGRESS' AND live) AS in_progress,
                       count(*) FILTER (WHERE t.status = 'ON_HOLD' AND live) AS on_hold,
                       count(*) FILTER (WHERE %1$s AND t.due_date < :today) AS overdue,
                       count(*) FILTER (WHERE %1$s AND t.due_date = :today) AS due_today,
                       count(*) FILTER (WHERE t.status = 'DONE' AND t.completed_at >= :since7) AS done7,
                       avg(extract(epoch FROM (t.completed_at - t.started_at)) / 3600.0)
                           FILTER (WHERE t.status = 'DONE' AND t.started_at IS NOT NULL
                                   AND t.completed_at >= :since30) AS avg_hours
                FROM staff_users s
                LEFT JOIN (SELECT t.*, (o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')
                                        AND i.status NOT IN ('DRAFT', 'CANCELLED')) AS live
                           FROM production_tasks t
                           JOIN order_items i ON i.id = t.order_item_id
                           JOIN orders o ON o.id = i.order_id) t ON t.assigned_to = s.id
                """.formatted(open) + filter
                + " GROUP BY s.id, s.full_name, s.role_code ORDER BY lower(s.full_name), s.id", args, (rs, n) -> {
            java.math.BigDecimal avg = rs.getBigDecimal("avg_hours");
            return new WorkloadSummary(rs.getLong("id"), rs.getString("full_name"), rs.getString("role_code"),
                    rs.getInt("open"), rs.getInt("pending"), rs.getInt("in_progress"), rs.getInt("on_hold"),
                    rs.getInt("overdue"), rs.getInt("due_today"), rs.getInt("done7"),
                    avg == null ? null : avg.setScale(1, java.math.RoundingMode.HALF_UP).doubleValue());
        });
    }

    // ------------------------------------------------------------------ trials calendar

    @Transactional(readOnly = true)
    public List<TrialResponse> trials(LocalDate from, LocalDate to, TrialStatus status) {
        CurrentStaff viewer = CurrentUser.require();
        LocalDate start = from == null ? support.today() : from;
        LocalDate end = to == null ? start.plusDays(30) : to;
        if (end.isBefore(start) || ChronoUnit.DAYS.between(start, end) > 92) {
            throw ApiException.badRequest("INVALID_RANGE", "Choose a date range of at most three months.");
        }
        MapSqlParameterSource args = new MapSqlParameterSource()
                .addValue("from", Timestamp.from(start.atStartOfDay(support.zone()).toInstant()))
                .addValue("to", Timestamp.from(end.plusDays(1).atStartOfDay(support.zone()).toInstant()));
        StringBuilder where = new StringBuilder(" WHERE t.scheduled_at >= :from AND t.scheduled_at < :to"
                + " AND o.status <> 'CANCELLED' AND i.status <> 'CANCELLED'");
        if (status != null) {
            where.append(" AND t.status = :status");
            args.addValue("status", status.name());
        } else {
            where.append(" AND t.status <> 'CANCELLED'");
        }
        List<Long> ids = named.queryForList("SELECT t.id FROM trial_appointments t"
                + " JOIN order_items i ON i.id = t.order_item_id JOIN orders o ON o.id = i.order_id" + where
                + " ORDER BY t.scheduled_at, t.id LIMIT 500", args, Long.class);
        if (ids.isEmpty()) {
            return List.of();
        }
        List<TrialAppointment> list = trialEntities(ids);
        Map<Long, GarmentRef> refs = support.garments(list.stream().map(TrialAppointment::getOrderItemId).toList(),
                viewer);
        return list.stream().map(t -> GarmentProductionService.trial(t, refs.get(t.getOrderItemId()))).toList();
    }

    private List<TrialAppointment> trialEntities(List<Long> ids) {
        Map<Long, TrialAppointment> byId = trials.findAllById(ids).stream()
                .collect(Collectors.toMap(TrialAppointment::getId, Function.identity()));
        return ids.stream().map(byId::get).toList();
    }

    // ------------------------------------------------------------------ tailor workspace (UX-11)

    @Transactional(readOnly = true)
    public List<TaskResponse> myWork(WorkView view) {
        CurrentStaff me = CurrentUser.require();
        MapSqlParameterSource args = new MapSqlParameterSource().addValue("me", me.id())
                .addValue("today", Date.valueOf(support.today()));
        String condition = switch (view == null ? WorkView.OPEN : view) {
            case OPEN -> " AND t.status IN " + OPEN_SQL + " AND" + LIVE_GARMENT;
            case TODAY -> " AND t.status IN " + OPEN_SQL + " AND" + LIVE_GARMENT
                    + " AND (t.status = 'IN_PROGRESS' OR t.due_date <= :today)";
            case OVERDUE -> " AND t.status IN " + OPEN_SQL + " AND" + LIVE_GARMENT + " AND t.due_date < :today";
            case COMPLETED -> " AND t.status = 'DONE' AND t.completed_at >= :since";
        };
        args.addValue("since", Timestamp.from(Instant.now().minus(30, ChronoUnit.DAYS)));
        String order = view == WorkView.COMPLETED ? " ORDER BY t.completed_at DESC, t.id DESC"
                : " ORDER BY CASE t.status WHEN 'IN_PROGRESS' THEN 0 WHEN 'ON_HOLD' THEN 1 ELSE 2 END,"
                + " t.due_date NULLS LAST, CASE o.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 ELSE 2 END, t.id";
        List<Long> ids = named.queryForList("SELECT t.id FROM production_tasks t"
                + " JOIN order_items i ON i.id = t.order_item_id JOIN orders o ON o.id = i.order_id"
                + " WHERE t.assigned_to = :me" + condition + order + " LIMIT 200", args, Long.class);
        return load(ids, me);
    }

    /** What a tailor needs for an assigned task: design, read-only measurement snapshot and reference files. */
    @Transactional(readOnly = true)
    public ProductionDtos.JobDetail job(long taskId) {
        CurrentStaff me = CurrentUser.require();
        ProductionTask task = ownTask(taskId, me);
        OrderItem item = items.findById(task.getOrderItemId()).orElseThrow(TaskService::taskNotFound);
        TaskResponse response = support.task(task, me);
        ProductionDtos.JobMeasurement measurement = null;
        if (item.getCurrentSnapshotId() != null) {
            OrderSnapshot s = snapshots.findById(item.getCurrentSnapshotId()).orElse(null);
            if (s != null) {
                measurement = new ProductionDtos.JobMeasurement(s.getUnit(), s.getNotes(),
                        s.getValues().stream().map(OrderSnapshotValue::toResponse).toList());
            }
        }
        List<OrderDtos.AttachmentResponse> references = attachments
                .findByOrderIdOrderByUploadedAtAscIdAsc(item.getOrderId()).stream()
                .filter(a -> a.getOrderItemId() == null || a.getOrderItemId().equals(item.getId()))
                .map(OrderDtos.AttachmentResponse::from).toList();
        ProductionDtos.AlterationResponse alteration = task.getAlterationId() == null ? null
                : alterations.findById(task.getAlterationId())
                .map(a -> GarmentProductionService.alteration(a, List.of(response))).orElse(null);
        List<ProductionDtos.TaskEventResponse> history = events.findForTasks(List.of(task.getId())).stream()
                .map(e -> ProductionSupport.event(e, task.getType())).toList();
        return new ProductionDtos.JobDetail(response, OrderDtos.DesignResponse.from(item),
                item.isMeasurementsNotRequired(), measurement, references, alteration, history);
    }

    /** A reference file of the garment behind one of the tailor's own tasks. */
    @Transactional(readOnly = true)
    public OrderAttachmentService.Content jobAttachment(long taskId, long attachmentId) {
        CurrentStaff me = CurrentUser.require();
        ProductionTask task = ownTask(taskId, me);
        OrderItem item = items.findById(task.getOrderItemId()).orElseThrow(TaskService::taskNotFound);
        OrderAttachment a = attachments.findByIdAndOrderId(attachmentId, item.getOrderId())
                .filter(x -> x.getOrderItemId() == null || x.getOrderItemId().equals(item.getId()))
                .orElseThrow(() -> ApiException.notFound("ATTACHMENT_NOT_FOUND", "Attachment not found."));
        return attachmentService.content(item.getOrderId(), a.getId());
    }

    private ProductionTask ownTask(long taskId, CurrentStaff me) {
        return tasks.findById(taskId).filter(t -> t.getAssignedTo() != null && t.getAssignedTo() == me.id())
                .orElseThrow(TaskService::taskNotFound);
    }

    // ------------------------------------------------------------------ dashboard

    public record StageCount(ItemStatus stage, long count) {
    }

    public record ProductionKpis(List<StageCount> garmentsByStage, long openTasks, long unassignedTasks,
                                 long overdueTasks, long trialsToday, long trialsNext7Days) {
    }

    public record MyWorkKpis(long open, long inProgress, long dueToday, long overdue) {
    }

    @Transactional(readOnly = true)
    public ProductionKpis kpis() {
        LocalDate today = support.today();
        Map<ItemStatus, Long> counts = new LinkedHashMap<>();
        named.query("SELECT i.status, count(*) FROM order_items i JOIN orders o ON o.id = i.order_id WHERE"
                + LIVE_GARMENT + " AND i.status <> 'DELIVERED' GROUP BY i.status", Map.of(), rs -> {
                    counts.put(ItemStatus.valueOf(rs.getString(1)), rs.getLong(2));
                });
        Set<ItemStatus> disabled = guard.disabledStages();
        List<StageCount> byStage = BOARD_STAGES.stream()
                .filter(s -> !disabled.contains(s) || counts.containsKey(s))
                .map(s -> new StageCount(s, counts.getOrDefault(s, 0L))).toList();
        MapSqlParameterSource args = new MapSqlParameterSource()
                .addValue("today", Date.valueOf(today))
                .addValue("dayStart", Timestamp.from(today.atStartOfDay(support.zone()).toInstant()))
                .addValue("dayEnd", Timestamp.from(today.plusDays(1).atStartOfDay(support.zone()).toInstant()))
                .addValue("weekEnd", Timestamp.from(today.plusDays(8).atStartOfDay(support.zone()).toInstant()));
        String live = " FROM production_tasks t JOIN order_items i ON i.id = t.order_item_id"
                + " JOIN orders o ON o.id = i.order_id WHERE" + LIVE_GARMENT + " AND t.status IN " + OPEN_SQL;
        String trialsFrom = " FROM trial_appointments t JOIN order_items i ON i.id = t.order_item_id"
                + " JOIN orders o ON o.id = i.order_id WHERE" + LIVE_GARMENT + " AND t.status = 'SCHEDULED'";
        return named.queryForObject("SELECT (SELECT count(*)" + live + "),"
                + " (SELECT count(*)" + live + " AND t.assigned_to IS NULL),"
                + " (SELECT count(*)" + live + " AND t.due_date < :today),"
                + " (SELECT count(*)" + trialsFrom + " AND t.scheduled_at >= :dayStart AND t.scheduled_at < :dayEnd),"
                + " (SELECT count(*)" + trialsFrom + " AND t.scheduled_at >= :dayStart AND t.scheduled_at < :weekEnd)",
                args, (rs, n) -> new ProductionKpis(byStage, rs.getLong(1), rs.getLong(2), rs.getLong(3),
                        rs.getLong(4), rs.getLong(5)));
    }

    @Transactional(readOnly = true)
    public MyWorkKpis myWorkKpis(long staffId) {
        MapSqlParameterSource args = new MapSqlParameterSource().addValue("me", staffId)
                .addValue("today", Date.valueOf(support.today()));
        return named.queryForObject("SELECT count(*), count(*) FILTER (WHERE t.status = 'IN_PROGRESS'),"
                + " count(*) FILTER (WHERE t.due_date = :today), count(*) FILTER (WHERE t.due_date < :today)"
                + " FROM production_tasks t JOIN order_items i ON i.id = t.order_item_id"
                + " JOIN orders o ON o.id = i.order_id WHERE t.assigned_to = :me AND t.status IN " + OPEN_SQL
                + " AND" + LIVE_GARMENT, args, (rs, n) -> new MyWorkKpis(rs.getLong(1), rs.getLong(2), rs.getLong(3),
                rs.getLong(4)));
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
