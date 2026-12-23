package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.TaskEventType;
import com.threadsandknots.production.ProductionEnums.TaskStatus;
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

/** Append-only history of a task: creation, assignment changes and status changes (production history). */
@Entity
@Immutable
@Table(name = "production_task_events")
public class ProductionTaskEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "task_id", nullable = false)
    private Long taskId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false)
    private TaskEventType type;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status")
    private TaskStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status")
    private TaskStatus toStatus;

    @Column(name = "from_assignee_id")
    private Long fromAssigneeId;

    @Column(name = "from_assignee_name")
    private String fromAssigneeName;

    @Column(name = "to_assignee_id")
    private Long toAssigneeId;

    @Column(name = "to_assignee_name")
    private String toAssigneeName;

    private String note;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_name", nullable = false)
    private String actorName;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected ProductionTaskEvent() {
    }

    private ProductionTaskEvent(Long taskId, TaskEventType type, Long actorId, String actorName, String note) {
        this.taskId = taskId;
        this.type = type;
        this.actorId = actorId;
        this.actorName = actorName;
        this.note = note;
    }

    public static ProductionTaskEvent status(Long taskId, TaskStatus from, TaskStatus to, String note, Long actorId,
                                             String actorName) {
        ProductionTaskEvent e = new ProductionTaskEvent(taskId, from == null ? TaskEventType.CREATED
                : TaskEventType.STATUS_CHANGED, actorId, actorName, note);
        e.fromStatus = from;
        e.toStatus = to;
        return e;
    }

    public static ProductionTaskEvent assignment(Long taskId, Long fromId, String fromName, Long toId, String toName,
                                                 String note, Long actorId, String actorName) {
        ProductionTaskEvent e = new ProductionTaskEvent(taskId, toId == null ? TaskEventType.UNASSIGNED
                : TaskEventType.ASSIGNED, actorId, actorName, note);
        e.fromAssigneeId = fromId;
        e.fromAssigneeName = fromName;
        e.toAssigneeId = toId;
        e.toAssigneeName = toName;
        return e;
    }

    public static ProductionTaskEvent updated(Long taskId, String note, Long actorId, String actorName) {
        return new ProductionTaskEvent(taskId, TaskEventType.UPDATED, actorId, actorName, note);
    }

    @PrePersist
    void onCreate() {
        occurredAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public Long getTaskId() {
        return taskId;
    }

    public TaskEventType getType() {
        return type;
    }

    public TaskStatus getFromStatus() {
        return fromStatus;
    }

    public TaskStatus getToStatus() {
        return toStatus;
    }

    public String getFromAssigneeName() {
        return fromAssigneeName;
    }

    public String getToAssigneeName() {
        return toAssigneeName;
    }

    public String getNote() {
        return note;
    }

    public String getActorName() {
        return actorName;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
