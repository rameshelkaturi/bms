package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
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

/** A unit of tailoring work on one garment, optionally assigned to a tailor (FR-014). */
@Entity
@Table(name = "production_tasks")
public class ProductionTask {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_item_id", nullable = false, updatable = false)
    private Long orderItemId;

    @Enumerated(EnumType.STRING)
    @Column(name = "task_type", nullable = false, updatable = false)
    private TaskType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TaskStatus status = TaskStatus.PENDING;

    @Column(name = "assigned_to")
    private Long assignedTo;

    @Column(name = "assigned_at")
    private Instant assignedAt;

    @Column(name = "due_date")
    private LocalDate dueDate;

    private String instructions;

    @Column(name = "alteration_id")
    private Long alterationId;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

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

    protected ProductionTask() {
    }

    public ProductionTask(Long orderItemId, TaskType type, Long createdBy, String createdByName) {
        this.orderItemId = orderItemId;
        this.type = type;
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

    public boolean isOpen() {
        return ProductionRules.isOpen(status);
    }

    public void assign(Long staffId) {
        assignedTo = staffId;
        assignedAt = staffId == null ? null : Instant.now();
    }

    /** Moves to a new status, stamping start and completion times (FR: record task start and completion). */
    public void moveTo(TaskStatus next) {
        if (next == TaskStatus.IN_PROGRESS && startedAt == null) {
            startedAt = Instant.now();
        }
        if (next == TaskStatus.DONE) {
            completedAt = Instant.now();
        }
        status = next;
    }

    public Long getId() {
        return id;
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public TaskType getType() {
        return type;
    }

    public TaskStatus getStatus() {
        return status;
    }

    public Long getAssignedTo() {
        return assignedTo;
    }

    public Instant getAssignedAt() {
        return assignedAt;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public void setDueDate(LocalDate dueDate) {
        this.dueDate = dueDate;
    }

    public String getInstructions() {
        return instructions;
    }

    public void setInstructions(String instructions) {
        this.instructions = instructions;
    }

    public Long getAlterationId() {
        return alterationId;
    }

    public void setAlterationId(Long alterationId) {
        this.alterationId = alterationId;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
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
