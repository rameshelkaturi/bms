package com.threadsandknots.production;

import com.threadsandknots.production.ProductionEnums.QcResult;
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
import java.util.List;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Immutable inspection record (FR-017): checklist, defects, reviewer and approval time. */
@Entity
@Immutable
@Table(name = "quality_checks")
public class QualityCheck {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_item_id", nullable = false)
    private Long orderItemId;

    @Column(name = "check_no", nullable = false)
    private int checkNo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private QcResult result;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private List<ProductionDtos.ChecklistItem> checklist;

    private String defects;

    private String notes;

    @Column(name = "reviewer_id")
    private Long reviewerId;

    @Column(name = "reviewer_name", nullable = false)
    private String reviewerName;

    @Column(name = "checked_at", nullable = false)
    private Instant checkedAt;

    protected QualityCheck() {
    }

    public QualityCheck(Long orderItemId, int checkNo, QcResult result, List<ProductionDtos.ChecklistItem> checklist,
                        String defects, String notes, Long reviewerId, String reviewerName) {
        this.orderItemId = orderItemId;
        this.checkNo = checkNo;
        this.result = result;
        this.checklist = List.copyOf(checklist);
        this.defects = defects;
        this.notes = notes;
        this.reviewerId = reviewerId;
        this.reviewerName = reviewerName;
    }

    @PrePersist
    void onCreate() {
        checkedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public int getCheckNo() {
        return checkNo;
    }

    public QcResult getResult() {
        return result;
    }

    public List<ProductionDtos.ChecklistItem> getChecklist() {
        return checklist == null ? List.of() : checklist;
    }

    public String getDefects() {
        return defects;
    }

    public String getNotes() {
        return notes;
    }

    public String getReviewerName() {
        return reviewerName;
    }

    public Instant getCheckedAt() {
        return checkedAt;
    }
}
