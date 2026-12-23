package com.threadsandknots.order;

import com.fasterxml.jackson.databind.JsonNode;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.measurement.LengthUnit;
import com.threadsandknots.measurement.MeasurementDtos;
import com.threadsandknots.order.OrderEnums.Channel;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.OrderStatus;
import com.threadsandknots.order.OrderEnums.PaymentMethod;
import com.threadsandknots.order.OrderEnums.PaymentStatus;
import com.threadsandknots.order.OrderEnums.PaymentType;
import com.threadsandknots.order.OrderEnums.Priority;
import com.threadsandknots.order.OrderEnums.SnapshotSource;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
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

public final class OrderDtos {

    public static final int MAX_ITEMS = 30;

    private OrderDtos() {
    }

    // ---- Requests ----

    public record DesignRequest(@Size(max = 120) String style,
                                @Size(max = 200) String fabric,
                                @Size(max = 80) String colour,
                                @Size(max = 80) String neckline,
                                @Size(max = 80) String sleeve,
                                @Size(max = 80) String lining,
                                @Size(max = 200) String embellishment,
                                @Size(max = 2000) String instructions) {
        String styleOrNull() {
            return Normalizers.trimToNull(style);
        }

        String fabricOrNull() {
            return Normalizers.trimToNull(fabric);
        }

        String colourOrNull() {
            return Normalizers.trimToNull(colour);
        }

        String necklineOrNull() {
            return Normalizers.trimToNull(neckline);
        }

        String sleeveOrNull() {
            return Normalizers.trimToNull(sleeve);
        }

        String liningOrNull() {
            return Normalizers.trimToNull(lining);
        }

        String embellishmentOrNull() {
            return Normalizers.trimToNull(embellishment);
        }

        String instructionsOrNull() {
            return Normalizers.trimToNull(instructions);
        }
    }

    /**
     * Measurements for a garment. {@code PROFILE_VERSION} copies a saved customer version (latest when
     * {@code versionNo} is omitted). {@code ORDER_ONLY} stores values for this order only, optionally noting the
     * profile version they were adjusted from; the customer's profile is never changed (MR-07).
     */
    public record MeasurementRequest(@NotNull SnapshotSource source,
                                     Long profileId,
                                     @Min(1) Integer versionNo,
                                     LengthUnit unit,
                                     @Size(max = 60) Map<String, JsonNode> values,
                                     @Size(max = 2000) String notes) {
    }

