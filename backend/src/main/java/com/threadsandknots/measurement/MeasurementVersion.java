package com.threadsandknots.measurement;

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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.Immutable;

/**
 * A saved measurement snapshot. Never updated or deleted (MR-02); the database rejects modifications as well.
 */
@Entity
@Immutable
@Table(name = "measurement_versions")
public class MeasurementVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "profile_id", nullable = false)
    private Long profileId;

    @Column(name = "version_no", nullable = false)
    private int versionNo;

    @Column(name = "template_id", nullable = false)
    private Long templateId;

    @Column(name = "template_revision", nullable = false)
    private int templateRevision;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private LengthUnit unit;

    @Column(name = "effective_date", nullable = false)
    private LocalDate effectiveDate;

    private String notes;

    @Column(name = "captured_by", nullable = false)
    private Long capturedBy;

    @Column(name = "captured_by_name", nullable = false)
    private String capturedByName;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @OneToMany(mappedBy = "version", cascade = CascadeType.PERSIST)
    @OrderBy("displayOrder ASC, fieldKey ASC")
    private List<MeasurementValue> values = new ArrayList<>();

    protected MeasurementVersion() {
    }

    public MeasurementVersion(Long profileId, int versionNo, Long templateId, int templateRevision, LengthUnit unit,
                              LocalDate effectiveDate, String notes, Long capturedBy, String capturedByName) {
        this.profileId = profileId;
        this.versionNo = versionNo;
        this.templateId = templateId;
        this.templateRevision = templateRevision;
        this.unit = unit;
        this.effectiveDate = effectiveDate;
        this.notes = notes;
        this.capturedBy = capturedBy;
        this.capturedByName = capturedByName;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public void addValue(MeasurementValidator.ValidatedValue v) {
        values.add(new MeasurementValue(this, v));
    }

    public Long getId() {
        return id;
    }

    public Long getProfileId() {
        return profileId;
    }

    public int getVersionNo() {
        return versionNo;
    }

    public int getTemplateRevision() {
        return templateRevision;
    }

    public LengthUnit getUnit() {
        return unit;
    }

    public LocalDate getEffectiveDate() {
        return effectiveDate;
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

    public List<MeasurementValue> getValues() {
        return values;
    }
}
