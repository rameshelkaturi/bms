package com.threadsandknots.measurement;

import com.fasterxml.jackson.databind.JsonNode;
import com.threadsandknots.catalogue.MeasurementField.DataType;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class MeasurementDtos {

    private MeasurementDtos() {
    }

    public record CreateProfileRequest(@NotNull Long garmentTypeId,
                                       @NotBlank @Size(max = 80) String label,
                                       @Size(max = 200) String fitContext) {
    }

    public record UpdateProfileRequest(@NotBlank @Size(max = 80) String label,
                                       @Size(max = 200) String fitContext,
                                       boolean active,
                                       long rowVersion) {
    }

    public record CreateVersionRequest(@Min(0) int basedOnVersionNo,
                                       @NotNull LengthUnit unit,
                                       @NotNull LocalDate effectiveDate,
                                       @Size(max = 2000) String notes,
                                       @NotEmpty @Size(max = 60) Map<String, JsonNode> values) {
    }

    public record VersionSummary(int versionNo, LocalDate effectiveDate, LengthUnit unit, int templateRevision,
                                 String capturedByName, Instant createdAt) {
        static VersionSummary from(MeasurementVersion v) {
            return new VersionSummary(v.getVersionNo(), v.getEffectiveDate(), v.getUnit(), v.getTemplateRevision(),
                    v.getCapturedByName(), v.getCreatedAt());
        }
    }

    public record ValueResponse(String fieldKey, String label, DataType dataType, int displayOrder,
                                BigDecimal numberValue, LengthUnit unit, BigDecimal normalizedCm, String textValue,
                                Boolean booleanValue) {
        static ValueResponse from(MeasurementValue v) {
            return new ValueResponse(v.getFieldKey(), v.getLabel(), v.getDataType(),
                    v.getDisplayOrder(), v.getNumberValue(), v.getUnit(), v.getNormalizedCm(), v.getTextValue(),
                    v.getBooleanValue());
        }
    }

    public record VersionResponse(long profileId, int versionNo, LocalDate effectiveDate, LengthUnit unit,
                                  int templateRevision, String notes, String capturedByName, Instant createdAt,
                                  List<ValueResponse> values) {
        static VersionResponse from(MeasurementVersion v) {
            return new VersionResponse(v.getProfileId(), v.getVersionNo(), v.getEffectiveDate(), v.getUnit(),
                    v.getTemplateRevision(), v.getNotes(), v.getCapturedByName(), v.getCreatedAt(),
                    v.getValues().stream().map(ValueResponse::from).toList());
        }
    }

    public record ProfileResponse(long id, long customerId, long garmentTypeId, String garmentTypeCode,
                                  String garmentTypeName, String label, String fitContext,
                                  boolean active, int latestVersionNo, VersionSummary latestVersion,
                                  Instant updatedAt, long rowVersion) {
    }

    public record ProfileDetailResponse(ProfileResponse profile, String customerCode, String customerName,
                                        boolean customerActive, List<VersionSummary> versions,
                                        VersionResponse latest) {
    }

    public record CompareRow(String fieldKey, String label, DataType dataType,
                             ValueResponse from, ValueResponse to, boolean changed, BigDecimal deltaCm) {
    }

    public record CompareResponse(long profileId, VersionSummary from, VersionSummary to, List<CompareRow> rows) {
    }
}
