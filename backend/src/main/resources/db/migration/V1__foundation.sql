-- Threads & Knots BMS - Phase 1 foundation schema (English-only).
-- Access control, staff, audit, customers, garment catalogue, measurement templates,
-- customer measurement profiles and immutable measurement versions.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE FUNCTION tnk_reject_modification() RETURNS trigger
    LANGUAGE plpgsql AS
$$
BEGIN
    RAISE EXCEPTION 'Rows in % are immutable', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;

-- ---------------------------------------------------------------------------
-- Roles and permissions
-- ---------------------------------------------------------------------------
CREATE TABLE roles
(
    code          varchar(32) PRIMARY KEY,
    name          varchar(60)  NOT NULL,
    system_locked boolean      NOT NULL DEFAULT false,
    display_order int          NOT NULL
);

CREATE TABLE permissions
(
    code          varchar(64) PRIMARY KEY,
    module        varchar(32)  NOT NULL,
    owner_only    boolean      NOT NULL DEFAULT false,
    display_order int          NOT NULL
);

CREATE TABLE role_permissions
(
    role_code       varchar(32) NOT NULL REFERENCES roles (code),
    permission_code varchar(64) NOT NULL REFERENCES permissions (code),
    PRIMARY KEY (role_code, permission_code)
);

INSERT INTO roles (code, name, system_locked, display_order)
VALUES ('OWNER', 'Owner', true, 1),
       ('MANAGER', 'Manager', false, 2),
       ('DESIGNER', 'Designer', false, 3),
       ('TAILOR', 'Tailor', false, 4);

INSERT INTO permissions (code, module, owner_only, display_order)
VALUES ('DASHBOARD_VIEW', 'DASHBOARD', false, 10),
       ('CUSTOMER_VIEW', 'CUSTOMERS', false, 20),
       ('CUSTOMER_MANAGE', 'CUSTOMERS', false, 21),
       ('MEASUREMENT_VIEW', 'MEASUREMENTS', false, 30),
       ('MEASUREMENT_MANAGE', 'MEASUREMENTS', false, 31),
       ('CATALOGUE_MANAGE', 'CONFIGURATION', false, 40),
       ('STAFF_VIEW', 'ADMINISTRATION', false, 50),
       ('STAFF_MANAGE', 'ADMINISTRATION', true, 51),
       ('ROLE_MANAGE', 'ADMINISTRATION', true, 52),
       ('AUDIT_VIEW', 'ADMINISTRATION', true, 53);

INSERT INTO role_permissions (role_code, permission_code)
SELECT 'OWNER', code
FROM permissions;

INSERT INTO role_permissions (role_code, permission_code)
VALUES ('MANAGER', 'DASHBOARD_VIEW'),
       ('MANAGER', 'CUSTOMER_VIEW'),
       ('MANAGER', 'CUSTOMER_MANAGE'),
       ('MANAGER', 'MEASUREMENT_VIEW'),
       ('MANAGER', 'MEASUREMENT_MANAGE'),
       ('MANAGER', 'STAFF_VIEW'),
       ('DESIGNER', 'DASHBOARD_VIEW'),
       ('DESIGNER', 'CUSTOMER_VIEW'),
       ('DESIGNER', 'MEASUREMENT_VIEW'),
       ('DESIGNER', 'MEASUREMENT_MANAGE'),
       ('TAILOR', 'DASHBOARD_VIEW');

-- ---------------------------------------------------------------------------
-- Staff accounts
-- ---------------------------------------------------------------------------
CREATE TABLE staff_users
(
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email                varchar(254) NOT NULL,
    full_name            varchar(120) NOT NULL,
    phone                varchar(16),
    role_code            varchar(32)  NOT NULL REFERENCES roles (code),
    active               boolean      NOT NULL DEFAULT true,
    password_hash        varchar(100) NOT NULL,
    must_change_password boolean      NOT NULL DEFAULT false,
    session_version      int          NOT NULL DEFAULT 0,
    last_login_at        timestamptz,
    created_at           timestamptz  NOT NULL DEFAULT now(),
    updated_at           timestamptz  NOT NULL DEFAULT now(),
    row_version          bigint       NOT NULL DEFAULT 0,
    CONSTRAINT staff_users_email_lower CHECK (email = lower(email))
);
CREATE UNIQUE INDEX staff_users_email_uk ON staff_users (email);
CREATE INDEX staff_users_role_idx ON staff_users (role_code, active);

