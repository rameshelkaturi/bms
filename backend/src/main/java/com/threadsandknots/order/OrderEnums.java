package com.threadsandknots.order;

/** Language-neutral codes stored in the database; the frontend shows the English labels. */
public final class OrderEnums {

    private OrderEnums() {
    }

    public enum Channel { WALK_IN, ONLINE }

    public enum Priority { NORMAL, HIGH, URGENT }

    public enum OrderStatus { DRAFT, CONFIRMED, IN_PROGRESS, READY, DELIVERED, CANCELLED }

    /** Declaration order is the production lifecycle order. EMBROIDERY (embroidery / external work) is optional. */
    public enum ItemStatus {
        DRAFT, RECEIVED, CUTTING, STITCHING, EMBROIDERY, TRIAL, ALTERATION, QUALITY_CHECK, READY, DELIVERED, CANCELLED
    }

    public enum SnapshotSource { PROFILE_VERSION, ORDER_ONLY }

    public enum PaymentType { ADVANCE, PARTIAL, FINAL }

    public enum PaymentMethod { CASH, UPI, CARD, BANK_TRANSFER }

    public enum PaymentStatus { UNPAID, PARTIALLY_PAID, PAID }
}
