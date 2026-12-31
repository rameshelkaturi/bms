package com.threadsandknots.inventory;

import com.threadsandknots.common.PageResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Inventory APIs (FR-020, FR-021). Purchase records and costs are limited to inventory managers. */
@RestController
@RequestMapping("/api/v1/inventory")
public class InventoryController {

    private final InventoryService service;

    public InventoryController(InventoryService service) {
        this.service = service;
    }

    @GetMapping("/suppliers")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    public List<InventoryDtos.SupplierResponse> suppliers(
            @RequestParam(defaultValue = "false") boolean includeInactive) {
        return service.suppliers(includeInactive);
    }

    @PostMapping("/suppliers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public InventoryDtos.SupplierResponse createSupplier(@Valid @RequestBody InventoryDtos.SupplierRequest body) {
        return service.createSupplier(body);
    }

    @PutMapping("/suppliers/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public InventoryDtos.SupplierResponse updateSupplier(@PathVariable long id,
                                                         @Valid @RequestBody InventoryDtos.SupplierRequest body) {
        return service.updateSupplier(id, body);
    }

    /** {@code status} is {@code ACTIVE} (default), {@code INACTIVE} or {@code ALL}. */
    @GetMapping("/items")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    public PageResponse<InventoryDtos.ItemResponse> items(@RequestParam(required = false) String q,
                                                          @RequestParam(required = false) InventoryDtos.Category category,
                                                          @RequestParam(defaultValue = "ACTIVE") String status,
                                                          @RequestParam(defaultValue = "false") boolean lowStock,
                                                          @RequestParam(defaultValue = "0") int page,
                                                          @RequestParam(defaultValue = "25") int size) {
        return service.items(q, category, status, lowStock, page, size);
    }

    @GetMapping("/items/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    public InventoryDtos.ItemResponse item(@PathVariable long id) {
        return service.item(id);
    }

    @PostMapping("/items")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public InventoryDtos.ItemResponse createItem(@Valid @RequestBody InventoryDtos.ItemRequest body) {
        return service.createItem(body);
    }

    @PutMapping("/items/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public InventoryDtos.ItemResponse updateItem(@PathVariable long id,
                                                 @Valid @RequestBody InventoryDtos.ItemRequest body) {
        return service.updateItem(id, body);
    }

    @GetMapping("/items/{id}/transactions")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    public PageResponse<InventoryDtos.TransactionResponse> transactions(@PathVariable long id,
                                                                        @RequestParam(defaultValue = "0") int page,
                                                                        @RequestParam(defaultValue = "25") int size) {
        return service.transactions(id, page, size);
    }

    @PostMapping("/items/{id}/consumption")
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public InventoryDtos.ItemResponse consume(@PathVariable long id,
                                              @Valid @RequestBody InventoryDtos.ConsumptionRequest body) {
        return service.consume(id, body);
    }

    @PostMapping("/items/{id}/adjustments")
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public InventoryDtos.ItemResponse adjust(@PathVariable long id,
                                             @Valid @RequestBody InventoryDtos.AdjustmentRequest body) {
        return service.adjust(id, body);
    }

    @GetMapping("/receipts")
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public PageResponse<InventoryDtos.ReceiptResponse> receipts(@RequestParam(required = false) Long supplierId,
                                                                @RequestParam(defaultValue = "0") int page,
                                                                @RequestParam(defaultValue = "25") int size) {
        return service.receipts(supplierId, page, size);
    }

    @PostMapping("/receipts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INVENTORY_MANAGE')")
    public InventoryDtos.ReceiptResponse receive(@Valid @RequestBody InventoryDtos.ReceiptRequest body) {
        return service.receive(body);
    }
}
