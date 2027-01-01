package com.threadsandknots.measurement;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.catalogue.GarmentType;
import com.threadsandknots.catalogue.GarmentTypeRepository;
import com.threadsandknots.catalogue.MeasurementTemplate;
import com.threadsandknots.catalogue.MeasurementTemplateRepository;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.customer.Customer;
import com.threadsandknots.customer.CustomerAttachmentService;
import com.threadsandknots.customer.CustomerDtos;
import com.threadsandknots.customer.CustomerRepository;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.CurrentUser;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class MeasurementService {

    private final MeasurementProfileRepository profiles;
    private final MeasurementVersionRepository versions;
    private final CustomerRepository customers;
    private final GarmentTypeRepository garmentTypes;
    private final MeasurementTemplateRepository templates;
    private final AuditService audit;
    private final CustomerAttachmentService attachments;
    private final ZoneId zone;

    public MeasurementService(MeasurementProfileRepository profiles, MeasurementVersionRepository versions,
                              CustomerRepository customers, GarmentTypeRepository garmentTypes,
                              MeasurementTemplateRepository templates, AuditService audit,
                              CustomerAttachmentService attachments,
                              @Value("${tnk.business-zone:Asia/Kolkata}") String zone) {
        this.profiles = profiles;
        this.versions = versions;
        this.customers = customers;
        this.garmentTypes = garmentTypes;
        this.templates = templates;
        this.audit = audit;
        this.attachments = attachments;
        this.zone = ZoneId.of(zone);
    }

    @Transactional(readOnly = true)
    public List<MeasurementDtos.ProfileResponse> listForCustomer(long customerId) {
        loadCustomer(customerId);
        Map<Long, GarmentType> types = garmentTypes.findAll().stream()
                .collect(Collectors.toMap(GarmentType::getId, Function.identity()));
        return profiles.findByCustomerIdOrderByActiveDescUpdatedAtDesc(customerId).stream()
                .map(p -> toResponse(p, types.get(p.getGarmentTypeId()), latestSummary(p)))
                .toList();
    }

    @Transactional
    public MeasurementDtos.ProfileResponse create(long customerId, MeasurementDtos.CreateProfileRequest req) {
        Customer customer = customers.lockById(customerId)
                .orElseThrow(() -> ApiException.notFound("CUSTOMER_NOT_FOUND", "Customer not found."));
        requireActive(customer);
        GarmentType type = garmentTypes.findActive(req.garmentTypeId())
                .orElseThrow(() -> ApiException.rule("GARMENT_TYPE_INACTIVE", "Choose an active garment type."));
        String label = req.label().strip();
        if (profiles.labelTaken(customerId, type.getId(), label, -1L)) {
            throw labelConflict();
        }
        MeasurementProfile profile = new MeasurementProfile(customerId, type.getId(), CurrentUser.require().id());
        profile.setLabel(label);
        profile.setFitContext(Normalizers.trimToNull(req.fitContext()));
        profiles.saveAndFlush(profile);
        audit.recordForCustomer(customerId, "MEASUREMENT_PROFILE_CREATED", "MEASUREMENT_PROFILE", profile.getId(),
                "Created " + type.getName() + " profile '" + label + "'", null, profileMap(profile));
        return toResponse(profile, type, null);
    }

    @Transactional
    public MeasurementDtos.ProfileResponse update(long profileId, MeasurementDtos.UpdateProfileRequest req) {
        MeasurementProfile profile = profiles.lockById(profileId).orElseThrow(MeasurementService::profileNotFound);
        if (profile.getRowVersion() != req.rowVersion()) {
            throw ApiException.stale();
        }
        requireActive(loadCustomer(profile.getCustomerId()));
        String label = req.label().strip();
        if (profiles.labelTaken(profile.getCustomerId(), profile.getGarmentTypeId(), label, profile.getId())) {
            throw labelConflict();
        }
        Map<String, Object> before = profileMap(profile);
        profile.setLabel(label);
        profile.setFitContext(Normalizers.trimToNull(req.fitContext()));
        profile.setActive(req.active());
        Map<String, Object> after = profileMap(profile);
        if (!before.equals(after)) {
            audit.recordForCustomer(profile.getCustomerId(), "MEASUREMENT_PROFILE_UPDATED", "MEASUREMENT_PROFILE",
                    profileId, "Updated measurement profile '" + label + "'", before, after);
        }
        profiles.flush();
        GarmentType type = garmentTypes.findById(profile.getGarmentTypeId()).orElseThrow();
        return toResponse(profile, type, latestSummary(profile));
    }

    @Transactional(readOnly = true)
    public MeasurementDtos.ProfileDetailResponse detail(long profileId) {
        MeasurementProfile profile = profiles.findById(profileId).orElseThrow(MeasurementService::profileNotFound);
        Customer customer = loadCustomer(profile.getCustomerId());
        GarmentType type = garmentTypes.findById(profile.getGarmentTypeId()).orElseThrow();
        List<MeasurementDtos.VersionSummary> history = versions.findByProfileIdOrderByVersionNoDesc(profileId).stream()
                .map(MeasurementDtos.VersionSummary::from).toList();
        MeasurementDtos.VersionResponse latest = profile.getLatestVersionNo() == 0 ? null
                : MeasurementDtos.VersionResponse.from(loadVersion(profileId, profile.getLatestVersionNo()));
        return new MeasurementDtos.ProfileDetailResponse(
                toResponse(profile, type, history.isEmpty() ? null : history.get(0)),
                customer.getCustomerCode(), customer.getFullName(), customer.isActive(), history, latest);
    }

    /**
     * Saves a new immutable version. {@code basedOnVersionNo} must match the latest version so two staff members
     * editing at once cannot silently overwrite each other's baseline.
     */
    @Transactional
    public MeasurementDtos.VersionResponse createVersion(long profileId, MeasurementDtos.CreateVersionRequest req) {
        MeasurementProfile profile = profiles.lockById(profileId).orElseThrow(MeasurementService::profileNotFound);
        requireActive(loadCustomer(profile.getCustomerId()));
        if (!profile.isActive()) {
            throw ApiException.rule("PROFILE_INACTIVE", "Reactivate this profile before recording measurements.");
        }
        if (req.basedOnVersionNo() != profile.getLatestVersionNo()) {
            throw ApiException.conflict("VERSION_CONFLICT",
                    "A newer measurement version was saved. Reload to review it before saving.");
        }
        if (req.effectiveDate().isAfter(LocalDate.now(zone))) {
            throw ApiException.validation(List.of(new ApiException.FieldError("effectiveDate", "FUTURE_DATE",
                    "Effective date cannot be in the future.")));
        }
        GarmentType type = garmentTypes.findById(profile.getGarmentTypeId()).orElseThrow();
        if (!type.isActive()) {
            throw ApiException.rule("GARMENT_TYPE_INACTIVE", "This garment type is inactive.");
        }
        MeasurementTemplate template = templates.findByGarmentTypeId(type.getId())
                .orElseThrow(() -> ApiException.notFound("TEMPLATE_NOT_FOUND", "Template not found."));
        List<MeasurementValidator.ValidatedValue> values =
                MeasurementValidator.validate(template.getFields(), req.unit(), req.values());

        CurrentStaff actor = CurrentUser.require();
        int versionNo = profile.nextVersionNo();
        MeasurementVersion version = new MeasurementVersion(profileId, versionNo, template.getId(),
                template.getRevision(), req.unit(), req.effectiveDate(), Normalizers.trimToNull(req.notes()),
                actor.id(), actor.fullName());
        values.forEach(version::addValue);
        versions.save(version);
        profiles.flush();
        audit.recordForCustomer(profile.getCustomerId(), "MEASUREMENT_VERSION_CREATED", "MEASUREMENT_PROFILE",
                profileId, "Saved version " + versionNo + " of " + type.getName() + " profile '"
                        + profile.getLabel() + "'", null,
                Map.of("versionNo", versionNo, "unit", req.unit().name(), "fieldCount", values.size()));
        return MeasurementDtos.VersionResponse.from(version);
    }

    @Transactional(readOnly = true)
    public MeasurementDtos.VersionResponse version(long profileId, int versionNo) {
        profiles.findById(profileId).orElseThrow(MeasurementService::profileNotFound);
        return MeasurementDtos.VersionResponse.from(loadVersion(profileId, versionNo));
    }

    @Transactional(readOnly = true)
    public MeasurementDtos.CompareResponse compare(long profileId, int fromNo, int toNo) {
        profiles.findById(profileId).orElseThrow(MeasurementService::profileNotFound);
        if (fromNo == toNo) {
            throw ApiException.badRequest("SAME_VERSION", "Choose two different versions to compare.");
        }
        MeasurementVersion from = loadVersion(profileId, fromNo);
        MeasurementVersion to = loadVersion(profileId, toNo);
        Map<String, MeasurementValue> fromValues = byKey(from);
        Map<String, MeasurementValue> toValues = byKey(to);
        Map<String, MeasurementValue> labels = new LinkedHashMap<>(fromValues);
        labels.putAll(toValues);

        List<MeasurementDtos.CompareRow> rows = new ArrayList<>();
        labels.values().stream()
                .sorted(Comparator.comparingInt(MeasurementValue::getDisplayOrder)
                        .thenComparing(MeasurementValue::getFieldKey))
                .forEach(label -> {
                    MeasurementValue a = fromValues.get(label.getFieldKey());
                    MeasurementValue b = toValues.get(label.getFieldKey());
                    BigDecimal delta = a != null && b != null && a.getNormalizedCm() != null
                            && b.getNormalizedCm() != null ? b.getNormalizedCm().subtract(a.getNormalizedCm()) : null;
                    rows.add(new MeasurementDtos.CompareRow(label.getFieldKey(), label.getLabel(),
                            label.getDataType(),
                            a == null ? null : MeasurementDtos.ValueResponse.from(a),
                            b == null ? null : MeasurementDtos.ValueResponse.from(b),
                            !sameValue(a, b), delta));
                });
        return new MeasurementDtos.CompareResponse(profileId, MeasurementDtos.VersionSummary.from(from),
                MeasurementDtos.VersionSummary.from(to), rows);
    }

    @Transactional(readOnly = true)
    public List<CustomerDtos.AttachmentResponse> images(long profileId) {
        MeasurementProfile profile = profiles.findById(profileId).orElseThrow(MeasurementService::profileNotFound);
        return attachments.list(profile.getCustomerId(), profileId);
    }

    @Transactional
    public CustomerDtos.AttachmentResponse addImage(long profileId, MultipartFile file, String caption) {
        return attachments.upload(writableProfile(profileId).getCustomerId(), profileId, file, caption);
    }

    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> imageContent(long profileId, long imageId) {
        MeasurementProfile profile = profiles.findById(profileId).orElseThrow(MeasurementService::profileNotFound);
        return attachments.content(profile.getCustomerId(), profileId, imageId);
    }

    @Transactional
    public void deleteImage(long profileId, long imageId) {
        attachments.delete(writableProfile(profileId).getCustomerId(), profileId, imageId);
    }

    /** Reference images follow the same rule as versions: only active profiles can change. */
    private MeasurementProfile writableProfile(long profileId) {
        MeasurementProfile profile = profiles.lockById(profileId).orElseThrow(MeasurementService::profileNotFound);
        if (!profile.isActive()) {
            throw ApiException.rule("PROFILE_INACTIVE", "Reactivate this profile before changing its images.");
        }
        return profile;
    }

    static boolean sameValue(MeasurementValue a, MeasurementValue b) {
        if (a == null || b == null) {
            return a == b;
        }
        if (a.getNormalizedCm() != null || b.getNormalizedCm() != null) {
            return a.getNormalizedCm() != null && b.getNormalizedCm() != null
                    && a.getNormalizedCm().compareTo(b.getNormalizedCm()) == 0;
        }
        if (a.getNumberValue() != null || b.getNumberValue() != null) {
            return a.getNumberValue() != null && b.getNumberValue() != null
                    && a.getNumberValue().compareTo(b.getNumberValue()) == 0;
        }
        return Objects.equals(a.getTextValue(), b.getTextValue())
                && Objects.equals(a.getBooleanValue(), b.getBooleanValue());
    }

    private static Map<String, MeasurementValue> byKey(MeasurementVersion v) {
        return v.getValues().stream().collect(Collectors.toMap(MeasurementValue::getFieldKey, Function.identity(),
                (x, y) -> x, LinkedHashMap::new));
    }

    private MeasurementVersion loadVersion(long profileId, int versionNo) {
        return versions.findByProfileIdAndVersionNo(profileId, versionNo)
                .orElseThrow(() -> ApiException.notFound("VERSION_NOT_FOUND", "Measurement version not found."));
    }

    private MeasurementDtos.VersionSummary latestSummary(MeasurementProfile p) {
        if (p.getLatestVersionNo() == 0) {
            return null;
        }
        return versions.findByProfileIdAndVersionNo(p.getId(), p.getLatestVersionNo())
                .map(MeasurementDtos.VersionSummary::from).orElse(null);
    }

    private Customer loadCustomer(long id) {
        return customers.findById(id)
                .orElseThrow(() -> ApiException.notFound("CUSTOMER_NOT_FOUND", "Customer not found."));
    }

    private static void requireActive(Customer customer) {
        if (!customer.isActive()) {
            throw ApiException.rule("CUSTOMER_INACTIVE", "Reactivate this customer before changing measurements.");
        }
    }

    private static ApiException profileNotFound() {
        return ApiException.notFound("PROFILE_NOT_FOUND", "Measurement profile not found.");
    }

    private static ApiException labelConflict() {
        return ApiException.conflict("PROFILE_LABEL_EXISTS",
                "This customer already has a profile with this label for the garment type.");
    }

    private static MeasurementDtos.ProfileResponse toResponse(MeasurementProfile p, GarmentType type,
                                                              MeasurementDtos.VersionSummary latest) {
        return new MeasurementDtos.ProfileResponse(p.getId(), p.getCustomerId(), p.getGarmentTypeId(),
                type == null ? null : type.getCode(), type == null ? null : type.getName(),
                p.getLabel(), p.getFitContext(), p.isActive(),
                p.getLatestVersionNo(), latest, p.getUpdatedAt(), p.getRowVersion());
    }

    private static Map<String, Object> profileMap(MeasurementProfile p) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("label", p.getLabel());
        map.put("fitContext", p.getFitContext());
        map.put("active", p.isActive());
        return map;
    }
}
