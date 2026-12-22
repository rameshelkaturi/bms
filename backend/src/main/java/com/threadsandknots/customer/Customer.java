package com.threadsandknots.customer;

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
import java.time.Instant;
import org.hibernate.annotations.Generated;

@Entity
@Table(name = "customers")
public class Customer {

    public enum Source { WALK_IN, ONLINE, REFERRAL, SOCIAL_MEDIA, OTHER }

    public enum ContactChannel { PHONE, WHATSAPP, SMS, EMAIL, NONE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Generated
    @Column(name = "customer_code", insertable = false, updatable = false)
    private String customerCode;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(nullable = false)
    private String mobile;

    @Column(name = "alternate_mobile")
    private String alternateMobile;

    private String email;

    @Column(name = "preferred_language", nullable = false)
    private String preferredLanguage = "EN";

    @Enumerated(EnumType.STRING)
    @Column(name = "preferred_contact_channel", nullable = false)
    private ContactChannel preferredContactChannel = ContactChannel.PHONE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Source source;

    private String notes;

    @Column(name = "marketing_consent", nullable = false)
    private boolean marketingConsent;

    @Column(name = "consent_updated_at")
    private Instant consentUpdatedAt;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "deactivated_at")
    private Instant deactivatedAt;

    @Column(name = "deactivation_reason")
    private String deactivationReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "created_by", updatable = false)
    private Long createdBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    @Column(name = "row_version", nullable = false)
    private long rowVersion;

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public void setMarketingConsent(boolean consent) {
        if (consent != marketingConsent || consentUpdatedAt == null) {
            consentUpdatedAt = Instant.now();
        }
        marketingConsent = consent;
    }

    public void deactivate(String reason) {
        active = false;
        deactivatedAt = Instant.now();
        deactivationReason = reason;
    }

    public void reactivate() {
        active = true;
        deactivatedAt = null;
        deactivationReason = null;
    }

    public Long getId() {
        return id;
    }

    public String getCustomerCode() {
        return customerCode;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getMobile() {
        return mobile;
    }

    public void setMobile(String mobile) {
        this.mobile = mobile;
    }

    public String getAlternateMobile() {
        return alternateMobile;
    }

    public void setAlternateMobile(String alternateMobile) {
        this.alternateMobile = alternateMobile;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPreferredLanguage() {
        return preferredLanguage;
    }

    public void setPreferredLanguage(String preferredLanguage) {
        this.preferredLanguage = preferredLanguage;
    }

    public ContactChannel getPreferredContactChannel() {
        return preferredContactChannel;
    }

    public void setPreferredContactChannel(ContactChannel preferredContactChannel) {
        this.preferredContactChannel = preferredContactChannel;
    }

    public Source getSource() {
        return source;
    }

    public void setSource(Source source) {
        this.source = source;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public boolean isMarketingConsent() {
        return marketingConsent;
    }

    public Instant getConsentUpdatedAt() {
        return consentUpdatedAt;
    }

    public boolean isActive() {
        return active;
    }

    public Instant getDeactivatedAt() {
        return deactivatedAt;
    }

    public String getDeactivationReason() {
        return deactivationReason;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(Long createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Long getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(Long updatedBy) {
        this.updatedBy = updatedBy;
    }

    public long getRowVersion() {
        return rowVersion;
    }
}
