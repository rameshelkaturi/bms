package com.threadsandknots.order;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.Immutable;

/** Append-only garment status change (production history). */
@Entity
@Immutable
@Table(name = "order_item_status_history")
public class ItemStatusChange {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_item_id", nullable = false)
    private Long orderItemId;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status")
    private ItemStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false)
    private ItemStatus toStatus;

    private String note;

    @Column(name = "changed_by")
    private Long changedBy;

    @Column(name = "changed_by_name", nullable = false)
    private String changedByName;

    @Column(name = "changed_at", nullable = false)
    private Instant changedAt;

    protected ItemStatusChange() {
    }

    public ItemStatusChange(Long orderItemId, ItemStatus fromStatus, ItemStatus toStatus, String note,
                            Long changedBy, String changedByName) {
        this.orderItemId = orderItemId;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.note = note;
        this.changedBy = changedBy;
        this.changedByName = changedByName;
    }

    @PrePersist
    void onCreate() {
        changedAt = Instant.now();
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public ItemStatus getFromStatus() {
        return fromStatus;
    }

    public ItemStatus getToStatus() {
        return toStatus;
    }

    public String getNote() {
        return note;
    }

    public String getChangedByName() {
        return changedByName;
    }

    public Instant getChangedAt() {
        return changedAt;
    }
}
