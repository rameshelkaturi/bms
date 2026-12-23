package com.threadsandknots.order;

import com.threadsandknots.audit.AuditController.AuditEventResponse;
import com.threadsandknots.audit.AuditEventRepository;
import com.threadsandknots.audit.AuditService;
import com.threadsandknots.catalogue.GarmentType;
import com.threadsandknots.catalogue.GarmentTypeRepository;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import com.threadsandknots.customer.Customer;
import com.threadsandknots.customer.CustomerRepository;
import com.threadsandknots.measurement.MeasurementProfile;
import com.threadsandknots.measurement.MeasurementProfileRepository;
import com.threadsandknots.order.OrderEnums.Channel;
import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.order.OrderEnums.OrderStatus;
import com.threadsandknots.order.OrderEnums.PaymentType;
import com.threadsandknots.order.OrderEnums.Priority;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orders and their garments (FR-009, FR-010, FR-011): creation, drafts, confirmation, garment status lifecycle,
 * cancellation and payments. All amounts are calculated on the server; client totals are never trusted.
 */
@Service
public class OrderService {

    private static final Map<String, String> SORTS = Map.of(
            "createdAt", "o.created_at",
            "promisedDate", "o.promised_date",
            "orderNumber", "o.order_number",
            "totalAmount", "o.total_amount");
    private static final Set<OrderStatus> ACTIVE = Set.of(OrderStatus.CONFIRMED, OrderStatus.IN_PROGRESS,
            OrderStatus.READY);

    private final OrderRepository orders;
    private final OrderItemRepository items;
    private final OrderSnapshotRepository snapshots;
    private final ItemStatusChangeRepository history;
    private final OrderPaymentRepository payments;
    private final OrderAttachmentRepository attachments;
    private final CustomerRepository customers;
    private final GarmentTypeRepository garmentTypes;
    private final MeasurementProfileRepository profiles;
    private final OrderSnapshotService snapshotService;
    private final OrderNumberGenerator numbers;
    private final OrderAttachmentService attachmentService;
    private final AuditService audit;
    private final AuditEventRepository auditEvents;
    private final ProductionGate production;
    private final JdbcTemplate jdbc;
    private final ZoneId zone;

    public OrderService(OrderRepository orders, OrderItemRepository items, OrderSnapshotRepository snapshots,
                        ItemStatusChangeRepository history, OrderPaymentRepository payments,
                        OrderAttachmentRepository attachments, CustomerRepository customers,
                        GarmentTypeRepository garmentTypes, MeasurementProfileRepository profiles,
                        OrderSnapshotService snapshotService, OrderNumberGenerator numbers,
                        OrderAttachmentService attachmentService, AuditService audit,
                        AuditEventRepository auditEvents, ProductionGate production, JdbcTemplate jdbc,
                        @Value("${tnk.business-zone:Asia/Kolkata}") String zone) {
        this.orders = orders;
        this.items = items;
        this.snapshots = snapshots;
        this.history = history;
        this.payments = payments;
        this.attachments = attachments;
        this.customers = customers;
        this.garmentTypes = garmentTypes;
        this.profiles = profiles;
        this.snapshotService = snapshotService;
        this.numbers = numbers;
        this.attachmentService = attachmentService;
        this.audit = audit;
        this.auditEvents = auditEvents;
        this.production = production;
        this.jdbc = jdbc;
        this.zone = ZoneId.of(zone);
    }

    // ------------------------------------------------------------------ queries

