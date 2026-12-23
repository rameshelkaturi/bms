package com.threadsandknots.production;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.order.Order;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderItem;
import com.threadsandknots.order.ProductionGate;
import com.threadsandknots.production.ProductionEnums.AlterationSource;
import com.threadsandknots.production.ProductionEnums.AlterationStatus;
import com.threadsandknots.production.ProductionEnums.QcResult;
import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
import com.threadsandknots.production.ProductionEnums.TrialOutcome;
import com.threadsandknots.production.ProductionEnums.TrialStatus;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Production rules applied to every garment status change, and the production stage configuration.
 * <ul>
 *   <li>Switched-off optional stages can't be entered.</li>
 *   <li>A garment can't leave Cutting, Stitching, Embroidery or Alteration while that stage's task is open.</li>
 *   <li>Every move out of Quality check has a quality-check record (FR-017).</li>
 *   <li>Every stay in Alteration has exactly one alteration record, closed when the garment moves on (FR-016).</li>
 *   <li>Cancelling a garment cancels its open tasks, scheduled trials and open alteration.</li>
 * </ul>
 */
@Component
public class ProductionGuard implements ProductionGate {

    private final ProductionStageRepository stages;
    private final ProductionTaskRepository tasks;
    private final ProductionTaskEventRepository events;
    private final AlterationRecordRepository alterations;
    private final QualityCheckRepository checks;
    private final TrialAppointmentRepository trials;
    private final AuditService audit;

    public ProductionGuard(ProductionStageRepository stages, ProductionTaskRepository tasks,
                           ProductionTaskEventRepository events, AlterationRecordRepository alterations,
                           QualityCheckRepository checks, TrialAppointmentRepository trials, AuditService audit) {
        this.stages = stages;
        this.tasks = tasks;
        this.events = events;
        this.alterations = alterations;
        this.checks = checks;
        this.trials = trials;
        this.audit = audit;
    }

    @Override
    public Set<ItemStatus> disabledStages() {
        Set<ItemStatus> disabled = EnumSet.noneOf(ItemStatus.class);
        for (ProductionStage s : stages.findAll()) {
            if (!s.isEnabled()) {
                disabled.add(s.getCode());
            }
        }
        return disabled;
    }

    public boolean isEnabled(ItemStatus stage) {
        return !disabledStages().contains(stage);
    }

