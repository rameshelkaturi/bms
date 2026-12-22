package com.threadsandknots.catalogue;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.security.CurrentUser;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CatalogueService {

    private final GarmentTypeRepository garmentTypes;
    private final MeasurementTemplateRepository templates;
    private final AuditService audit;

    public CatalogueService(GarmentTypeRepository garmentTypes, MeasurementTemplateRepository templates,
                            AuditService audit) {
        this.garmentTypes = garmentTypes;
        this.templates = templates;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<CatalogueDtos.GarmentTypeResponse> list(boolean includeInactive) {
        List<GarmentType> list = includeInactive
                ? garmentTypes.findAllByOrderByDisplayOrderAscNameAsc()
                : garmentTypes.findByActiveTrueOrderByDisplayOrderAscNameAsc();
        return list.stream().map(CatalogueDtos.GarmentTypeResponse::from).toList();
    }

    @Transactional
    public CatalogueDtos.GarmentTypeResponse create(CatalogueDtos.GarmentTypeRequest req) {
        if (garmentTypes.existsByCode(req.code())) {
            throw ApiException.conflict("GARMENT_TYPE_EXISTS", "A garment type with this code already exists.");
        }
        GarmentType type = new GarmentType(req.code());
        type.setName(req.name().strip());
        type.setDisplayOrder(req.displayOrder());
        garmentTypes.saveAndFlush(type);
        templates.save(new MeasurementTemplate(type.getId()));
        audit.record("GARMENT_TYPE_CREATED", "GARMENT_TYPE", type.getId(), "Created garment type " + type.getCode(),
                null, Map.of("code", type.getCode(), "name", type.getName()));
        return CatalogueDtos.GarmentTypeResponse.from(type);
    }

    @Transactional
    public CatalogueDtos.GarmentTypeResponse update(long id, CatalogueDtos.UpdateGarmentTypeRequest req) {
        GarmentType type = loadType(id);
        if (type.getRowVersion() != req.rowVersion()) {
            throw ApiException.stale();
        }
        Map<String, Object> before = typeMap(type);
        type.setName(req.name().strip());
        type.setDisplayOrder(req.displayOrder());
        type.setActive(req.active());
        Map<String, Object> after = typeMap(type);
        if (!before.equals(after)) {
            audit.record("GARMENT_TYPE_UPDATED", "GARMENT_TYPE", id, "Updated garment type " + type.getCode(), before,
                    after);
        }
        garmentTypes.flush();
        return CatalogueDtos.GarmentTypeResponse.from(type);
    }

    @Transactional(readOnly = true)
    public CatalogueDtos.TemplateResponse template(long garmentTypeId, boolean includeInactive) {
        GarmentType type = loadType(garmentTypeId);
        MeasurementTemplate template = templates.findByGarmentTypeId(garmentTypeId)
                .orElseThrow(() -> ApiException.notFound("TEMPLATE_NOT_FOUND", "Template not found."));
        return toResponse(type, template, includeInactive);
    }

    /**
     * Upserts fields by key. Keys omitted from the request are deactivated, never deleted, so existing measurement
     * versions (which store their own label copies) remain intact. A field's data type cannot change.
     */
    @Transactional
    public CatalogueDtos.TemplateResponse saveTemplate(long garmentTypeId, CatalogueDtos.TemplateRequest req) {
        GarmentType type = loadType(garmentTypeId);
        MeasurementTemplate template = templates.lockByGarmentTypeId(garmentTypeId)
                .orElseThrow(() -> ApiException.notFound("TEMPLATE_NOT_FOUND", "Template not found."));
        if (template.getRowVersion() != req.rowVersion()) {
            throw ApiException.stale();
        }
        validate(req.fields());
        Map<String, MeasurementField> existing = template.getFields().stream()
                .collect(Collectors.toMap(MeasurementField::getFieldKey, Function.identity()));
        List<Map<String, Object>> before = template.getFields().stream().map(CatalogueService::fieldMap).toList();
        Set<String> requested = new HashSet<>();
        for (CatalogueDtos.FieldRequest f : req.fields()) {
            requested.add(f.fieldKey());
            MeasurementField field = existing.get(f.fieldKey());
            if (field == null) {
                field = new MeasurementField(template, f.fieldKey(), f.dataType());
                template.getFields().add(field);
            } else if (field.getDataType() != f.dataType()) {
                throw ApiException.rule("FIELD_TYPE_IMMUTABLE",
                        "Field '" + f.fieldKey() + "' already exists with a different type. Use a new field key.");
            }
            field.setLabel(f.label().strip());
            field.setRequired(f.required());
            field.setDisplayOrder(f.displayOrder());
            boolean ranged = f.dataType() == MeasurementField.DataType.LENGTH
                    || f.dataType() == MeasurementField.DataType.NUMBER;
            field.setMinValue(ranged ? f.minValue() : null);
            field.setMaxValue(ranged ? f.maxValue() : null);
            field.setChoices(f.dataType() == MeasurementField.DataType.CHOICE
                    ? f.choices().stream().map(c -> new MeasurementField.Choice(c.value(), c.label().strip()))
                    .toList()
                    : null);
            field.setActive(f.active());
        }
        for (MeasurementField field : template.getFields()) {
            if (!requested.contains(field.getFieldKey())) {
                field.setActive(false);
            }
        }
        if (template.getFields().stream().noneMatch(MeasurementField::isActive)) {
            throw ApiException.rule("TEMPLATE_EMPTY", "A template needs at least one active field.");
        }
        List<Map<String, Object>> after = template.getFields().stream().map(CatalogueService::fieldMap).toList();
        if (!before.equals(after)) {
            template.bumpRevision(CurrentUser.require().id());
            audit.record("TEMPLATE_UPDATED", "MEASUREMENT_TEMPLATE", template.getId(),
                    "Updated " + type.getName() + " template to revision " + template.getRevision(),
                    Map.of("fields", before), Map.of("fields", after));
        }
        templates.flush();
        return toResponse(type, template, true);
    }

    private static void validate(List<CatalogueDtos.FieldRequest> fields) {
        List<ApiException.FieldError> errors = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (int i = 0; i < fields.size(); i++) {
            CatalogueDtos.FieldRequest f = fields.get(i);
            String path = "fields[" + i + "]";
            if (!keys.add(f.fieldKey())) {
                errors.add(new ApiException.FieldError(path + ".fieldKey", "DUPLICATE", "Duplicate field key."));
            }
            if (f.minValue() != null && f.maxValue() != null && f.minValue().compareTo(f.maxValue()) > 0) {
                errors.add(new ApiException.FieldError(path + ".minValue", "RANGE", "Minimum exceeds maximum."));
            }
            if (f.dataType() == MeasurementField.DataType.CHOICE) {
                if (f.choices() == null || f.choices().isEmpty()) {
                    errors.add(new ApiException.FieldError(path + ".choices", "REQUIRED", "Add at least one choice."));
                } else if (f.choices().stream().map(CatalogueDtos.ChoiceDto::value).distinct().count()
                        != f.choices().size()) {
                    errors.add(new ApiException.FieldError(path + ".choices", "DUPLICATE", "Choice values must be unique."));
                }
            }
        }
        if (!errors.isEmpty()) {
            throw ApiException.validation(errors);
        }
    }

    private GarmentType loadType(long id) {
        return garmentTypes.findById(id)
                .orElseThrow(() -> ApiException.notFound("GARMENT_TYPE_NOT_FOUND", "Garment type not found."));
    }

    private static CatalogueDtos.TemplateResponse toResponse(GarmentType type, MeasurementTemplate t,
                                                             boolean includeInactive) {
        List<CatalogueDtos.FieldResponse> fields = t.getFields().stream()
                .filter(f -> includeInactive || f.isActive())
                .sorted(Comparator.comparingInt(MeasurementField::getDisplayOrder)
                        .thenComparing(MeasurementField::getFieldKey))
                .map(CatalogueDtos.FieldResponse::from)
                .toList();
        return new CatalogueDtos.TemplateResponse(t.getId(), CatalogueDtos.GarmentTypeResponse.from(type),
                t.getRevision(), t.getUpdatedAt(), t.getRowVersion(), fields);
    }

    private static Map<String, Object> typeMap(GarmentType g) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("name", g.getName());
        map.put("displayOrder", g.getDisplayOrder());
        map.put("active", g.isActive());
        return map;
    }

    private static Map<String, Object> fieldMap(MeasurementField f) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("fieldKey", f.getFieldKey());
        map.put("label", f.getLabel());
        map.put("dataType", f.getDataType().name());
        map.put("required", f.isRequired());
        map.put("displayOrder", f.getDisplayOrder());
        map.put("minValue", f.getMinValue() == null ? null : f.getMinValue().stripTrailingZeros().toPlainString());
        map.put("maxValue", f.getMaxValue() == null ? null : f.getMaxValue().stripTrailingZeros().toPlainString());
        map.put("choices", f.getChoices() == null ? null : f.getChoices().stream()
                .map(c -> Map.of("value", c.value(), "label", c.label())).toList());
        map.put("active", f.isActive());
        return map;
    }
}
