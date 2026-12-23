package com.threadsandknots.production;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.order.Order;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.OrderStatus;
import com.threadsandknots.order.OrderItem;
import com.threadsandknots.order.OrderItemRepository;
import com.threadsandknots.order.OrderRepository;
import com.threadsandknots.order.OrderRules;
import com.threadsandknots.order.OrderService;
import com.threadsandknots.production.ProductionDtos.AlterationPlan;
import com.threadsandknots.production.ProductionDtos.AlterationResponse;
import com.threadsandknots.production.ProductionDtos.ChecklistItem;
import com.threadsandknots.production.ProductionDtos.GarmentProduction;
import com.threadsandknots.production.ProductionDtos.GarmentRef;
import com.threadsandknots.production.ProductionDtos.QualityCheckResponse;
import com.threadsandknots.production.ProductionDtos.TaskResponse;
import com.threadsandknots.production.ProductionDtos.TrialResponse;
import com.threadsandknots.production.ProductionEnums.AlterationStatus;
import com.threadsandknots.production.ProductionEnums.QcResult;
import com.threadsandknots.production.ProductionEnums.TaskType;
import com.threadsandknots.production.ProductionEnums.TrialOutcome;
import com.threadsandknots.production.ProductionEnums.TrialStatus;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Garment-level production records: trial appointments and results (FR-015), alterations (FR-016) and quality
 * checks (FR-017). Results move the garment along its lifecycle through {@link OrderService#moveItem}, so the
 * transition matrix, history and order status rules always apply.
 */
@Service
public class GarmentProductionService {

    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a", Locale.ENGLISH);

    private final OrderService orders;
    private final OrderRepository orderRepository;
    private final OrderItemRepository items;
    private final ProductionTaskRepository tasks;
    private final ProductionTaskEventRepository events;
    private final TrialAppointmentRepository trials;
    private final AlterationRecordRepository alterations;
    private final QualityCheckRepository checks;
    private final TaskService taskService;
    private final ProductionGuard guard;
    private final ProductionSupport support;
    private final AuditService audit;

    public GarmentProductionService(OrderService orders, OrderRepository orderRepository, OrderItemRepository items,
                                    ProductionTaskRepository tasks, ProductionTaskEventRepository events,
                                    TrialAppointmentRepository trials, AlterationRecordRepository alterations,
                                    QualityCheckRepository checks, TaskService taskService, ProductionGuard guard,
                                    ProductionSupport support, AuditService audit) {
        this.orders = orders;
        this.orderRepository = orderRepository;
        this.items = items;
        this.tasks = tasks;
        this.events = events;
        this.trials = trials;
        this.alterations = alterations;
        this.checks = checks;
        this.taskService = taskService;
        this.guard = guard;
        this.support = support;
        this.audit = audit;
    }

    // ------------------------------------------------------------------ garment view

    @Transactional(readOnly = true)
    public GarmentProduction view(long orderId, long itemId) {
        CurrentStaff viewer = CurrentUser.require();
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> ApiException.notFound("ORDER_NOT_FOUND", "Order not found."));
        OrderItem item = items.findByIdAndOrderId(itemId, orderId)
                .orElseThrow(() -> ApiException.notFound("ITEM_NOT_FOUND", "Garment not found in this order."));
        return build(order, item, viewer);
    }

    private GarmentProduction build(Order order, OrderItem item, CurrentStaff viewer) {
        GarmentRef ref = support.garment(item.getId(), viewer);
        List<ProductionTask> taskList = tasks.findByOrderItemIdOrderByCreatedAtAscIdAsc(item.getId());
        List<TaskResponse> taskResponses = support.tasks(taskList, viewer);
        Map<Long, TaskType> typeById = taskList.stream()
                .collect(Collectors.toMap(ProductionTask::getId, ProductionTask::getType));
        var eventList = taskList.isEmpty() ? List.<ProductionDtos.TaskEventResponse>of()
                : events.findForTasks(typeById.keySet()).stream()
                .map(e -> ProductionSupport.event(e, typeById.get(e.getTaskId()))).toList();
        List<TrialResponse> trialList = trials.findByOrderItemIdOrderByTrialNoAsc(item.getId()).stream()
                .map(t -> trial(t, ref)).toList();
        List<AlterationResponse> alterationList = alterations.findByOrderItemIdOrderByAlterationNoAsc(item.getId())
                .stream().map(a -> alteration(a, taskResponses)).toList();
        List<QualityCheckResponse> checkList = checks.findByOrderItemIdOrderByCheckNoAsc(item.getId()).stream()
                .map(GarmentProductionService::check).toList();
        return new GarmentProduction(taskResponses, eventList, trialList, alterationList, checkList,
                plannableTypes(order, item, taskList));
    }

    /** Task types that can be added to this garment now. */
    private List<TaskType> plannableTypes(Order order, OrderItem item, List<ProductionTask> taskList) {
        boolean active = order.getStatus() == OrderStatus.CONFIRMED || order.getStatus() == OrderStatus.IN_PROGRESS
                || order.getStatus() == OrderStatus.READY;
        if (!active || !ProductionRules.canPlan(item.getStatus())) {
            return List.of();
        }
        var disabled = guard.disabledStages();
        return Arrays.stream(TaskType.values())
                .filter(t -> t.stage() == null || !disabled.contains(t.stage()))
                .filter(t -> ProductionRules.canPlan(t, item.getStatus()))
                .filter(t -> taskList.stream().noneMatch(x -> x.getType() == t && x.isOpen()))
                .toList();
    }

    // ------------------------------------------------------------------ trials

    @Transactional
    public GarmentProduction scheduleTrial(long orderId, long itemId, ProductionDtos.ScheduleTrialRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = orders.lockOrder(orderId);
        OrderService.requireActive(order);
        OrderItem item = orders.itemOf(order, itemId);
        if (!ProductionRules.canPlan(item.getStatus()) || item.getStatus() == ItemStatus.READY) {
            throw ApiException.rule("ITEM_NOT_IN_PRODUCTION",
                    "Trials can be scheduled only for garments that are still being made.");
        }
        if (!guard.isEnabled(ItemStatus.TRIAL)) {
            throw ApiException.rule("STAGE_DISABLED", "The trial stage is switched off in production settings.");
        }
        if (!trials.findByOrderItemIdAndStatus(itemId, TrialStatus.SCHEDULED).isEmpty()) {
            throw ApiException.rule("TRIAL_ALREADY_SCHEDULED",
                    "This garment already has a trial booked. Reschedule it instead.");
        }
        TrialAppointment trial = schedule(order, item, req.scheduledAt(), req.notes(), actor, "scheduledAt");
        audit.recordForCustomer(order.getCustomerId(), "TRIAL_SCHEDULED", "ORDER", orderId,
                "Scheduled trial " + trial.getTrialNo() + " for " + TaskService.describe(item) + " on "
                        + when(trial.getScheduledAt()), null, trialMap(trial));
        return build(order, item, actor);
    }

    @Transactional
    public GarmentProduction rescheduleTrial(long orderId, long itemId, long trialId,
                                             ProductionDtos.RescheduleTrialRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = orders.lockOrder(orderId);
        OrderService.requireActive(order);
        OrderItem item = orders.itemOf(order, itemId);
        TrialAppointment trial = scheduledTrial(itemId, trialId, req.rowVersion());
        Instant at = toInstant(req.scheduledAt());
        validateTrialTime(order, at, "scheduledAt");
        Map<String, Object> before = trialMap(trial);
        trial.reschedule(at, Normalizers.trimToNull(req.notes()));
        trials.flush();
        audit.recordForCustomer(order.getCustomerId(), "TRIAL_RESCHEDULED", "ORDER", orderId,
                "Moved trial " + trial.getTrialNo() + " for " + TaskService.describe(item) + " to "
                        + when(trial.getScheduledAt()), before, trialMap(trial));
        return build(order, item, actor);
    }

    @Transactional
    public GarmentProduction cancelTrial(long orderId, long itemId, long trialId,
                                         ProductionDtos.CancelTrialRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = orders.lockOrder(orderId);
        OrderItem item = orders.itemOf(order, itemId);
        TrialAppointment trial = scheduledTrial(itemId, trialId, req.rowVersion());
        String reason = req.reason().strip();
        trial.cancel(reason);
        trials.flush();
        audit.recordForCustomer(order.getCustomerId(), "TRIAL_CANCELLED", "ORDER", orderId,
                "Cancelled trial " + trial.getTrialNo() + " for " + TaskService.describe(item),
                Map.of("status", TrialStatus.SCHEDULED.name()),
                Map.of("status", TrialStatus.CANCELLED.name(), "reason", reason));
        return build(order, item, actor);
    }

    /**
     * Records the fitting outcome. Approved garments move to Quality check; otherwise the garment moves to
     * Alteration with the feedback as the reason, optionally with a tailor task and a re-trial (WF-05).
     */
    @Transactional
    public GarmentProduction recordTrialResult(long orderId, long itemId, long trialId,
                                               ProductionDtos.TrialResultRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = orders.lockOrder(orderId);
        OrderService.requireActive(order);
        OrderItem item = orders.itemOf(order, itemId);
        TrialAppointment trial = scheduledTrial(itemId, trialId, req.rowVersion());
        if (item.getStatus() != ItemStatus.TRIAL) {
            throw ApiException.rule("TRIAL_NOT_IN_PROGRESS",
                    "Move the garment to Trial before recording the trial result.");
        }
        String feedback = Normalizers.trimToNull(req.feedback());
        boolean approved = req.outcome() == TrialOutcome.APPROVED;
        if (!approved && feedback == null) {
            throw ApiException.validation(List.of(new ApiException.FieldError("feedback", "REQUIRED",
                    "Describe what needs to change.")));
        }
        if (!approved && req.retrialAt() != null) {
            validateTrialTime(order, toInstant(req.retrialAt()), "retrialAt");
        }
        trial.complete(req.outcome(), feedback, actor.id(), actor.fullName());
        trials.flush();
        Map<String, Object> after = trialMap(trial);
        if (approved) {
            orders.moveItem(order, item, ItemStatus.QUALITY_CHECK, ProductionGuard.truncate("Trial "
                    + trial.getTrialNo() + " approved" + (feedback == null ? "" : ": " + feedback), 500), actor, false);
        } else {
            orders.moveItem(order, item, ItemStatus.ALTERATION, ProductionGuard.truncate(feedback, 500), actor,
                    false);
            AlterationRecord alteration = openAlteration(item);
            alteration.setTrialId(trial.getId());
            trial.setAlterationId(alteration.getId());
            planAlteration(order, item, alteration, req.alteration(), actor);
            after.put("alterationNo", alteration.getAlterationNo());
            if (req.retrialAt() != null) {
                TrialAppointment retrial = schedule(order, item, req.retrialAt(), "Re-trial after alteration "
                        + alteration.getAlterationNo(), actor, "retrialAt");
                after.put("retrialAt", retrial.getScheduledAt().toString());
            }
        }
        audit.recordForCustomer(order.getCustomerId(), "TRIAL_RESULT_RECORDED", "ORDER", orderId,
                "Trial " + trial.getTrialNo() + " for " + TaskService.describe(item) + ": "
                        + (approved ? "approved by the customer" : "alteration needed"), null, after);
        return build(order, item, actor);
    }

    // ------------------------------------------------------------------ alterations

    /** Requests an alteration after trial, quality check or when a ready garment needs changes (FR-016). */
    @Transactional
    public GarmentProduction createAlteration(long orderId, long itemId, ProductionDtos.CreateAlterationRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = orders.lockOrder(orderId);
        OrderService.requireActive(order);
        OrderItem item = orders.itemOf(order, itemId);
        if (item.getRowVersion() != req.itemRowVersion()) {
            throw ApiException.stale();
        }
        if (item.getStatus() == ItemStatus.ALTERATION) {
            throw ApiException.rule("ALTERATION_ALREADY_OPEN", "This garment is already in alteration.");
        }
        if (!OrderRules.canMove(item.getStatus(), ItemStatus.ALTERATION)) {
            throw ApiException.rule("ALTERATION_NOT_ALLOWED",
                    "Alterations can be requested after a trial, during quality check or when the garment is ready.");
        }
        String reason = req.reason().strip();
        orders.moveItem(order, item, ItemStatus.ALTERATION, reason, actor, false);
        AlterationRecord alteration = openAlteration(item);
        planAlteration(order, item, alteration, new AlterationPlan(req.instructions(), req.dueDate(),
                req.assigneeId()), actor);
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("alterationNo", alteration.getAlterationNo());
        after.put("reason", reason);
        after.put("dueDate", alteration.getDueDate() == null ? null : alteration.getDueDate().toString());
        audit.recordForCustomer(order.getCustomerId(), "ALTERATION_CREATED", "ORDER", orderId,
                "Alteration " + alteration.getAlterationNo() + " requested for " + TaskService.describe(item) + ": "
                        + reason, null, after);
        return build(order, item, actor);
    }

    // ------------------------------------------------------------------ quality checks

    /**
     * Records an inspection (FR-017). A pass (every checklist item ticked) marks the garment Ready; a fail moves it
     * to Alteration with the defects as the reason.
     */
    @Transactional
    public GarmentProduction recordQualityCheck(long orderId, long itemId, ProductionDtos.QualityCheckRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = orders.lockOrder(orderId);
        OrderService.requireActive(order);
        OrderItem item = orders.itemOf(order, itemId);
        if (item.getRowVersion() != req.itemRowVersion()) {
            throw ApiException.stale();
        }
        if (item.getStatus() != ItemStatus.QUALITY_CHECK) {
            throw ApiException.rule("QC_NOT_IN_PROGRESS", "Move the garment to Quality check first.");
        }
        List<ChecklistItem> checklist = req.checklist() == null ? List.of() : req.checklist().stream()
                .map(c -> new ChecklistItem(c.label().strip(), c.passed())).toList();
        boolean pass = req.result() == QcResult.PASS;
        String defects = Normalizers.trimToNull(req.defects());
        String notes = Normalizers.trimToNull(req.notes());
        if (pass && checklist.stream().anyMatch(c -> !c.passed())) {
            throw ApiException.rule("QC_CHECKLIST_FAILED",
                    "Some checklist items aren't ticked. Tick every item or record the check as failed.");
        }
        if (!pass && defects == null) {
            throw ApiException.validation(List.of(new ApiException.FieldError("defects", "REQUIRED",
                    "Describe the defects found.")));
        }
        QualityCheck check = checks.saveAndFlush(new QualityCheck(item.getId(), checks.maxCheckNo(item.getId()) + 1,
                req.result(), checklist, pass ? null : defects, notes, actor.id(), actor.fullName()));
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("checkNo", check.getCheckNo());
        after.put("result", check.getResult().name());
        after.put("failedItems", checklist.stream().filter(c -> !c.passed()).map(ChecklistItem::label).toList());
        after.put("defects", check.getDefects());
        if (pass) {
            orders.moveItem(order, item, ItemStatus.READY, ProductionGuard.truncate("Quality check "
                    + check.getCheckNo() + " passed" + (notes == null ? "" : ": " + notes), 500), actor, true);
        } else {
            orders.moveItem(order, item, ItemStatus.ALTERATION, ProductionGuard.truncate("Quality check "
                    + check.getCheckNo() + " failed: " + defects, 500), actor, true);
            AlterationRecord alteration = openAlteration(item);
            planAlteration(order, item, alteration, req.alteration(), actor);
            after.put("alterationNo", alteration.getAlterationNo());
        }
        audit.recordForCustomer(order.getCustomerId(), "QUALITY_CHECK_RECORDED", "ORDER", orderId,
                "Quality check " + check.getCheckNo() + " for " + TaskService.describe(item) + ": "
                        + (pass ? "passed" : "failed"), null, after);
        return build(order, item, actor);
    }

    // ------------------------------------------------------------------ helpers

    private void planAlteration(Order order, OrderItem item, AlterationRecord alteration, AlterationPlan plan,
                                CurrentStaff actor) {
        if (plan == null) {
            return;
        }
        if (plan.dueDate() != null && plan.dueDate().isBefore(order.getOrderDate())) {
            throw ApiException.validation(List.of(new ApiException.FieldError("alteration.dueDate",
                    "BEFORE_ORDER_DATE", "Due date cannot be earlier than the order date.")));
        }
        String instructions = Normalizers.trimToNull(plan.instructions());
        alteration.plan(instructions, plan.dueDate());
        alterations.flush();
        if (plan.assigneeId() != null) {
            taskService.createInternal(order, item, TaskType.ALTERATION, plan.assigneeId(),
                    plan.dueDate() == null ? item.getDueDate() : plan.dueDate(),
                    instructions == null ? alteration.getReason() : instructions, actor);
        }
    }

    private AlterationRecord openAlteration(OrderItem item) {
        return alterations.findByOrderItemIdAndStatus(item.getId(), AlterationStatus.OPEN)
                .orElseThrow(() -> new IllegalStateException("Alteration record missing for item " + item.getId()));
    }

    private TrialAppointment schedule(Order order, OrderItem item, LocalDateTime at, String rawNotes,
                                      CurrentStaff actor, String field) {
        Instant instant = toInstant(at);
        validateTrialTime(order, instant, field);
        TrialAppointment trial = new TrialAppointment(item.getId(), trials.maxTrialNo(item.getId()) + 1, instant,
                Normalizers.trimToNull(rawNotes), actor.id(), actor.fullName());
        return trials.saveAndFlush(trial);
    }

    private TrialAppointment scheduledTrial(long itemId, long trialId, long rowVersion) {
        TrialAppointment trial = trials.findByIdAndOrderItemId(trialId, itemId)
                .orElseThrow(() -> ApiException.notFound("TRIAL_NOT_FOUND", "Trial not found for this garment."));
        if (trial.getRowVersion() != rowVersion) {
            throw ApiException.stale();
        }
        if (trial.getStatus() != TrialStatus.SCHEDULED) {
            throw ApiException.rule("TRIAL_CLOSED", "This trial is already completed or cancelled.");
        }
        return trial;
    }

    private void validateTrialTime(Order order, Instant at, String field) {
        if (at.isBefore(order.getOrderDate().atStartOfDay(support.zone()).toInstant())) {
            throw ApiException.validation(List.of(new ApiException.FieldError(field, "BEFORE_ORDER_DATE",
                    "The trial can't be before the order date.")));
        }
    }

    private Instant toInstant(LocalDateTime local) {
        return local.atZone(support.zone()).toInstant();
    }

    private String when(Instant instant) {
        return WHEN.format(instant.atZone(support.zone())).replace("AM", "am").replace("PM", "pm");
    }

    private Map<String, Object> trialMap(TrialAppointment t) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("trialNo", t.getTrialNo());
        map.put("scheduledAt", t.getScheduledAt().toString());
        map.put("status", t.getStatus().name());
        map.put("outcome", t.getOutcome() == null ? null : t.getOutcome().name());
        map.put("notes", t.getNotes());
        return map;
    }

    static TrialResponse trial(TrialAppointment t, GarmentRef ref) {
        return new TrialResponse(t.getId(), t.getTrialNo(), t.getScheduledAt(), t.getStatus(), t.getOutcome(),
                t.getFeedback(), t.getNotes(), t.getAlterationId(), t.getRecordedByName(), t.getRecordedAt(),
                t.getCancellationReason(), t.getCreatedByName(), t.getCreatedAt(), t.getRowVersion(), ref);
    }

    static AlterationResponse alteration(AlterationRecord a, List<TaskResponse> itemTasks) {
        TaskResponse task = itemTasks.stream().filter(t -> Objects.equals(t.alterationId(), a.getId()))
                .reduce((first, second) -> second).orElse(null);
        return new AlterationResponse(a.getId(), a.getAlterationNo(), a.getSource(), a.getTrialId(),
                a.getQualityCheckId(), a.getReason(), a.getInstructions(), a.getDueDate(), a.getStatus(),
                a.getCreatedByName(), a.getCreatedAt(), a.getClosedAt(), a.getClosedByName(),
                task == null ? null : task.id(), task == null ? null : task.assigneeName(),
                task == null ? null : task.status());
    }

    static QualityCheckResponse check(QualityCheck q) {
        return new QualityCheckResponse(q.getId(), q.getCheckNo(), q.getResult(), q.getChecklist(), q.getDefects(),
                q.getNotes(), q.getReviewerName(), q.getCheckedAt());
    }
}
