package com.threadsandknots.catalogue;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class CatalogueDtos {

    private CatalogueDtos() {
    }

    public record GarmentTypeRequest(
            @NotBlank @Pattern(regexp = "^[A-Z][A-Z0-9_]{1,31}$") String code,
            @NotBlank @Size(max = 80) String name,
            @Min(0) @Max(10000) int displayOrder) {
    }

    public record UpdateGarmentTypeRequest(
            @NotBlank @Size(max = 80) String name,
            @Min(0) @Max(10000) int displayOrder,
            boolean active,
            long rowVersion) {
    }

    public record GarmentTypeResponse(long id, String code, String name, boolean active,
                                      int displayOrder, long rowVersion) {
        public static GarmentTypeResponse from(GarmentType g) {
            return new GarmentTypeResponse(g.getId(), g.getCode(), g.getName(), g.isActive(),
                    g.getDisplayOrder(), g.getRowVersion());
        }
    }

    public record ChoiceDto(@NotBlank @Pattern(regexp = "^[A-Z0-9_]{1,40}$") String value,
                            @NotBlank @Size(max = 60) String label) {
    }

    public record FieldRequest(
            @NotBlank @Pattern(regexp = "^[a-z][a-z0-9_]{1,39}$") String fieldKey,
            @NotBlank @Size(max = 80) String label,
            @NotNull MeasurementField.DataType dataType,
            boolean required,
            @Min(0) @Max(10000) int displayOrder,
            @DecimalMin("0") @Digits(integer = 8, fraction = 2) BigDecimal minValue,
            @DecimalMin("0") @Digits(integer = 8, fraction = 2) BigDecimal maxValue,
            @Valid @Size(max = 30) List<ChoiceDto> choices,
            boolean active) {
    }

    public record TemplateRequest(@NotEmpty @Size(max = 60) List<@Valid FieldRequest> fields, long rowVersion) {
    }

    public record FieldResponse(long id, String fieldKey, String label,
                                MeasurementField.DataType dataType, boolean required, int displayOrder,
                                BigDecimal minValue, BigDecimal maxValue, List<MeasurementField.Choice> choices,
                                boolean active) {
        public static FieldResponse from(MeasurementField f) {
            return new FieldResponse(f.getId(), f.getFieldKey(), f.getLabel(), f.getDataType(),
                    f.isRequired(), f.getDisplayOrder(), f.getMinValue(), f.getMaxValue(), f.getChoices(),
                    f.isActive());
        }
    }

    public record TemplateResponse(long templateId, GarmentTypeResponse garmentType, int revision, Instant updatedAt,
                                   long rowVersion, List<FieldResponse> fields) {
    }
}
