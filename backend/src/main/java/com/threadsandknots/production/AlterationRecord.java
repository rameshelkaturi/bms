package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.AlterationSource;
import com.threadsandknots.production.ProductionEnums.AlterationStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Corrective work on a garment (FR-016). Opens when the garment enters the Alteration stage and closes when it
 * leaves it, so the garment's alteration history is always complete.
 */
@Entity
@Table(name = "alteration_records")
public class AlterationRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_item_id", nullable = false, updatable = false)
    private Long orderItemId;

    @Column(name = "alteration_no", nullable = false, updatable = false)
    private int alterationNo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private AlterationSource source;

    @Column(name = "trial_id")
    private Long trialId;

    @Column(name = "quality_check_id")
    private Long qualityCheckId;

    @Column(nullable = false)
    private String reason;

    private String instructions;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AlterationStatus status = AlterationStatus.OPEN;

    @Column(name = "created_by", updatable = false)
    private Long createdBy;

    @Column(name = "created_by_name", nullable = false, updatable = false)
    private String createdByName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "closed_by_name")
    private String closedByName;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "row_version", nullable = false)
    private long rowVersion;

    protected AlterationRecord() {
    }

    public AlterationRecord(Long orderItemId, int alterationNo, AlterationSource source, String reason,
                            Long createdBy, String createdByName) {
        this.orderItemId = orderItemId;
        this.alterationNo = alterationNo;
        this.source = source;
        this.reason = reason;
        this.createdBy = createdBy;
        this.createdByName = createdByName;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public void close(AlterationStatus outcome, String actorName) {
        status = outcome;
        closedAt = Instant.now();
        closedByName = actorName;
    }

    public void plan(String instructions, LocalDate dueDate) {
        this.instructions = instructions;
        this.dueDate = dueDate;
    }

    public Long getId() {
        return id;
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public int getAlterationNo() {
        return alterationNo;
    }

    public AlterationSource getSource() {
        return source;
    }

    public Long getTrialId() {
        return trialId;
    }

    public void setTrialId(Long trialId) {
        this.trialId = trialId;
    }

    public Long getQualityCheckId() {
        return qualityCheckId;
    }

    public void setQualityCheckId(Long qualityCheckId) {
        this.qualityCheckId = qualityCheckId;
    }

    public String getReason() {
        return reason;
    }

    public String getInstructions() {
        return instructions;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public AlterationStatus getStatus() {
        return status;
    }

    public String getCreatedByName() {
        return createdByName;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getClosedAt() {
        return closedAt;
    }

    public String getClosedByName() {
        return closedByName;
    }
}
