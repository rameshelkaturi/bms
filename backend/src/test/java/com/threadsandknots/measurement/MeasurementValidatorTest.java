package com.threadsandknots.measurement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.threadsandknots.catalogue.MeasurementField;
import com.threadsandknots.catalogue.MeasurementField.DataType;
import com.threadsandknots.common.ApiException;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MeasurementValidatorTest {

    private static final JsonNodeFactory JSON = JsonNodeFactory.withExactBigDecimals(true);

    private static MeasurementField field(String key, DataType type, boolean required, String min, String max) {
        MeasurementField f = new MeasurementField(null, key, type);
        f.setLabel(key);
        f.setRequired(required);
        f.setMinValue(min == null ? null : new BigDecimal(min));
        f.setMaxValue(max == null ? null : new BigDecimal(max));
        return f;
    }

    private final MeasurementField bust = field("bust", DataType.LENGTH, true, "50", "200");
    private final MeasurementField sleeve = field("sleeve", DataType.LENGTH, false, "0", "90");
    private final MeasurementField fit = field("fit", DataType.CHOICE, false, null, null);
    private final MeasurementField lining = field("lining", DataType.BOOLEAN, false, null, null);

    {
        fit.setChoices(List.of(new MeasurementField.Choice("SNUG", "Snug")));
    }

    private List<MeasurementField> template() {
        return List.of(bust, sleeve, fit, lining);
    }

    private static Map<String, JsonNode> values(Object... kv) {
        Map<String, JsonNode> map = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            Object v = kv[i + 1];
            map.put((String) kv[i], v instanceof String s ? JSON.textNode(s)
                    : v instanceof Boolean b ? JSON.booleanNode(b) : JSON.numberNode(new BigDecimal(v.toString())));
        }
        return map;
    }

    private static List<String> codes(Runnable action) {
        try {
            action.run();
        } catch (ApiException e) {
            return e.getFieldErrors().stream().map(f -> f.field() + ":" + f.code()).toList();
        }
        throw new AssertionError("Expected validation failure");
    }

    @Test
    void inchesAreNormalizedExactlyToCentimetres() {
        var result = MeasurementValidator.validate(template(), LengthUnit.IN, values("bust", "34.25"));

        assertThat(result).singleElement().satisfies(v -> {
            assertThat(v.numberValue()).isEqualByComparingTo("34.25");
            assertThat(v.normalizedCm()).isEqualByComparingTo("86.9950");
            assertThat(v.unit()).isEqualTo(LengthUnit.IN);
        });
    }

    @Test
    void rangesAreCheckedInCentimetresWhicheverUnitIsEntered() {
        // 80 in = 203.2 cm, above the 200 cm maximum; the same number in cm is valid.
        assertThat(codes(() -> MeasurementValidator.validate(template(), LengthUnit.IN, values("bust", 80))))
                .containsExactly("values.bust:RANGE");
        assertThat(MeasurementValidator.validate(template(), LengthUnit.CM, values("bust", 80))).hasSize(1);
    }

    @Test
    void reportsEveryProblemAtOnce() {
        assertThat(codes(() -> MeasurementValidator.validate(template(), LengthUnit.CM,
                values("sleeve", "12.345", "fit", "LOOSE", "lining", "yes", "extra", 1))))
                .containsExactlyInAnyOrder("values.extra:UNKNOWN_FIELD", "values.bust:REQUIRED",
                        "values.sleeve:PRECISION", "values.fit:CHOICE", "values.lining:BOOLEAN");
    }

    @Test
    void zeroIsOnlyAllowedWhenTheTemplateMinimumIsZero() {
        assertThat(MeasurementValidator.validate(template(), LengthUnit.CM, values("bust", 90, "sleeve", 0)))
                .hasSize(2);
        bust.setMinValue(null);
        assertThat(codes(() -> MeasurementValidator.validate(template(), LengthUnit.CM, values("bust", 0))))
                .containsExactly("values.bust:RANGE");
    }

    @Test
    void inactiveFieldsAreNeitherRequiredNorAccepted() {
        bust.setActive(false);
        assertThat(codes(() -> MeasurementValidator.validate(template(), LengthUnit.CM, values("bust", 90))))
                .containsExactly("values.bust:UNKNOWN_FIELD");
        assertThat(MeasurementValidator.validate(template(), LengthUnit.CM, values("fit", "SNUG"))).hasSize(1);
    }

    @Test
    void emptySubmissionIsRejected() {
        bust.setRequired(false);
        assertThat(codes(() -> MeasurementValidator.validate(template(), LengthUnit.CM, values("sleeve", " "))))
                .containsExactly("values.values:EMPTY");
    }

    @Test
    void displayConversionRoundsToTwoDecimals() {
        assertThat(LengthUnit.IN.fromCm(new BigDecimal("100"))).isEqualByComparingTo("39.37");
        assertThatThrownBy(() -> LengthUnit.CM.toCm(new BigDecimal("1.23456"))).isInstanceOf(ArithmeticException.class);
    }
}
