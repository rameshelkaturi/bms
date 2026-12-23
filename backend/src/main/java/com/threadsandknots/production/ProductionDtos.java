package com.threadsandknots.production;

import com.threadsandknots.measurement.LengthUnit;
import com.threadsandknots.measurement.MeasurementDtos;
import com.threadsandknots.order.OrderDtos;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.Priority;
import com.threadsandknots.production.ProductionEnums.AlterationSource;
import com.threadsandknots.production.ProductionEnums.AlterationStatus;
import com.threadsandknots.production.ProductionEnums.QcResult;
import com.threadsandknots.production.ProductionEnums.TaskEventType;
import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
import com.threadsandknots.production.ProductionEnums.TrialOutcome;
import com.threadsandknots.production.ProductionEnums.TrialStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class ProductionDtos {

    private ProductionDtos() {
    }

    // ---- Requests ----

    public record CreateTaskRequest(@NotNull Long orderItemId,
                                    @NotNull TaskType type,
                                    Long assigneeId,
                                    LocalDate dueDate,
                                    @Size(max = 2000) String instructions) {
    }

    public record UpdateTaskRequest(LocalDate dueDate, @Size(max = 2000) String instructions, long rowVersion) {
    }

    /** {@code assigneeId} null removes the assignment (only for tasks that haven't started). */
    public record AssignTaskRequest(Long assigneeId, @Size(max = 500) String note, long rowVersion) {
    }

    public record TaskStatusRequest(@NotNull TaskStatus status, @Size(max = 500) String note, long rowVersion) {
    }

    /** Alteration details; a task is created when a tailor is chosen. */
    public record AlterationPlan(@Size(max = 2000) String instructions, LocalDate dueDate, Long assigneeId) {
    }

    /** Local date-time in the boutique's time zone. */
    public record ScheduleTrialRequest(@NotNull LocalDateTime scheduledAt, @Size(max = 500) String notes) {
    }

    public record RescheduleTrialRequest(@NotNull LocalDateTime scheduledAt, @Size(max = 500) String notes,
                                         long rowVersion) {
    }

    public record CancelTrialRequest(@NotBlank @Size(max = 500) String reason, long rowVersion) {
    }

    public record TrialResultRequest(@NotNull TrialOutcome outcome,
                                     @Size(max = 2000) String feedback,
                                     @Valid AlterationPlan alteration,
                                     LocalDateTime retrialAt,
                                     long rowVersion) {
    }

    public record CreateAlterationRequest(@NotBlank @Size(max = 500) String reason,
                                          @Size(max = 2000) String instructions,
                                          LocalDate dueDate,
                                          Long assigneeId,
                                          long itemRowVersion) {
    }

    public record ChecklistItem(@NotBlank @Size(max = 120) String label, boolean passed) {
    }

    public record QualityCheckRequest(@NotNull QcResult result,
                                      @Size(max = 20) List<@Valid ChecklistItem> checklist,
                                      @Size(max = 1000) String defects,
                                      @Size(max = 500) String notes,
                                      @Valid AlterationPlan alteration,
                                      long itemRowVersion) {
    }

    public record StageUpdateRequest(boolean enabled, long rowVersion) {
    }

    // ---- Responses ----

    /** The garment a task, trial or card belongs to. {@code customerName} is shown only to users who may see customers. */
    public record GarmentRef(long orderId, String orderNumber, long itemId, String garmentCode, long garmentTypeId,
                             String garmentTypeName, int quantity, ItemStatus status, LocalDate dueDate,
                             Priority priority, boolean overdue, long customerId, String customerCode,
                             String customerName) {
    }

    public record TaskResponse(long id, TaskType type, TaskStatus status, Long assigneeId, String assigneeName,
                               Instant assignedAt, LocalDate dueDate, boolean overdue, String instructions,
                               Long alterationId, Instant startedAt, Instant completedAt, String createdByName,
                               Instant createdAt, List<TaskStatus> nextStatuses, long rowVersion,
                               GarmentRef garment) {
    }

    public record TaskEventResponse(long id, long taskId, TaskType taskType, TaskEventType type,
                                    TaskStatus fromStatus, TaskStatus toStatus, String fromAssigneeName,
                                    String toAssigneeName, String note, String actorName, Instant occurredAt) {
    }

    public record TrialResponse(long id, int trialNo, Instant scheduledAt, TrialStatus status, TrialOutcome outcome,
                                String feedback, String notes, Long alterationId, String recordedByName,
                                Instant recordedAt, String cancellationReason, String createdByName,
                                Instant createdAt, long rowVersion, GarmentRef garment) {
    }

    public record AlterationResponse(long id, int alterationNo, AlterationSource source, Long trialId,
                                     Long qualityCheckId, String reason, String instructions, LocalDate dueDate,
                                     AlterationStatus status, String createdByName, Instant createdAt,
                                     Instant closedAt, String closedByName, Long taskId, String assigneeName,
                                     TaskStatus taskStatus) {
    }

    public record QualityCheckResponse(long id, int checkNo, QcResult result, List<ChecklistItem> checklist,
                                       String defects, String notes, String reviewerName, Instant checkedAt) {
    }

    /** Everything about one garment's production, for the garment page (UX-09). */
    public record GarmentProduction(List<TaskResponse> tasks, List<TaskEventResponse> events,
                                    List<TrialResponse> trials, List<AlterationResponse> alterations,
                                    List<QualityCheckResponse> qualityChecks, List<TaskType> plannableTypes) {
    }

    public record StageResponse(ItemStatus code, boolean optional, boolean enabled, int displayOrder,
                                Instant updatedAt, long rowVersion) {
    }

    public record CardTask(long id, TaskType type, TaskStatus status, String assigneeName) {
    }

    public record BoardCard(GarmentRef garment, Instant statusChangedAt, List<ItemStatus> nextStatuses,
                            long itemRowVersion, List<CardTask> openTasks, Instant nextTrialAt) {
    }

    public record BoardColumn(ItemStatus stage, int count, List<BoardCard> cards) {
    }

    public record Board(List<BoardColumn> columns, int total, boolean truncated) {
    }

    public record Assignee(long id, String fullName, String role, int openTasks, int inProgress, int overdue) {
    }

    public record WorkloadSummary(long staffId, String fullName, String role, int open, int pending, int inProgress,
                                  int onHold, int overdue, int dueToday, int completedLast7Days,
                                  Double averageHoursToComplete) {
    }

    public record WorkloadDetail(WorkloadSummary summary, List<TaskResponse> openTasks,
                                 List<TaskResponse> recentlyCompleted) {
    }

    public record JobMeasurement(LengthUnit unit, String notes, List<MeasurementDtos.ValueResponse> values) {
    }

    /** A tailor's view of an assigned task (UX-11): what to make, never prices or payments. */
    public record JobDetail(TaskResponse task, OrderDtos.DesignResponse design, boolean measurementsNotRequired,
                            JobMeasurement measurement, List<OrderDtos.AttachmentResponse> references,
                            AlterationResponse alteration, List<TaskEventResponse> history) {
    }
}