    public record ItemRequest(@NotNull Long garmentTypeId,
                              @Min(1) @Max(99) int quantity,
                              @DecimalMin("0") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2)
                              BigDecimal unitPrice,
                              LocalDate dueDate,
                              @Valid DesignRequest design,
                              boolean measurementsNotRequired,
                              @Valid MeasurementRequest measurement) {
    }

    public record ItemUpdateRequest(@Min(1) @Max(99) int quantity,
                                    @DecimalMin("0") @DecimalMax("9999999999.99")
                                    @Digits(integer = 10, fraction = 2) BigDecimal unitPrice,
                                    LocalDate dueDate,
                                    @Valid DesignRequest design,
                                    boolean measurementsNotRequired,
                                    long rowVersion) {
    }

    public record PaymentRequest(@NotNull @DecimalMin("0.01") @DecimalMax("9999999999.99")
                                 @Digits(integer = 10, fraction = 2) BigDecimal amount,
                                 @NotNull PaymentMethod method,
                                 @Size(max = 80) String reference,
                                 @Size(max = 500) String notes) {
    }

    public record CreateOrderRequest(@NotNull Long customerId,
                                     @NotNull Channel channel,
                                     Priority priority,
                                     LocalDate orderDate,
                                     LocalDate promisedDate,
                                     @Size(max = 2000) String notes,
                                     @DecimalMin("0") @DecimalMax("9999999999.99")
                                     @Digits(integer = 10, fraction = 2) BigDecimal discountAmount,
                                     @NotEmpty @Size(max = MAX_ITEMS) List<@Valid ItemRequest> items,
                                     boolean confirm,
                                     @Valid PaymentRequest advancePayment) {
    }

    public record UpdateOrderRequest(@NotNull Channel channel,
                                     @NotNull Priority priority,
                                     @NotNull LocalDate orderDate,
                                     LocalDate promisedDate,
                                     @Size(max = 2000) String notes,
                                     @DecimalMin("0") @DecimalMax("9999999999.99")
                                     @Digits(integer = 10, fraction = 2) BigDecimal discountAmount,
                                     long rowVersion) {
    }

    public record ConfirmRequest(long rowVersion, @Valid PaymentRequest advancePayment) {
    }

    public record CancelRequest(@NotBlank @Size(max = 500) String reason, long rowVersion) {
    }

    public record ReopenRequest(@Size(max = 500) String reason, long rowVersion) {
    }

    public record StatusChangeRequest(@NotNull ItemStatus status, @Size(max = 500) String note, long rowVersion) {
    }

    public record SnapshotRequest(@NotNull @Valid MeasurementRequest measurement, long rowVersion) {
    }

    // ---- Responses ----

    public record CustomerRef(long id, String customerCode, String fullName, String mobile, boolean active) {
    }

    public record DesignResponse(String style, String fabric, String colour, String neckline, String sleeve,
                                 String lining, String embellishment, String instructions) {
        public static DesignResponse from(OrderItem i) {
            return new DesignResponse(i.getStyle(), i.getFabric(), i.getColour(), i.getNeckline(), i.getSleeve(),
                    i.getLining(), i.getEmbellishment(), i.getDesignInstructions());
        }
    }

    /**
     * {@code profileLatestVersionNo} is set when the source profile has a newer version than the one copied, so
     * staff can decide whether to refresh the snapshot while that is still allowed.
     */
    public record SnapshotSummary(long id, SnapshotSource source, Long profileId, String profileLabel,
                                  Integer versionNo, Integer profileLatestVersionNo, LengthUnit unit,
                                  int templateRevision, String capturedByName, Instant createdAt, int valueCount) {
    }

    public record SnapshotResponse(SnapshotSummary summary, String notes,
                                   List<MeasurementDtos.ValueResponse> values) {
    }

    public record ItemResponse(long id, int itemNo, String garmentCode, long garmentTypeId, String garmentTypeName,
                               int quantity, BigDecimal unitPrice, BigDecimal lineTotal, LocalDate dueDate,
                               ItemStatus status, Instant statusChangedAt, List<ItemStatus> nextStatuses,
                               boolean measurementsNotRequired, boolean measurementsEditable,
                               SnapshotSummary measurement, DesignResponse design, String cancellationReason,
                               int attachmentCount, boolean overdue, long rowVersion) {
    }

    public record PaymentResponse(long id, PaymentType type, BigDecimal amount, PaymentMethod method,
                                  String reference, String notes, Instant receivedAt, String recordedByName) {
        static PaymentResponse from(OrderPayment p) {
            return new PaymentResponse(p.getId(), p.getType(), p.getAmount(), p.getMethod(), p.getReference(),
                    p.getNotes(), p.getReceivedAt(), p.getRecordedByName());
        }
    }

    public record AttachmentResponse(long id, Long itemId, String fileName, String contentType, long sizeBytes,
                                     String caption, String uploadedByName, Instant uploadedAt) {
        public static AttachmentResponse from(OrderAttachment a) {
            return new AttachmentResponse(a.getId(), a.getOrderItemId(), a.getFileName(), a.getContentType(),
                    a.getSizeBytes(), a.getCaption(), a.getUploadedByName(), a.getUploadedAt());
        }
    }

    public record OrderResponse(long id, String orderNumber, CustomerRef customer, Channel channel,
                                OrderStatus status, Priority priority, LocalDate orderDate, LocalDate promisedDate,
                                String notes, BigDecimal subtotal, BigDecimal discountAmount, BigDecimal totalAmount,
                                BigDecimal paidAmount, BigDecimal balanceDue, PaymentStatus paymentStatus,
                                Instant confirmedAt, Instant cancelledAt, String cancellationReason,
                                boolean overdue, Instant createdAt, Instant updatedAt, long rowVersion,
                                List<ItemResponse> items, List<PaymentResponse> payments,
                                List<AttachmentResponse> attachments) {
    }

    public record OrderSummary(long id, String orderNumber, long customerId, String customerCode,
                               String customerName, String customerMobile, Channel channel, OrderStatus status,
                               Priority priority, LocalDate orderDate, LocalDate promisedDate, int garmentCount,
                               int deliveredCount, BigDecimal totalAmount, BigDecimal paidAmount,
                               BigDecimal balanceDue, boolean overdue, Instant createdAt) {
    }

    public record StatusChangeResponse(ItemStatus fromStatus, ItemStatus toStatus, String note,
                                       String changedByName, Instant changedAt) {
        static StatusChangeResponse from(ItemStatusChange c) {
            return new StatusChangeResponse(c.getFromStatus(), c.getToStatus(), c.getNote(), c.getChangedByName(),
                    c.getChangedAt());
        }
    }

    public record OrderRef(long id, String orderNumber, OrderStatus status, Priority priority,
                           LocalDate orderDate, LocalDate promisedDate, String notes, CustomerRef customer) {
    }

    public record ItemDetailResponse(OrderRef order, ItemResponse item, SnapshotResponse measurement,
                                     List<SnapshotSummary> previousMeasurements,
                                     List<StatusChangeResponse> history, List<AttachmentResponse> attachments) {
    }
}
