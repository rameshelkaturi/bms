package com.threadsandknots.order;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

/** A garment within an order, with its own design, measurements, price, due date and production status. */
@Entity
@Table(name = "order_items")
public class OrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false, updatable = false)
    private Long orderId;

    @Column(name = "item_no", nullable = false, updatable = false)
    private int itemNo;

    @Column(name = "garment_code", nullable = false, updatable = false)
    private String garmentCode;

    @Column(name = "garment_type_id", nullable = false, updatable = false)
    private Long garmentTypeId;

    @Column(name = "garment_type_name", nullable = false, updatable = false)
    private String garmentTypeName;

    @Column(nullable = false)
    private int quantity = 1;

    @Column(name = "unit_price")
    private BigDecimal unitPrice;

    @Column(name = "line_total", nullable = false)
    private BigDecimal lineTotal = BigDecimal.ZERO.setScale(2);

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ItemStatus status = ItemStatus.DRAFT;

    @Column(name = "status_changed_at")
    private Instant statusChangedAt;

    @Column(name = "measurements_not_required", nullable = false)
    private boolean measurementsNotRequired;

    @Column(name = "current_snapshot_id")
    private Long currentSnapshotId;

    private String style;
    private String fabric;
    private String colour;
    private String neckline;
    private String sleeve;
    private String lining;
    private String embellishment;

    @Column(name = "design_instructions")
    private String designInstructions;

    @Column(name = "cancellation_reason")
    private String cancellationReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "row_version", nullable = false)
    private long rowVersion;

    protected OrderItem() {
    }

    public OrderItem(Long orderId, int itemNo, String garmentCode, Long garmentTypeId, String garmentTypeName) {
        this.orderId = orderId;
        this.itemNo = itemNo;
        this.garmentCode = garmentCode;
        this.garmentTypeId = garmentTypeId;
        this.garmentTypeName = garmentTypeName;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public void moveTo(ItemStatus next) {
        status = next;
        statusChangedAt = Instant.now();
    }

    public void setPricing(int quantity, BigDecimal unitPrice) {
        this.quantity = quantity;
        this.unitPrice = unitPrice == null ? null : OrderRules.money(unitPrice);
        this.lineTotal = OrderRules.lineTotal(quantity, unitPrice);
    }

    public void setDesign(OrderDtos.DesignRequest d) {
        style = d == null ? null : d.styleOrNull();
        fabric = d == null ? null : d.fabricOrNull();
        colour = d == null ? null : d.colourOrNull();
        neckline = d == null ? null : d.necklineOrNull();
        sleeve = d == null ? null : d.sleeveOrNull();
        lining = d == null ? null : d.liningOrNull();
        embellishment = d == null ? null : d.embellishmentOrNull();
        designInstructions = d == null ? null : d.instructionsOrNull();
    }

    /** Snapshot of editable fields for audit before/after values. */
    public Map<String, Object> auditMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("quantity", quantity);
        map.put("unitPrice", unitPrice);
        map.put("dueDate", dueDate == null ? null : dueDate.toString());
        map.put("measurementsNotRequired", measurementsNotRequired);
        map.put("style", style);
        map.put("fabric", fabric);
        map.put("colour", colour);
        map.put("neckline", neckline);
        map.put("sleeve", sleeve);
        map.put("lining", lining);
        map.put("embellishment", embellishment);
        map.put("designInstructions", designInstructions);
        return map;
    }

    public Long getId() {
        return id;
    }

    public Long getOrderId() {
        return orderId;
    }

    public int getItemNo() {
        return itemNo;
    }

    public String getGarmentCode() {
        return garmentCode;
    }

    public Long getGarmentTypeId() {
        return garmentTypeId;
    }

    public String getGarmentTypeName() {
        return garmentTypeName;
    }

    public int getQuantity() {
        return quantity;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public BigDecimal getLineTotal() {
        return lineTotal;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public void setDueDate(LocalDate dueDate) {
        this.dueDate = dueDate;
    }

    public ItemStatus getStatus() {
        return status;
    }

    public Instant getStatusChangedAt() {
        return statusChangedAt;
    }

    public boolean isMeasurementsNotRequired() {
        return measurementsNotRequired;
    }

    public void setMeasurementsNotRequired(boolean measurementsNotRequired) {
        this.measurementsNotRequired = measurementsNotRequired;
    }

    public Long getCurrentSnapshotId() {
        return currentSnapshotId;
    }

    public void setCurrentSnapshotId(Long currentSnapshotId) {
        this.currentSnapshotId = currentSnapshotId;
    }

    public String getStyle() {
        return style;
    }

    public String getFabric() {
        return fabric;
    }

    public String getColour() {
        return colour;
    }

    public String getNeckline() {
        return neckline;
    }

    public String getSleeve() {
        return sleeve;
    }

    public String getLining() {
        return lining;
    }

    public String getEmbellishment() {
        return embellishment;
    }

    public String getDesignInstructions() {
        return designInstructions;
    }

    public String getCancellationReason() {
        return cancellationReason;
    }

    public void setCancellationReason(String cancellationReason) {
        this.cancellationReason = cancellationReason;
    }

    public long getRowVersion() {
        return rowVersion;
    }
}
