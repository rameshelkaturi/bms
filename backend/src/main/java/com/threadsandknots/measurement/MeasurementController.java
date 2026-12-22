package com.threadsandknots.measurement;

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

@RestController
@RequestMapping("/api/v1")
public class MeasurementController {

    private final MeasurementService service;

    public MeasurementController(MeasurementService service) {
        this.service = service;
    }

    @GetMapping("/customers/{customerId}/measurement-profiles")
    @PreAuthorize("hasAuthority('MEASUREMENT_VIEW')")
    public List<MeasurementDtos.ProfileResponse> list(@PathVariable long customerId) {
        return service.listForCustomer(customerId);
    }

    @PostMapping("/customers/{customerId}/measurement-profiles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('MEASUREMENT_MANAGE')")
    public MeasurementDtos.ProfileResponse create(@PathVariable long customerId,
                                                  @Valid @RequestBody MeasurementDtos.CreateProfileRequest body) {
        return service.create(customerId, body);
    }

    @GetMapping("/measurement-profiles/{id}")
    @PreAuthorize("hasAuthority('MEASUREMENT_VIEW')")
    public MeasurementDtos.ProfileDetailResponse detail(@PathVariable long id) {
        return service.detail(id);
    }

    @PutMapping("/measurement-profiles/{id}")
    @PreAuthorize("hasAuthority('MEASUREMENT_MANAGE')")
    public MeasurementDtos.ProfileResponse update(@PathVariable long id,
                                                  @Valid @RequestBody MeasurementDtos.UpdateProfileRequest body) {
        return service.update(id, body);
    }

    @PostMapping("/measurement-profiles/{id}/versions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('MEASUREMENT_MANAGE')")
    public MeasurementDtos.VersionResponse createVersion(@PathVariable long id,
                                                         @Valid @RequestBody MeasurementDtos.CreateVersionRequest body) {
        return service.createVersion(id, body);
    }

    @GetMapping("/measurement-profiles/{id}/versions/{versionNo}")
    @PreAuthorize("hasAuthority('MEASUREMENT_VIEW')")
    public MeasurementDtos.VersionResponse version(@PathVariable long id, @PathVariable int versionNo) {
        return service.version(id, versionNo);
    }

    @GetMapping("/measurement-profiles/{id}/compare")
    @PreAuthorize("hasAuthority('MEASUREMENT_VIEW')")
    public MeasurementDtos.CompareResponse compare(@PathVariable long id, @RequestParam int from,
                                                   @RequestParam int to) {
        return service.compare(id, from, to);
    }
}
