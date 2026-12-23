package com.threadsandknots.production;

import com.threadsandknots.order.OrderEnums.ItemStatus;

/** Codes stored in the production tables; the frontend shows English labels. */
public final class ProductionEnums {

    private ProductionEnums() {
    }

    /** Work assigned to a tailor. Each type except FINISHING belongs to the garment stage of the same name. */
    public enum TaskType {
        CUTTING(ItemStatus.CUTTING),
        STITCHING(ItemStatus.STITCHING),
        EMBROIDERY(ItemStatus.EMBROIDERY),
        ALTERATION(ItemStatus.ALTERATION),
        FINISHING(null);

        private final ItemStatus stage;

        TaskType(ItemStatus stage) {
            this.stage = stage;
        }

        /** Garment stage this work belongs to, or {@code null} for finishing work that fits any stage. */
        public ItemStatus stage() {
            return stage;
        }

        public static TaskType forStage(ItemStatus stage) {
            for (TaskType t : values()) {
                if (t.stage == stage) {
                    return t;
                }
            }
            return null;
        }
    }

    public enum TaskStatus { PENDING, IN_PROGRESS, ON_HOLD, DONE, CANCELLED }

    public enum TaskEventType { CREATED, ASSIGNED, UNASSIGNED, STATUS_CHANGED, UPDATED }

    public enum TrialStatus { SCHEDULED, COMPLETED, CANCELLED }

    public enum TrialOutcome { APPROVED, ALTERATION_NEEDED }

    public enum AlterationSource { TRIAL, QUALITY_CHECK, REQUEST }

    public enum AlterationStatus { OPEN, DONE, CANCELLED }

    public enum QcResult { PASS, FAIL }

    /** Filters for the tailor workspace. */
    public enum WorkView { OPEN, TODAY, OVERDUE, COMPLETED }
}
