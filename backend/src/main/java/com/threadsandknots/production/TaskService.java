package com.threadsandknots.production;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.order.Order;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderItem;
import com.threadsandknots.order.OrderRules;
import com.threadsandknots.order.OrderService;
import com.threadsandknots.production.ProductionDtos.TaskResponse;
import com.threadsandknots.production.ProductionEnums.AlterationStatus;
import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Production tasks (FR-014): separate cutting, stitching, embroidery, alteration and finishing work per garment,
 * assignment and reassignment with history, and task status changes with start and completion times.
 * Starting a task moves the garment into the task's stage, so tailors keep the garment status current.
 */
@Service
public class TaskService {

    private final OrderService orders;
    private final ProductionTaskRepository tasks;
    private final ProductionTaskEventRepository events;
    private final AlterationRecordRepository alterations;
    private final ProductionGuard guard;
    private final ProductionSupport support;
    private final AuditService audit;
    private final JdbcTemplate jdbc;

    public TaskService(OrderService orders, ProductionTaskRepository tasks, ProductionTaskEventRepository events,
                       AlterationRecordRepository alterations, ProductionGuard guard, ProductionSupport support,
                       AuditService audit, JdbcTemplate jdbc) {
        this.orders = orders;
        this.tasks = tasks;
        this.events = events;
        this.alterations = alterations;
        this.guard = guard;
        this.support = support;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    /** A task together with its locked order and garment. */
    record Locked(ProductionTask task, Order order, OrderItem item) {
    }

    @Transactional
    public TaskResponse create(ProductionDtos.CreateTaskRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Long orderId = orderIdOfItem(req.orderItemId());
        Order order = orders.lockOrder(orderId);
        OrderItem item = orders.itemOf(order, req.orderItemId());
        ProductionTask task = createInternal(order, item, req.type(), req.assigneeId(), req.dueDate(),
                req.instructions(), actor);
        return support.task(task, actor);
    }

    /** Creates a task on a locked garment; used directly and when alterations are planned. */
    @Transactional(propagation = Propagation.MANDATORY)
    public ProductionTask createInternal(Order order, OrderItem item, TaskType type, Long assigneeId,
                                         LocalDate dueDate, String rawInstructions, CurrentStaff actor) {
        OrderService.requireActive(order);
        if (!ProductionRules.canPlan(item.getStatus())) {
            throw ApiException.rule("ITEM_NOT_IN_PRODUCTION",
                    "Tasks can be planned only for confirmed garments that aren't delivered or cancelled.");
        }
        if (type.stage() != null && !guard.isEnabled(type.stage())) {
            throw ApiException.rule("STAGE_DISABLED", "The " + ProductionRules.lower(type.stage())
                    + " stage is switched off in production settings.");
        }
        if (tasks.existsByOrderItemIdAndTypeAndStatusIn(item.getId(), type, ProductionRules.OPEN)) {
            throw ApiException.rule("TASK_ALREADY_OPEN", "This garment already has an open "
                    + ProductionRules.lower(type) + " task.");
        }
        if (!ProductionRules.canPlan(type, item.getStatus())) {
            throw ApiException.rule("TASK_OUT_OF_SEQUENCE", "This garment is in "
                    + ProductionRules.lower(item.getStatus()) + ", so " + ProductionRules.lower(type)
                    + " work can't be planned for it.");
        }
        LocalDate due = dueDate == null ? item.getDueDate() : dueDate;
        validateDueDate(order, due);
        ProductionSupport.StaffRef assignee = assigneeId == null ? null : support.requireAssignee(assigneeId);

        ProductionTask task = new ProductionTask(item.getId(), type, actor.id(), actor.fullName());
        task.setDueDate(due);
        task.setInstructions(Normalizers.trimToNull(rawInstructions));
        if (type == TaskType.ALTERATION) {
            alterations.findByOrderItemIdAndStatus(item.getId(), AlterationStatus.OPEN)
                    .ifPresent(a -> task.setAlterationId(a.getId()));
        }
        if (assignee != null) {
            task.assign(assignee.id());
        }
        tasks.saveAndFlush(task);
        events.save(ProductionTaskEvent.status(task.getId(), null, TaskStatus.PENDING, null, actor.id(),
                actor.fullName()));
        if (assignee != null) {
            events.save(ProductionTaskEvent.assignment(task.getId(), null, null, assignee.id(), assignee.fullName(),
                    null, actor.id(), actor.fullName()));
        }
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("taskId", task.getId());
        after.put("type", type.name());
        after.put("assignee", assignee == null ? null : assignee.fullName());
        after.put("dueDate", due == null ? null : due.toString());
        audit.recordForCustomer(order.getCustomerId(), "PRODUCTION_TASK_CREATED", "ORDER", order.getId(),
                "Created " + ProductionRules.lower(type) + " task for " + describe(item)
                        + (assignee == null ? "" : ", assigned to " + assignee.fullName()), null, after);
        return task;
    }

    @Transactional
    public TaskResponse update(long taskId, ProductionDtos.UpdateTaskRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Locked locked = lockTask(taskId);
        ProductionTask task = locked.task();
        requireVersion(task, req.rowVersion());
        requireOpen(task);
        validateDueDate(locked.order(), req.dueDate());
        String instructions = Normalizers.trimToNull(req.instructions());
        List<String> changes = new ArrayList<>();
        Map<String, Object> before = new LinkedHashMap<>();
        Map<String, Object> after = new LinkedHashMap<>();
        if (!Objects.equals(task.getDueDate(), req.dueDate())) {
            changes.add("due date " + (req.dueDate() == null ? "cleared" : "set to " + req.dueDate()));
            before.put("dueDate", task.getDueDate() == null ? null : task.getDueDate().toString());
            after.put("dueDate", req.dueDate() == null ? null : req.dueDate().toString());
            task.setDueDate(req.dueDate());
        }
        if (!Objects.equals(task.getInstructions(), instructions)) {
            changes.add("instructions updated");
            before.put("instructions", task.getInstructions());
            after.put("instructions", instructions);
            task.setInstructions(instructions);
        }
        if (!changes.isEmpty()) {
            tasks.flush();
            String note = ProductionGuard.truncate(capitalize(String.join(", ", changes)), 500);
            events.save(ProductionTaskEvent.updated(task.getId(), note, actor.id(), actor.fullName()));
            audit.recordForCustomer(locked.order().getCustomerId(), "PRODUCTION_TASK_UPDATED", "ORDER",
                    locked.order().getId(), "Updated " + ProductionRules.lower(task.getType()) + " task for "
                            + describe(locked.item()) + ": " + String.join(", ", changes), before, after);
        }
        return support.task(task, actor);
    }

    @Transactional
    public TaskResponse assign(long taskId, ProductionDtos.AssignTaskRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Locked locked = lockTask(taskId);
        ProductionTask task = locked.task();
        requireVersion(task, req.rowVersion());
        requireOpen(task);
        if (req.assigneeId() == null && task.getStatus() != TaskStatus.PENDING) {
            throw ApiException.rule("TASK_STARTED",
                    "Work has started on this task. Reassign it to another tailor instead of removing the tailor.");
        }
        if (Objects.equals(task.getAssignedTo(), req.assigneeId())) {
            return support.task(task, actor);
        }
        ProductionSupport.StaffRef to = req.assigneeId() == null ? null : support.requireAssignee(req.assigneeId());
        Long fromId = task.getAssignedTo();
        String fromName = fromId == null ? null : support.staffNames(List.of(fromId)).get(fromId);
        String note = Normalizers.trimToNull(req.note());
        task.assign(to == null ? null : to.id());
        tasks.flush();
        events.save(ProductionTaskEvent.assignment(task.getId(), fromId, fromName, to == null ? null : to.id(),
                to == null ? null : to.fullName(), note, actor.id(), actor.fullName()));
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("assignee", fromName);
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("assignee", to == null ? null : to.fullName());
        after.put("note", note);
        String what = ProductionRules.lower(task.getType()) + " task for " + describe(locked.item());
        audit.recordForCustomer(locked.order().getCustomerId(), "PRODUCTION_TASK_ASSIGNED", "ORDER",
                locked.order().getId(), to == null ? "Removed " + fromName + " from the " + what
                        : (fromName == null ? "Assigned " : "Reassigned ") + what + " to " + to.fullName(),
                before, after);
        return support.task(task, actor);
    }

    @Transactional
    public TaskResponse changeStatus(long taskId, ProductionDtos.TaskStatusRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Locked locked = lockTask(taskId);
        ProductionTask task = locked.task();
        boolean manager = actor.has(Permissions.PRODUCTION_MANAGE);
        boolean own = actor.has(Permissions.PRODUCTION_OWN_WORK) && Objects.equals(task.getAssignedTo(), actor.id());
        if (!manager && !own) {
            throw taskNotFound();
        }
        if (req.status() == TaskStatus.CANCELLED && !manager) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Only production managers can cancel tasks.");
        }
        requireVersion(task, req.rowVersion());
        TaskStatus from = task.getStatus();
        if (!ProductionRules.canMove(from, req.status())) {
            throw ApiException.rule("INVALID_TASK_TRANSITION", "A " + ProductionRules.lower(from) + " task can't "
                    + "move to " + ProductionRules.lower(req.status()) + ".");
        }
        String note = Normalizers.trimToNull(req.note());
        if (ProductionRules.noteRequired(req.status()) && note == null) {
            throw ApiException.validation(List.of(new ApiException.FieldError("note", "REQUIRED",
                    req.status() == TaskStatus.ON_HOLD ? "Say what is holding up the work."
                            : "Give a reason for cancelling the task.")));
        }
        OrderItem item = locked.item();
        if (req.status() != TaskStatus.CANCELLED) {
            OrderService.requireActive(locked.order());
            if (OrderRules.isClosed(item.getStatus())) {
                throw ApiException.rule("ITEM_CLOSED", "Delivered or cancelled garments can't be changed.");
            }
        }
        if (req.status() == TaskStatus.IN_PROGRESS) {
            startWork(locked, actor);
        }
        task.moveTo(req.status());
        tasks.flush();
        events.save(ProductionTaskEvent.status(task.getId(), from, req.status(), note, actor.id(),
                actor.fullName()));
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("taskId", task.getId());
        after.put("status", req.status().name());
        after.put("note", note);
        audit.recordForCustomer(locked.order().getCustomerId(), "PRODUCTION_TASK_STATUS_CHANGED", "ORDER",
                locked.order().getId(), capitalize(ProductionRules.lower(task.getType())) + " task for "
                        + describe(item) + ": " + ProductionRules.lower(from) + " → "
                        + ProductionRules.lower(req.status()), Map.of("status", from.name()), after);
        return support.task(task, actor);
    }

