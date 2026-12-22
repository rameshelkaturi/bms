package com.threadsandknots.order;

import com.threadsandknots.catalogue.MeasurementTemplate;
import com.threadsandknots.catalogue.MeasurementTemplateRepository;
import com.threadsandknots.common.ApiException;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.measurement.MeasurementProfile;
import com.threadsandknots.measurement.MeasurementProfileRepository;
import com.threadsandknots.measurement.MeasurementValidator;
import com.threadsandknots.measurement.MeasurementVersion;
import com.threadsandknots.measurement.MeasurementVersionRepository;
import com.threadsandknots.order.OrderEnums.SnapshotSource;
import com.threadsandknots.security.CurrentStaff;
import com.threadsandknots.security.Permissions;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Copies measurements into immutable order snapshots (FR-007, FR-008, MR-06). The customer's reusable profile is
 * only read, never written: order-only values stay with the order (MR-07).
 */
@Service
public class OrderSnapshotService {

    private final MeasurementProfileRepository profiles;
    private final MeasurementVersionRepository versions;
    private final MeasurementTemplateRepository templates;
    private final OrderSnapshotRepository snapshots;
    private final JdbcTemplate jdbc;

    public OrderSnapshotService(MeasurementProfileRepository profiles, MeasurementVersionRepository versions,
                                MeasurementTemplateRepository templates, OrderSnapshotRepository snapshots,
                                JdbcTemplate jdbc) {
        this.profiles = profiles;
        this.versions = versions;
        this.templates = templates;
        this.snapshots = snapshots;
        this.jdbc = jdbc;
    }

    /**
     * Creates a snapshot for the garment. {@code fieldPrefix} is prepended to validation field paths so errors map
     * to the right garment in multi-garment requests.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public OrderSnapshot capture(Order order, OrderItem item, OrderDtos.MeasurementRequest req, CurrentStaff actor,
                                 String fieldPrefix) {
        MeasurementProfile profile = null;
        MeasurementVersion version = null;
        if (req.profileId() != null) {
            if (!actor.has(Permissions.MEASUREMENT_VIEW)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN",
                        "You do not have permission to use saved measurements.");
            }
            profile = profiles.findById(req.profileId())
                    .orElseThrow(() -> ApiException.notFound("PROFILE_NOT_FOUND", "Measurement profile not found."));
            if (!profile.getCustomerId().equals(order.getCustomerId())
                    || !profile.getGarmentTypeId().equals(item.getGarmentTypeId())) {
                throw ApiException.rule("PROFILE_MISMATCH",
                        "This measurement profile belongs to a different customer or garment type.");
            }
            if (!profile.isActive()) {
                throw ApiException.rule("PROFILE_INACTIVE", "This measurement profile is inactive.");
            }
            int versionNo = req.versionNo() != null ? req.versionNo() : profile.getLatestVersionNo();
            if (versionNo == 0) {
                throw ApiException.rule("PROFILE_HAS_NO_MEASUREMENTS",
                        "This measurement profile has no saved measurements yet.");
            }
            final long profileId = profile.getId();
            version = versions.findByProfileIdAndVersionNo(profileId, versionNo)
                    .orElseThrow(() -> ApiException.notFound("VERSION_NOT_FOUND", "Measurement version not found."));
        }

        String notes = Normalizers.trimToNull(req.notes());
        OrderSnapshot snapshot;
        if (req.source() == SnapshotSource.PROFILE_VERSION) {
            if (profile == null) {
                throw ApiException.validation(List.of(new ApiException.FieldError(fieldPrefix + "profileId",
                        "REQUIRED", "Choose a measurement profile.")));
            }
            if (req.values() != null && !req.values().isEmpty()) {
                throw ApiException.badRequest("VALUES_NOT_ALLOWED",
                        "Saved measurements are copied as they are. Use order-only measurements to adjust values.");
            }
            snapshot = new OrderSnapshot(item.getId(), SnapshotSource.PROFILE_VERSION, profile.getId(),
                    profile.getLabel(), version.getVersionNo(), version.getTemplateRevision(), version.getUnit(),
                    notes, actor.id(), actor.fullName());
            for (var value : version.getValues()) {
                snapshot.addValue(OrderSnapshotValue.copyOf(snapshot, value));
            }
        } else {
            if (req.unit() == null) {
                throw ApiException.validation(List.of(new ApiException.FieldError(fieldPrefix + "unit", "REQUIRED",
                        "Choose the measurement unit.")));
            }
            MeasurementTemplate template = templates.findByGarmentTypeId(item.getGarmentTypeId())
                    .orElseThrow(() -> ApiException.notFound("TEMPLATE_NOT_FOUND", "Template not found."));
            List<MeasurementValidator.ValidatedValue> values;
            try {
                values = MeasurementValidator.validate(template.getFields(), req.unit(), req.values());
            } catch (ApiException e) {
                throw prefixed(e, fieldPrefix);
            }
            snapshot = new OrderSnapshot(item.getId(), SnapshotSource.ORDER_ONLY,
                    profile == null ? null : profile.getId(), profile == null ? null : profile.getLabel(),
                    version == null ? null : version.getVersionNo(), template.getRevision(), req.unit(), notes,
                    actor.id(), actor.fullName());
            for (var value : values) {
                snapshot.addValue(OrderSnapshotValue.of(snapshot, value));
            }
        }
        return snapshots.saveAndFlush(snapshot);
    }

    /** Removes a snapshot of a draft order; the database refuses this once the order is confirmed. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void discard(long snapshotId) {
        jdbc.update("DELETE FROM order_item_measurement_values WHERE snapshot_id = ?", snapshotId);
        jdbc.update("DELETE FROM order_item_measurement_snapshots WHERE id = ?", snapshotId);
    }

    /** Removes every snapshot of a draft garment before the garment itself is removed. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void discardAllForItem(long orderItemId) {
        jdbc.update("""
                DELETE FROM order_item_measurement_values
                WHERE snapshot_id IN (SELECT id FROM order_item_measurement_snapshots WHERE order_item_id = ?)""",
                orderItemId);
        jdbc.update("DELETE FROM order_item_measurement_snapshots WHERE order_item_id = ?", orderItemId);
    }

    private static ApiException prefixed(ApiException e, String prefix) {
        if (e.getFieldErrors().isEmpty()) {
            return e;
        }
        return new ApiException(e.getStatus(), e.getCode(), e.getMessage(), e.getFieldErrors().stream()
                .map(f -> new ApiException.FieldError(prefix + f.field(), f.code(), f.message())).toList());
    }
}
