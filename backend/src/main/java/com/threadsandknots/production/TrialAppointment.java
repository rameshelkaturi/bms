package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.TrialOutcome;
import com.threadsandknots.production.ProductionEnums.TrialStatus;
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

/** A customer fitting appointment for one garment, with its outcome and feedback (FR-015). */
@Entity
@Table(name = "trial_appointments")
public class TrialAppointment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_item_id", nullable = false, updatable = false)
    private Long orderItemId;

    @Column(name = "trial_no", nullable = false, updatable = false)
    private int trialNo;

    @Column(name = "scheduled_at", nullable = false)
    private Instant scheduledAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TrialStatus status = TrialStatus.SCHEDULED;

    @Enumerated(EnumType.STRING)
    private TrialOutcome outcome;

    private String feedback;

    private String notes;

    @Column(name = "alteration_id")
    private Long alterationId;

    @Column(name = "recorded_by")
    private Long recordedBy;

    @Column(name = "recorded_by_name")
    private String recordedByName;

    @Column(name = "recorded_at")
    private Instant recordedAt;

    @Column(name = "cancellation_reason")
    private String cancellationReason;

    @Column(name = "created_by", updatable = false)
    private Long createdBy;

    @Column(name = "created_by_name", nullable = false, updatable = false)
    private String createdByName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "row_version", nullable = false)
    private long rowVersion;

    protected TrialAppointment() {
    }

    public TrialAppointment(Long orderItemId, int trialNo, Instant scheduledAt, String notes, Long createdBy,
                            String createdByName) {
        this.orderItemId = orderItemId;
        this.trialNo = trialNo;
        this.scheduledAt = scheduledAt;
        this.notes = notes;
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

    public void reschedule(Instant at, String notes) {
        this.scheduledAt = at;
        this.notes = notes;
    }

    public void complete(TrialOutcome outcome, String feedback, Long actorId, String actorName) {
        this.status = TrialStatus.COMPLETED;
        this.outcome = outcome;
        this.feedback = feedback;
        this.recordedBy = actorId;
        this.recordedByName = actorName;
        this.recordedAt = Instant.now();
    }

    public void cancel(String reason) {
        this.status = TrialStatus.CANCELLED;
        this.cancellationReason = reason;
    }

    public Long getId() {
        return id;
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public int getTrialNo() {
        return trialNo;
    }

    public Instant getScheduledAt() {
        return scheduledAt;
    }

    public TrialStatus getStatus() {
        return status;
    }

    public TrialOutcome getOutcome() {
        return outcome;
    }

    public String getFeedback() {
        return feedback;
    }

    public String getNotes() {
        return notes;
    }

    public Long getAlterationId() {
        return alterationId;
    }

    public void setAlterationId(Long alterationId) {
        this.alterationId = alterationId;
    }

    public String getRecordedByName() {
        return recordedByName;
    }

    public Instant getRecordedAt() {
        return recordedAt;
    }

    public String getCancellationReason() {
        return cancellationReason;
    }

    public String getCreatedByName() {
        return createdByName;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public long getRowVersion() {
        return rowVersion;
    }
}
