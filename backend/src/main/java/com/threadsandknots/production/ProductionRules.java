package com.threadsandknots.production;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderRules;
import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Task lifecycle and how tasks fit the garment production lifecycle. */
public final class ProductionRules {

    public static final Set<TaskStatus> OPEN = EnumSet.of(TaskStatus.PENDING, TaskStatus.IN_PROGRESS,
            TaskStatus.ON_HOLD);

    private static final Map<TaskStatus, Set<TaskStatus>> TRANSITIONS = new EnumMap<>(TaskStatus.class);

    static {
        TRANSITIONS.put(TaskStatus.PENDING, EnumSet.of(TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED));
        TRANSITIONS.put(TaskStatus.IN_PROGRESS, EnumSet.of(TaskStatus.ON_HOLD, TaskStatus.DONE,
                TaskStatus.CANCELLED));
        TRANSITIONS.put(TaskStatus.ON_HOLD, EnumSet.of(TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED));
    }

    private ProductionRules() {
    }

    public static boolean isOpen(TaskStatus status) {
        return OPEN.contains(status);
    }

    public static boolean canMove(TaskStatus from, TaskStatus to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    /** Next statuses the user may choose; only production managers may cancel a task. */
    public static List<TaskStatus> nextStatuses(TaskStatus from, boolean canCancel) {
        return TRANSITIONS.getOrDefault(from, EnumSet.noneOf(TaskStatus.class)).stream()
                .filter(s -> canCancel || s != TaskStatus.CANCELLED).toList();
    }

    /** Holding a task or cancelling it needs a reason so the history explains the delay. */
    public static boolean noteRequired(TaskStatus to) {
        return to == TaskStatus.ON_HOLD || to == TaskStatus.CANCELLED;
    }

    /**
     * Whether work of this type can start on a garment in the given status: the garment is already in the task's
     * stage or may move into it next. Finishing work can be done at any point of production before Ready.
     */
    public static boolean canStart(TaskType type, ItemStatus garment) {
        ItemStatus stage = type.stage();
        if (stage == null) {
            return garment.ordinal() >= ItemStatus.RECEIVED.ordinal()
                    && garment.ordinal() <= ItemStatus.QUALITY_CHECK.ordinal();
        }
        return garment == stage || OrderRules.canMove(garment, stage);
    }

    /** Tasks can be planned for garments that are confirmed and not yet delivered or cancelled. */
    public static boolean canPlan(ItemStatus garment) {
        return OrderRules.inProduction(garment);
    }

    /**
     * Whether work of this type can be planned now: cutting, stitching and embroidery until the garment has passed
     * that stage; alteration only once it is fitted, inspected or ready; finishing until quality check. This keeps
     * tasks from being created for work that could never start.
     */
    public static boolean canPlan(TaskType type, ItemStatus garment) {
        if (!canPlan(garment)) {
            return false;
        }
        if (canStart(type, garment)) {
            return true;
        }
        ItemStatus stage = type.stage();
        return stage != null && type != TaskType.ALTERATION && garment.ordinal() <= stage.ordinal();
    }

    public static boolean isOverdue(TaskStatus status, LocalDate dueDate, LocalDate today) {
        return dueDate != null && dueDate.isBefore(today) && isOpen(status);
    }

    /** English label for a code, e.g. QUALITY_CHECK → "quality check". */
    public static String lower(Enum<?> value) {
        return value.name().replace('_', ' ').toLowerCase(java.util.Locale.ROOT);
    }
}
