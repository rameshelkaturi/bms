package com.threadsandknots.inventory;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class InventoryDtos {

    public enum Category { FABRIC, ACCESSORY }

    public enum Unit {
        METRE, GRAM, PIECE, ROLL, SPOOL, PACKET;

        boolean wholeNumbers() {
            return this != METRE && this != GRAM;
        }
    }

    public enum TransactionType { RECEIPT, CONSUMPTION, ADJUSTMENT }

    private InventoryDtos() {
    }

    // ---- Requests ----

    public record SupplierRequest(@NotBlank @Size(max = 120) String name,
                                  @Size(max = 120) String contactName,
                                  @Size(max = 20) String mobile,
                                  @Email @Size(max = 254) String email,
                                  @Size(max = 500) String address,
                                  @Size(max = 500) String notes,
                                  Boolean active,
                                  Long rowVersion) {
    }

    public record ItemRequest(@NotBlank @Size(max = 40) @Pattern(regexp = "\\s*[A-Za-z0-9][A-Za-z0-9._-]*\\s*")
                              String sku,
                              @NotBlank @Size(max = 120) String name,
                              @NotNull Category category,
                              @NotNull Unit unit,
                              @NotNull @DecimalMin("0") @Digits(integer = 9, fraction = 3) BigDecimal reorderLevel,
                              Long supplierId,
                              @Size(max = 500) String notes,
                              Boolean active,
                              Long rowVersion) {
    }

    public record ConsumptionRequest(@NotNull @DecimalMin("0.001") @Digits(integer = 9, fraction = 3)
                                     BigDecimal quantity,
                                     @Size(max = 24) String garmentCode,
                                     @Size(max = 500) String reason) {
    }

    /** {@code change} is signed: positive adds stock, negative removes it. */
    public record AdjustmentRequest(@NotNull @Digits(integer = 9, fraction = 3) BigDecimal change,
                                    @NotBlank @Size(max = 500) String reason) {
    }

    public record ReceiptLine(@NotNull Long itemId,
                              @NotNull @DecimalMin("0.001") @Digits(integer = 9, fraction = 3) BigDecimal quantity,
                              @DecimalMin("0") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2)
                              BigDecimal unitCost) {
    }

    public record ReceiptRequest(@NotNull Long supplierId,
                                 @Size(max = 60) String billNumber,
                                 @NotNull LocalDate receivedDate,
                                 @Size(max = 500) String notes,
                                 @NotEmpty @Size(max = 50) List<@NotNull @Valid ReceiptLine> lines) {
    }

    // ---- Responses ----

    public record SupplierResponse(long id, String name, String contactName, String mobile, String email,
                                   String address, String notes, boolean active, long rowVersion) {
    }

    public record ItemResponse(long id, String sku, String name, Category category, Unit unit,
                               BigDecimal reorderLevel, BigDecimal stockQuantity, boolean lowStock,
                               Long supplierId, String supplierName, String notes, boolean active,
                               Instant updatedAt, long rowVersion) {
    }

    /** {@code unitCost} is present only for users who manage inventory. */
    public record TransactionResponse(long id, TransactionType type, BigDecimal quantity, BigDecimal balanceAfter,
                                      BigDecimal unitCost, Long receiptId, String supplierName, String billNumber,
                                      String garmentCode, Long orderId, Long orderItemId, String reason,
                                      String actorName, Instant occurredAt) {
    }

    public record ReceiptLineResponse(long itemId, String sku, String itemName, Unit unit, BigDecimal quantity,
                                      BigDecimal unitCost) {
    }

    public record ReceiptResponse(long id, long supplierId, String supplierName, String billNumber,
                                  LocalDate receivedDate, String notes, BigDecimal totalCost, String createdByName,
                                  Instant createdAt, List<ReceiptLineResponse> lines) {
    }
}