-- ---------------------------------------------------------------------------
-- Spring Session (JDBC) - server-side sessions survive restarts and scale out.
-- ---------------------------------------------------------------------------
CREATE TABLE spring_session
(
    primary_id            char(36) NOT NULL,
    session_id            char(36) NOT NULL,
    creation_time         bigint   NOT NULL,
    last_access_time      bigint   NOT NULL,
    max_inactive_interval int      NOT NULL,
    expiry_time           bigint   NOT NULL,
    principal_name        varchar(100),
    CONSTRAINT spring_session_pk PRIMARY KEY (primary_id)
);
CREATE UNIQUE INDEX spring_session_ix1 ON spring_session (session_id);
CREATE INDEX spring_session_ix2 ON spring_session (expiry_time);
CREATE INDEX spring_session_ix3 ON spring_session (principal_name);

CREATE TABLE spring_session_attributes
(
    session_primary_id char(36)     NOT NULL,
    attribute_name     varchar(200) NOT NULL,
    attribute_bytes    bytea        NOT NULL,
    CONSTRAINT spring_session_attributes_pk PRIMARY KEY (session_primary_id, attribute_name),
    CONSTRAINT spring_session_attributes_fk FOREIGN KEY (session_primary_id)
        REFERENCES spring_session (primary_id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Audit log (append-only)
-- ---------------------------------------------------------------------------
CREATE TABLE audit_events
(
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at timestamptz  NOT NULL DEFAULT now(),
    actor_id    bigint REFERENCES staff_users (id),
    actor_name  varchar(120),
    action      varchar(64)  NOT NULL,
    entity_type varchar(40)  NOT NULL,
    entity_id   varchar(40)  NOT NULL,
    customer_id bigint,
    summary     varchar(300) NOT NULL,
    before_data jsonb,
    after_data  jsonb
);
CREATE INDEX audit_events_time_idx ON audit_events (occurred_at DESC);
CREATE INDEX audit_events_entity_idx ON audit_events (entity_type, entity_id, occurred_at DESC);
CREATE INDEX audit_events_customer_idx ON audit_events (customer_id, occurred_at DESC) WHERE customer_id IS NOT NULL;
CREATE INDEX audit_events_actor_idx ON audit_events (actor_id, occurred_at DESC);
CREATE TRIGGER audit_events_append_only
    BEFORE UPDATE OR DELETE
    ON audit_events
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
CREATE SEQUENCE customer_code_seq;

CREATE TABLE customers
(
    id                        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_code             varchar(16)  NOT NULL DEFAULT ('TNK-C' || lpad(nextval('customer_code_seq')::text, 6, '0')),
    full_name                 varchar(120) NOT NULL,
    mobile                    varchar(16)  NOT NULL,
    alternate_mobile          varchar(16),
    email                     varchar(254),
    preferred_language        varchar(2)   NOT NULL DEFAULT 'EN' CHECK (preferred_language IN ('EN', 'TE')),
    preferred_contact_channel varchar(16)  NOT NULL DEFAULT 'PHONE'
        CHECK (preferred_contact_channel IN ('PHONE', 'WHATSAPP', 'SMS', 'EMAIL', 'NONE')),
    source                    varchar(16)  NOT NULL
        CHECK (source IN ('WALK_IN', 'ONLINE', 'REFERRAL', 'SOCIAL_MEDIA', 'OTHER')),
    notes                     varchar(2000),
    marketing_consent         boolean      NOT NULL DEFAULT false,
    consent_updated_at        timestamptz,
    active                    boolean      NOT NULL DEFAULT true,
    deactivated_at            timestamptz,
    deactivation_reason       varchar(500),
    created_at                timestamptz  NOT NULL DEFAULT now(),
    created_by                bigint REFERENCES staff_users (id),
    updated_at                timestamptz  NOT NULL DEFAULT now(),
    updated_by                bigint REFERENCES staff_users (id),
    row_version               bigint       NOT NULL DEFAULT 0,
    CONSTRAINT customers_code_uk UNIQUE (customer_code),
    CONSTRAINT customers_deactivation_ck CHECK (active OR deactivated_at IS NOT NULL)
);
CREATE INDEX customers_name_trgm_idx ON customers USING gin (lower(full_name) gin_trgm_ops);
CREATE INDEX customers_mobile_idx ON customers (mobile);
CREATE INDEX customers_alt_mobile_idx ON customers (alternate_mobile);
CREATE INDEX customers_created_idx ON customers (created_at DESC);
CREATE INDEX customers_active_name_idx ON customers (active, lower(full_name));

CREATE TABLE customer_addresses
(
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id bigint       NOT NULL REFERENCES customers (id),
    label       varchar(40)  NOT NULL,
    line1       varchar(200) NOT NULL,
    line2       varchar(200),
    city        varchar(80)  NOT NULL,
    state       varchar(80)  NOT NULL,
    postal_code varchar(6)   NOT NULL CHECK (postal_code ~ '^[1-9][0-9]{5}$'),
    is_default  boolean      NOT NULL DEFAULT false,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    row_version bigint       NOT NULL DEFAULT 0
);
CREATE INDEX customer_addresses_customer_idx ON customer_addresses (customer_id);
CREATE UNIQUE INDEX customer_addresses_one_default ON customer_addresses (customer_id) WHERE is_default;

-- ---------------------------------------------------------------------------
-- Garment catalogue and measurement templates
-- ---------------------------------------------------------------------------
CREATE TABLE garment_types
(
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          varchar(32) NOT NULL UNIQUE CHECK (code ~ '^[A-Z][A-Z0-9_]{1,31}$'),
    name          varchar(80) NOT NULL,
    active        boolean     NOT NULL DEFAULT true,
    display_order int         NOT NULL DEFAULT 100,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    row_version   bigint      NOT NULL DEFAULT 0
);

CREATE TABLE measurement_templates
(
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    garment_type_id bigint      NOT NULL UNIQUE REFERENCES garment_types (id),
    revision        int         NOT NULL DEFAULT 1,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    updated_by      bigint REFERENCES staff_users (id),
    row_version     bigint      NOT NULL DEFAULT 0
);

CREATE TABLE measurement_fields
(
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    template_id   bigint        NOT NULL REFERENCES measurement_templates (id),
    field_key     varchar(40)   NOT NULL CHECK (field_key ~ '^[a-z][a-z0-9_]{1,39}$'),
    label         varchar(80)   NOT NULL,
    data_type     varchar(12)   NOT NULL CHECK (data_type IN ('LENGTH', 'NUMBER', 'TEXT', 'BOOLEAN', 'CHOICE')),
    required      boolean       NOT NULL DEFAULT false,
    display_order int           NOT NULL,
    min_value     numeric(10, 2),
    max_value     numeric(10, 2),
    choices       jsonb,
    active        boolean       NOT NULL DEFAULT true,
    row_version   bigint        NOT NULL DEFAULT 0,
    CONSTRAINT measurement_fields_key_uk UNIQUE (template_id, field_key),
    CONSTRAINT measurement_fields_range_ck CHECK (min_value IS NULL OR max_value IS NULL OR min_value <= max_value),
    CONSTRAINT measurement_fields_choice_ck CHECK (data_type <> 'CHOICE' OR jsonb_array_length(choices) > 0)
);

-- ---------------------------------------------------------------------------
-- Customer measurement profiles and immutable versions (MR-01..MR-10)
-- ---------------------------------------------------------------------------
CREATE TABLE measurement_profiles
(
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id        bigint       NOT NULL REFERENCES customers (id),
    garment_type_id    bigint       NOT NULL REFERENCES garment_types (id),
    label              varchar(80)  NOT NULL,
    fit_context        varchar(200),
    active             boolean      NOT NULL DEFAULT true,
    latest_version_no  int          NOT NULL DEFAULT 0,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    created_by         bigint REFERENCES staff_users (id),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    row_version        bigint       NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX measurement_profiles_label_uk ON measurement_profiles (customer_id, garment_type_id, lower(label));
CREATE INDEX measurement_profiles_customer_idx ON measurement_profiles (customer_id);

CREATE TABLE measurement_versions
(
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_id         bigint       NOT NULL REFERENCES measurement_profiles (id),
    version_no         int          NOT NULL CHECK (version_no > 0),
    template_id        bigint       NOT NULL REFERENCES measurement_templates (id),
    template_revision  int          NOT NULL,
    unit               varchar(2)   NOT NULL CHECK (unit IN ('IN', 'CM')),
    effective_date     date         NOT NULL,
    notes              varchar(2000),
    captured_by        bigint       NOT NULL REFERENCES staff_users (id),
    captured_by_name   varchar(120) NOT NULL,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT measurement_versions_no_uk UNIQUE (profile_id, version_no)
);
CREATE INDEX measurement_versions_created_idx ON measurement_versions (created_at DESC);

CREATE TABLE measurement_values
(
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    version_id     bigint       NOT NULL REFERENCES measurement_versions (id),
    field_key      varchar(40)  NOT NULL,
    label          varchar(80)  NOT NULL,
    data_type      varchar(12)  NOT NULL,
    display_order  int          NOT NULL,
    number_value   numeric(10, 2),
    unit           varchar(2) CHECK (unit IN ('IN', 'CM')),
    normalized_cm  numeric(12, 4),
    text_value     varchar(500),
    boolean_value  boolean,
    CONSTRAINT measurement_values_key_uk UNIQUE (version_id, field_key),
    CONSTRAINT measurement_values_length_ck CHECK (data_type <> 'LENGTH' OR (number_value IS NOT NULL AND unit IS NOT NULL AND normalized_cm IS NOT NULL))
);

CREATE TRIGGER measurement_versions_immutable
    BEFORE UPDATE OR DELETE
    ON measurement_versions
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();
CREATE TRIGGER measurement_values_immutable
    BEFORE UPDATE OR DELETE
    ON measurement_values
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

-- ---------------------------------------------------------------------------
-- Seed garment catalogue (SRS 1.2). Fields remain editable by authorised staff.
-- Ranges for LENGTH fields are in centimetres.
-- ---------------------------------------------------------------------------
INSERT INTO garment_types (code, name, display_order)
VALUES ('BLOUSE', 'Blouse', 10),
       ('KURTI', 'Kurti', 20),
       ('DRESS', 'Dress', 30),
       ('LEHENGA', 'Lehenga', 40),
       ('SAREE', 'Saree', 50),
       ('SALWAR_SUIT', 'Salwar suit', 60),
       ('PANTS_SKIRTS', 'Pants and skirts', 70),
       ('CUSTOM', 'Custom stitching', 80);

INSERT INTO measurement_templates (garment_type_id)
SELECT id
FROM garment_types;

CREATE TEMPORARY TABLE seed_fields
(
    garment_code  varchar(32),
    field_key     varchar(40),
    label         varchar(80),
    data_type     varchar(12),
    required      boolean,
    display_order int,
    min_value     numeric(10, 2),
    max_value     numeric(10, 2),
    choices       jsonb
) ON COMMIT DROP;

INSERT INTO seed_fields
VALUES ('BLOUSE', 'bust', 'Bust', 'LENGTH', true, 10, 50, 200, NULL),
       ('BLOUSE', 'waist', 'Waist', 'LENGTH', true, 20, 40, 200, NULL),
       ('BLOUSE', 'shoulder', 'Shoulder', 'LENGTH', true, 30, 20, 70, NULL),
       ('BLOUSE', 'armhole', 'Armhole', 'LENGTH', false, 40, 20, 80, NULL),
       ('BLOUSE', 'sleeve_length', 'Sleeve length', 'LENGTH', true, 50, 0, 90, NULL),
       ('BLOUSE', 'blouse_length', 'Blouse length', 'LENGTH', true, 60, 20, 90, NULL),
       ('BLOUSE', 'front_neck_depth', 'Front neck depth', 'LENGTH', false, 70, 5, 40, NULL),
       ('BLOUSE', 'back_neck_depth', 'Back neck depth', 'LENGTH', false, 80, 5, 40, NULL),
       ('BLOUSE', 'fit', 'Fit preference', 'CHOICE', false, 90, NULL, NULL,
        '[{"value":"SNUG","label":"Snug"},{"value":"REGULAR","label":"Regular"},{"value":"RELAXED","label":"Relaxed"}]'),

       ('KURTI', 'bust', 'Bust', 'LENGTH', true, 10, 50, 200, NULL),
       ('KURTI', 'waist', 'Waist', 'LENGTH', true, 20, 40, 200, NULL),
       ('KURTI', 'hip', 'Hip', 'LENGTH', true, 30, 50, 220, NULL),
       ('KURTI', 'shoulder', 'Shoulder', 'LENGTH', true, 40, 20, 70, NULL),
       ('KURTI', 'kurti_length', 'Kurti length', 'LENGTH', true, 50, 40, 160, NULL),
       ('KURTI', 'sleeve_length', 'Sleeve length', 'LENGTH', false, 60, 0, 90, NULL),

       ('DRESS', 'bust', 'Bust', 'LENGTH', true, 10, 50, 200, NULL),
       ('DRESS', 'waist', 'Waist', 'LENGTH', true, 20, 40, 200, NULL),
       ('DRESS', 'hip', 'Hip', 'LENGTH', true, 30, 50, 220, NULL),
       ('DRESS', 'dress_length', 'Dress length', 'LENGTH', true, 40, 40, 180, NULL),
       ('DRESS', 'sleeve_length', 'Sleeve length', 'LENGTH', false, 50, 0, 90, NULL),

       ('LEHENGA', 'waist', 'Waist', 'LENGTH', true, 10, 40, 200, NULL),
       ('LEHENGA', 'hip', 'Hip', 'LENGTH', true, 20, 50, 220, NULL),
       ('LEHENGA', 'lehenga_length', 'Lehenga length', 'LENGTH', true, 30, 60, 140, NULL),
       ('LEHENGA', 'flare', 'Flare', 'LENGTH', false, 40, 50, 1200, NULL),

       ('SAREE', 'fall_and_pico', 'Fall and pico', 'BOOLEAN', false, 10, NULL, NULL, NULL),
       ('SAREE', 'blouse_required', 'Blouse required', 'BOOLEAN', false, 20, NULL, NULL, NULL),
       ('SAREE', 'saree_details', 'Saree details', 'TEXT', false, 30, NULL, NULL, NULL),

       ('SALWAR_SUIT', 'bust', 'Bust', 'LENGTH', true, 10, 50, 200, NULL),
       ('SALWAR_SUIT', 'waist', 'Waist', 'LENGTH', true, 20, 40, 200, NULL),
       ('SALWAR_SUIT', 'hip', 'Hip', 'LENGTH', true, 30, 50, 220, NULL),
       ('SALWAR_SUIT', 'top_length', 'Top length', 'LENGTH', true, 40, 40, 160, NULL),
       ('SALWAR_SUIT', 'inseam', 'Inseam', 'LENGTH', true, 50, 30, 120, NULL),

       ('PANTS_SKIRTS', 'waist', 'Waist', 'LENGTH', true, 10, 40, 200, NULL),
       ('PANTS_SKIRTS', 'hip', 'Hip', 'LENGTH', true, 20, 50, 220, NULL),
       ('PANTS_SKIRTS', 'inseam', 'Inseam', 'LENGTH', false, 30, 30, 120, NULL),
       ('PANTS_SKIRTS', 'outseam', 'Outseam', 'LENGTH', false, 40, 50, 140, NULL),

       ('CUSTOM', 'description', 'Measurement description', 'TEXT', true, 10, NULL, NULL, NULL);

INSERT INTO measurement_fields (template_id, field_key, label, data_type, required, display_order,
                                min_value, max_value, choices)
SELECT t.id,
       s.field_key,
       s.label,
       s.data_type,
       s.required,
       s.display_order,
       s.min_value,
       s.max_value,
       s.choices
FROM seed_fields s
         JOIN garment_types g ON g.code = s.garment_code
         JOIN measurement_templates t ON t.garment_type_id = g.id;
