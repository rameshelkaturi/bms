package com.threadsandknots.order;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.security.CurrentStaff;
import java.util.Set;

/**
 * Production rules that take part in every garment status change. Implemented by the production module, so the
 * order module stays independent of production tables.
 */
public interface ProductionGate {

    /** Optional stages that are switched off; garments can't move into them. */
    Set<ItemStatus> disabledStages();

    /** Throws when production records block the move, for example an unfinished task for the stage being left. */
    void checkMove(OrderItem item, ItemStatus from, ItemStatus to);

    /**
     * Keeps alteration and quality-check records in step with a status change that has just been saved.
     *
     * @param recordsHandled the caller already wrote the detailed quality-check record for this move
     */
    void afterMove(Order order, OrderItem item, ItemStatus from, ItemStatus to, String note, CurrentStaff actor,
                   boolean recordsHandled);
}
