package com.threadsandknots.measurement;

import com.fasterxml.jackson.databind.JsonNode;
import com.threadsandknots.catalogue.MeasurementField;
import com.threadsandknots.catalogue.MeasurementField.DataType;
import com.threadsandknots.common.ApiException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Validates captured values against the active template fields (MR-04, FR-006) and normalizes lengths to cm.
 */
public final class MeasurementValidator {

    public static final int MAX_TEXT = 500;
    private static final int MAX_DECIMALS = 2;

    private MeasurementValidator() {
    }

    public record ValidatedValue(String fieldKey, String label, DataType dataType, int displayOrder,
                                 BigDecimal numberValue, LengthUnit unit, BigDecimal normalizedCm, String textValue,
                                 Boolean booleanValue) {
    }

    public static List<ValidatedValue> validate(List<MeasurementField> fields, LengthUnit unit,
                                                Map<String, JsonNode> values) {
        List<MeasurementField> active = fields.stream().filter(MeasurementField::isActive)
                .sorted(Comparator.comparingInt(MeasurementField::getDisplayOrder)).toList();
        Set<String> keys = active.stream().map(MeasurementField::getFieldKey).collect(Collectors.toSet());
        List<ApiException.FieldError> errors = new ArrayList<>();
        Map<String, JsonNode> input = values == null ? Map.of() : values;
        input.keySet().stream().filter(k -> !keys.contains(k)).sorted()
                .forEach(k -> errors.add(error(k, "UNKNOWN_FIELD", "This field is not part of the template.")));

        List<ValidatedValue> result = new ArrayList<>();
        for (MeasurementField field : active) {
            JsonNode node = input.get(field.getFieldKey());
            if (isBlank(node)) {
                if (field.isRequired()) {
                    errors.add(error(field.getFieldKey(), "REQUIRED", field.getLabel() + " is required."));
                }
                continue;
            }
            switch (field.getDataType()) {
                case LENGTH, NUMBER -> {
                    BigDecimal number = number(node);
                    if (number == null) {
                        errors.add(error(field.getFieldKey(), "NUMBER", "Enter a number."));
                        continue;
                    }
                    if (number.stripTrailingZeros().scale() > MAX_DECIMALS) {
                        errors.add(error(field.getFieldKey(), "PRECISION", "Use at most 2 decimal places."));
                        continue;
                    }
                    number = number.setScale(MAX_DECIMALS);
                    if (field.getDataType() == DataType.LENGTH) {
                        if (number.signum() < 0 || (number.signum() == 0 && !allowsZero(field))) {
                            errors.add(error(field.getFieldKey(), "RANGE", "Enter a positive value."));
                            continue;
                        }
                        BigDecimal cm = unit.toCm(number);
                        if (outOfRange(cm, field)) {
                            errors.add(error(field.getFieldKey(), "RANGE", rangeMessage(field, unit)));
                            continue;
                        }
                        result.add(new ValidatedValue(field.getFieldKey(), field.getLabel(),
                                DataType.LENGTH, field.getDisplayOrder(), number, unit, cm, null, null));
                    } else {
                        if (number.signum() < 0 || outOfRange(number, field)) {
                            errors.add(error(field.getFieldKey(), "RANGE", "Value is outside the allowed range."));
                            continue;
                        }
                        result.add(new ValidatedValue(field.getFieldKey(), field.getLabel(),
                                DataType.NUMBER, field.getDisplayOrder(), number, null, null, null, null));
                    }
                }
                case TEXT -> {
                    if (!node.isTextual()) {
                        errors.add(error(field.getFieldKey(), "TEXT", "Enter text."));
                        continue;
                    }
                    String text = node.asText().strip();
                    if (text.length() > MAX_TEXT) {
                        errors.add(error(field.getFieldKey(), "LENGTH", "Use at most 500 characters."));
                        continue;
                    }
                    result.add(new ValidatedValue(field.getFieldKey(), field.getLabel(),
                            DataType.TEXT, field.getDisplayOrder(), null, null, null, text, null));
                }
                case BOOLEAN -> {
                    if (!node.isBoolean()) {
                        errors.add(error(field.getFieldKey(), "BOOLEAN", "Choose yes or no."));
                        continue;
                    }
                    result.add(new ValidatedValue(field.getFieldKey(), field.getLabel(),
                            DataType.BOOLEAN, field.getDisplayOrder(), null, null, null, null, node.asBoolean()));
                }
                case CHOICE -> {
                    String choice = node.isTextual() ? node.asText() : null;
                    boolean known = choice != null && field.getChoices() != null
                            && field.getChoices().stream().anyMatch(c -> c.value().equals(choice));
                    if (!known) {
                        errors.add(error(field.getFieldKey(), "CHOICE", "Choose one of the listed options."));
                        continue;
                    }
                    result.add(new ValidatedValue(field.getFieldKey(), field.getLabel(),
                            DataType.CHOICE, field.getDisplayOrder(), null, null, null, choice, null));
                }
                default -> throw new IllegalStateException("Unhandled type " + field.getDataType());
            }
        }
        if (errors.isEmpty() && result.isEmpty()) {
            errors.add(error("values", "EMPTY", "Enter at least one measurement."));
        }
        if (!errors.isEmpty()) {
            throw ApiException.validation(errors);
        }
        return result;
    }

    private static boolean allowsZero(MeasurementField field) {
        return field.getMinValue() != null && field.getMinValue().signum() == 0;
    }

    private static boolean outOfRange(BigDecimal value, MeasurementField field) {
        return (field.getMinValue() != null && value.compareTo(field.getMinValue()) < 0)
                || (field.getMaxValue() != null && value.compareTo(field.getMaxValue()) > 0);
    }

    private static String rangeMessage(MeasurementField field, LengthUnit unit) {
        String min = field.getMinValue() == null ? "0" : unit.fromCm(field.getMinValue()).toPlainString();
        String max = field.getMaxValue() == null ? "-" : unit.fromCm(field.getMaxValue()).toPlainString();
        return "Must be between " + min + " and " + max + " " + unit.name().toLowerCase() + ".";
    }

    private static boolean isBlank(JsonNode node) {
        return node == null || node.isNull() || node.isMissingNode() || (node.isTextual() && node.asText().isBlank());
    }

    private static BigDecimal number(JsonNode node) {
        if (node.isNumber()) {
            return node.decimalValue();
        }
        if (node.isTextual()) {
            try {
                return new BigDecimal(node.asText().strip());
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    private static ApiException.FieldError error(String key, String code, String message) {
        return new ApiException.FieldError("values." + key, code, message);
    }
}
