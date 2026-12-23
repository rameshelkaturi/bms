-- Threads & Knots BMS - Phase 3: production and tailoring.
-- Configurable production stages, cutting/stitching/embroidery/alteration tasks with tailor assignment and an
-- append-only task history, trial appointments, alteration records and quality checks (FR-013..FR-017).
-- Additive: the only change to an existing object is widening the garment status check to allow the optional
-- Embroidery / external work stage.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
INSERT INTO permissions (code, module, owner_only, display_order)
VALUES ('PRODUCTION_VIEW', 'PRODUCTION', false, 71),
       ('PRODUCTION_MANAGE', 'PRODUCTION', false, 72),
       ('PRODUCTION_OWN_WORK', 'PRODUCTION', false, 73);

INSERT INTO role_permissions (role_code, permission_code)
VALUES ('OWNER', 'PRODUCTION_VIEW'),
       ('OWNER', 'PRODUCTION_MANAGE'),
       ('OWNER', 'PRODUCTION_OWN_WORK'),
       ('MANAGER', 'PRODUCTION_VIEW'),
       ('MANAGER', 'PRODUCTION_MANAGE'),
       ('DESIGNER', 'PRODUCTION_VIEW'),
       ('DESIGNER', 'PRODUCTION_MANAGE'),
       ('TAILOR', 'PRODUCTION_OWN_WORK');

-- ---------------------------------------------------------------------------
-- Optional Embroidery / external work stage for garments
-- ---------------------------------------------------------------------------
ALTER TABLE order_items
    DROP CONSTRAINT order_items_status_check;
ALTER TABLE order_items
    ADD CONSTRAINT order_items_status_check
        CHECK (status IN ('DRAFT', 'RECEIVED', 'CUTTING', 'STITCHING', 'EMBROIDERY', 'TRIAL', 'ALTERATION',
                          'QUALITY_CHECK', 'READY', 'DELIVERED', 'CANCELLED'));

-- Production stages (FR-013, FR-030). Codes are fixed lifecycle states; optional stages can be switched off.
CREATE TABLE production_stages
(
    code          varchar(16) PRIMARY KEY
        CHECK (code IN ('RECEIVED', 'CUTTING', 'STITCHING', 'EMBROIDERY', 'TRIAL', 'ALTERATION', 'QUALITY_CHECK',
                        'READY', 'DELIVERED')),
    optional      boolean     NOT NULL DEFAULT false,
    enabled       boolean     NOT NULL DEFAULT true,
    display_order int         NOT NULL,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    bigint REFERENCES staff_users (id),
    row_version   bigint      NOT NULL DEFAULT 0,
    CONSTRAINT production_stages_required_ck CHECK (optional OR enabled)
);

INSERT INTO production_stages (code, optional, enabled, display_order)
VALUES ('RECEIVED', false, true, 10),
       ('CUTTING', false, true, 20),
       ('STITCHING', false, true, 30),
       ('EMBROIDERY', true, false, 35),
       ('TRIAL', true, true, 40),
       ('ALTERATION', false, true, 50),
       ('QUALITY_CHECK', false, true, 60),
       ('READY', false, true, 70),
       ('DELIVERED', false, true, 80);

-- ---------------------------------------------------------------------------
-- Alteration records (FR-016) - linked to the trial or quality check they came from.
-- ---------------------------------------------------------------------------
CREATE TABLE alteration_records
(
    id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id     bigint       NOT NULL REFERENCES order_items (id),
    alteration_no     int          NOT NULL CHECK (alteration_no > 0),
    source            varchar(16)  NOT NULL CHECK (source IN ('TRIAL', 'QUALITY_CHECK', 'REQUEST')),
    trial_id          bigint,
    quality_check_id  bigint,
    reason            varchar(500) NOT NULL,
    instructions      varchar(2000),
    due_date          date,
    status            varchar(12)  NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'DONE', 'CANCELLED')),
    created_by        bigint REFERENCES staff_users (id),
    created_by_name   varchar(120) NOT NULL,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    closed_at         timestamptz,
    closed_by_name    varchar(120),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    row_version       bigint       NOT NULL DEFAULT 0,
    CONSTRAINT alteration_records_no_uk UNIQUE (order_item_id, alteration_no),
    CONSTRAINT alteration_records_closed_ck CHECK (status = 'OPEN' OR closed_at IS NOT NULL)
);
-- At most one open alteration per garment; it closes when the garment leaves the Alteration stage.
CREATE UNIQUE INDEX alteration_records_one_open ON alteration_records (order_item_id) WHERE status = 'OPEN';

