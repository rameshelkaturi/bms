package com.threadsandknots.inventory;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.common.PageResponse;
import com.threadsandknots.inventory.InventoryDtos.Category;
import com.threadsandknots.inventory.InventoryDtos.TransactionType;
import com.threadsandknots.inventory.InventoryDtos.Unit;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Stock of fabrics and accessories (FR-020, FR-021). Quantities change only through movements: every change locks
 * the item row, appends to {@code inventory_transactions} and updates the stored balance in one transaction.
 */
@Service
public class InventoryService {

    private static final BigDecimal MAX_STOCK = new BigDecimal("999999999.999");
    private static final BigDecimal MAX_RECEIPT_TOTAL = new BigDecimal("999999999999.99");

    private static final String ITEM_SELECT = """
            SELECT i.*, s.name AS supplier_name FROM inventory_items i
            LEFT JOIN suppliers s ON s.id = i.supplier_id""";

    private final NamedParameterJdbcTemplate jdbc;
    private final AuditService audit;
    private final ZoneId zone;

    public InventoryService(NamedParameterJdbcTemplate jdbc, AuditService audit,
                            @Value("${tnk.business-zone:Asia/Kolkata}") String zone) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.zone = ZoneId.of(zone);
    }

    // ------------------------------------------------------------------ suppliers

    @Transactional(readOnly = true)
    public List<InventoryDtos.SupplierResponse> suppliers(boolean includeInactive) {
        return jdbc.query("SELECT * FROM suppliers" + (includeInactive ? "" : " WHERE active")
                + " ORDER BY active DESC, lower(name), id", InventoryService::supplier);
    }

    @Transactional
    public InventoryDtos.SupplierResponse createSupplier(InventoryDtos.SupplierRequest req) {
        MapSqlParameterSource args = supplierArgs(req).addValue("active", true);
        requireUniqueSupplierName(req.name().strip(), 0);
        long id = insert("""
                INSERT INTO suppliers (name, contact_name, mobile, email, address, notes, active)
                VALUES (:name, :contact, :mobile, :email, :address, :notes, :active)""", args);
        InventoryDtos.SupplierResponse created = findSupplier(id);
        audit.record("SUPPLIER_CREATED", "SUPPLIER", id, "Added supplier " + created.name(), null, snapshot(created));
        return created;
    }

    @Transactional
    public InventoryDtos.SupplierResponse updateSupplier(long id, InventoryDtos.SupplierRequest req) {
        InventoryDtos.SupplierResponse before = findSupplier(id);
        MapSqlParameterSource args = supplierArgs(req).addValue("id", id)
                .addValue("active", req.active() == null ? before.active() : req.active())
                .addValue("version", requireVersion(req.rowVersion()));
        requireUniqueSupplierName(req.name().strip(), id);
        int updated = jdbc.update("""
                UPDATE suppliers SET name = :name, contact_name = :contact, mobile = :mobile, email = :email,
                       address = :address, notes = :notes, active = :active, updated_at = now(),
                       row_version = row_version + 1
                WHERE id = :id AND row_version = :version""", args);
        if (updated == 0) {
            throw ApiException.stale();
        }
        InventoryDtos.SupplierResponse after = findSupplier(id);
        audit.record("SUPPLIER_UPDATED", "SUPPLIER", id, "Updated supplier " + after.name(), snapshot(before),
                snapshot(after));
        return after;
    }

    // ------------------------------------------------------------------ items

    @Transactional(readOnly = true)
    public PageResponse<InventoryDtos.ItemResponse> items(String q, Category category, String status, boolean lowStock,
                                                          int page, int size) {
        StringBuilder where = new StringBuilder(" WHERE true");
        MapSqlParameterSource args = new MapSqlParameterSource();
        String query = Normalizers.trimToNull(q);
        if (query != null) {
            where.append(" AND (lower(i.name) LIKE :q OR lower(i.sku) LIKE :q)");
            args.addValue("q", "%" + query.toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%")
                    .replace("_", "\\_") + "%");
        }
        if (category != null) {
            where.append(" AND i.category = :category");
            args.addValue("category", category.name());
        }
        if (lowStock) {
            where.append(" AND i.active AND i.low_stock_since IS NOT NULL");
        } else if (!"ALL".equalsIgnoreCase(status)) {
            where.append("INACTIVE".equalsIgnoreCase(status) ? " AND NOT i.active" : " AND i.active");
        }
        return page("SELECT count(*) FROM inventory_items i" + where,
                ITEM_SELECT + where + " ORDER BY lower(i.name), i.id", args, page, size, InventoryService::item);
    }

    @Transactional(readOnly = true)
    public InventoryDtos.ItemResponse item(long id) {
        return findItem(id);
    }

    @Transactional
    public InventoryDtos.ItemResponse createItem(InventoryDtos.ItemRequest req) {
        MapSqlParameterSource args = itemArgs(req, null);
        requireUniqueSku((String) args.getValue("sku"), 0);
        long id = insert("""
                INSERT INTO inventory_items (sku, name, category, unit, reorder_level, supplier_id, notes, active)
                VALUES (:sku, :name, :category, :unit, :reorder, :supplier, :notes, :active)""", args);
        refreshLowStock(id);
        InventoryDtos.ItemResponse created = findItem(id);
        audit.record("INVENTORY_ITEM_CREATED", "INVENTORY_ITEM", id,
                "Added stock item " + created.sku() + " " + created.name(), null, snapshot(created));
        return created;
    }

    @Transactional
    public InventoryDtos.ItemResponse updateItem(long id, InventoryDtos.ItemRequest req) {
        lockItem(id);
        InventoryDtos.ItemResponse before = findItem(id);
        if (before.rowVersion() != requireVersion(req.rowVersion())) {
            throw ApiException.stale();
        }
        if (before.unit() != req.unit() && jdbc.queryForObject(
                "SELECT count(*) FROM inventory_transactions WHERE item_id = :id",
                new MapSqlParameterSource("id", id), Long.class) > 0) {
            throw ApiException.rule("UNIT_LOCKED", "The unit can't change once stock has moved.");
        }
        MapSqlParameterSource args = itemArgs(req, before).addValue("id", id);
        requireUniqueSku((String) args.getValue("sku"), id);
        jdbc.update("""
                UPDATE inventory_items SET sku = :sku, name = :name, category = :category, unit = :unit,
                       reorder_level = :reorder, supplier_id = :supplier, notes = :notes, active = :active,
                       updated_at = now(), row_version = row_version + 1
                WHERE id = :id""", args);
        refreshLowStock(id);
        InventoryDtos.ItemResponse after = findItem(id);
        audit.record("INVENTORY_ITEM_UPDATED", "INVENTORY_ITEM", id,
                "Updated stock item " + after.sku() + " " + after.name(), snapshot(before), snapshot(after));
        return after;
    }

    // ------------------------------------------------------------------ movements

    @Transactional(readOnly = true)
    public PageResponse<InventoryDtos.TransactionResponse> transactions(long itemId, int page, int size) {
        findItem(itemId);
        boolean costs = CurrentUser.require().has(Permissions.INVENTORY_MANAGE);
        return page("SELECT count(*) FROM inventory_transactions WHERE item_id = :item", """
                SELECT t.*, r.bill_number, s.name AS supplier_name, oi.garment_code, oi.order_id
                FROM inventory_transactions t
                LEFT JOIN purchase_receipts r ON r.id = t.receipt_id
                LEFT JOIN suppliers s ON s.id = r.supplier_id
                LEFT JOIN order_items oi ON oi.id = t.order_item_id
                WHERE t.item_id = :item ORDER BY t.id DESC""", new MapSqlParameterSource("item", itemId), page, size,
                (rs, n) -> new InventoryDtos.TransactionResponse(rs.getLong("id"),
                        TransactionType.valueOf(rs.getString("transaction_type")), rs.getBigDecimal("quantity"),
                        rs.getBigDecimal("balance_after"), costs ? rs.getBigDecimal("unit_cost") : null,
                        nullableLong(rs, "receipt_id"), rs.getString("supplier_name"), rs.getString("bill_number"),
                        rs.getString("garment_code"), nullableLong(rs, "order_id"),
                        nullableLong(rs, "order_item_id"), rs.getString("reason"), rs.getString("actor_name"),
                        rs.getTimestamp("occurred_at").toInstant()));
    }

    @Transactional
    public InventoryDtos.ItemResponse consume(long itemId, InventoryDtos.ConsumptionRequest req) {
        lockItem(itemId);
        InventoryDtos.ItemResponse item = findItem(itemId);
        requireActive(item);
        requireWholeNumber(item.unit(), req.quantity(), "quantity");
        String entered = Normalizers.trimToNull(req.garmentCode());
        String garmentCode = entered == null ? null : entered.toUpperCase(Locale.ROOT);
        Long orderItemId = garmentCode == null ? null : garment(garmentCode);
        BigDecimal balance = move(item, TransactionType.CONSUMPTION, req.quantity().negate(), null, null,
                orderItemId, Normalizers.trimToNull(req.reason()));
        audit.record("STOCK_CONSUMED", "INVENTORY_ITEM", itemId,
                "Used " + quantity(req.quantity(), item.unit()) + " of " + item.sku()
                        + (garmentCode == null ? "" : " for " + garmentCode),
                Map.of("stockQuantity", item.stockQuantity()), Map.of("stockQuantity", balance));
        return findItem(itemId);
    }

    @Transactional
    public InventoryDtos.ItemResponse adjust(long itemId, InventoryDtos.AdjustmentRequest req) {
        if (req.change().signum() == 0) {
            throw fieldError("change", "RANGE", "The change can't be zero.");
        }
        lockItem(itemId);
        InventoryDtos.ItemResponse item = findItem(itemId);
        requireWholeNumber(item.unit(), req.change(), "change");
        BigDecimal balance = move(item, TransactionType.ADJUSTMENT, req.change(), null, null, null,
                req.reason().strip());
        audit.record("STOCK_ADJUSTED", "INVENTORY_ITEM", itemId,
                "Adjusted " + item.sku() + " by " + (req.change().signum() > 0 ? "+" : "-")
                        + quantity(req.change().abs(), item.unit()) + ": " + req.reason().strip(),
                Map.of("stockQuantity", item.stockQuantity()), Map.of("stockQuantity", balance));
        return findItem(itemId);
    }

    // ------------------------------------------------------------------ purchase receipts

    @Transactional(readOnly = true)
    public PageResponse<InventoryDtos.ReceiptResponse> receipts(Long supplierId, int page, int size) {
        String where = supplierId == null ? "" : " WHERE r.supplier_id = :supplier";
        PageResponse<InventoryDtos.ReceiptResponse> result = page(
                "SELECT count(*) FROM purchase_receipts r" + where,
                "SELECT r.*, s.name AS supplier_name FROM purchase_receipts r JOIN suppliers s ON s.id = r.supplier_id"
                        + where + " ORDER BY r.received_date DESC, r.id DESC",
                new MapSqlParameterSource("supplier", supplierId), page, size,
                (rs, n) -> receipt(rs, new ArrayList<>()));
        if (!result.items().isEmpty()) {
            Map<Long, InventoryDtos.ReceiptResponse> byId = new HashMap<>();
            result.items().forEach(r -> byId.put(r.id(), r));
            RowCallbackHandler addLine = rs -> byId.get(rs.getLong("receipt_id")).lines()
                    .add(new InventoryDtos.ReceiptLineResponse(rs.getLong("item_id"), rs.getString("sku"),
                            rs.getString("name"), Unit.valueOf(rs.getString("unit")), rs.getBigDecimal("quantity"),
                            rs.getBigDecimal("unit_cost")));
            jdbc.query("""
                    SELECT t.receipt_id, t.item_id, i.sku, i.name, i.unit, t.quantity, t.unit_cost
                    FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id
                    WHERE t.receipt_id IN (:ids) ORDER BY t.id""",
                    new MapSqlParameterSource("ids", byId.keySet()), addLine);
        }
        return result;
    }

    @Transactional
    public InventoryDtos.ReceiptResponse receive(InventoryDtos.ReceiptRequest req) {
        CurrentStaff actor = CurrentUser.require();
        if (req.receivedDate().isAfter(LocalDate.now(zone))) {
            throw fieldError("receivedDate", "FUTURE_DATE", "The received date can't be in the future.");
        }
        InventoryDtos.SupplierResponse supplier = findSupplier(req.supplierId());
        if (!supplier.active()) {
            throw ApiException.rule("SUPPLIER_INACTIVE", "Reactivate the supplier before recording purchases.");
        }
        String billNumber = Normalizers.trimToNull(req.billNumber());
        if (billNumber != null && jdbc.queryForObject("""
                SELECT count(*) FROM purchase_receipts WHERE supplier_id = :supplier AND lower(bill_number) = :bill""",
                new MapSqlParameterSource("supplier", supplier.id())
                        .addValue("bill", billNumber.toLowerCase(Locale.ROOT)), Long.class) > 0) {
            throw ApiException.conflict("BILL_ALREADY_RECORDED", "This supplier bill is already recorded.");
        }

        // Lock in id order so two receipts sharing items can't deadlock.
        TreeSet<Long> ids = new TreeSet<>();
        req.lines().forEach(l -> ids.add(l.itemId()));
        Map<Long, InventoryDtos.ItemResponse> items = new HashMap<>();
        for (Long id : ids) {
            lockItem(id);
            items.put(id, findItem(id));
        }
        BigDecimal total = BigDecimal.ZERO;
        for (int i = 0; i < req.lines().size(); i++) {
            InventoryDtos.ReceiptLine line = req.lines().get(i);
            InventoryDtos.ItemResponse item = items.get(line.itemId());
            requireActive(item);
            requireWholeNumber(item.unit(), line.quantity(), "lines[" + i + "].quantity");
            if (line.unitCost() != null) {
                total = total.add(line.quantity().multiply(line.unitCost()).setScale(2, RoundingMode.HALF_UP));
            }
        }
        if (total.compareTo(MAX_RECEIPT_TOTAL) > 0) {
            throw ApiException.rule("RECEIPT_TOTAL_TOO_LARGE", "The purchase total is too large.");
        }

        long receiptId = insert("""
                INSERT INTO purchase_receipts (supplier_id, bill_number, received_date, notes, total_cost, created_by,
                                               created_by_name)
                VALUES (:supplier, :bill, :date, :notes, :total, :actor, :actorName)""",
                new MapSqlParameterSource("supplier", supplier.id()).addValue("bill", billNumber)
                        .addValue("date", java.sql.Date.valueOf(req.receivedDate()))
                        .addValue("notes", Normalizers.trimToNull(req.notes())).addValue("total", total)
                        .addValue("actor", actor.id()).addValue("actorName", actor.fullName()));
        List<InventoryDtos.ReceiptLineResponse> lines = new ArrayList<>();
        for (InventoryDtos.ReceiptLine line : req.lines()) {
            InventoryDtos.ItemResponse item = items.get(line.itemId());
            move(item, TransactionType.RECEIPT, line.quantity(), line.unitCost(), receiptId, null, null);
            // A later line for the same item must see the updated balance.
            items.put(item.id(), findItem(item.id()));
            lines.add(new InventoryDtos.ReceiptLineResponse(item.id(), item.sku(), item.name(), item.unit(),
                    line.quantity(), line.unitCost()));
        }
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("supplier", supplier.name());
        after.put("billNumber", billNumber);
        after.put("lines", lines.size());
        after.put("totalCost", total);
        audit.record("STOCK_RECEIVED", "PURCHASE_RECEIPT", receiptId,
                "Received " + lines.size() + " line(s) from " + supplier.name(), null, after);
        return new InventoryDtos.ReceiptResponse(receiptId, supplier.id(), supplier.name(), billNumber,
                req.receivedDate(), Normalizers.trimToNull(req.notes()), total, actor.fullName(), Instant.now(), lines);
    }

    // ------------------------------------------------------------------ internals

    /** Appends one movement for a locked item and stores the new balance. */
    private BigDecimal move(InventoryDtos.ItemResponse item, TransactionType type, BigDecimal change,
                            BigDecimal unitCost, Long receiptId, Long orderItemId, String reason) {
        CurrentStaff actor = CurrentUser.require();
        BigDecimal balance = item.stockQuantity().add(change);
        if (balance.signum() < 0) {
            throw ApiException.rule("INSUFFICIENT_STOCK",
                    "Only " + quantity(item.stockQuantity(), item.unit()) + " of " + item.sku() + " is in stock.");
        }
        if (balance.compareTo(MAX_STOCK) > 0) {
            throw ApiException.rule("STOCK_TOO_LARGE", "The stock quantity would be too large.");
        }
        MapSqlParameterSource args = new MapSqlParameterSource("item", item.id()).addValue("type", type.name())
                .addValue("quantity", change).addValue("balance", balance).addValue("cost", unitCost)
                .addValue("receipt", receiptId).addValue("orderItem", orderItemId).addValue("reason", reason)
                .addValue("actor", actor.id()).addValue("actorName", actor.fullName());
        jdbc.update("""
                INSERT INTO inventory_transactions (item_id, transaction_type, quantity, balance_after, unit_cost,
                                                    receipt_id, order_item_id, reason, actor_id, actor_name)
                VALUES (:item, :type, :quantity, :balance, :cost, :receipt, :orderItem, :reason, :actor,
                        :actorName)""", args);
        jdbc.update("UPDATE inventory_items SET stock_quantity = :balance, updated_at = now() WHERE id = :item",
                args);
        refreshLowStock(item.id());
        return balance;
    }

    private void refreshLowStock(long itemId) {
        jdbc.update("""
                UPDATE inventory_items SET low_stock_since = CASE
                    WHEN reorder_level > 0 AND stock_quantity <= reorder_level THEN COALESCE(low_stock_since, now())
                    END
                WHERE id = :id""", new MapSqlParameterSource("id", itemId));
    }

    private Long garment(String garmentCode) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT i.id, i.status AS item_status, o.status AS order_status
                FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.garment_code = :code""",
                new MapSqlParameterSource("code", garmentCode));
        if (rows.isEmpty()) {
            throw fieldError("garmentCode", "GARMENT_UNKNOWN", "No garment has this code.");
        }
        Map<String, Object> row = rows.getFirst();
        Object itemStatus = row.get("item_status");
        if ("DRAFT".equals(itemStatus) || "CANCELLED".equals(itemStatus) || "CANCELLED".equals(row.get("order_status"))) {
            throw fieldError("garmentCode", "GARMENT_NOT_CONFIRMED",
                    "Materials can be used only on confirmed garments.");
        }
        return ((Number) row.get("id")).longValue();
    }

    private void lockItem(long id) {
        if (jdbc.queryForList("SELECT id FROM inventory_items WHERE id = :id FOR UPDATE",
                new MapSqlParameterSource("id", id), Long.class).isEmpty()) {
            throw itemNotFound();
        }
    }

    private InventoryDtos.ItemResponse findItem(long id) {
        return jdbc.query(ITEM_SELECT + " WHERE i.id = :id", new MapSqlParameterSource("id", id),
                InventoryService::item).stream().findFirst().orElseThrow(InventoryService::itemNotFound);
    }

    private InventoryDtos.SupplierResponse findSupplier(long id) {
        return jdbc.query("SELECT * FROM suppliers WHERE id = :id", new MapSqlParameterSource("id", id),
                InventoryService::supplier).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("SUPPLIER_NOT_FOUND", "Supplier not found."));
    }

    private static MapSqlParameterSource supplierArgs(InventoryDtos.SupplierRequest req) {
        String mobile = Normalizers.mobile(req.mobile());
        if (mobile != null && !Normalizers.isValidMobile(mobile)) {
            throw fieldError("mobile", "FORMAT", "Enter a valid mobile number.");
        }
        return new MapSqlParameterSource("name", req.name().strip())
                .addValue("contact", Normalizers.trimToNull(req.contactName()))
                .addValue("mobile", mobile)
                .addValue("email", Normalizers.email(req.email()))
                .addValue("address", Normalizers.trimToNull(req.address()))
                .addValue("notes", Normalizers.trimToNull(req.notes()));
    }

    private MapSqlParameterSource itemArgs(InventoryDtos.ItemRequest req, InventoryDtos.ItemResponse current) {
        requireWholeNumber(req.unit(), req.reorderLevel(), "reorderLevel");
        boolean newSupplier = req.supplierId() != null
                && (current == null || !req.supplierId().equals(current.supplierId()));
        if (newSupplier && !findSupplier(req.supplierId()).active()) {
            throw fieldError("supplierId", "SUPPLIER_INACTIVE", "Choose an active supplier.");
        }
        boolean active = current == null || (req.active() == null ? current.active() : req.active());
        return new MapSqlParameterSource("sku", req.sku().strip().toUpperCase(Locale.ROOT))
                .addValue("name", req.name().strip())
                .addValue("category", req.category().name())
                .addValue("unit", req.unit().name())
                .addValue("reorder", req.reorderLevel())
                .addValue("supplier", req.supplierId())
                .addValue("notes", Normalizers.trimToNull(req.notes()))
                .addValue("active", active);
    }

    private void requireUniqueSupplierName(String name, long exceptId) {
        if (jdbc.queryForObject("SELECT count(*) FROM suppliers WHERE lower(name) = lower(:name) AND id <> :id",
                new MapSqlParameterSource("name", name).addValue("id", exceptId), Long.class) > 0) {
            throw ApiException.conflict("SUPPLIER_EXISTS", "A supplier with this name already exists.");
        }
    }

    private void requireUniqueSku(String sku, long exceptId) {
        if (jdbc.queryForObject("SELECT count(*) FROM inventory_items WHERE sku = :sku AND id <> :id",
                new MapSqlParameterSource("sku", sku).addValue("id", exceptId), Long.class) > 0) {
            throw ApiException.conflict("SKU_EXISTS", "Another stock item already uses this SKU.");
        }
    }

    private long insert(String sql, MapSqlParameterSource args) {
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(sql, args, keys, new String[] {"id"});
        return keys.getKey().longValue();
    }

    private <T> PageResponse<T> page(String countSql, String selectSql, MapSqlParameterSource args, int page, int size,
                                     RowMapper<T> mapper) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), Normalizers.MAX_PAGE_SIZE);
        long total = jdbc.queryForObject(countSql, args, Long.class);
        args.addValue("limit", safeSize).addValue("offset", (long) safePage * safeSize);
        List<T> rows = jdbc.query(selectSql + " LIMIT :limit OFFSET :offset", args, mapper);
        return new PageResponse<>(rows, safePage, safeSize, total, (int) Math.ceil((double) total / safeSize));
    }

    private static void requireActive(InventoryDtos.ItemResponse item) {
        if (!item.active()) {
            throw ApiException.rule("INVENTORY_ITEM_INACTIVE", item.sku() + " is inactive. Reactivate it first.");
        }
    }

    private static void requireWholeNumber(Unit unit, BigDecimal value, String field) {
        if (unit.wholeNumbers() && value.stripTrailingZeros().scale() > 0) {
            throw fieldError(field, "WHOLE_NUMBER", "Use a whole number for this unit.");
        }
    }

    private static long requireVersion(Long rowVersion) {
        if (rowVersion == null) {
            throw fieldError("rowVersion", "REQUIRED", "rowVersion is required.");
        }
        return rowVersion;
    }

    private static ApiException fieldError(String field, String code, String message) {
        return ApiException.validation(List.of(new ApiException.FieldError(field, code, message)));
    }

    private static ApiException itemNotFound() {
        return ApiException.notFound("INVENTORY_ITEM_NOT_FOUND", "Stock item not found.");
    }

    private static String quantity(BigDecimal value, Unit unit) {
        return value.stripTrailingZeros().toPlainString() + " " + unit.name().toLowerCase(Locale.ROOT) + "(s)";
    }

    private static Long nullableLong(ResultSet rs, String column) throws SQLException {
        long value = rs.getLong(column);
        return rs.wasNull() ? null : value;
    }

    private static Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }

    private static InventoryDtos.SupplierResponse supplier(ResultSet rs, int n) throws SQLException {
        return new InventoryDtos.SupplierResponse(rs.getLong("id"), rs.getString("name"),
                rs.getString("contact_name"), rs.getString("mobile"), rs.getString("email"), rs.getString("address"),
                rs.getString("notes"), rs.getBoolean("active"), rs.getLong("row_version"));
    }

    private static InventoryDtos.ItemResponse item(ResultSet rs, int n) throws SQLException {
        return new InventoryDtos.ItemResponse(rs.getLong("id"), rs.getString("sku"), rs.getString("name"),
                Category.valueOf(rs.getString("category")), Unit.valueOf(rs.getString("unit")),
                rs.getBigDecimal("reorder_level"), rs.getBigDecimal("stock_quantity"),
                rs.getBoolean("active") && rs.getTimestamp("low_stock_since") != null,
                nullableLong(rs, "supplier_id"), rs.getString("supplier_name"), rs.getString("notes"),
                rs.getBoolean("active"), instant(rs.getTimestamp("updated_at")), rs.getLong("row_version"));
    }

    private static InventoryDtos.ReceiptResponse receipt(ResultSet rs, List<InventoryDtos.ReceiptLineResponse> lines)
            throws SQLException {
        return new InventoryDtos.ReceiptResponse(rs.getLong("id"), rs.getLong("supplier_id"),
                rs.getString("supplier_name"), rs.getString("bill_number"),
                rs.getObject("received_date", LocalDate.class), rs.getString("notes"), rs.getBigDecimal("total_cost"),
                rs.getString("created_by_name"), rs.getTimestamp("created_at").toInstant(), lines);
    }

    private static Map<String, Object> snapshot(InventoryDtos.SupplierResponse s) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("name", s.name());
        map.put("contactName", s.contactName());
        map.put("mobile", s.mobile());
        map.put("email", s.email());
        map.put("active", s.active());
        return map;
    }

    private static Map<String, Object> snapshot(InventoryDtos.ItemResponse i) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("sku", i.sku());
        map.put("name", i.name());
        map.put("category", i.category().name());
        map.put("unit", i.unit().name());
        map.put("reorderLevel", i.reorderLevel());
        map.put("supplierId", i.supplierId());
        map.put("active", i.active());
        return map;
    }
}
