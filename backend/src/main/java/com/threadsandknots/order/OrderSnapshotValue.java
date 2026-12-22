package com.threadsandknots.order;

import com.threadsandknots.catalogue.MeasurementField.DataType;
import com.threadsandknots.measurement.LengthUnit;
import com.threadsandknots.measurement.MeasurementDtos;
import com.threadsandknots.measurement.MeasurementValidator;
import com.threadsandknots.measurement.MeasurementValue;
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

/** One copied measurement value; label and type are copied so the snapshot reads the same forever. */
@Entity
@Immutable
@Table(name = "order_item_measurement_values")
public class OrderSnapshotValue {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "snapshot_id", nullable = false)
    private OrderSnapshot snapshot;

    @Column(name = "field_key", nullable = false)
    private String fieldKey;

    @Column(nullable = false)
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

    protected OrderSnapshotValue() {
    }

    private OrderSnapshotValue(OrderSnapshot snapshot, String fieldKey, String label, DataType dataType,
                               int displayOrder, BigDecimal numberValue, LengthUnit unit, BigDecimal normalizedCm,
                               String textValue, Boolean booleanValue) {
        this.snapshot = snapshot;
        this.fieldKey = fieldKey;
        this.label = label;
        this.dataType = dataType;
        this.displayOrder = displayOrder;
        this.numberValue = numberValue;
        this.unit = unit;
        this.normalizedCm = normalizedCm;
        this.textValue = textValue;
        this.booleanValue = booleanValue;
    }

    static OrderSnapshotValue copyOf(OrderSnapshot snapshot, MeasurementValue v) {
        return new OrderSnapshotValue(snapshot, v.getFieldKey(), v.getLabel(), v.getDataType(), v.getDisplayOrder(),
                v.getNumberValue(), v.getUnit(), v.getNormalizedCm(), v.getTextValue(), v.getBooleanValue());
    }

    static OrderSnapshotValue of(OrderSnapshot snapshot, MeasurementValidator.ValidatedValue v) {
        return new OrderSnapshotValue(snapshot, v.fieldKey(), v.label(), v.dataType(), v.displayOrder(),
                v.numberValue(), v.unit(), v.normalizedCm(), v.textValue(), v.booleanValue());
    }

    public MeasurementDtos.ValueResponse toResponse() {
        return new MeasurementDtos.ValueResponse(fieldKey, label, dataType, displayOrder, numberValue, unit,
                normalizedCm, textValue, booleanValue);
    }

    public String getFieldKey() {
        return fieldKey;
    }

    public BigDecimal getNormalizedCm() {
        return normalizedCm;
    }

    public BigDecimal getNumberValue() {
        return numberValue;
    }
}
