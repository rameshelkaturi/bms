package com.threadsandknots.order;

import com.threadsandknots.measurement.LengthUnit;
import com.threadsandknots.order.OrderEnums.SnapshotSource;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.Immutable;

/**
 * Measurements copied for one order garment (FR-008). Never updated; the database rejects changes once the order
 * has been confirmed, so later profile edits cannot alter what production used (MR-07, MR-08).
 */
@Entity
@Immutable
@Table(name = "order_item_measurement_snapshots")
public class OrderSnapshot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_item_id", nullable = false)
    private Long orderItemId;

    @Enumerated(EnumType.STRING)
    @Column(name = "source_type", nullable = false)
    private SnapshotSource source;

    @Column(name = "source_profile_id")
    private Long sourceProfileId;

    @Column(name = "source_profile_label")
    private String sourceProfileLabel;

    @Column(name = "source_version_no")
    private Integer sourceVersionNo;

    @Column(name = "template_revision", nullable = false)
    private int templateRevision;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private LengthUnit unit;

    private String notes;

    @Column(name = "captured_by", nullable = false)
    private Long capturedBy;

    @Column(name = "captured_by_name", nullable = false)
    private String capturedByName;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @OneToMany(mappedBy = "snapshot", cascade = CascadeType.PERSIST)
    @OrderBy("displayOrder ASC, fieldKey ASC")
    private List<OrderSnapshotValue> values = new ArrayList<>();

    protected OrderSnapshot() {
    }

    public OrderSnapshot(Long orderItemId, SnapshotSource source, Long sourceProfileId, String sourceProfileLabel,
                         Integer sourceVersionNo, int templateRevision, LengthUnit unit, String notes,
                         Long capturedBy, String capturedByName) {
        this.orderItemId = orderItemId;
        this.source = source;
        this.sourceProfileId = sourceProfileId;
        this.sourceProfileLabel = sourceProfileLabel;
        this.sourceVersionNo = sourceVersionNo;
        this.templateRevision = templateRevision;
        this.unit = unit;
        this.notes = notes;
        this.capturedBy = capturedBy;
        this.capturedByName = capturedByName;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    void addValue(OrderSnapshotValue value) {
        values.add(value);
    }

    public Long getId() {
        return id;
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public SnapshotSource getSource() {
        return source;
    }

    public Long getSourceProfileId() {
        return sourceProfileId;
    }

    public String getSourceProfileLabel() {
        return sourceProfileLabel;
    }

    public Integer getSourceVersionNo() {
        return sourceVersionNo;
    }

    public int getTemplateRevision() {
        return templateRevision;
    }

    public LengthUnit getUnit() {
        return unit;
    }

    public String getNotes() {
        return notes;
    }

    public String getCapturedByName() {
        return capturedByName;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public List<OrderSnapshotValue> getValues() {
        return values;
    }
}
