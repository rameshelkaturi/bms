package com.threadsandknots.catalogue;

import com.threadsandknots.security.CurrentUser;
import com.threadsandknots.security.Permissions;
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
@RequestMapping("/api/v1/garment-types")
public class CatalogueController {

    private final CatalogueService service;

    public CatalogueController(CatalogueService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAnyAuthority('MEASUREMENT_VIEW', 'CATALOGUE_MANAGE', 'ORDER_VIEW', 'PRODUCTION_VIEW')")
    public List<CatalogueDtos.GarmentTypeResponse> list(@RequestParam(defaultValue = "false") boolean includeInactive) {
        return service.list(includeInactive && CurrentUser.require().has(Permissions.CATALOGUE_MANAGE));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CATALOGUE_MANAGE')")
    public CatalogueDtos.GarmentTypeResponse create(@Valid @RequestBody CatalogueDtos.GarmentTypeRequest body) {
        return service.create(body);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('CATALOGUE_MANAGE')")
    public CatalogueDtos.GarmentTypeResponse update(@PathVariable long id,
                                                    @Valid @RequestBody CatalogueDtos.UpdateGarmentTypeRequest body) {
        return service.update(id, body);
    }

    @GetMapping("/{id}/template")
    @PreAuthorize("hasAnyAuthority('MEASUREMENT_VIEW', 'CATALOGUE_MANAGE', 'ORDER_VIEW', 'PRODUCTION_OWN_WORK')")
    public CatalogueDtos.TemplateResponse template(@PathVariable long id,
                                                   @RequestParam(defaultValue = "false") boolean includeInactive) {
        return service.template(id, includeInactive && CurrentUser.require().has(Permissions.CATALOGUE_MANAGE));
    }

    @PutMapping("/{id}/template")
    @PreAuthorize("hasAuthority('CATALOGUE_MANAGE')")
    public CatalogueDtos.TemplateResponse saveTemplate(@PathVariable long id,
                                                       @Valid @RequestBody CatalogueDtos.TemplateRequest body) {
        return service.saveTemplate(id, body);
    }
}
