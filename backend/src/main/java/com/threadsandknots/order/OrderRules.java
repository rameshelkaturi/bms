package com.threadsandknots.order;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.OrderStatus;
import com.threadsandknots.order.OrderEnums.PaymentStatus;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Collection;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Garment production lifecycle (SRS 2.6) and the rules that derive order-level state from garments.
 * Order status and garment status are deliberately separate: an order stays open until every active garment is
 * delivered.
 */
public final class OrderRules {

    private static final Map<ItemStatus, Set<ItemStatus>> TRANSITIONS = new EnumMap<>(ItemStatus.class);

    /** Stages that can be switched off in production settings. */
    public static final Set<ItemStatus> OPTIONAL_STAGES = EnumSet.of(ItemStatus.EMBROIDERY, ItemStatus.TRIAL);

    static {
        TRANSITIONS.put(ItemStatus.RECEIVED, EnumSet.of(ItemStatus.CUTTING));
        // Embroidery / external work can happen on cut panels or on the stitched garment.
        TRANSITIONS.put(ItemStatus.CUTTING, EnumSet.of(ItemStatus.STITCHING, ItemStatus.EMBROIDERY));
        TRANSITIONS.put(ItemStatus.STITCHING, EnumSet.of(ItemStatus.EMBROIDERY, ItemStatus.TRIAL,
                ItemStatus.QUALITY_CHECK));
        TRANSITIONS.put(ItemStatus.EMBROIDERY, EnumSet.of(ItemStatus.STITCHING, ItemStatus.TRIAL,
                ItemStatus.QUALITY_CHECK));
        TRANSITIONS.put(ItemStatus.TRIAL, EnumSet.of(ItemStatus.ALTERATION, ItemStatus.QUALITY_CHECK));
        TRANSITIONS.put(ItemStatus.ALTERATION, EnumSet.of(ItemStatus.TRIAL, ItemStatus.QUALITY_CHECK));
        TRANSITIONS.put(ItemStatus.QUALITY_CHECK, EnumSet.of(ItemStatus.READY, ItemStatus.ALTERATION));
        TRANSITIONS.put(ItemStatus.READY, EnumSet.of(ItemStatus.DELIVERED, ItemStatus.ALTERATION));
    }

    private OrderRules() {
    }

    /** Statuses a garment may move to next, in lifecycle order. */
    public static List<ItemStatus> nextStatuses(ItemStatus from) {
        return nextStatuses(from, Set.of());
    }

    /** Next statuses, leaving out optional stages that are switched off. */
    public static List<ItemStatus> nextStatuses(ItemStatus from, Set<ItemStatus> disabled) {
        return TRANSITIONS.getOrDefault(from, EnumSet.noneOf(ItemStatus.class)).stream()
                .filter(s -> !disabled.contains(s)).toList();
    }

    public static boolean canMove(ItemStatus from, ItemStatus to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    /** Garment is confirmed and still being made or waiting for delivery. */
    public static boolean inProduction(ItemStatus status) {
        return status.ordinal() >= ItemStatus.RECEIVED.ordinal() && status.ordinal() <= ItemStatus.READY.ordinal();
    }

    /** Measurements may be replaced only before cutting starts. */
    public static boolean measurementsEditable(ItemStatus status) {
        return status == ItemStatus.DRAFT || status == ItemStatus.RECEIVED;
    }

    public static boolean isClosed(ItemStatus status) {
        return status == ItemStatus.DELIVERED || status == ItemStatus.CANCELLED;
    }

    /** A garment is overdue when its due date has passed and it is still in production. */
    public static boolean isOverdue(ItemStatus status, LocalDate dueDate, LocalDate today) {
        return dueDate != null && dueDate.isBefore(today) && status.ordinal() >= ItemStatus.RECEIVED.ordinal()
                && status.ordinal() <= ItemStatus.QUALITY_CHECK.ordinal();
    }

    /** An order is overdue when its promised delivery date has passed and it is not yet delivered. */
    public static boolean isOverdue(OrderStatus status, LocalDate promisedDate, LocalDate today) {
        return promisedDate != null && promisedDate.isBefore(today)
                && (status == OrderStatus.CONFIRMED || status == OrderStatus.IN_PROGRESS
                || status == OrderStatus.READY);
    }

    /** Status of a confirmed, non-cancelled order, derived from its active (non-cancelled) garments. */
    public static OrderStatus deriveStatus(Collection<ItemStatus> garments) {
        List<ItemStatus> active = garments.stream().filter(s -> s != ItemStatus.CANCELLED).toList();
        if (active.isEmpty()) {
            return OrderStatus.CONFIRMED;
        }
        if (active.stream().allMatch(s -> s == ItemStatus.DELIVERED)) {
            return OrderStatus.DELIVERED;
        }
        if (active.stream().allMatch(s -> s == ItemStatus.READY || s == ItemStatus.DELIVERED)) {
            return OrderStatus.READY;
        }
        if (active.stream().anyMatch(s -> s != ItemStatus.RECEIVED && s != ItemStatus.DRAFT)) {
            return OrderStatus.IN_PROGRESS;
        }
        return OrderStatus.CONFIRMED;
    }

    public static BigDecimal money(BigDecimal value) {
        return value == null ? BigDecimal.ZERO.setScale(2) : value.setScale(2, RoundingMode.HALF_UP);
    }

    public static BigDecimal lineTotal(int quantity, BigDecimal unitPrice) {
        return money(unitPrice).multiply(BigDecimal.valueOf(quantity));
    }

    public static PaymentStatus paymentStatus(BigDecimal total, BigDecimal paid) {
        if (paid.signum() == 0) {
            return total.signum() == 0 ? PaymentStatus.PAID : PaymentStatus.UNPAID;
        }
        return paid.compareTo(total) >= 0 ? PaymentStatus.PAID : PaymentStatus.PARTIALLY_PAID;
    }
}
