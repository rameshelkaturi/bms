package com.threadsandknots.staff;

import com.threadsandknots.common.PageResponse;
import jakarta.validation.Valid;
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

@RestController
@RequestMapping("/api/v1/staff")
public class StaffController {

    private final StaffService service;

    public StaffController(StaffService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('STAFF_VIEW')")
    public PageResponse<StaffDtos.StaffResponse> search(@RequestParam(required = false) String q,
                                                        @RequestParam(required = false) String role,
                                                        @RequestParam(required = false) Boolean active,
                                                        @RequestParam(defaultValue = "0") int page,
                                                        @RequestParam(defaultValue = "25") int size,
                                                        @RequestParam(required = false) String sort) {
        return service.search(q, role, active, page, size, sort);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('STAFF_VIEW')")
    public StaffDtos.StaffResponse get(@PathVariable long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('STAFF_MANAGE')")
    public StaffDtos.StaffResponse create(@Valid @RequestBody StaffDtos.CreateStaffRequest body) {
        return service.create(body);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('STAFF_MANAGE')")
    public StaffDtos.StaffResponse update(@PathVariable long id, @Valid @RequestBody StaffDtos.UpdateStaffRequest body) {
        return service.update(id, body);
    }

    @PostMapping("/{id}/password-reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('STAFF_MANAGE')")
    public void resetPassword(@PathVariable long id, @Valid @RequestBody StaffDtos.ResetPasswordRequest body) {
        service.resetPassword(id, body);
    }
}