    @Transactional(readOnly = true)
    public PageResponse<OrderDtos.OrderSummary> search(String q, String status, Channel channel, Priority priority,
                                                       Long customerId, LocalDate dueFrom, LocalDate dueTo,
                                                       boolean overdue, int page, int size, String sort) {
        LocalDate today = today();
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        List<Object> args = new ArrayList<>();
        String query = Normalizers.trimToNull(q);
        if (query != null) {
            String like = "%" + escapeLike(query.toLowerCase(Locale.ROOT)) + "%";
            where.append(" AND (lower(o.order_number) LIKE ? ESCAPE '\\' OR lower(c.full_name) LIKE ? ESCAPE '\\'"
                    + " OR lower(c.customer_code) LIKE ? ESCAPE '\\'");
            args.add(like);
            args.add(like);
            args.add(like);
            String digits = query.replaceAll("\\D", "");
            if (digits.length() >= 3) {
                where.append(" OR c.mobile LIKE ?");
                args.add("%" + digits + "%");
            }
            where.append(")");
        }
        if (status != null && !status.isBlank()) {
            if (status.equals("OPEN")) {
                where.append(" AND o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')");
            } else {
                OrderStatus parsed;
                try {
                    parsed = OrderStatus.valueOf(status);
                } catch (IllegalArgumentException e) {
                    throw ApiException.badRequest("INVALID_PARAMETER", "Invalid value for parameter status");
                }
                where.append(" AND o.status = ?");
                args.add(parsed.name());
            }
        }
        if (channel != null) {
            where.append(" AND o.channel = ?");
            args.add(channel.name());
        }
        if (priority != null) {
            where.append(" AND o.priority = ?");
            args.add(priority.name());
        }
        if (customerId != null) {
            where.append(" AND o.customer_id = ?");
            args.add(customerId);
        }
        if (dueFrom != null) {
            where.append(" AND o.promised_date >= ?");
            args.add(Date.valueOf(dueFrom));
        }
        if (dueTo != null) {
            where.append(" AND o.promised_date <= ?");
            args.add(Date.valueOf(dueTo));
        }
        if (overdue) {
            where.append(" AND o.promised_date < ? AND o.status IN ('CONFIRMED', 'IN_PROGRESS', 'READY')");
            args.add(Date.valueOf(today));
        }

        String requested = sort == null || sort.isBlank() ? "createdAt,desc" : sort;
        String[] parts = requested.split(",");
        String column = SORTS.get(parts[0].strip());
        if (column == null) {
            throw ApiException.badRequest("INVALID_SORT", "Unsupported sort property");
        }
        boolean desc = parts.length > 1 && parts[1].strip().equalsIgnoreCase("desc");
        int safeSize = Math.min(Math.max(size, 1), Normalizers.MAX_PAGE_SIZE);
        int safePage = Math.max(page, 0);

        String from = " FROM orders o JOIN customers c ON c.id = o.customer_id";
        Long total = jdbc.queryForObject("SELECT count(*)" + from + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(safeSize);
        pageArgs.add((long) safePage * safeSize);
        List<OrderDtos.OrderSummary> rows = jdbc.query("""
                SELECT o.id, o.order_number, o.customer_id, c.customer_code, c.full_name, c.mobile, o.channel,
                       o.status, o.priority, o.order_date, o.promised_date, o.total_amount, o.created_at,
                       (SELECT count(*) FROM order_items i WHERE i.order_id = o.id AND i.status <> 'CANCELLED')
                           AS garments,
                       (SELECT count(*) FROM order_items i WHERE i.order_id = o.id AND i.status = 'DELIVERED')
                           AS delivered,
                       COALESCE((SELECT sum(p.amount) FROM order_payments p WHERE p.order_id = o.id), 0) AS paid
                """ + from + where + " ORDER BY " + column + (desc ? " DESC NULLS LAST" : " ASC NULLS LAST")
                + ", o.id DESC LIMIT ? OFFSET ?", (rs, n) -> {
            OrderStatus st = OrderStatus.valueOf(rs.getString("status"));
            LocalDate promised = rs.getObject("promised_date", LocalDate.class);
            BigDecimal totalAmount = rs.getBigDecimal("total_amount");
            BigDecimal paid = rs.getBigDecimal("paid");
            return new OrderDtos.OrderSummary(rs.getLong("id"), rs.getString("order_number"),
                    rs.getLong("customer_id"), rs.getString("customer_code"), rs.getString("full_name"),
                    rs.getString("mobile"), Channel.valueOf(rs.getString("channel")), st,
                    Priority.valueOf(rs.getString("priority")), rs.getObject("order_date", LocalDate.class),
                    promised, rs.getInt("garments"), rs.getInt("delivered"), totalAmount, paid,
                    balance(st, totalAmount, paid), OrderRules.isOverdue(st, promised, today),
                    rs.getTimestamp("created_at").toInstant());
        }, pageArgs.toArray());
        long totalItems = total == null ? 0 : total;
        return new PageResponse<>(rows, safePage, safeSize, totalItems,
                (int) Math.ceil(totalItems / (double) safeSize));
    }

    @Transactional(readOnly = true)
    public OrderDtos.OrderResponse get(long id) {
        return toResponse(load(id));
    }

    @Transactional(readOnly = true)
    public OrderDtos.ItemDetailResponse item(long orderId, long itemId) {
        Order order = load(orderId);
        OrderItem item = loadItem(order, itemId);
        Customer customer = customers.findById(order.getCustomerId()).orElseThrow();
        List<OrderSnapshot> all = snapshots.findByOrderItemIdOrderByCreatedAtDescIdDesc(itemId);
        Map<Long, Integer> latest = latestVersions(all);
        OrderSnapshot current = all.stream().filter(s -> s.getId().equals(item.getCurrentSnapshotId())).findFirst()
                .orElse(null);
        List<OrderAttachment> files = attachments.findByOrderItemId(itemId);
        OrderDtos.SnapshotResponse measurement = current == null ? null
                : new OrderDtos.SnapshotResponse(summary(current, latest), current.getNotes(),
                current.getValues().stream().map(OrderSnapshotValue::toResponse).toList());
        return new OrderDtos.ItemDetailResponse(
                new OrderDtos.OrderRef(order.getId(), order.getOrderNumber(), order.getStatus(), order.getPriority(),
                        order.getOrderDate(), order.getPromisedDate(), order.getNotes(), customerRef(customer)),
                itemResponse(order, item, current == null ? null : summary(current, latest), files.size(), today(),
                        production.disabledStages()),
                measurement,
                all.stream().filter(s -> current == null || !s.getId().equals(current.getId()))
                        .map(s -> summary(s, latest)).toList(),
                history.findByOrderItemIdOrderByChangedAtAscIdAsc(itemId).stream()
                        .map(OrderDtos.StatusChangeResponse::from).toList(),
                files.stream().map(OrderDtos.AttachmentResponse::from).toList());
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditEventResponse> timeline(long orderId, int page, int size) {
        load(orderId);
        var pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), Normalizers.MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "occurredAt").and(Sort.by(Sort.Direction.DESC, "id")));
        return PageResponse.of(auditEvents.findByEntityTypeAndEntityId("ORDER", String.valueOf(orderId), pageable),
                e -> new AuditEventResponse(e.getId(), e.getOccurredAt(), e.getActorId(), e.getActorName(),
                        e.getAction(), e.getEntityType(), e.getEntityId(), e.getCustomerId(), e.getSummary(), null,
                        null));
    }

    // ------------------------------------------------------------------ orders

    @Transactional
    public OrderDtos.OrderResponse create(OrderDtos.CreateOrderRequest req) {
        CurrentStaff actor = CurrentUser.require();
        if (req.advancePayment() != null) {
            if (!req.confirm()) {
                throw ApiException.rule("ADVANCE_REQUIRES_CONFIRMATION",
                        "Confirm the order to record an advance payment.");
            }
            requirePermission(actor, Permissions.PAYMENT_MANAGE);
        }
        Customer customer = customers.findById(req.customerId())
                .orElseThrow(() -> ApiException.notFound("CUSTOMER_NOT_FOUND", "Customer not found."));
        requireActiveCustomer(customer);
        LocalDate orderDate = req.orderDate() == null ? today() : req.orderDate();
        List<ApiException.FieldError> errors = new ArrayList<>();
        validateOrderDates(orderDate, req.promisedDate(), errors);
        for (int i = 0; i < req.items().size(); i++) {
            validateDueDate(req.items().get(i).dueDate(), orderDate, req.promisedDate(), "items[" + i + "].dueDate",
                    errors);
        }
        throwIfAny(errors);

        Order order = new Order(numbers.next(orderDate.getYear()), customer.getId(), actor.id());
        order.setChannel(req.channel());
        order.setPriority(req.priority() == null ? Priority.NORMAL : req.priority());
        order.setOrderDate(orderDate);
        order.setPromisedDate(req.promisedDate());
        order.setNotes(Normalizers.trimToNull(req.notes()));
        orders.saveAndFlush(order);

        List<OrderItem> created = new ArrayList<>();
        for (int i = 0; i < req.items().size(); i++) {
            created.add(newItem(order, req.items().get(i), actor, "items[" + i + "]."));
        }
        applyTotals(order, created, req.discountAmount(), BigDecimal.ZERO);
        audit.recordForCustomer(customer.getId(), "ORDER_CREATED", "ORDER", order.getId(),
                "Created order " + order.getOrderNumber() + " with " + created.size() + " garment(s)", null,
                orderMap(order));
        if (req.confirm()) {
            confirmInternal(order, customer, created, req.advancePayment(), actor);
        }
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse update(long id, OrderDtos.UpdateOrderRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(id);
        requireVersion(order.getRowVersion(), req.rowVersion());
        requireOpen(order);
        List<OrderItem> all = items.findByOrderIdOrderByItemNoAsc(id);
        List<ApiException.FieldError> errors = new ArrayList<>();
        if (!order.isDraft() && !req.orderDate().equals(order.getOrderDate())) {
            errors.add(new ApiException.FieldError("orderDate", "LOCKED",
                    "The order date can't be changed after confirmation."));
        }
        if (order.isConfirmed() && req.promisedDate() == null) {
            errors.add(new ApiException.FieldError("promisedDate", "REQUIRED", "Set the promised delivery date."));
        }
        validateOrderDates(req.orderDate(), req.promisedDate(), errors);
        for (OrderItem item : all) {
            if (OrderRules.isClosed(item.getStatus()) || item.getDueDate() == null) {
                continue;
            }
            if (req.promisedDate() != null && item.getDueDate().isAfter(req.promisedDate())) {
                errors.add(new ApiException.FieldError("promisedDate", "BEFORE_GARMENT_DUE",
                        "Some garments are due after this date. Change their due dates first."));
                break;
            }
            if (item.getDueDate().isBefore(req.orderDate())) {
                errors.add(new ApiException.FieldError("orderDate", "AFTER_GARMENT_DUE",
                        "Some garments are due before this date. Change their due dates first."));
                break;
            }
        }
        throwIfAny(errors);

        Map<String, Object> before = orderMap(order);
        order.setChannel(req.channel());
        order.setPriority(req.priority());
        order.setOrderDate(req.orderDate());
        order.setPromisedDate(req.promisedDate());
        order.setNotes(Normalizers.trimToNull(req.notes()));
        applyTotals(order, all, req.discountAmount(), paid(order));
        Map<String, Object> after = orderMap(order);
        if (!before.equals(after)) {
            order.setUpdatedBy(actor.id());
            audit.recordForCustomer(order.getCustomerId(), "ORDER_UPDATED", "ORDER", id,
                    "Updated order " + order.getOrderNumber(), changed(before, after), changed(after, before));
        }
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse confirm(long id, OrderDtos.ConfirmRequest req) {
        CurrentStaff actor = CurrentUser.require();
        if (req.advancePayment() != null) {
            requirePermission(actor, Permissions.PAYMENT_MANAGE);
        }
        Order order = lock(id);
        requireVersion(order.getRowVersion(), req.rowVersion());
        Customer customer = customers.findById(order.getCustomerId()).orElseThrow();
        confirmInternal(order, customer, items.findByOrderIdOrderByItemNoAsc(id), req.advancePayment(), actor);
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse cancel(long id, OrderDtos.CancelRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(id);
        requireVersion(order.getRowVersion(), req.rowVersion());
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw ApiException.rule("ORDER_ALREADY_CANCELLED", "This order is already cancelled.");
        }
        if (items.findByOrderIdOrderByItemNoAsc(id).stream().anyMatch(i -> i.getStatus() == ItemStatus.DELIVERED)) {
            throw ApiException.rule("ORDER_HAS_DELIVERIES",
                    "Some garments were already delivered. Cancel the remaining garments individually.");
        }
        OrderStatus previous = order.getStatus();
        String reason = req.reason().strip();
        order.cancel(actor.id(), reason);
        order.setUpdatedBy(actor.id());
        audit.recordForCustomer(order.getCustomerId(), "ORDER_CANCELLED", "ORDER", id,
                "Cancelled order " + order.getOrderNumber(), Map.of("status", previous.name()),
                Map.of("status", OrderStatus.CANCELLED.name(), "reason", reason));
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse reopen(long id, OrderDtos.ReopenRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(id);
        requireVersion(order.getRowVersion(), req.rowVersion());
        if (order.getStatus() != OrderStatus.CANCELLED) {
            throw ApiException.rule("ORDER_NOT_CANCELLED", "Only cancelled orders can be reopened.");
        }
        requireActiveCustomer(customers.findById(order.getCustomerId()).orElseThrow());
        order.clearCancellation();
        order.setStatus(order.isConfirmed()
                ? OrderRules.deriveStatus(statuses(items.findByOrderIdOrderByItemNoAsc(id))) : OrderStatus.DRAFT);
        order.setUpdatedBy(actor.id());
        String reason = Normalizers.trimToNull(req.reason());
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("status", order.getStatus().name());
        after.put("reason", reason);
        audit.recordForCustomer(order.getCustomerId(), "ORDER_REOPENED", "ORDER", id,
                "Reopened order " + order.getOrderNumber(), Map.of("status", OrderStatus.CANCELLED.name()), after);
        orders.flush();
        return toResponse(order);
    }

    // ------------------------------------------------------------------ garments

    @Transactional
    public OrderDtos.OrderResponse addItem(long orderId, OrderDtos.ItemRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(orderId);
        requireOpen(order);
        requireActiveCustomer(customers.findById(order.getCustomerId()).orElseThrow());
        List<OrderItem> all = new ArrayList<>(items.findByOrderIdOrderByItemNoAsc(orderId));
        if (all.stream().filter(i -> i.getStatus() != ItemStatus.CANCELLED).count() >= OrderDtos.MAX_ITEMS) {
            throw ApiException.rule("TOO_MANY_ITEMS", "An order can have at most " + OrderDtos.MAX_ITEMS
                    + " garments.");
        }
        List<ApiException.FieldError> errors = new ArrayList<>();
        validateDueDate(req.dueDate(), order.getOrderDate(), order.getPromisedDate(), "dueDate", errors);
        throwIfAny(errors);
        OrderItem item = newItem(order, req, actor, "");
        all.add(item);
        applyTotals(order, all, order.getDiscountAmount(), paid(order));
        if (order.isConfirmed()) {
            order.setStatus(OrderRules.deriveStatus(statuses(all)));
        }
        order.setUpdatedBy(actor.id());
        audit.recordForCustomer(order.getCustomerId(), "ORDER_ITEM_ADDED", "ORDER", orderId,
                "Added " + describe(item) + " to order " + order.getOrderNumber(), null, item.auditMap());
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse updateItem(long orderId, long itemId, OrderDtos.ItemUpdateRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(orderId);
        requireOpen(order);
        OrderItem item = loadItem(order, itemId);
        requireVersion(item.getRowVersion(), req.rowVersion());
        if (OrderRules.isClosed(item.getStatus())) {
            throw ApiException.rule("ITEM_CLOSED", "Delivered or cancelled garments can't be changed.");
        }
        List<ApiException.FieldError> errors = new ArrayList<>();
        if (order.isConfirmed()) {
            if (req.unitPrice() == null) {
                errors.add(new ApiException.FieldError("unitPrice", "REQUIRED", "Enter the price."));
            }
            if (req.dueDate() == null) {
                errors.add(new ApiException.FieldError("dueDate", "REQUIRED", "Set the due date."));
            }
        }
        validateDueDate(req.dueDate(), order.getOrderDate(), order.getPromisedDate(), "dueDate", errors);
        throwIfAny(errors);

        if (req.measurementsNotRequired() != item.isMeasurementsNotRequired()) {
            if (!OrderRules.measurementsEditable(item.getStatus())) {
                throw measurementsLocked();
            }
            if (!req.measurementsNotRequired() && order.isConfirmed() && item.getCurrentSnapshotId() == null) {
                throw ApiException.rule("MEASUREMENTS_REQUIRED",
                        "Add measurements for this garment instead of clearing 'measurements not required'.");
            }
        }
        Map<String, Object> before = item.auditMap();
        item.setPricing(req.quantity(), req.unitPrice());
        item.setDueDate(req.dueDate());
        item.setDesign(req.design());
        if (req.measurementsNotRequired() && item.getCurrentSnapshotId() != null) {
            Long previous = item.getCurrentSnapshotId();
            item.setCurrentSnapshotId(null);
            items.flush();
            if (order.isDraft()) {
                snapshotService.discard(previous);
            }
        }
        item.setMeasurementsNotRequired(req.measurementsNotRequired());
        List<OrderItem> all = items.findByOrderIdOrderByItemNoAsc(orderId);
        applyTotals(order, all, order.getDiscountAmount(), paid(order));
        Map<String, Object> after = item.auditMap();
        if (!before.equals(after)) {
            order.setUpdatedBy(actor.id());
            audit.recordForCustomer(order.getCustomerId(), "ORDER_ITEM_UPDATED", "ORDER", orderId,
                    "Updated " + describe(item), changed(before, after), changed(after, before));
        }
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse removeItem(long orderId, long itemId) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(orderId);
        if (!order.isDraft()) {
            throw ApiException.rule("ORDER_NOT_DRAFT",
                    "Garments can only be removed from draft orders. Cancel the garment instead.");
        }
        OrderItem item = loadItem(order, itemId);
        List<OrderItem> all = new ArrayList<>(items.findByOrderIdOrderByItemNoAsc(orderId));
        if (all.size() == 1) {
            throw ApiException.rule("LAST_ITEM", "An order needs at least one garment.");
        }
        attachmentService.deleteAllForItem(order, item.getId());
        item.setCurrentSnapshotId(null);
        items.flush();
        snapshotService.discardAllForItem(item.getId());
        items.delete(item);
        items.flush();
        all.removeIf(i -> i.getId().equals(itemId));
        applyTotals(order, all, order.getDiscountAmount(), BigDecimal.ZERO);
        order.setUpdatedBy(actor.id());
        audit.recordForCustomer(order.getCustomerId(), "ORDER_ITEM_REMOVED", "ORDER", orderId,
                "Removed " + describe(item) + " from draft order " + order.getOrderNumber(), item.auditMap(), null);
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse cancelItem(long orderId, long itemId, OrderDtos.CancelRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(orderId);
        if (order.isDraft()) {
            throw ApiException.rule("ORDER_IS_DRAFT", "Remove the garment from the draft instead.");
        }
        requireOpen(order);
        OrderItem item = loadItem(order, itemId);
        requireVersion(item.getRowVersion(), req.rowVersion());
        if (OrderRules.isClosed(item.getStatus())) {
            throw ApiException.rule("ITEM_CLOSED", "Delivered or cancelled garments can't be changed.");
        }
        List<OrderItem> all = items.findByOrderIdOrderByItemNoAsc(orderId);
        boolean othersActive = all.stream().anyMatch(i -> !i.getId().equals(itemId)
                && i.getStatus() != ItemStatus.CANCELLED);
        if (!othersActive) {
            throw ApiException.rule("LAST_ITEM", "This is the only garment left. Cancel the whole order instead.");
        }
        ItemStatus from = item.getStatus();
        String reason = req.reason().strip();
        item.moveTo(ItemStatus.CANCELLED);
        item.setCancellationReason(reason);
        history.save(new ItemStatusChange(item.getId(), from, ItemStatus.CANCELLED, reason, actor.id(),
                actor.fullName()));
        production.afterMove(order, item, from, ItemStatus.CANCELLED, reason, actor, false);
        applyTotals(order, all, order.getDiscountAmount(), paid(order));
        order.setStatus(OrderRules.deriveStatus(statuses(all)));
        order.setUpdatedBy(actor.id());
        audit.recordForCustomer(order.getCustomerId(), "ORDER_ITEM_CANCELLED", "ORDER", orderId,
                "Cancelled " + describe(item), Map.of("status", from.name()),
                Map.of("status", ItemStatus.CANCELLED.name(), "reason", reason));
        orders.flush();
        return toResponse(order);
    }

    @Transactional
    public OrderDtos.OrderResponse changeItemStatus(long orderId, long itemId, OrderDtos.StatusChangeRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(orderId);
        requireActive(order);
        OrderItem item = loadItem(order, itemId);
        requireVersion(item.getRowVersion(), req.rowVersion());
        moveItem(order, item, req.status(), req.note(), actor, false);
        orders.flush();
        return toResponse(order);
    }

    /** Locks an order for a production change; garment status changes must hold this lock. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Order lockOrder(long orderId) {
        return lock(orderId);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public OrderItem itemOf(Order order, long itemId) {
        return loadItem(order, itemId);
    }

    /**
     * Moves a garment along the production lifecycle (validated against the transition matrix and the production
     * rules), records the history, re-derives the order status and audits the change. The caller holds the order
     * lock.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void moveItem(Order order, OrderItem item, ItemStatus to, String rawNote, CurrentStaff actor,
                         boolean recordsHandled) {
        requireActive(order);
        ItemStatus from = item.getStatus();
        if (!OrderRules.canMove(from, to)) {
            throw ApiException.rule("INVALID_TRANSITION",
                    "A garment in " + label(from) + " can't move to " + label(to) + ".");
        }
        if (production.disabledStages().contains(to)) {
            throw ApiException.rule("STAGE_DISABLED",
                    "The " + label(to).toLowerCase(Locale.ROOT) + " stage is switched off in production settings.");
        }
        String note = Normalizers.trimToNull(rawNote);
        if (to == ItemStatus.ALTERATION && note == null) {
            throw ApiException.validation(List.of(new ApiException.FieldError("note", "REQUIRED",
                    "Describe the alteration needed.")));
        }
        production.checkMove(item, from, to);
        item.moveTo(to);
        history.save(new ItemStatusChange(item.getId(), from, to, note, actor.id(), actor.fullName()));
        items.flush();
        List<OrderItem> all = items.findByOrderIdOrderByItemNoAsc(order.getId());
        order.setStatus(OrderRules.deriveStatus(statuses(all)));
        order.setUpdatedBy(actor.id());
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("status", to.name());
        after.put("note", note);
        audit.recordForCustomer(order.getCustomerId(), "ORDER_ITEM_STATUS_CHANGED", "ORDER", order.getId(),
                describe(item) + ": " + label(from) + " → " + label(to), Map.of("status", from.name()), after);
        production.afterMove(order, item, from, to, note, actor, recordsHandled);
    }

    @Transactional
    public OrderDtos.OrderResponse replaceMeasurements(long orderId, long itemId, OrderDtos.SnapshotRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(orderId);
        requireOpen(order);
        OrderItem item = loadItem(order, itemId);
        requireVersion(item.getRowVersion(), req.rowVersion());
        if (!OrderRules.measurementsEditable(item.getStatus())) {
            throw measurementsLocked();
        }
        Long previous = item.getCurrentSnapshotId();
        OrderSnapshot snapshot = snapshotService.capture(order, item, req.measurement(), actor, "measurement.");
        item.setCurrentSnapshotId(snapshot.getId());
        item.setMeasurementsNotRequired(false);
        items.flush();
        if (previous != null && order.isDraft()) {
            snapshotService.discard(previous);
        }
        order.setUpdatedBy(actor.id());
        audit.recordForCustomer(order.getCustomerId(), "ORDER_MEASUREMENTS_CAPTURED", "ORDER", orderId,
                "Measurements for " + describe(item) + ": " + describe(snapshot), null, snapshotMap(snapshot));
        orders.flush();
        return toResponse(order);
    }

    // ------------------------------------------------------------------ payments

    @Transactional
    public OrderDtos.OrderResponse recordPayment(long orderId, OrderDtos.PaymentRequest req) {
        CurrentStaff actor = CurrentUser.require();
        Order order = lock(orderId);
        if (order.getStatus() == OrderStatus.DRAFT || order.getStatus() == OrderStatus.CANCELLED) {
            throw ApiException.rule("PAYMENT_NOT_ALLOWED", "Payments can be recorded only for confirmed orders.");
        }
        recordPaymentInternal(order, req, actor, false);
        orders.flush();
        return toResponse(order);
    }

    // ------------------------------------------------------------------ internals

    private OrderItem newItem(Order order, OrderDtos.ItemRequest req, CurrentStaff actor, String prefix) {
        GarmentType type = garmentTypes.findActive(req.garmentTypeId())
                .orElseThrow(() -> ApiException.validation(List.of(new ApiException.FieldError(
                        prefix + "garmentTypeId", "INACTIVE", "Choose an active garment type."))));
        int itemNo = order.takeItemNo();
        OrderItem item = new OrderItem(order.getId(), itemNo,
                OrderNumberGenerator.garmentCode(order.getOrderNumber(), itemNo), type.getId(), type.getName());
        item.setPricing(req.quantity(), req.unitPrice());
        item.setDueDate(req.dueDate());
        item.setDesign(req.design());
        item.setMeasurementsNotRequired(req.measurementsNotRequired() && req.measurement() == null);
        items.saveAndFlush(item);
        if (req.measurement() != null) {
            OrderSnapshot snapshot = snapshotService.capture(order, item, req.measurement(), actor,
                    prefix + "measurement.");
            item.setCurrentSnapshotId(snapshot.getId());
        }
        if (order.isConfirmed()) {
            List<ApiException.FieldError> problems = new ArrayList<>();
            checkComplete(item, prefix, problems);
            if (!problems.isEmpty()) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "ITEM_INCOMPLETE",
                        "Garments added to a confirmed order need a price and measurements.", problems);
            }
            if (item.getDueDate() == null) {
                item.setDueDate(order.getPromisedDate());
            }
            item.moveTo(ItemStatus.RECEIVED);
            history.save(new ItemStatusChange(item.getId(), null, ItemStatus.RECEIVED, "Added to confirmed order",
                    actor.id(), actor.fullName()));
        }
        items.flush();
        return item;
    }

    private void confirmInternal(Order order, Customer customer, List<OrderItem> all,
                                 OrderDtos.PaymentRequest advance, CurrentStaff actor) {
        if (!order.isDraft()) {
            throw ApiException.rule("ORDER_NOT_DRAFT", "Only draft orders can be confirmed.");
        }
        requireActiveCustomer(customer);
        if (all.isEmpty()) {
            throw ApiException.rule("ORDER_EMPTY", "Add at least one garment before confirming.");
        }
        List<ApiException.FieldError> problems = new ArrayList<>();
        if (order.getPromisedDate() == null) {
            problems.add(new ApiException.FieldError("promisedDate", "REQUIRED", "Set the promised delivery date."));
        }
        for (OrderItem item : all) {
            checkComplete(item, "items." + item.getItemNo() + ".", problems);
        }
        if (!problems.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "ORDER_INCOMPLETE",
                    "Complete the order before confirming it.", problems);
        }
        for (OrderItem item : all) {
            if (item.getDueDate() == null) {
                item.setDueDate(order.getPromisedDate());
            }
            item.moveTo(ItemStatus.RECEIVED);
            history.save(new ItemStatusChange(item.getId(), null, ItemStatus.RECEIVED, "Order confirmed",
                    actor.id(), actor.fullName()));
        }
        order.confirm(actor.id());
        order.setStatus(OrderStatus.CONFIRMED);
        order.setUpdatedBy(actor.id());
        items.flush();
        orders.flush();
        audit.recordForCustomer(order.getCustomerId(), "ORDER_CONFIRMED", "ORDER", order.getId(),
                "Confirmed order " + order.getOrderNumber() + " (" + all.size() + " garment(s), total "
                        + rupees(order.getTotalAmount()) + ")", Map.of("status", OrderStatus.DRAFT.name()),
                Map.of("status", OrderStatus.CONFIRMED.name(), "promisedDate", order.getPromisedDate().toString()));
        if (advance != null) {
            recordPaymentInternal(order, advance, actor, true);
        }
    }

    private static void checkComplete(OrderItem item, String prefix, List<ApiException.FieldError> problems) {
        String who = describe(item);
        if (item.getUnitPrice() == null) {
            problems.add(new ApiException.FieldError(prefix + "unitPrice", "REQUIRED", who + ": enter the price."));
        }
        if (item.getCurrentSnapshotId() == null && !item.isMeasurementsNotRequired()) {
            problems.add(new ApiException.FieldError(prefix + "measurement", "REQUIRED",
                    who + ": add measurements or mark them as not required."));
        }
    }

    private void recordPaymentInternal(Order order, OrderDtos.PaymentRequest req, CurrentStaff actor,
                                       boolean atBooking) {
        BigDecimal paid = paid(order);
        BigDecimal balance = order.getTotalAmount().subtract(paid);
        BigDecimal amount = OrderRules.money(req.amount());
        if (amount.compareTo(balance) > 0) {
            throw ApiException.rule("PAYMENT_EXCEEDS_BALANCE",
                    "The amount is more than the balance due (" + rupees(balance) + ").");
        }
        PaymentType type;
        if (amount.compareTo(balance) == 0) {
            type = PaymentType.FINAL;
        } else if (atBooking || paid.signum() == 0 && order.getStatus() != OrderStatus.READY
                && order.getStatus() != OrderStatus.DELIVERED) {
            type = PaymentType.ADVANCE;
        } else {
            type = PaymentType.PARTIAL;
        }
        OrderPayment payment = payments.saveAndFlush(new OrderPayment(order.getId(), type, amount, req.method(),
                Normalizers.trimToNull(req.reference()), Normalizers.trimToNull(req.notes()), actor.id(),
                actor.fullName()));
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("type", type.name());
        after.put("amount", amount);
        after.put("method", req.method().name());
        after.put("reference", payment.getReference());
        audit.recordForCustomer(order.getCustomerId(), "PAYMENT_RECORDED", "ORDER", order.getId(),
                "Recorded " + label(type).toLowerCase(Locale.ROOT) + " payment of " + rupees(amount) + " ("
                        + methodLabel(req.method()) + ") for order " + order.getOrderNumber(), null, after);
    }

    private void applyTotals(Order order, List<OrderItem> all, BigDecimal discount, BigDecimal paid) {
        BigDecimal subtotal = all.stream().filter(i -> i.getStatus() != ItemStatus.CANCELLED)
                .map(OrderItem::getLineTotal).reduce(OrderRules.money(BigDecimal.ZERO), BigDecimal::add);
        BigDecimal safeDiscount = OrderRules.money(discount);
        if (safeDiscount.compareTo(subtotal) > 0) {
            throw ApiException.rule("DISCOUNT_EXCEEDS_SUBTOTAL",
                    "The discount can't be more than the garments total (" + rupees(subtotal) + ").");
        }
        if (paid.compareTo(subtotal.subtract(safeDiscount)) > 0) {
            throw ApiException.rule("TOTAL_BELOW_PAID",
                    "The order total can't be less than the amount already paid (" + rupees(paid) + ").");
        }
        order.setTotals(subtotal, safeDiscount);
    }

    private void validateOrderDates(LocalDate orderDate, LocalDate promisedDate,
                                    List<ApiException.FieldError> errors) {
        if (orderDate.isAfter(today())) {
            errors.add(new ApiException.FieldError("orderDate", "FUTURE_DATE",
                    "The order date can't be in the future."));
        }
        if (promisedDate != null && promisedDate.isBefore(orderDate)) {
            errors.add(new ApiException.FieldError("promisedDate", "BEFORE_ORDER_DATE",
                    "Delivery date cannot be earlier than the order date."));
        }
    }

    private static void validateDueDate(LocalDate due, LocalDate orderDate, LocalDate promisedDate, String field,
                                        List<ApiException.FieldError> errors) {
        if (due == null) {
            return;
        }
        if (due.isBefore(orderDate)) {
            errors.add(new ApiException.FieldError(field, "BEFORE_ORDER_DATE",
                    "Due date cannot be earlier than the order date."));
        } else if (promisedDate != null && due.isAfter(promisedDate)) {
            errors.add(new ApiException.FieldError(field, "AFTER_PROMISED_DATE",
                    "Due date cannot be after the order's delivery date."));
        }
    }

    private OrderDtos.OrderResponse toResponse(Order order) {
        Customer customer = customers.findById(order.getCustomerId()).orElseThrow();
        List<OrderItem> all = items.findByOrderIdOrderByItemNoAsc(order.getId());
        List<Long> snapshotIds = all.stream().map(OrderItem::getCurrentSnapshotId).filter(Objects::nonNull).toList();
        List<OrderSnapshot> current = snapshotIds.isEmpty() ? List.of() : snapshots.findAllById(snapshotIds);
        Map<Long, OrderSnapshot> byId = current.stream()
                .collect(Collectors.toMap(OrderSnapshot::getId, Function.identity()));
        Map<Long, Integer> latest = latestVersions(current);
        List<OrderAttachment> files = attachments.findByOrderIdOrderByUploadedAtAscIdAsc(order.getId());
        Map<Long, Long> filesPerItem = files.stream().filter(a -> a.getOrderItemId() != null)
                .collect(Collectors.groupingBy(OrderAttachment::getOrderItemId, Collectors.counting()));
        List<OrderPayment> ledger = payments.findByOrderIdOrderByReceivedAtAscIdAsc(order.getId());
        BigDecimal paid = ledger.stream().map(OrderPayment::getAmount)
                .reduce(OrderRules.money(BigDecimal.ZERO), BigDecimal::add);
        LocalDate today = today();
        Set<ItemStatus> disabled = production.disabledStages();
        List<OrderDtos.ItemResponse> itemResponses = all.stream().map(i -> {
            OrderSnapshot s = i.getCurrentSnapshotId() == null ? null : byId.get(i.getCurrentSnapshotId());
            return itemResponse(order, i, s == null ? null : summary(s, latest),
                    filesPerItem.getOrDefault(i.getId(), 0L).intValue(), today, disabled);
        }).toList();
        return new OrderDtos.OrderResponse(order.getId(), order.getOrderNumber(), customerRef(customer),
                order.getChannel(), order.getStatus(), order.getPriority(), order.getOrderDate(),
                order.getPromisedDate(), order.getNotes(), order.getSubtotal(), order.getDiscountAmount(),
                order.getTotalAmount(), paid, balance(order.getStatus(), order.getTotalAmount(), paid),
                OrderRules.paymentStatus(order.getTotalAmount(), paid), order.getConfirmedAt(),
                order.getCancelledAt(), order.getCancellationReason(),
                OrderRules.isOverdue(order.getStatus(), order.getPromisedDate(), today), order.getCreatedAt(),
                order.getUpdatedAt(), order.getRowVersion(), itemResponses,
                ledger.stream().map(OrderDtos.PaymentResponse::from).toList(),
                files.stream().map(OrderDtos.AttachmentResponse::from).toList());
    }

    private OrderDtos.ItemResponse itemResponse(Order order, OrderItem i, OrderDtos.SnapshotSummary snapshot,
                                                int attachmentCount, LocalDate today, Set<ItemStatus> disabled) {
        boolean overdue = order.getStatus() != OrderStatus.CANCELLED
                && OrderRules.isOverdue(i.getStatus(), i.getDueDate(), today);
        return new OrderDtos.ItemResponse(i.getId(), i.getItemNo(), i.getGarmentCode(), i.getGarmentTypeId(),
                i.getGarmentTypeName(), i.getQuantity(), i.getUnitPrice(), i.getLineTotal(), i.getDueDate(),
                i.getStatus(), i.getStatusChangedAt(), OrderRules.nextStatuses(i.getStatus(), disabled),
                i.isMeasurementsNotRequired(), OrderRules.measurementsEditable(i.getStatus()), snapshot,
                OrderDtos.DesignResponse.from(i), i.getCancellationReason(), attachmentCount, overdue,
                i.getRowVersion());
    }

    private Map<Long, Integer> latestVersions(List<OrderSnapshot> list) {
        List<Long> ids = list.stream().map(OrderSnapshot::getSourceProfileId).filter(Objects::nonNull).distinct()
                .toList();
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<Long, Integer> map = new HashMap<>();
        for (MeasurementProfile p : profiles.findAllById(ids)) {
            map.put(p.getId(), p.getLatestVersionNo());
        }
        return map;
    }

    private static OrderDtos.SnapshotSummary summary(OrderSnapshot s, Map<Long, Integer> latest) {
        // Only plain copies can be refreshed; order-only values were adjusted on purpose and must not be offered.
        Integer latestNo = s.getSource() != OrderEnums.SnapshotSource.PROFILE_VERSION || s.getSourceProfileId() == null
                ? null : latest.get(s.getSourceProfileId());
        Integer newer = latestNo != null && s.getSourceVersionNo() != null && latestNo > s.getSourceVersionNo()
                ? latestNo : null;
        return new OrderDtos.SnapshotSummary(s.getId(), s.getSource(), s.getSourceProfileId(),
                s.getSourceProfileLabel(), s.getSourceVersionNo(), newer, s.getUnit(), s.getTemplateRevision(),
                s.getCapturedByName(), s.getCreatedAt(), s.getValues().size());
    }

    private static OrderDtos.CustomerRef customerRef(Customer c) {
        return new OrderDtos.CustomerRef(c.getId(), c.getCustomerCode(), c.getFullName(), c.getMobile(),
                c.isActive());
    }

    /** Balance still to collect; cancelled orders owe nothing (any money paid is a pending refund). */
    static BigDecimal balance(OrderStatus status, BigDecimal total, BigDecimal paid) {
        if (status == OrderStatus.CANCELLED) {
            return OrderRules.money(BigDecimal.ZERO);
        }
        BigDecimal due = total.subtract(paid);
        return due.signum() < 0 ? OrderRules.money(BigDecimal.ZERO) : due;
    }

    private BigDecimal paid(Order order) {
        return OrderRules.money(payments.totalPaid(order.getId()));
    }

    private Order load(long id) {
        return orders.findById(id).orElseThrow(OrderService::orderNotFound);
    }

    private Order lock(long id) {
        return orders.lockById(id).orElseThrow(OrderService::orderNotFound);
    }

    private OrderItem loadItem(Order order, long itemId) {
        return items.findByIdAndOrderId(itemId, order.getId())
                .orElseThrow(() -> ApiException.notFound("ITEM_NOT_FOUND", "Garment not found in this order."));
    }

    static ApiException orderNotFound() {
        return ApiException.notFound("ORDER_NOT_FOUND", "Order not found.");
    }

    private static ApiException measurementsLocked() {
        return ApiException.rule("MEASUREMENTS_LOCKED", "Measurements can't be changed after cutting has started.");
    }

    static void requireOpen(Order order) {
        if (order.getStatus() == OrderStatus.CANCELLED || order.getStatus() == OrderStatus.DELIVERED) {
            throw ApiException.rule("ORDER_CLOSED", "Delivered or cancelled orders can't be changed.");
        }
    }

    /** Production work is possible only on confirmed orders that are not delivered or cancelled. */
    public static void requireActive(Order order) {
        if (!ACTIVE.contains(order.getStatus())) {
            throw ApiException.rule("ORDER_NOT_ACTIVE",
                    "Garment status can be updated only for confirmed orders that are not delivered or cancelled.");
        }
    }

    private static void requireActiveCustomer(Customer customer) {
        if (!customer.isActive()) {
            throw ApiException.rule("CUSTOMER_INACTIVE", "Reactivate the customer before making changes.");
        }
    }

    private static void requirePermission(CurrentStaff actor, String permission) {
        if (!actor.has(permission)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "You do not have permission for this action.");
        }
    }

    private static void requireVersion(long actual, long expected) {
        if (actual != expected) {
            throw ApiException.stale();
        }
    }

    private static void throwIfAny(List<ApiException.FieldError> errors) {
        if (!errors.isEmpty()) {
            throw ApiException.validation(errors);
        }
    }

    private static List<ItemStatus> statuses(List<OrderItem> all) {
        return all.stream().map(OrderItem::getStatus).toList();
    }

    private LocalDate today() {
        return LocalDate.now(zone);
    }

    static String label(Enum<?> value) {
        String text = value.name().replace('_', ' ').toLowerCase(Locale.ROOT);
        return Character.toUpperCase(text.charAt(0)) + text.substring(1);
    }

    static String rupees(BigDecimal amount) {
        String plain = OrderRules.money(amount).toPlainString();
        boolean negative = plain.startsWith("-");
        String digits = negative ? plain.substring(1) : plain;
        int dot = digits.indexOf('.');
        String whole = digits.substring(0, dot);
        // Indian grouping: last three digits, then groups of two (12,34,567.50).
        StringBuilder grouped = new StringBuilder();
        if (whole.length() <= 3) {
            grouped.append(whole);
        } else {
            String head = whole.substring(0, whole.length() - 3);
            for (int i = 0; i < head.length(); i++) {
                if (i > 0 && (head.length() - i) % 2 == 0) {
                    grouped.append(',');
                }
                grouped.append(head.charAt(i));
            }
            grouped.append(',').append(whole.substring(whole.length() - 3));
        }
        return (negative ? "-" : "") + "₹" + grouped + digits.substring(dot);
    }

    static String methodLabel(OrderEnums.PaymentMethod method) {
        return switch (method) {
            case UPI -> "UPI";
            case BANK_TRANSFER -> "Bank transfer";
            default -> label(method);
        };
    }

    private static String describe(OrderItem item) {
        return "garment " + item.getGarmentCode() + " (" + item.getGarmentTypeName() + ")";
    }

    private static String describe(OrderSnapshot s) {
        if (s.getSource() == OrderEnums.SnapshotSource.PROFILE_VERSION) {
            return "copied from profile '" + s.getSourceProfileLabel() + "' version " + s.getSourceVersionNo();
        }
        return s.getSourceProfileId() == null ? "recorded for this order only"
                : "adjusted for this order from profile '" + s.getSourceProfileLabel() + "' version "
                + s.getSourceVersionNo();
    }

    private static Map<String, Object> snapshotMap(OrderSnapshot s) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("source", s.getSource().name());
        map.put("profileId", s.getSourceProfileId());
        map.put("versionNo", s.getSourceVersionNo());
        map.put("unit", s.getUnit().name());
        map.put("valueCount", s.getValues().size());
        return map;
    }

    private static Map<String, Object> orderMap(Order o) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("channel", o.getChannel().name());
        map.put("priority", o.getPriority().name());
        map.put("orderDate", o.getOrderDate().toString());
        map.put("promisedDate", o.getPromisedDate() == null ? null : o.getPromisedDate().toString());
        map.put("notes", o.getNotes());
        map.put("discountAmount", o.getDiscountAmount());
        map.put("totalAmount", o.getTotalAmount());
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

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
