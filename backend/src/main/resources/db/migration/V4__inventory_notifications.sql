-- Threads & Knots BMS - Phase 5 (part 1): fabric and accessory inventory and in-app notifications.
-- Suppliers, stock items, purchase receipts and an append-only stock movement ledger (FR-020, FR-021, UX-13),
-- plus per-staff read state for in-app notifications (FR-023). Additive: no existing object changes.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
INSERT INTO permissions (code, module, owner_only, display_order)
VALUES ('INVENTORY_VIEW', 'INVENTORY', false, 90),
       ('INVENTORY_MANAGE', 'INVENTORY', false, 91);

INSERT INTO role_permissions (role_code, permission_code)
VALUES ('OWNER', 'INVENTORY_VIEW'),
       ('OWNER', 'INVENTORY_MANAGE'),
       ('MANAGER', 'INVENTORY_VIEW'),
       ('MANAGER', 'INVENTORY_MANAGE'),
       ('DESIGNER', 'INVENTORY_VIEW');

-- ---------------------------------------------------------------------------
-- Suppliers
-- ---------------------------------------------------------------------------
CREATE TABLE suppliers
(
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         varchar(120) NOT NULL,
    contact_name varchar(120),
    mobile       varchar(16),
    email        varchar(254),
    address      varchar(500),
    notes        varchar(500),
    active       boolean      NOT NULL DEFAULT true,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now(),
    row_version  bigint       NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX suppliers_name_uk ON suppliers (lower(name));

-- ---------------------------------------------------------------------------
-- Stock items. stock_quantity always equals the sum of the item's movements and is updated with them in one
-- transaction. low_stock_since marks the start of the current low-stock episode.
-- ---------------------------------------------------------------------------
CREATE TABLE inventory_items
(
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku             varchar(40)    NOT NULL,
    name            varchar(120)   NOT NULL,
    category        varchar(12)    NOT NULL CHECK (category IN ('FABRIC', 'ACCESSORY')),
    unit            varchar(8)     NOT NULL CHECK (unit IN ('METRE', 'GRAM', 'PIECE', 'ROLL', 'SPOOL', 'PACKET')),
    reorder_level   numeric(12, 3) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
    stock_quantity  numeric(12, 3) NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    supplier_id     bigint REFERENCES suppliers (id),
    notes           varchar(500),
    active          boolean        NOT NULL DEFAULT true,
    low_stock_since timestamptz,
    created_at      timestamptz    NOT NULL DEFAULT now(),
    updated_at      timestamptz    NOT NULL DEFAULT now(),
    row_version     bigint         NOT NULL DEFAULT 0,
    CONSTRAINT inventory_items_sku_uk UNIQUE (sku),
    CONSTRAINT inventory_items_sku_upper CHECK (sku = upper(sku))
);
CREATE INDEX inventory_items_low_idx ON inventory_items (low_stock_since) WHERE low_stock_since IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Purchase receipts (supplier bills). Their lines are the RECEIPT movements that reference them.
-- ---------------------------------------------------------------------------
CREATE TABLE purchase_receipts
(
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_id     bigint         NOT NULL REFERENCES suppliers (id),
    bill_number     varchar(60),
    received_date   date           NOT NULL,
    notes           varchar(500),
    total_cost      numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
    created_by      bigint REFERENCES staff_users (id),
    created_by_name varchar(120)   NOT NULL,
    created_at      timestamptz    NOT NULL DEFAULT now()
);
-- The same supplier bill can't be entered twice.
CREATE UNIQUE INDEX purchase_receipts_bill_uk ON purchase_receipts (supplier_id, lower(bill_number))
    WHERE bill_number IS NOT NULL;
CREATE INDEX purchase_receipts_date_idx ON purchase_receipts (received_date DESC, id DESC);
CREATE TRIGGER purchase_receipts_append_only
    BEFORE UPDATE OR DELETE
    ON purchase_receipts
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

-- ---------------------------------------------------------------------------
-- Stock movements (SRS inventory_transactions): append-only; quantity is the signed change.
-- ---------------------------------------------------------------------------
CREATE TABLE inventory_transactions
(
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    item_id          bigint         NOT NULL REFERENCES inventory_items (id),
    transaction_type varchar(12)    NOT NULL CHECK (transaction_type IN ('RECEIPT', 'CONSUMPTION', 'ADJUSTMENT')),
    quantity         numeric(12, 3) NOT NULL CHECK (quantity <> 0),
    balance_after    numeric(12, 3) NOT NULL CHECK (balance_after >= 0),
    unit_cost        numeric(12, 2) CHECK (unit_cost >= 0),
    receipt_id       bigint REFERENCES purchase_receipts (id),
    order_item_id    bigint REFERENCES order_items (id),
    reason           varchar(500),
    actor_id         bigint REFERENCES staff_users (id),
    actor_name       varchar(120)   NOT NULL,
    occurred_at      timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT inventory_transactions_receipt_ck CHECK (
        (transaction_type = 'RECEIPT') = (receipt_id IS NOT NULL)),
    CONSTRAINT inventory_transactions_sign_ck CHECK (
        (transaction_type <> 'RECEIPT' OR quantity > 0) AND (transaction_type <> 'CONSUMPTION' OR quantity < 0)),
    CONSTRAINT inventory_transactions_reason_ck CHECK (transaction_type <> 'ADJUSTMENT' OR reason IS NOT NULL)
);
CREATE INDEX inventory_transactions_item_idx ON inventory_transactions (item_id, id DESC);
CREATE INDEX inventory_transactions_receipt_idx ON inventory_transactions (receipt_id);
CREATE TRIGGER inventory_transactions_append_only
    BEFORE UPDATE OR DELETE
    ON inventory_transactions
    FOR EACH ROW
EXECUTE FUNCTION tnk_reject_modification();

-- ---------------------------------------------------------------------------
-- In-app notifications are derived from live data; only each staff member's read state is stored.
-- ---------------------------------------------------------------------------
CREATE TABLE notification_reads
(
    staff_id         bigint       NOT NULL REFERENCES staff_users (id),
    notification_key varchar(120) NOT NULL,
    read_at          timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (staff_id, notification_key)
);
