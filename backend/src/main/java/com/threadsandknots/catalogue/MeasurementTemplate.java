package com.threadsandknots.catalogue;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "measurement_templates")
public class MeasurementTemplate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "garment_type_id", nullable = false, updatable = false)
    private Long garmentTypeId;

    @Column(nullable = false)
    private int revision = 1;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    @Column(name = "row_version", nullable = false)
    private long rowVersion;

    @OneToMany(mappedBy = "template", cascade = CascadeType.ALL)
    @OrderBy("displayOrder ASC, id ASC")
    private List<MeasurementField> fields = new ArrayList<>();

    protected MeasurementTemplate() {
    }

    public MeasurementTemplate(Long garmentTypeId) {
        this.garmentTypeId = garmentTypeId;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public void bumpRevision(Long actorId) {
        revision++;
        updatedBy = actorId;
    }

    public Long getId() {
        return id;
    }

    public Long getGarmentTypeId() {
        return garmentTypeId;
    }

    public int getRevision() {
        return revision;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public long getRowVersion() {
        return rowVersion;
    }

    public List<MeasurementField> getFields() {
        return fields;
    }
}
