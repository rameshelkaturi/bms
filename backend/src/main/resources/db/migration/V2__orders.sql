-- Threads & Knots BMS - Phase 2: orders and design.
-- Orders with multiple garments, per-garment design details, immutable measurement snapshots (MR-06..MR-08),
-- garment status lifecycle with history, advance/part payments and design reference attachments.
-- Forward-only and additive: no existing table, column or row is changed.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
INSERT INTO permissions (code, module, owner_only, display_order)
VALUES ('ORDER_VIEW', 'ORDERS', false, 60),
       ('ORDER_MANAGE', 'ORDERS', false, 61),
       ('ORDER_CANCEL', 'ORDERS', false, 62),
       ('PRODUCTION_UPDATE', 'PRODUCTION', false, 70),
       ('PAYMENT_MANAGE', 'BILLING', false, 80);

INSERT INTO role_permissions (role_code, permission_code)
VALUES ('OWNER', 'ORDER_VIEW'),
       ('OWNER', 'ORDER_MANAGE'),
       ('OWNER', 'ORDER_CANCEL'),
       ('OWNER', 'PRODUCTION_UPDATE'),
       ('OWNER', 'PAYMENT_MANAGE'),
       ('MANAGER', 'ORDER_VIEW'),
       ('MANAGER', 'ORDER_MANAGE'),
       ('MANAGER', 'ORDER_CANCEL'),
       ('MANAGER', 'PRODUCTION_UPDATE'),
       ('MANAGER', 'PAYMENT_MANAGE'),
       ('DESIGNER', 'ORDER_VIEW'),
       ('DESIGNER', 'ORDER_MANAGE'),
       ('DESIGNER', 'PRODUCTION_UPDATE');

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
-- Yearly order number counter: TN-<year>-<5 digits>, allocated atomically with an upsert.
CREATE TABLE order_number_counters
(
    year       int PRIMARY KEY,
    last_value int NOT NULL CHECK (last_value > 0)
);

CREATE TABLE orders
(
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_number        varchar(20)    NOT NULL,
    customer_id         bigint         NOT NULL REFERENCES customers (id),
    channel             varchar(16)    NOT NULL CHECK (channel IN ('WALK_IN', 'ONLINE')),
    status              varchar(16)    NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'CONFIRMED', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED')),
    priority            varchar(8)     NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'HIGH', 'URGENT')),
    order_date          date           NOT NULL,
    promised_date       date,
    notes               varchar(2000),
    subtotal            numeric(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
    discount_amount     numeric(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    total_amount        numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    next_item_no        int            NOT NULL DEFAULT 1,
    confirmed_at        timestamptz,
    confirmed_by        bigint REFERENCES staff_users (id),
    cancelled_at        timestamptz,
    cancelled_by        bigint REFERENCES staff_users (id),
    cancellation_reason varchar(500),
    created_at          timestamptz    NOT NULL DEFAULT now(),
    created_by          bigint REFERENCES staff_users (id),
    updated_at          timestamptz    NOT NULL DEFAULT now(),
    updated_by          bigint REFERENCES staff_users (id),
    row_version         bigint         NOT NULL DEFAULT 0,
    CONSTRAINT orders_number_uk UNIQUE (order_number),
    CONSTRAINT orders_promised_ck CHECK (promised_date IS NULL OR promised_date >= order_date),
    CONSTRAINT orders_total_ck CHECK (discount_amount <= subtotal AND total_amount = subtotal - discount_amount),
    CONSTRAINT orders_confirmed_ck CHECK (status IN ('DRAFT', 'CANCELLED')
        OR (confirmed_at IS NOT NULL AND promised_date IS NOT NULL)),
    CONSTRAINT orders_cancelled_ck CHECK (status <> 'CANCELLED' OR cancelled_at IS NOT NULL)
);
CREATE INDEX orders_customer_idx ON orders (customer_id, created_at DESC);
CREATE INDEX orders_status_promised_idx ON orders (status, promised_date);
CREATE INDEX orders_created_idx ON orders (created_at DESC);

-- One row per garment. Status and design are tracked per garment (AC-04); the order status is derived from them.
CREATE TABLE order_items
(
    id                        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id                  bigint         NOT NULL REFERENCES orders (id),
    item_no                   int            NOT NULL CHECK (item_no > 0),
    garment_code              varchar(24)    NOT NULL,
    garment_type_id           bigint         NOT NULL REFERENCES garment_types (id),
    garment_type_name         varchar(80)    NOT NULL,
    quantity                  int            NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99),
    unit_price                numeric(12, 2) CHECK (unit_price >= 0),
    line_total                numeric(12, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
    due_date                  date,
    status                    varchar(16)    NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'RECEIVED', 'CUTTING', 'STITCHING', 'TRIAL', 'ALTERATION', 'QUALITY_CHECK',
                          'READY', 'DELIVERED', 'CANCELLED')),
    status_changed_at         timestamptz,
    measurements_not_required boolean        NOT NULL DEFAULT false,
    current_snapshot_id       bigint,
    style                     varchar(120),
    fabric                    varchar(200),
    colour                    varchar(80),
    neckline                  varchar(80),
    sleeve                    varchar(80),
    lining                    varchar(80),
    embellishment             varchar(200),
    design_instructions       varchar(2000),
    cancellation_reason       varchar(500),
    created_at                timestamptz    NOT NULL DEFAULT now(),
    updated_at                timestamptz    NOT NULL DEFAULT now(),
    row_version               bigint         NOT NULL DEFAULT 0,
    CONSTRAINT order_items_no_uk UNIQUE (order_id, item_no),
    CONSTRAINT order_items_code_uk UNIQUE (garment_code)
);
CREATE INDEX order_items_order_idx ON order_items (order_id);
CREATE INDEX order_items_status_due_idx ON order_items (status, due_date);

