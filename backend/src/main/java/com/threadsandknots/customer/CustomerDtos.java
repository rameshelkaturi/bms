package com.threadsandknots.customer;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class CustomerDtos {

    private CustomerDtos() {
    }

    public record CustomerRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Size(max = 20) String mobile,
            @Size(max = 20) String alternateMobile,
            @Email @Size(max = 254) String email,
            @Pattern(regexp = "EN|TE") String preferredLanguage,
            Customer.ContactChannel preferredContactChannel,
            @NotNull Customer.Source source,
            @Size(max = 2000) String notes,
            boolean marketingConsent,
            @Valid AddressRequest address,
            Long rowVersion) {
    }

    public record AddressRequest(
            @NotBlank @Size(max = 40) String label,
            @NotBlank @Size(max = 200) String line1,
            @Size(max = 200) String line2,
            @NotBlank @Size(max = 80) String city,
            @NotBlank @Size(max = 80) String state,
            @NotBlank @Pattern(regexp = "^[1-9][0-9]{5}$") String postalCode,
            boolean defaultAddress,
            Long rowVersion) {
    }

    public record StatusRequest(@Size(max = 500) String reason, long rowVersion) {
    }

    public record AttachmentResponse(long id, String fileName, String contentType, long sizeBytes, String caption,
                                     String uploadedByName, Instant uploadedAt) {
        static AttachmentResponse from(CustomerAttachment a) {
            return new AttachmentResponse(a.getId(), a.getFileName(), a.getContentType(), a.getSizeBytes(),
                    a.getCaption(), a.getUploadedByName(), a.getUploadedAt());
        }
    }

    public record AddressResponse(long id, String label, String line1, String line2, String city, String state,
                                  String postalCode, boolean defaultAddress, long rowVersion) {
        static AddressResponse from(CustomerAddress a) {
            return new AddressResponse(a.getId(), a.getLabel(), a.getLine1(), a.getLine2(), a.getCity(), a.getState(),
                    a.getPostalCode(), a.isDefaultAddress(), a.getRowVersion());
        }
    }

    /** Order columns are filled only for users who may see orders (ORDER_VIEW). */
    public record CustomerSummary(long id, String customerCode, String fullName, String mobile, String email,
                                  Customer.Source source, boolean active, Instant createdAt, Integer orderCount,
                                  LocalDate lastOrderDate, BigDecimal balanceDue) {
        static CustomerSummary from(Customer c) {
            return new CustomerSummary(c.getId(), c.getCustomerCode(), c.getFullName(), c.getMobile(), c.getEmail(),
                    c.getSource(), c.isActive(), c.getCreatedAt(), null, null, null);
        }

        CustomerSummary withOrders(int count, LocalDate lastOrder, BigDecimal balance) {
            return new CustomerSummary(id, customerCode, fullName, mobile, email, source, active, createdAt, count,
                    lastOrder, balance);
        }
    }

    public record CustomerResponse(long id, String customerCode, String fullName, String mobile,
                                   String alternateMobile, String email, String preferredLanguage,
                                   Customer.ContactChannel preferredContactChannel, Customer.Source source,
                                   String notes, boolean marketingConsent, Instant consentUpdatedAt, boolean active,
                                   Instant deactivatedAt, String deactivationReason, Instant createdAt,
                                   Instant updatedAt, long rowVersion, List<AddressResponse> addresses,
                                   long measurementProfileCount, Long orderCount) {
        static CustomerResponse from(Customer c, List<CustomerAddress> addresses, long profileCount, Long orderCount) {
            return new CustomerResponse(c.getId(), c.getCustomerCode(), c.getFullName(), c.getMobile(),
                    c.getAlternateMobile(), c.getEmail(), c.getPreferredLanguage(), c.getPreferredContactChannel(),
                    c.getSource(), c.getNotes(), c.isMarketingConsent(), c.getConsentUpdatedAt(), c.isActive(),
                    c.getDeactivatedAt(), c.getDeactivationReason(), c.getCreatedAt(), c.getUpdatedAt(),
                    c.getRowVersion(), addresses.stream().map(AddressResponse::from).toList(), profileCount,
                    orderCount);
        }
    }
}
