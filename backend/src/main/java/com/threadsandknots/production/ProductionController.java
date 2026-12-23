package com.threadsandknots.production;

import com.threadsandknots.common.PageResponse;
import com.threadsandknots.order.OrderAttachment;
import com.threadsandknots.order.OrderAttachmentService;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.Priority;
import com.threadsandknots.production.ProductionEnums.TaskType;
import com.threadsandknots.production.ProductionEnums.TrialStatus;
import com.threadsandknots.production.ProductionEnums.WorkView;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Production APIs (SRS 4.5): board, tasks, assignments, workloads, trial calendar and the tailor workspace. */
@RestController
@RequestMapping("/api/v1/production")
public class ProductionController {

    private final ProductionQueryService queries;
    private final TaskService taskService;
    private final ProductionGuard stages;

    public ProductionController(ProductionQueryService queries, TaskService taskService, ProductionGuard stages) {
        this.queries = queries;
        this.taskService = taskService;
        this.stages = stages;
    }

    @GetMapping("/board")
    @PreAuthorize("hasAuthority('PRODUCTION_VIEW')")
    public ProductionDtos.Board board(@RequestParam(required = false) Long garmentTypeId,
                                      @RequestParam(required = false) Priority priority,
                                      @RequestParam(required = false) Long assigneeId,
                                      @RequestParam(defaultValue = "false") boolean overdue,
                                      @RequestParam(required = false)
                                      @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueBy,
                                      @RequestParam(required = false) String q) {
        return queries.board(garmentTypeId, priority, assigneeId, overdue, dueBy, q);
    }

    /** {@code status} is a task status, {@code OPEN} (default) or {@code ALL}. */
    @GetMapping("/tasks")
    @PreAuthorize("hasAuthority('PRODUCTION_VIEW')")
    public PageResponse<ProductionDtos.TaskResponse> tasks(@RequestParam(required = false) String status,
                                                           @RequestParam(required = false) TaskType type,
                                                           @RequestParam(required = false) Long assigneeId,
                                                           @RequestParam(defaultValue = "false") boolean unassigned,
                                                           @RequestParam(defaultValue = "false") boolean overdue,
                                                           @RequestParam(required = false) Long itemId,
                                                           @RequestParam(defaultValue = "0") int page,
                                                           @RequestParam(defaultValue = "25") int size) {
        return queries.tasks(status, type, assigneeId, unassigned, overdue, itemId, page, size);
    }

    @PostMapping("/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.TaskResponse createTask(@Valid @RequestBody ProductionDtos.CreateTaskRequest body) {
        return taskService.create(body);
    }

    @PutMapping("/tasks/{id}")
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.TaskResponse updateTask(@PathVariable long id,
                                                  @Valid @RequestBody ProductionDtos.UpdateTaskRequest body) {
        return taskService.update(id, body);
    }

    @PutMapping("/tasks/{id}/assign")
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.TaskResponse assign(@PathVariable long id,
                                              @Valid @RequestBody ProductionDtos.AssignTaskRequest body) {
        return taskService.assign(id, body);
    }

    /** Managers update any task; tailors update only their own (and can't cancel). */
    @PatchMapping("/tasks/{id}/status")
    @PreAuthorize("hasAnyAuthority('PRODUCTION_MANAGE', 'PRODUCTION_OWN_WORK')")
    public ProductionDtos.TaskResponse changeStatus(@PathVariable long id,
                                                    @Valid @RequestBody ProductionDtos.TaskStatusRequest body) {
        return taskService.changeStatus(id, body);
    }

    @GetMapping("/workload")
    @PreAuthorize("hasAnyAuthority('PRODUCTION_VIEW', 'PRODUCTION_MANAGE')")
    public List<ProductionDtos.WorkloadSummary> workload() {
        return queries.workload();
    }

    /** One tailor's load; tailors may see their own. */
    @GetMapping("/tailors/{id}/workload")
    @PreAuthorize("hasAnyAuthority('PRODUCTION_VIEW', 'PRODUCTION_OWN_WORK')")
    public ProductionDtos.WorkloadDetail tailorWorkload(@PathVariable long id) {
        return queries.tailorWorkload(id);
    }

    @GetMapping("/trials")
    @PreAuthorize("hasAuthority('PRODUCTION_VIEW')")
    public List<ProductionDtos.TrialResponse> trials(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) TrialStatus status) {
        return queries.trials(from, to, status);
    }

    @GetMapping("/my-work")
    @PreAuthorize("hasAuthority('PRODUCTION_OWN_WORK')")
    public List<ProductionDtos.TaskResponse> myWork(@RequestParam(defaultValue = "OPEN") WorkView view) {
        return queries.myWork(view);
    }

    @GetMapping("/my-work/tasks/{taskId}")
    @PreAuthorize("hasAuthority('PRODUCTION_OWN_WORK')")
    public ProductionDtos.JobDetail job(@PathVariable long taskId) {
        return queries.job(taskId);
    }

    @GetMapping("/my-work/tasks/{taskId}/attachments/{attachmentId}/content")
    @PreAuthorize("hasAuthority('PRODUCTION_OWN_WORK')")
    public ResponseEntity<byte[]> jobAttachment(@PathVariable long taskId, @PathVariable long attachmentId) {
        OrderAttachmentService.Content content = queries.jobAttachment(taskId, attachmentId);
        OrderAttachment a = content.attachment();
        boolean image = OrderAttachmentService.isImage(a.getContentType());
        ContentDisposition disposition = (image ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(a.getFileName(), StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(a.getContentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate())
                .body(content.bytes());
    }

    @GetMapping("/stages")
    public List<ProductionDtos.StageResponse> stages() {
        return stages.stages();
    }

    @PutMapping("/stages/{code}")
    @PreAuthorize("hasAuthority('CATALOGUE_MANAGE')")
    public ProductionDtos.StageResponse updateStage(@PathVariable ItemStatus code,
                                                    @Valid @RequestBody ProductionDtos.StageUpdateRequest body) {
        return stages.updateStage(code, body);
    }
}