    @Override
    public void checkMove(OrderItem item, ItemStatus from, ItemStatus to) {
        TaskType leaving = TaskType.forStage(from);
        if (leaving != null && from != to && to != ItemStatus.CANCELLED
                && tasks.existsByOrderItemIdAndTypeAndStatusIn(item.getId(), leaving, ProductionRules.OPEN)) {
            throw ApiException.rule("TASK_OPEN", "Finish or cancel the open " + ProductionRules.lower(leaving)
                    + " task before moving this garment on.");
        }
        if ((to == ItemStatus.READY || to == ItemStatus.DELIVERED)
                && !tasks.findByOrderItemIdAndStatusIn(item.getId(), ProductionRules.OPEN).isEmpty()) {
            throw ApiException.rule("TASK_OPEN", "Finish or cancel this garment's open production tasks before "
                    + "marking it " + ProductionRules.lower(to) + ".");
        }
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void afterMove(Order order, OrderItem item, ItemStatus from, ItemStatus to, String note,
                          CurrentStaff actor, boolean recordsHandled) {
        if (to == ItemStatus.CANCELLED) {
            closeForCancelledGarment(item, note, actor);
            return;
        }
        if (from == ItemStatus.ALTERATION && to != ItemStatus.ALTERATION) {
            alterations.findByOrderItemIdAndStatus(item.getId(), AlterationStatus.OPEN)
                    .ifPresent(a -> a.close(AlterationStatus.DONE, actor.fullName()));
        }
        // A plain move out of Trial records the outcome of the booked fitting, as the trial result dialog would.
        TrialAppointment fitted = null;
        if (from == ItemStatus.TRIAL && to != ItemStatus.TRIAL) {
            for (TrialAppointment trial : trials.findByOrderItemIdAndStatus(item.getId(), TrialStatus.SCHEDULED)) {
                trial.complete(to == ItemStatus.ALTERATION ? TrialOutcome.ALTERATION_NEEDED : TrialOutcome.APPROVED,
                        note, actor.id(), actor.fullName());
                fitted = trial;
            }
        }
        if (to == ItemStatus.READY || to == ItemStatus.DELIVERED) {
            for (TrialAppointment trial : trials.findByOrderItemIdAndStatus(item.getId(), TrialStatus.SCHEDULED)) {
                trial.cancel("Garment marked " + ProductionRules.lower(to) + " without this trial");
            }
        }
        Long checkId = null;
        if (from == ItemStatus.QUALITY_CHECK && !recordsHandled) {
            boolean pass = to == ItemStatus.READY;
            QualityCheck check = checks.save(new QualityCheck(item.getId(), checks.maxCheckNo(item.getId()) + 1,
                    pass ? QcResult.PASS : QcResult.FAIL, List.of(), pass ? null : note, pass ? note : null,
                    actor.id(), actor.fullName()));
            checkId = check.getId();
        }
        if (to == ItemStatus.ALTERATION
                && alterations.findByOrderItemIdAndStatus(item.getId(), AlterationStatus.OPEN).isEmpty()) {
            AlterationRecord record = new AlterationRecord(item.getId(),
                    alterations.maxAlterationNo(item.getId()) + 1, sourceFor(from),
                    note == null ? "Alteration needed" : note, actor.id(), actor.fullName());
            if (from == ItemStatus.QUALITY_CHECK) {
                record.setQualityCheckId(checkId != null ? checkId
                        : checks.findFirstByOrderItemIdOrderByCheckNoDesc(item.getId()).map(QualityCheck::getId)
                        .orElse(null));
            }
            if (fitted != null) {
                record.setTrialId(fitted.getId());
            }
            alterations.save(record);
            if (fitted != null) {
                fitted.setAlterationId(record.getId());
            }
        }
        alterations.flush();
        trials.flush();
    }

    private void closeForCancelledGarment(OrderItem item, String reason, CurrentStaff actor) {
        String note = reason == null ? "Garment cancelled" : truncate("Garment cancelled: " + reason, 500);
        for (ProductionTask task : tasks.findByOrderItemIdAndStatusIn(item.getId(), ProductionRules.OPEN)) {
            TaskStatus previous = task.getStatus();
            task.moveTo(TaskStatus.CANCELLED);
            events.save(ProductionTaskEvent.status(task.getId(), previous, TaskStatus.CANCELLED, note, actor.id(),
                    actor.fullName()));
        }
        for (TrialAppointment trial : trials.findByOrderItemIdAndStatus(item.getId(), TrialStatus.SCHEDULED)) {
            trial.cancel(note);
        }
        alterations.findByOrderItemIdAndStatus(item.getId(), AlterationStatus.OPEN)
                .ifPresent(a -> a.close(AlterationStatus.CANCELLED, actor.fullName()));
        tasks.flush();
    }

    static AlterationSource sourceFor(ItemStatus from) {
        return switch (from) {
            case TRIAL -> AlterationSource.TRIAL;
            case QUALITY_CHECK -> AlterationSource.QUALITY_CHECK;
            default -> AlterationSource.REQUEST;
        };
    }

    static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max - 1) + "…";
    }

    // ------------------------------------------------------------------ stage configuration

    @Transactional(readOnly = true)
    public List<ProductionDtos.StageResponse> stages() {
        return stages.findAllByOrderByDisplayOrderAsc().stream().map(ProductionGuard::toResponse).toList();
    }

    @Transactional
    public ProductionDtos.StageResponse updateStage(ItemStatus code, ProductionDtos.StageUpdateRequest req) {
        CurrentStaff actor = CurrentUser.require();
        ProductionStage stage = stages.findById(code)
                .orElseThrow(() -> ApiException.notFound("STAGE_NOT_FOUND", "Production stage not found."));
        if (stage.getRowVersion() != req.rowVersion()) {
            throw ApiException.stale();
        }
        if (!stage.isOptional()) {
            throw ApiException.rule("STAGE_REQUIRED", "This stage is part of every garment's production and "
                    + "can't be switched off.");
        }
        if (stage.isEnabled() != req.enabled()) {
            stage.setEnabled(req.enabled(), actor.id());
            stages.flush();
            audit.record("PRODUCTION_STAGE_UPDATED", "PRODUCTION_STAGE", code.name(),
                    (req.enabled() ? "Switched on" : "Switched off") + " the " + ProductionRules.lower(code)
                            + " production stage", Map.of("enabled", !req.enabled()), Map.of("enabled",
                            req.enabled()));
        }
        return toResponse(stage);
    }

    private static ProductionDtos.StageResponse toResponse(ProductionStage s) {
        return new ProductionDtos.StageResponse(s.getCode(), s.isOptional(), s.isEnabled(), s.getDisplayOrder(),
                s.getUpdatedAt(), s.getRowVersion());
    }
}
