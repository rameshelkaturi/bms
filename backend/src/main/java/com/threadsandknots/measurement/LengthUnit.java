package com.threadsandknots.measurement;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Inches convert to centimetres exactly (1 in = 2.54 cm). Inputs have at most 2 decimals, so normalized values at
 * 4 decimals lose no precision (MR-05).
 */
public enum LengthUnit {
    IN, CM;

    private static final BigDecimal CM_PER_INCH = new BigDecimal("2.54");
    public static final int NORMALIZED_SCALE = 4;

    public BigDecimal toCm(BigDecimal value) {
        BigDecimal cm = this == IN ? value.multiply(CM_PER_INCH) : value;
        return cm.setScale(NORMALIZED_SCALE, RoundingMode.UNNECESSARY);
    }

    /** Display conversion only; stored values are never derived from this. */
    public BigDecimal fromCm(BigDecimal cm) {
        return this == IN ? cm.divide(CM_PER_INCH, 2, RoundingMode.HALF_UP) : cm.setScale(2, RoundingMode.HALF_UP);
    }
}
