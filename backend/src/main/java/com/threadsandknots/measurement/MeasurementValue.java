package com.threadsandknots.measurement;

import com.threadsandknots.catalogue.MeasurementField.DataType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import org.hibernate.annotations.Immutable;

/**
 * Value captured in a version. Labels and type are copied so history stays readable after template edits (MR-03).
 */
@Entity
@Immutable
@Table(name = "measurement_values")
public class MeasurementValue {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "version_id", nullable = false)
    private MeasurementVersion version;

    @Column(name = "field_key", nullable = false)
    private String fieldKey;

    @Column(name = "label", nullable = false)
    private String label;

    @Enumerated(EnumType.STRING)
    @Column(name = "data_type", nullable = false)
    private DataType dataType;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    @Column(name = "number_value")
    private BigDecimal numberValue;

    @Enumerated(EnumType.STRING)
    private LengthUnit unit;

    @Column(name = "normalized_cm")
    private BigDecimal normalizedCm;

    @Column(name = "text_value")
    private String textValue;

    @Column(name = "boolean_value")
    private Boolean booleanValue;

    protected MeasurementValue() {
    }

    MeasurementValue(MeasurementVersion version, MeasurementValidator.ValidatedValue v) {
        this.version = version;
        this.fieldKey = v.fieldKey();
        this.label = v.label();
        this.dataType = v.dataType();
        this.displayOrder = v.displayOrder();
        this.numberValue = v.numberValue();
        this.unit = v.unit();
        this.normalizedCm = v.normalizedCm();
        this.textValue = v.textValue();
        this.booleanValue = v.booleanValue();
    }

    public String getFieldKey() {
        return fieldKey;
    }

    public String getLabel() {
        return label;
    }

    public DataType getDataType() {
        return dataType;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }

    public BigDecimal getNumberValue() {
        return numberValue;
    }

    public LengthUnit getUnit() {
        return unit;
    }

    public BigDecimal getNormalizedCm() {
        return normalizedCm;
    }

    public String getTextValue() {
        return textValue;
    }

    public Boolean getBooleanValue() {
        return booleanValue;
    }
}
