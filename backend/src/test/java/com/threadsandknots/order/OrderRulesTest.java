package com.threadsandknots.order;

import static org.assertj.core.api.Assertions.assertThat;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.OrderStatus;
import com.threadsandknots.order.OrderEnums.PaymentStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class OrderRulesTest {

    @Test
    void garmentsFollowTheProductionTransitionMatrix() {
        assertThat(OrderRules.nextStatuses(ItemStatus.RECEIVED)).containsExactly(ItemStatus.CUTTING);
        assertThat(OrderRules.nextStatuses(ItemStatus.STITCHING))
                .containsExactly(ItemStatus.EMBROIDERY, ItemStatus.TRIAL, ItemStatus.QUALITY_CHECK);
        // With the optional embroidery stage switched off (the default), the choices are unchanged.
        assertThat(OrderRules.nextStatuses(ItemStatus.STITCHING, java.util.Set.of(ItemStatus.EMBROIDERY)))
                .containsExactly(ItemStatus.TRIAL, ItemStatus.QUALITY_CHECK);
        assertThat(OrderRules.nextStatuses(ItemStatus.CUTTING, java.util.Set.of(ItemStatus.EMBROIDERY)))
                .containsExactly(ItemStatus.STITCHING);
        assertThat(OrderRules.canMove(ItemStatus.QUALITY_CHECK, ItemStatus.ALTERATION)).isTrue();
        assertThat(OrderRules.canMove(ItemStatus.RECEIVED, ItemStatus.STITCHING)).isFalse();
        assertThat(OrderRules.canMove(ItemStatus.DRAFT, ItemStatus.RECEIVED)).isFalse();
        assertThat(OrderRules.nextStatuses(ItemStatus.DELIVERED)).isEmpty();
        assertThat(OrderRules.nextStatuses(ItemStatus.CANCELLED)).isEmpty();
    }

    @Test
    void orderStatusIsDerivedFromActiveGarments() {
        assertThat(OrderRules.deriveStatus(List.of(ItemStatus.RECEIVED, ItemStatus.RECEIVED)))
                .isEqualTo(OrderStatus.CONFIRMED);
        assertThat(OrderRules.deriveStatus(List.of(ItemStatus.CUTTING, ItemStatus.RECEIVED)))
                .isEqualTo(OrderStatus.IN_PROGRESS);
        assertThat(OrderRules.deriveStatus(List.of(ItemStatus.DELIVERED, ItemStatus.STITCHING)))
                .isEqualTo(OrderStatus.IN_PROGRESS);
        assertThat(OrderRules.deriveStatus(List.of(ItemStatus.READY, ItemStatus.DELIVERED)))
                .isEqualTo(OrderStatus.READY);
        assertThat(OrderRules.deriveStatus(List.of(ItemStatus.DELIVERED, ItemStatus.CANCELLED)))
                .isEqualTo(OrderStatus.DELIVERED);
    }

    @Test
    void measurementsLockOnceCuttingStarts() {
        assertThat(OrderRules.measurementsEditable(ItemStatus.DRAFT)).isTrue();
        assertThat(OrderRules.measurementsEditable(ItemStatus.RECEIVED)).isTrue();
        assertThat(OrderRules.measurementsEditable(ItemStatus.CUTTING)).isFalse();
    }

    @Test
    void overdueOnlyCountsWorkStillInProgress() {
        LocalDate today = LocalDate.of(2026, 12, 22);
        LocalDate yesterday = today.minusDays(1);
        assertThat(OrderRules.isOverdue(ItemStatus.STITCHING, yesterday, today)).isTrue();
        assertThat(OrderRules.isOverdue(ItemStatus.EMBROIDERY, yesterday, today)).isTrue();
        assertThat(OrderRules.isOverdue(ItemStatus.READY, yesterday, today)).isFalse();
        assertThat(OrderRules.isOverdue(ItemStatus.STITCHING, today, today)).isFalse();
        assertThat(OrderRules.isOverdue(OrderStatus.READY, yesterday, today)).isTrue();
        assertThat(OrderRules.isOverdue(OrderStatus.DRAFT, yesterday, today)).isFalse();
    }

    @Test
    void amountsUseExactDecimalArithmetic() {
        assertThat(OrderRules.lineTotal(3, new BigDecimal("0.10"))).isEqualByComparingTo("0.30");
        assertThat(OrderRules.lineTotal(2, null)).isEqualByComparingTo("0");
        assertThat(OrderRules.paymentStatus(new BigDecimal("100.00"), new BigDecimal("0.00")))
                .isEqualTo(PaymentStatus.UNPAID);
        assertThat(OrderRules.paymentStatus(new BigDecimal("100.00"), new BigDecimal("40.00")))
                .isEqualTo(PaymentStatus.PARTIALLY_PAID);
        assertThat(OrderRules.paymentStatus(new BigDecimal("100.00"), new BigDecimal("100.00")))
                .isEqualTo(PaymentStatus.PAID);
        assertThat(OrderService.balance(OrderStatus.CANCELLED, new BigDecimal("100.00"), BigDecimal.ZERO))
                .isEqualByComparingTo("0");
        assertThat(OrderService.rupees(new BigDecimal("1234567.5"))).isEqualTo("₹12,34,567.50");
        assertThat(OrderService.rupees(new BigDecimal("1000"))).isEqualTo("₹1,000.00");
        assertThat(OrderService.rupees(new BigDecimal("999"))).isEqualTo("₹999.00");
        assertThat(OrderService.methodLabel(OrderEnums.PaymentMethod.UPI)).isEqualTo("UPI");
    }

    @Test
    void orderAndGarmentNumbersArePadded() {
        assertThat(OrderNumberGenerator.format(2026, 1)).isEqualTo("TN-2026-00001");
        assertThat(OrderNumberGenerator.garmentCode("TN-2026-00042", 3)).isEqualTo("TN-2026-00042-03");
    }

    @Test
    void attachmentTypeComesFromFileContentNotName() {
        assertThat(OrderAttachmentService.detectType(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00}))
                .isEqualTo("image/jpeg");
        assertThat(OrderAttachmentService.detectType("%PDF-1.7".getBytes())).isEqualTo("application/pdf");
        assertThat(OrderAttachmentService.detectType("RIFF1234WEBPVP8 ".getBytes())).isEqualTo("image/webp");
        assertThat(OrderAttachmentService.detectType("<html><script>".getBytes())).isNull();
        assertThat(OrderAttachmentService.safeFileName("..\\..\\evil<name>.exe", "image/png")).isEqualTo("evilname.png");
        assertThat(OrderAttachmentService.safeFileName(null, "application/pdf")).isEqualTo("attachment.pdf");
    }
}
