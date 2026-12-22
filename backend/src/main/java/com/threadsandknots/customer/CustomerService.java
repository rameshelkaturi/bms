package com.threadsandknots.customer;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomerService {

    private static final Set<String> SORTS = Set.of("fullName", "createdAt", "customerCode", "updatedAt");

    private final CustomerRepository customers;
    private final CustomerAddressRepository addresses;
    private final AuditService audit;
    private final JdbcTemplate jdbc;

    public CustomerService(CustomerRepository customers, CustomerAddressRepository addresses, AuditService audit,
                           JdbcTemplate jdbc) {
        this.customers = customers;
        this.addresses = addresses;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    public enum StatusFilter { ACTIVE, INACTIVE, ALL }

    @Transactional(readOnly = true)
    public PageResponse<CustomerDtos.CustomerSummary> search(String q, StatusFilter status, Customer.Source source,
                                                             int page, int size, String sort) {
        String query = Normalizers.trimToNull(q);
        Specification<Customer> spec = (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (query != null) {
                String like = "%" + escapeLike(query.toLowerCase(Locale.ROOT)) + "%";
                List<Predicate> any = new ArrayList<>();
                any.add(cb.like(cb.lower(root.get("fullName")), like, '\\'));
                any.add(cb.like(cb.lower(root.get("customerCode")), like, '\\'));
                any.add(cb.like(cb.lower(root.get("email")), like, '\\'));
                String digits = query.replaceAll("\\D", "");
                if (digits.length() >= 3) {
                    any.add(cb.like(root.get("mobile"), "%" + digits + "%"));
                    any.add(cb.like(root.get("alternateMobile"), "%" + digits + "%"));
                }
                predicates.add(cb.or(any.toArray(Predicate[]::new)));
            }
            StatusFilter effective = status == null ? StatusFilter.ACTIVE : status;
            if (effective != StatusFilter.ALL) {
                predicates.add(cb.equal(root.get("active"), effective == StatusFilter.ACTIVE));
            }
            if (source != null) {
                predicates.add(cb.equal(root.get("source"), source));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        PageResponse<CustomerDtos.CustomerSummary> result = PageResponse.of(
                customers.findAll(spec, Normalizers.page(page, size, sort, SORTS, "fullName")),
                CustomerDtos.CustomerSummary::from);
        return withOrderStats(result);
    }

    /** Adds order count, last order date and balance due (UX-04) when the user may see orders. */
    private PageResponse<CustomerDtos.CustomerSummary> withOrderStats(PageResponse<CustomerDtos.CustomerSummary> page) {
        if (page.items().isEmpty() || !CurrentUser.require().has(Permissions.ORDER_VIEW)) {
            return page;
        }
        List<Long> ids = page.items().stream().map(CustomerDtos.CustomerSummary::id).toList();
        String placeholders = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        Map<Long, CustomerDtos.CustomerSummary> stats = new java.util.HashMap<>();
        Map<Long, CustomerDtos.CustomerSummary> byId = new java.util.HashMap<>();
        page.items().forEach(c -> byId.put(c.id(), c));
        jdbc.query("""
                SELECT o.customer_id, count(*) AS orders, max(o.order_date) AS last_order,
                       COALESCE(sum(GREATEST(o.total_amount - COALESCE(p.paid, 0), 0)), 0) AS balance
                FROM orders o
                LEFT JOIN (SELECT order_id, sum(amount) AS paid FROM order_payments GROUP BY order_id) p
                  ON p.order_id = o.id
                WHERE o.status NOT IN ('DRAFT', 'CANCELLED') AND o.customer_id IN (""" + placeholders + """
                ) GROUP BY o.customer_id""", rs -> {
            long id = rs.getLong("customer_id");
            stats.put(id, byId.get(id).withOrders(rs.getInt("orders"),
                    rs.getObject("last_order", java.time.LocalDate.class), rs.getBigDecimal("balance")));
        }, ids.toArray());
        List<CustomerDtos.CustomerSummary> items = page.items().stream()
                .map(c -> stats.getOrDefault(c.id(), c.withOrders(0, null, java.math.BigDecimal.ZERO.setScale(2))))
                .toList();
        return new PageResponse<>(items, page.page(), page.size(), page.totalItems(), page.totalPages());
    }

    @Transactional(readOnly = true)
    public List<CustomerDtos.CustomerSummary> mobileMatches(String mobile) {
        String normalized = Normalizers.mobile(mobile);
        if (normalized == null) {
            return List.of();
        }
        return customers.findByAnyMobile(normalized).stream().map(CustomerDtos.CustomerSummary::from).toList();
    }

    @Transactional(readOnly = true)
    public CustomerDtos.CustomerResponse get(long id) {
        return toResponse(load(id));
    }

    @Transactional
    public CustomerDtos.CustomerResponse create(CustomerDtos.CustomerRequest req) {
        long actorId = CurrentUser.require().id();
        Customer customer = new Customer();
        apply(customer, req);
        customer.setCreatedBy(actorId);
        customer.setUpdatedBy(actorId);
        customers.saveAndFlush(customer);
        if (req.address() != null) {
            CustomerAddress address = new CustomerAddress(customer.getId());
            applyAddress(address, req.address());
            address.setDefaultAddress(true);
            addresses.save(address);
        }
        audit.recordForCustomer(customer.getId(), "CUSTOMER_CREATED", "CUSTOMER", customer.getId(),
                "Registered customer " + customer.getCustomerCode(), null, snapshot(customer));
        return toResponse(customer);
    }

    @Transactional
    public CustomerDtos.CustomerResponse update(long id, CustomerDtos.CustomerRequest req) {
        Customer customer = load(id);
        requireVersion(customer.getRowVersion(), req.rowVersion());
        Map<String, Object> before = snapshot(customer);
        apply(customer, req);
        Map<String, Object> after = snapshot(customer);
        if (!Objects.equals(before, after)) {
            customer.setUpdatedBy(CurrentUser.require().id());
            audit.recordForCustomer(id, "CUSTOMER_UPDATED", "CUSTOMER", id,
                    "Updated customer " + customer.getCustomerCode(), changed(before, after), changed(after, before));
        }
        customers.flush();
        return toResponse(customer);
    }

    @Transactional
    public CustomerDtos.CustomerResponse deactivate(long id, CustomerDtos.StatusRequest req) {
        Customer customer = load(id);
        requireVersion(customer.getRowVersion(), req.rowVersion());
        if (!customer.isActive()) {
            throw ApiException.rule("CUSTOMER_ALREADY_INACTIVE", "Customer is already inactive.");
        }
        customer.deactivate(Normalizers.trimToNull(req.reason()));
        customer.setUpdatedBy(CurrentUser.require().id());
        audit.recordForCustomer(id, "CUSTOMER_DEACTIVATED", "CUSTOMER", id,
                "Deactivated customer " + customer.getCustomerCode(), Map.of("active", true),
                reasonMap(customer.getDeactivationReason()));
        customers.flush();
        return toResponse(customer);
    }

    @Transactional
    public CustomerDtos.CustomerResponse reactivate(long id, CustomerDtos.StatusRequest req) {
        Customer customer = load(id);
        requireVersion(customer.getRowVersion(), req.rowVersion());
        if (customer.isActive()) {
            throw ApiException.rule("CUSTOMER_ALREADY_ACTIVE", "Customer is already active.");
        }
        customer.reactivate();
        customer.setUpdatedBy(CurrentUser.require().id());
        audit.recordForCustomer(id, "CUSTOMER_REACTIVATED", "CUSTOMER", id,
                "Reactivated customer " + customer.getCustomerCode(), Map.of("active", false), Map.of("active", true));
        customers.flush();
        return toResponse(customer);
    }

    @Transactional
    public CustomerDtos.AddressResponse addAddress(long customerId, CustomerDtos.AddressRequest req) {
        Customer customer = lockActive(customerId);
        boolean first = addresses.findByCustomerIdOrderByDefaultAddressDescIdAsc(customerId).isEmpty();
        if (req.defaultAddress() || first) {
            addresses.clearOtherDefaults(customerId, -1L);
        }
        CustomerAddress address = new CustomerAddress(customerId);
        applyAddress(address, req);
        address.setDefaultAddress(req.defaultAddress() || first);
        addresses.saveAndFlush(address);
        audit.recordForCustomer(customerId, "CUSTOMER_ADDRESS_ADDED", "CUSTOMER_ADDRESS", address.getId(),
                "Added address '" + address.getLabel() + "' for " + customer.getCustomerCode(), null, addressMap(address));
        return CustomerDtos.AddressResponse.from(address);
    }

    @Transactional
    public CustomerDtos.AddressResponse updateAddress(long customerId, long addressId, CustomerDtos.AddressRequest req) {
        lockActive(customerId);
        CustomerAddress existing = loadAddress(customerId, addressId);
        requireVersion(existing.getRowVersion(), req.rowVersion());
        Map<String, Object> before = addressMap(existing);
        if (req.defaultAddress() && !existing.isDefaultAddress()) {
            addresses.clearOtherDefaults(customerId, addressId);
        }
        CustomerAddress address = loadAddress(customerId, addressId);
        applyAddress(address, req);
        if (req.defaultAddress()) {
            address.setDefaultAddress(true);
        }
        addresses.saveAndFlush(address);
        audit.recordForCustomer(customerId, "CUSTOMER_ADDRESS_UPDATED", "CUSTOMER_ADDRESS", addressId,
                "Updated address '" + address.getLabel() + "'", before, addressMap(address));
        return CustomerDtos.AddressResponse.from(address);
    }

    @Transactional
    public void deleteAddress(long customerId, long addressId) {
        lockActive(customerId);
        CustomerAddress address = loadAddress(customerId, addressId);
        Map<String, Object> before = addressMap(address);
        addresses.delete(address);
        addresses.flush();
        if (address.isDefaultAddress()) {
            addresses.findByCustomerIdOrderByDefaultAddressDescIdAsc(customerId).stream().findFirst()
                    .ifPresent(next -> next.setDefaultAddress(true));
        }
        audit.recordForCustomer(customerId, "CUSTOMER_ADDRESS_DELETED", "CUSTOMER_ADDRESS", addressId,
                "Removed address '" + before.get("label") + "'", before, null);
    }

    private Customer load(long id) {
        return customers.findById(id)
                .orElseThrow(() -> ApiException.notFound("CUSTOMER_NOT_FOUND", "Customer not found."));
    }

    private Customer lockActive(long id) {
        Customer customer = customers.lockById(id)
                .orElseThrow(() -> ApiException.notFound("CUSTOMER_NOT_FOUND", "Customer not found."));
        if (!customer.isActive()) {
            throw ApiException.rule("CUSTOMER_INACTIVE", "Reactivate the customer before making changes.");
        }
        return customer;
    }

    private CustomerAddress loadAddress(long customerId, long addressId) {
        return addresses.findByIdAndCustomerId(addressId, customerId)
                .orElseThrow(() -> ApiException.notFound("ADDRESS_NOT_FOUND", "Address not found."));
    }

    private CustomerDtos.CustomerResponse toResponse(Customer c) {
        Long profiles = jdbc.queryForObject("SELECT count(*) FROM measurement_profiles WHERE customer_id = ?",
                Long.class, c.getId());
        Long orders = CurrentUser.require().has(Permissions.ORDER_VIEW)
                ? jdbc.queryForObject("SELECT count(*) FROM orders WHERE customer_id = ?", Long.class, c.getId())
                : null;
        return CustomerDtos.CustomerResponse.from(c, addresses.findByCustomerIdOrderByDefaultAddressDescIdAsc(c.getId()),
                profiles == null ? 0 : profiles, orders);
    }

    private static void requireVersion(long actual, Long expected) {
        if (expected == null) {
            throw ApiException.validation(List.of(new ApiException.FieldError("rowVersion", "REQUIRED",
                    "rowVersion is required for updates.")));
        }
        if (actual != expected) {
            throw ApiException.stale();
        }
    }

    private static void apply(Customer c, CustomerDtos.CustomerRequest req) {
        List<ApiException.FieldError> errors = new ArrayList<>();
        String mobile = Normalizers.mobile(req.mobile());
        if (!Normalizers.isValidMobile(mobile)) {
            errors.add(new ApiException.FieldError("mobile", "FORMAT", "Enter a valid mobile number."));
        }
        String alternate = Normalizers.mobile(req.alternateMobile());
        if (alternate != null && !Normalizers.isValidMobile(alternate)) {
            errors.add(new ApiException.FieldError("alternateMobile", "FORMAT", "Enter a valid mobile number."));
        }
        String email = Normalizers.email(req.email());
        Customer.ContactChannel channel = req.preferredContactChannel() == null
                ? Customer.ContactChannel.PHONE : req.preferredContactChannel();
        if (channel == Customer.ContactChannel.EMAIL && email == null) {
            errors.add(new ApiException.FieldError("email", "REQUIRED_FOR_CHANNEL",
                    "Email is required when email is the preferred channel."));
        }
        if (!errors.isEmpty()) {
            throw ApiException.validation(errors);
        }
        c.setFullName(req.fullName().strip());
        c.setMobile(mobile);
        c.setAlternateMobile(alternate);
        c.setEmail(email);
        c.setPreferredLanguage(req.preferredLanguage() == null ? "EN" : req.preferredLanguage());
        c.setPreferredContactChannel(channel);
        c.setSource(req.source());
        c.setNotes(Normalizers.trimToNull(req.notes()));
        c.setMarketingConsent(req.marketingConsent());
    }

    private static void applyAddress(CustomerAddress a, CustomerDtos.AddressRequest req) {
        a.setLabel(req.label().strip());
        a.setLine1(req.line1().strip());
        a.setLine2(Normalizers.trimToNull(req.line2()));
        a.setCity(req.city().strip());
        a.setState(req.state().strip());
        a.setPostalCode(req.postalCode());
    }

    private static Map<String, Object> snapshot(Customer c) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("fullName", c.getFullName());
        map.put("mobile", c.getMobile());
        map.put("alternateMobile", c.getAlternateMobile());
        map.put("email", c.getEmail());
        map.put("preferredLanguage", c.getPreferredLanguage());
        map.put("preferredContactChannel", c.getPreferredContactChannel().name());
        map.put("source", c.getSource().name());
        map.put("notes", c.getNotes());
        map.put("marketingConsent", c.isMarketingConsent());
        return map;
    }

    private static Map<String, Object> addressMap(CustomerAddress a) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("label", a.getLabel());
        map.put("line1", a.getLine1());
        map.put("line2", a.getLine2());
        map.put("city", a.getCity());
        map.put("state", a.getState());
        map.put("postalCode", a.getPostalCode());
        map.put("default", a.isDefaultAddress());
        return map;
    }

    private static Map<String, Object> changed(Map<String, Object> source, Map<String, Object> other) {
        Map<String, Object> diff = new LinkedHashMap<>();
        source.forEach((k, v) -> {
            if (!Objects.equals(v, other.get(k))) {
                diff.put(k, v);
            }
        });
        return diff;
    }

    private static Map<String, Object> reasonMap(String reason) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("active", false);
        map.put("reason", reason);
        return map;
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