-- Immutable copy of the measurements used for one garment (FR-008, MR-06..MR-08). Rows are never updated;
-- a replacement creates a new row and moves order_items.current_snapshot_id. Snapshots of draft orders may be
-- discarded because they were never used for production.
CREATE TABLE order_item_measurement_snapshots
(
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id        bigint       NOT NULL REFERENCES order_items (id),
    source_type          varchar(16)  NOT NULL CHECK (source_type IN ('PROFILE_VERSION', 'ORDER_ONLY')),
    source_profile_id    bigint REFERENCES measurement_profiles (id),
    source_profile_label varchar(80),
    source_version_no    int,
    template_revision    int          NOT NULL,
    unit                 varchar(2)   NOT NULL CHECK (unit IN ('IN', 'CM')),
    notes                varchar(2000),
    captured_by          bigint       NOT NULL REFERENCES staff_users (id),
    captured_by_name     varchar(120) NOT NULL,
    created_at           timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT order_snapshots_source_ck CHECK (source_type <> 'PROFILE_VERSION'
        OR (source_profile_id IS NOT NULL AND source_version_no IS NOT NULL))
);
CREATE INDEX order_snapshots_item_idx ON order_item_measurement_snapshots (order_item_id, created_at DESC);

ALTER TABLE order_items
    ADD CONSTRAINT order_items_snapshot_fk FOREIGN KEY (current_snapshot_id)
        REFERENCES order_item_measurement_snapshots (id);

CREATE TABLE order_item_measurement_values
(
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    snapshot_id   bigint       NOT NULL REFERENCES order_item_measurement_snapshots (id),
    field_key     varchar(40)  NOT NULL,
    label         varchar(80)  NOT NULL,
    data_type     varchar(12)  NOT NULL,
    display_order int          NOT NULL,
    number_value  numeric(10, 2),
    unit          varchar(2) CHECK (unit IN ('IN', 'CM')),
    normalized_cm numeric(12, 4),
    text_value    varchar(500),
    boolean_value boolean,
    CONSTRAINT order_snapshot_values_key_uk UNIQUE (snapshot_id, field_key),
    CONSTRAINT order_snapshot_values_length_ck CHECK (data_type <> 'LENGTH'
        OR (number_value IS NOT NULL AND unit IS NOT NULL AND normalized_cm IS NOT NULL))
);

CREATE FUNCTION tnk_guard_order_snapshot() RETURNS trigger
    LANGUAGE plpgsql AS
$$
DECLARE
    owning_status varchar(16);
