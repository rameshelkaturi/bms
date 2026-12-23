package com.threadsandknots.production;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Garment-level production records (SRS 4.5): trials, alterations and quality checks. */
@RestController
@RequestMapping("/api/v1/orders/{orderId}/items/{itemId}")
public class GarmentProductionController {

    private final GarmentProductionService service;

    public GarmentProductionController(GarmentProductionService service) {
        this.service = service;
    }

    @GetMapping("/production")
    @PreAuthorize("hasAuthority('PRODUCTION_VIEW')")
    public ProductionDtos.GarmentProduction production(@PathVariable long orderId, @PathVariable long itemId) {
        return service.view(orderId, itemId);
    }

    @PostMapping("/trials")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.GarmentProduction scheduleTrial(@PathVariable long orderId, @PathVariable long itemId,
                                                          @Valid @RequestBody ProductionDtos.ScheduleTrialRequest body) {
        return service.scheduleTrial(orderId, itemId, body);
    }

    @PutMapping("/trials/{trialId}")
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.GarmentProduction rescheduleTrial(@PathVariable long orderId, @PathVariable long itemId,
                                                            @PathVariable long trialId,
                                                            @Valid @RequestBody
                                                            ProductionDtos.RescheduleTrialRequest body) {
        return service.rescheduleTrial(orderId, itemId, trialId, body);
    }

    @PostMapping("/trials/{trialId}/cancel")
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.GarmentProduction cancelTrial(@PathVariable long orderId, @PathVariable long itemId,
                                                        @PathVariable long trialId,
                                                        @Valid @RequestBody ProductionDtos.CancelTrialRequest body) {
        return service.cancelTrial(orderId, itemId, trialId, body);
    }

    @PostMapping("/trials/{trialId}/result")
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.GarmentProduction trialResult(@PathVariable long orderId, @PathVariable long itemId,
                                                        @PathVariable long trialId,
                                                        @Valid @RequestBody ProductionDtos.TrialResultRequest body) {
        return service.recordTrialResult(orderId, itemId, trialId, body);
    }

    @PostMapping("/alterations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.GarmentProduction createAlteration(@PathVariable long orderId, @PathVariable long itemId,
                                                             @Valid @RequestBody
                                                             ProductionDtos.CreateAlterationRequest body) {
        return service.createAlteration(orderId, itemId, body);
    }

    @PostMapping("/quality-checks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PRODUCTION_MANAGE')")
    public ProductionDtos.GarmentProduction qualityCheck(@PathVariable long orderId, @PathVariable long itemId,
                                                         @Valid @RequestBody ProductionDtos.QualityCheckRequest body) {
        return service.recordQualityCheck(orderId, itemId, body);
    }
}
