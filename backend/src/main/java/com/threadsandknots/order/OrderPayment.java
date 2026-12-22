package com.threadsandknots.order;

import com.threadsandknots.order.OrderEnums.PaymentMethod;
import com.threadsandknots.order.OrderEnums.PaymentType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import org.hibernate.annotations.Immutable;

/** Money received against an order. The ledger is append-only; balances are always derived from it. */
@Entity
@Immutable
@Table(name = "order_payments")
public class OrderPayment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_type", nullable = false)
    private PaymentType type;

    @Column(nullable = false)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PaymentMethod method;

    private String reference;

    private String notes;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt;

    @Column(name = "recorded_by", nullable = false)
    private Long recordedBy;

    @Column(name = "recorded_by_name", nullable = false)
    private String recordedByName;

    protected OrderPayment() {
    }

    public OrderPayment(Long orderId, PaymentType type, BigDecimal amount, PaymentMethod method, String reference,
                        String notes, Long recordedBy, String recordedByName) {
        this.orderId = orderId;
        this.type = type;
        this.amount = amount;
        this.method = method;
        this.reference = reference;
        this.notes = notes;
        this.recordedBy = recordedBy;
        this.recordedByName = recordedByName;
    }

    @PrePersist
    void onCreate() {
        receivedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public PaymentType getType() {
        return type;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public PaymentMethod getMethod() {
        return method;
    }

    public String getReference() {
        return reference;
    }

    public String getNotes() {
        return notes;
    }

    public Instant getReceivedAt() {
        return receivedAt;
    }

    public String getRecordedByName() {
        return recordedByName;
    }
}
