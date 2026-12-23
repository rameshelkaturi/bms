package com.threadsandknots.production;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/** Configuration of one garment production stage (FR-013, FR-030). */
@Entity
@Table(name = "production_stages")
public class ProductionStage {

    @Id
    @Enumerated(EnumType.STRING)
    private ItemStatus code;

    @Column(nullable = false, updatable = false)
    private boolean optional;

    @Column(nullable = false)
    private boolean enabled;

    @Column(name = "display_order", nullable = false, updatable = false)
    private int displayOrder;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    @Column(name = "row_version", nullable = false)
    private long rowVersion;

    protected ProductionStage() {
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public void setEnabled(boolean enabled, Long actorId) {
        this.enabled = enabled;
        this.updatedBy = actorId;
    }

    public ItemStatus getCode() {
        return code;
    }

    public boolean isOptional() {
        return optional;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public long getRowVersion() {
        return rowVersion;
    }
}