-- ---------------------------------------------------------------------------
-- Production tasks (FR-014, SRS production_tasks) and their append-only history (production_history)
-- ---------------------------------------------------------------------------
CREATE TABLE production_tasks
(
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id   bigint       NOT NULL REFERENCES order_items (id),
    task_type       varchar(16)  NOT NULL
        CHECK (task_type IN ('CUTTING', 'STITCHING', 'EMBROIDERY', 'ALTERATION', 'FINISHING')),
    status          varchar(12)  NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'IN_PROGRESS', 'ON_HOLD', 'DONE', 'CANCELLED')),
    assigned_to     bigint REFERENCES staff_users (id),
    assigned_at     timestamptz,
    due_date        date,
    instructions    varchar(2000),
    alteration_id   bigint REFERENCES alteration_records (id),
    started_at      timestamptz,
    completed_at    timestamptz,
    created_by      bigint REFERENCES staff_users (id),
    created_by_name varchar(120) NOT NULL,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    row_version     bigint       NOT NULL DEFAULT 0,
    CONSTRAINT production_tasks_assigned_ck CHECK (status = 'PENDING' OR status = 'CANCELLED'
        OR assigned_to IS NOT NULL),
    CONSTRAINT production_tasks_done_ck CHECK (status <> 'DONE' OR completed_at IS NOT NULL)
);
CREATE INDEX production_tasks_item_idx ON production_tasks (order_item_id);
CREATE INDEX production_tasks_assignee_idx ON production_tasks (assigned_to, status);
CREATE INDEX production_tasks_status_due_idx ON production_tasks (status, due_date);
-- One open task of each type per garment.
CREATE UNIQUE INDEX production_tasks_one_open ON production_tasks (order_item_id, task_type)
    WHERE status IN ('PENDING', 'IN_PROGRESS', 'ON_HOLD');

CREATE TABLE production_task_events
(
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id            bigint       NOT NULL REFERENCES production_tasks (id),
    event_type         varchar(16)  NOT NULL
        CHECK (event_type IN ('CREATED', 'ASSIGNED', 'UNASSIGNED', 'STATUS_CHANGED', 'UPDATED')),
    from_status        varchar(12),
    to_status          varchar(12),
    from_assignee_id   bigint REFERENCES staff_users (id),
    from_assignee_name varchar(120),
    to_assignee_id     bigint REFERENCES staff_users (id),
    to_assignee_name   varchar(120),
    note               varchar(500),
    actor_id           bigint REFERENCES staff_users (id),
    actor_name         varchar(120) NOT NULL,
    occurred_at        timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX production_task_events_task_idx ON production_task_events (task_id, occurred_at);
CREATE TRIGGER production_task_events_append_only
    BEFORE UPDATE OR DELETE
    ON production_task_events
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

-- ---------------------------------------------------------------------------
-- Trial appointments (FR-015, UX-12)
-- ---------------------------------------------------------------------------
CREATE TABLE trial_appointments
(
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id       bigint       NOT NULL REFERENCES order_items (id),
    trial_no            int          NOT NULL CHECK (trial_no > 0),
    scheduled_at        timestamptz  NOT NULL,
    status              varchar(12)  NOT NULL DEFAULT 'SCHEDULED'
        CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
    outcome             varchar(20) CHECK (outcome IN ('APPROVED', 'ALTERATION_NEEDED')),
    feedback            varchar(2000),
    notes               varchar(500),
    alteration_id       bigint REFERENCES alteration_records (id),
    recorded_by         bigint REFERENCES staff_users (id),
    recorded_by_name    varchar(120),
    recorded_at         timestamptz,
    cancellation_reason varchar(500),
    created_by          bigint REFERENCES staff_users (id),
    created_by_name     varchar(120) NOT NULL,
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
    row_version         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT trial_appointments_no_uk UNIQUE (order_item_id, trial_no),
    CONSTRAINT trial_appointments_result_ck CHECK (status <> 'COMPLETED'
        OR (outcome IS NOT NULL AND recorded_at IS NOT NULL)),
    CONSTRAINT trial_appointments_cancel_ck CHECK (status <> 'CANCELLED' OR cancellation_reason IS NOT NULL)
);
CREATE INDEX trial_appointments_time_idx ON trial_appointments (scheduled_at);
CREATE INDEX trial_appointments_item_idx ON trial_appointments (order_item_id);
CREATE UNIQUE INDEX trial_appointments_one_scheduled ON trial_appointments (order_item_id) WHERE status = 'SCHEDULED';

ALTER TABLE alteration_records
    ADD CONSTRAINT alteration_records_trial_fk FOREIGN KEY (trial_id) REFERENCES trial_appointments (id);

-- ---------------------------------------------------------------------------
-- Quality checks (FR-017) - immutable inspection records; every move from Quality check to Ready or
-- Alteration has one.
-- ---------------------------------------------------------------------------
CREATE TABLE quality_checks
(
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id bigint       NOT NULL REFERENCES order_items (id),
    check_no      int          NOT NULL CHECK (check_no > 0),
    result        varchar(8)   NOT NULL CHECK (result IN ('PASS', 'FAIL')),
    checklist     jsonb        NOT NULL DEFAULT '[]'::jsonb,
    defects       varchar(1000),
    notes         varchar(500),
    reviewer_id   bigint REFERENCES staff_users (id),
    reviewer_name varchar(120) NOT NULL,
    checked_at    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT quality_checks_no_uk UNIQUE (order_item_id, check_no),
    CONSTRAINT quality_checks_defects_ck CHECK (result = 'PASS' OR defects IS NOT NULL)
);
CREATE INDEX quality_checks_item_idx ON quality_checks (order_item_id, checked_at);
CREATE TRIGGER quality_checks_append_only
    BEFORE UPDATE OR DELETE
    ON quality_checks
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

ALTER TABLE alteration_records
    ADD CONSTRAINT alteration_records_qc_fk FOREIGN KEY (quality_check_id) REFERENCES quality_checks (id);