BEGIN
    IF TG_OP = 'DELETE' THEN
        SELECT o.status
        INTO owning_status
        FROM order_items i
                 JOIN orders o ON o.id = i.order_id
        WHERE i.id = OLD.order_item_id;
        IF owning_status = 'DRAFT' THEN
            RETURN OLD;
        END IF;
    END IF;
    RAISE EXCEPTION 'Rows in % are immutable', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE FUNCTION tnk_guard_order_snapshot_value() RETURNS trigger
    LANGUAGE plpgsql AS
$$
DECLARE
    owning_status varchar(16);
BEGIN
    IF TG_OP = 'DELETE' THEN
        SELECT o.status
        INTO owning_status
        FROM order_item_measurement_snapshots s
                 JOIN order_items i ON i.id = s.order_item_id
                 JOIN orders o ON o.id = i.order_id
        WHERE s.id = OLD.snapshot_id;
        IF owning_status = 'DRAFT' THEN
            RETURN OLD;
        END IF;
    END IF;
    RAISE EXCEPTION 'Rows in % are immutable', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER order_snapshots_immutable
    BEFORE UPDATE OR DELETE
    ON order_item_measurement_snapshots
    FOR EACH ROW
EXECUTE FUNCTION tnk_guard_order_snapshot();
CREATE TRIGGER order_snapshot_values_immutable
    BEFORE UPDATE OR DELETE
    ON order_item_measurement_values
    FOR EACH ROW
EXECUTE FUNCTION tnk_guard_order_snapshot_value();

-- Garment status changes (append-only production history).
CREATE TABLE order_item_status_history
(
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id   bigint       NOT NULL REFERENCES order_items (id),
    from_status     varchar(16),
    to_status       varchar(16)  NOT NULL,
    note            varchar(500),
    changed_by      bigint REFERENCES staff_users (id),
    changed_by_name varchar(120) NOT NULL,
    changed_at      timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX order_item_status_history_item_idx ON order_item_status_history (order_item_id, changed_at);
CREATE TRIGGER order_item_status_history_append_only
    BEFORE UPDATE OR DELETE
    ON order_item_status_history
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

-- ---------------------------------------------------------------------------
-- Payments received against an order (append-only ledger; balances are always derived from it).
-- Refunds, invoices and gateway payments arrive with the billing module.
-- ---------------------------------------------------------------------------
CREATE TABLE order_payments
(
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id         bigint         NOT NULL REFERENCES orders (id),
    payment_type     varchar(16)    NOT NULL CHECK (payment_type IN ('ADVANCE', 'PARTIAL', 'FINAL')),
    amount           numeric(12, 2) NOT NULL CHECK (amount > 0),
    method           varchar(16)    NOT NULL CHECK (method IN ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER')),
    reference        varchar(80),
    notes            varchar(500),
    received_at      timestamptz    NOT NULL DEFAULT now(),
    recorded_by      bigint         NOT NULL REFERENCES staff_users (id),
    recorded_by_name varchar(120)   NOT NULL
);
CREATE INDEX order_payments_order_idx ON order_payments (order_id, received_at);
CREATE TRIGGER order_payments_append_only
    BEFORE UPDATE OR DELETE
    ON order_payments
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

-- ---------------------------------------------------------------------------
-- Design reference attachments (FR-028). File contents live in server storage under storage_key.
-- ---------------------------------------------------------------------------
CREATE TABLE order_attachments
(
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id         bigint       NOT NULL REFERENCES orders (id),
    order_item_id    bigint REFERENCES order_items (id),
    file_name        varchar(200) NOT NULL,
    content_type     varchar(64)  NOT NULL
        CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
    size_bytes       bigint       NOT NULL CHECK (size_bytes > 0),
    storage_key      varchar(64)  NOT NULL,
    caption          varchar(200),
    uploaded_by      bigint       NOT NULL REFERENCES staff_users (id),
    uploaded_by_name varchar(120) NOT NULL,
    uploaded_at      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT order_attachments_key_uk UNIQUE (storage_key)
);
CREATE INDEX order_attachments_order_idx ON order_attachments (order_id);
CREATE INDEX order_attachments_item_idx ON order_attachments (order_item_id) WHERE order_item_id IS NOT NULL;