    /** Checks the work can start now and moves the garment into the task's stage when needed. */
    private void startWork(Locked locked, CurrentStaff actor) {
        ProductionTask task = locked.task();
        OrderItem item = locked.item();
        if (task.getAssignedTo() == null) {
            throw ApiException.rule("TASK_UNASSIGNED", "Assign a tailor before starting this task.");
        }
        if (!ProductionRules.canStart(task.getType(), item.getStatus())) {
            throw ApiException.rule("TASK_OUT_OF_SEQUENCE", "This garment is in "
                    + ProductionRules.lower(item.getStatus()) + ", so " + ProductionRules.lower(task.getType())
                    + " work can't start yet.");
        }
        ItemStatus stage = task.getType().stage();
        if (stage != null && item.getStatus() != stage) {
            String who = support.staffNames(List.of(task.getAssignedTo())).get(task.getAssignedTo());
            String note = stage == ItemStatus.ALTERATION
                    ? ProductionGuard.truncate("Alteration: " + (task.getInstructions() == null
                    ? "see the alteration task" : task.getInstructions()), 500)
                    : capitalize(ProductionRules.lower(task.getType())) + " started by " + who;
            orders.moveItem(locked.order(), item, stage, note, actor, false);
        }
        if (task.getType() == TaskType.ALTERATION && task.getAlterationId() == null) {
            alterations.findByOrderItemIdAndStatus(item.getId(), AlterationStatus.OPEN)
                    .ifPresent(a -> task.setAlterationId(a.getId()));
        }
    }

