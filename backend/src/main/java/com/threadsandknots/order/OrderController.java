package com.threadsandknots.order;

import com.threadsandknots.audit.AuditController.AuditEventResponse;
import com.threadsandknots.common.FileStorage;
import com.threadsandknots.common.PageResponse;
import com.threadsandknots.customer.CustomerService;
import com.threadsandknots.order.OrderEnums.Channel;
import com.threadsandknots.order.OrderEnums.Priority;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1")
public class OrderController {

    private final OrderService service;
    private final OrderAttachmentService attachments;
    private final CustomerService customers;
    private final CustomerHistoryService history;

    public OrderController(OrderService service, OrderAttachmentService attachments, CustomerService customers,
                           CustomerHistoryService history) {
        this.service = service;
        this.attachments = attachments;
        this.customers = customers;
        this.history = history;
    }

    /** {@code status} is an order status code, or {@code OPEN} for confirmed, in-progress and ready orders. */
    @GetMapping("/orders")
    @PreAuthorize("hasAuthority('ORDER_VIEW')")
    public PageResponse<OrderDtos.OrderSummary> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Channel channel,
            @RequestParam(required = false) Priority priority,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueTo,
            @RequestParam(defaultValue = "false") boolean overdue,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort) {
        return service.search(q, status, channel, priority, customerId, dueFrom, dueTo, overdue, page, size, sort);
    }

    @GetMapping("/customers/{customerId}/orders")
    @PreAuthorize("hasAuthority('ORDER_VIEW') and hasAuthority('CUSTOMER_VIEW')")
    public PageResponse<OrderDtos.OrderSummary> customerOrders(@PathVariable long customerId,
                                                               @RequestParam(defaultValue = "0") int page,
                                                               @RequestParam(defaultValue = "20") int size) {
        customers.get(customerId);
        return service.search(null, null, null, null, customerId, null, null, false, page, size, "createdAt,desc");
    }

    @GetMapping("/customers/{customerId}/payments")
    @PreAuthorize("hasAuthority('ORDER_VIEW') and hasAuthority('CUSTOMER_VIEW')")
    public CustomerHistoryService.CustomerPayments customerPayments(@PathVariable long customerId,
                                                                    @RequestParam(defaultValue = "0") int page,
                                                                    @RequestParam(defaultValue = "20") int size) {
        return history.payments(customerId, page, size);
    }

    @GetMapping("/customers/{customerId}/design-preferences")
    @PreAuthorize("hasAuthority('ORDER_VIEW') and hasAuthority('CUSTOMER_VIEW')")
    public CustomerHistoryService.DesignPreferences designPreferences(@PathVariable long customerId) {
        return history.designPreferences(customerId);
    }

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.OrderResponse create(@Valid @RequestBody OrderDtos.CreateOrderRequest body) {
        return service.create(body);
    }

    @GetMapping("/orders/{id}")
    @PreAuthorize("hasAuthority('ORDER_VIEW')")
    public OrderDtos.OrderResponse get(@PathVariable long id) {
        return service.get(id);
    }

    @PutMapping("/orders/{id}")
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.OrderResponse update(@PathVariable long id,
                                          @Valid @RequestBody OrderDtos.UpdateOrderRequest body) {
        return service.update(id, body);
    }

    @PostMapping("/orders/{id}/confirm")
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.OrderResponse confirm(@PathVariable long id, @Valid @RequestBody OrderDtos.ConfirmRequest body) {
        return service.confirm(id, body);
    }

    @PostMapping("/orders/{id}/cancel")
    @PreAuthorize("hasAuthority('ORDER_CANCEL')")
    public OrderDtos.OrderResponse cancel(@PathVariable long id, @Valid @RequestBody OrderDtos.CancelRequest body) {
        return service.cancel(id, body);
    }

    @PostMapping("/orders/{id}/reopen")
    @PreAuthorize("hasAuthority('ORDER_CANCEL')")
    public OrderDtos.OrderResponse reopen(@PathVariable long id, @Valid @RequestBody OrderDtos.ReopenRequest body) {
        return service.reopen(id, body);
    }

    /** Order history: every audited change to the order, its garments, measurements, payments and files. */
    @GetMapping("/orders/{id}/timeline")
    @PreAuthorize("hasAuthority('ORDER_VIEW')")
    public PageResponse<AuditEventResponse> timeline(@PathVariable long id,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "50") int size) {
        return service.timeline(id, page, size);
    }

    @PostMapping("/orders/{id}/items")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.OrderResponse addItem(@PathVariable long id, @Valid @RequestBody OrderDtos.ItemRequest body) {
        return service.addItem(id, body);
    }

    @GetMapping("/orders/{id}/items/{itemId}")
    @PreAuthorize("hasAuthority('ORDER_VIEW')")
    public OrderDtos.ItemDetailResponse item(@PathVariable long id, @PathVariable long itemId) {
        return service.item(id, itemId);
    }

    @PutMapping("/orders/{id}/items/{itemId}")
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.OrderResponse updateItem(@PathVariable long id, @PathVariable long itemId,
                                              @Valid @RequestBody OrderDtos.ItemUpdateRequest body) {
        return service.updateItem(id, itemId, body);
    }

    @DeleteMapping("/orders/{id}/items/{itemId}")
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.OrderResponse removeItem(@PathVariable long id, @PathVariable long itemId) {
        return service.removeItem(id, itemId);
    }

    @PostMapping("/orders/{id}/items/{itemId}/cancel")
    @PreAuthorize("hasAuthority('ORDER_CANCEL')")
    public OrderDtos.OrderResponse cancelItem(@PathVariable long id, @PathVariable long itemId,
                                              @Valid @RequestBody OrderDtos.CancelRequest body) {
        return service.cancelItem(id, itemId, body);
    }

    @PostMapping("/orders/{id}/items/{itemId}/status")
    @PreAuthorize("hasAuthority('PRODUCTION_UPDATE')")
    public OrderDtos.OrderResponse changeStatus(@PathVariable long id, @PathVariable long itemId,
                                                @Valid @RequestBody OrderDtos.StatusChangeRequest body) {
        return service.changeItemStatus(id, itemId, body);
    }

    @PostMapping("/orders/{id}/items/{itemId}/measurements/snapshot")
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.OrderResponse snapshot(@PathVariable long id, @PathVariable long itemId,
                                            @Valid @RequestBody OrderDtos.SnapshotRequest body) {
        return service.replaceMeasurements(id, itemId, body);
    }

    @PostMapping("/orders/{id}/payments")
    @PreAuthorize("hasAuthority('PAYMENT_MANAGE')")
    public OrderDtos.OrderResponse recordPayment(@PathVariable long id,
                                                 @Valid @RequestBody OrderDtos.PaymentRequest body) {
        return service.recordPayment(id, body);
    }

    @PostMapping(value = "/orders/{id}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public OrderDtos.AttachmentResponse upload(@PathVariable long id, @RequestPart("file") MultipartFile file,
                                               @RequestParam(required = false) Long itemId,
                                               @RequestParam(required = false) String caption) {
        return attachments.upload(id, itemId, file, caption);
    }

    @GetMapping("/orders/{id}/attachments/{attachmentId}/content")
    @PreAuthorize("hasAuthority('ORDER_VIEW')")
    public ResponseEntity<byte[]> content(@PathVariable long id, @PathVariable long attachmentId) {
        OrderAttachmentService.Content content = attachments.content(id, attachmentId);
        OrderAttachment a = content.attachment();
        return FileStorage.response(a.getFileName(), a.getContentType(), content.bytes());
    }

    @DeleteMapping("/orders/{id}/attachments/{attachmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('ORDER_MANAGE')")
    public void deleteAttachment(@PathVariable long id, @PathVariable long attachmentId) {
        attachments.delete(id, attachmentId);
    }
}