    // ------------------------------------------------------------------ helpers

    Locked lockTask(long taskId) {
        Long orderId = jdbc.query("""
                SELECT i.order_id FROM production_tasks t JOIN order_items i ON i.id = t.order_item_id
                WHERE t.id = ?""", rs -> rs.next() ? rs.getLong(1) : null, taskId);
        if (orderId == null) {
            throw taskNotFound();
        }
        Order order = orders.lockOrder(orderId);
        ProductionTask task = tasks.findById(taskId).orElseThrow(TaskService::taskNotFound);
        OrderItem item = orders.itemOf(order, task.getOrderItemId());
        return new Locked(task, order, item);
    }

    Long orderIdOfItem(long itemId) {
        Long orderId = jdbc.query("SELECT order_id FROM order_items WHERE id = ?",
                rs -> rs.next() ? rs.getLong(1) : null, itemId);
        if (orderId == null) {
            throw ApiException.notFound("ITEM_NOT_FOUND", "Garment not found.");
        }
        return orderId;
    }

    static ApiException taskNotFound() {
        return ApiException.notFound("TASK_NOT_FOUND", "Task not found.");
    }

    private static void requireOpen(ProductionTask task) {
        if (!task.isOpen()) {
            throw ApiException.rule("TASK_CLOSED", "Finished or cancelled tasks can't be changed.");
        }
    }

    private static void requireVersion(ProductionTask task, long expected) {
        if (task.getRowVersion() != expected) {
            throw ApiException.stale();
        }
    }

    private static void validateDueDate(Order order, LocalDate due) {
        if (due != null && due.isBefore(order.getOrderDate())) {
            throw ApiException.validation(List.of(new ApiException.FieldError("dueDate", "BEFORE_ORDER_DATE",
                    "Due date cannot be earlier than the order date.")));
        }
    }

    static String describe(OrderItem item) {
        return "garment " + item.getGarmentCode() + " (" + item.getGarmentTypeName() + ")";
    }

    static String capitalize(String text) {
        return text.isEmpty() ? text : Character.toUpperCase(text.charAt(0)) + text.substring(1);
    }
}
