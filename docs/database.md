# Database

PostgreSQL 16+, managed by Flyway migrations in
[backend/src/main/resources/db/migration](../backend/src/main/resources/db/migration). The application stores and
serves English text only.

## Migrations

| Version | File | Purpose |
|---|---|---|
| V1 | `V1__foundation.sql` | English-only baseline: roles and permissions, staff, sessions, audit log, customers and addresses, garment catalogue, measurement templates, profiles and immutable versions, seed catalogue |
| V2 | `V2__orders.sql` | Orders and design (additive only): 5 new permissions and their default grants, `order_number_counters`, `orders`, `order_items`, `order_item_measurement_snapshots`, `order_item_measurement_values`, `order_item_status_history`, `order_payments`, `order_attachments`, and the triggers that protect snapshots, history and payments |
| V3 | `V3__production.sql` | Production (additive): 3 new permissions (`PRODUCTION_VIEW`, `PRODUCTION_MANAGE`, `PRODUCTION_OWN_WORK`) and their default grants, `production_stages` (seeded; Embroidery off, Trial on), `production_tasks`, `production_task_events`, `trial_appointments`, `alteration_records`, `quality_checks`, append-only triggers for task events and quality checks, and the `order_items.status` check widened to allow `EMBROIDERY` |
| V4 | `V4__inventory_notifications.sql` | Inventory and notifications (additive only): permissions `INVENTORY_VIEW` and `INVENTORY_MANAGE` with default grants (Owner and Manager both, Designer view), `suppliers`, `inventory_items`, `purchase_receipts`, `inventory_transactions`, `notification_reads`, and append-only triggers for purchase receipts and stock movements |
| V5 | `V5__phase1_gaps.sql` | Additive only: `customer_attachments` (customer files and measurement reference images) and `password_reset_tokens` |

The migration folder was regenerated from scratch as a single English-only baseline (see
[below](#english-only-baseline)). From now on, migrations are forward-only: never edit an applied migration; add
`V6__…` and so on.

Upgrading an existing database to V2 changes no existing rows apart from inserting the new permission grants. This
was verified on a copy of the development database: every business-data fingerprint was identical before and after.
Upgrading to V3 likewise changes no existing rows: it adds permission grants and stage rows, creates the new tables,
and replaces the `order_items_status_check` constraint with one that also allows `EMBROIDERY`. Garments already in
production keep their status and history; they simply have no tasks until someone adds them. Upgrading to V4 only
adds permissions, grants and empty tables; stock starts empty, so enter opening quantities as adjustments. Upgrading
to V5 only adds two empty tables.

## Entity relationship diagram

```mermaid
erDiagram
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : "granted by"
    roles ||--o{ staff_users : "assigned to"
    staff_users ||--o{ audit_events : "acted"
    customers ||--o{ customer_addresses : has
    customers ||--o{ measurement_profiles : has
    garment_types ||--|| measurement_templates : "has one"
    measurement_templates ||--o{ measurement_fields : defines
    garment_types ||--o{ measurement_profiles : "measured for"
    measurement_profiles ||--o{ measurement_versions : "immutable history"
    measurement_templates ||--o{ measurement_versions : "recorded against"
    measurement_versions ||--o{ measurement_values : contains
    staff_users ||--o{ measurement_versions : captured

    roles {
        varchar code PK
        varchar name
        boolean system_locked
        int display_order
    }
    permissions {
        varchar code PK
        varchar module
        boolean owner_only
        int display_order
    }
    role_permissions {
        varchar role_code FK
        varchar permission_code FK
    }
    staff_users {
        bigint id PK
        varchar email UK
        varchar full_name
        varchar phone
        varchar role_code FK
        boolean active
        varchar password_hash
        boolean must_change_password
        int session_version
        timestamptz last_login_at
        bigint row_version
    }
    audit_events {
        bigint id PK
        timestamptz occurred_at
        bigint actor_id FK
        varchar action
        varchar entity_type
        varchar entity_id
        bigint customer_id
        varchar summary
        jsonb before_data
        jsonb after_data
    }
    customers {
        bigint id PK
        varchar customer_code UK
        varchar full_name
        varchar mobile
        varchar alternate_mobile
        varchar email
        varchar preferred_language "EN|TE: how to contact the customer"
        varchar preferred_contact_channel
        varchar source
        varchar notes
        boolean marketing_consent
        boolean active
        timestamptz deactivated_at
        bigint row_version
    }
    customer_addresses {
        bigint id PK
        bigint customer_id FK
        varchar label
        varchar line1
        varchar city
        varchar state
        varchar postal_code
        boolean is_default
        bigint row_version
    }
    garment_types {
        bigint id PK
        varchar code UK
        varchar name
        boolean active
        int display_order
        bigint row_version
    }
    measurement_templates {
        bigint id PK
        bigint garment_type_id FK
        int revision
        bigint row_version
    }
    measurement_fields {
        bigint id PK
        bigint template_id FK
        varchar field_key
        varchar label
        varchar data_type
        boolean required
        numeric min_value
        numeric max_value
        jsonb choices "[{value, label}]"
        boolean active
    }
    measurement_profiles {
        bigint id PK
        bigint customer_id FK
        bigint garment_type_id FK
        varchar label
        varchar fit_context
        boolean active
        int latest_version_no
        bigint row_version
    }
    measurement_versions {
        bigint id PK
        bigint profile_id FK
        int version_no
        bigint template_id FK
        int template_revision
        varchar unit
        date effective_date
        bigint captured_by FK
    }
    measurement_values {
        bigint id PK
        bigint version_id FK
        varchar field_key
        varchar label "label snapshot"
        varchar data_type
        numeric number_value
        varchar unit
        numeric normalized_cm
        varchar text_value
        boolean boolean_value
    }
```

Spring Session tables (`spring_session`, `spring_session_attributes`) and `flyway_schema_history` are omitted.
`measurement_versions`, `measurement_values` and `audit_events` are protected by triggers that reject `UPDATE` and
`DELETE`.

### Orders (V2)

```mermaid
erDiagram
    customers ||--o{ orders : places
    orders ||--o{ order_items : "garments"
    garment_types ||--o{ order_items : "type of"
    order_items ||--o{ order_item_measurement_snapshots : "snapshots (current + superseded)"
    order_items |o--o| order_item_measurement_snapshots : "current_snapshot_id"
    order_item_measurement_snapshots ||--o{ order_item_measurement_values : contains
    measurement_profiles |o--o{ order_item_measurement_snapshots : "copied from"
    order_items ||--o{ order_item_status_history : "production history"
    orders ||--o{ order_payments : "payment ledger"
    orders ||--o{ order_attachments : "reference files"
    order_items |o--o{ order_attachments : "for garment"

    orders {
        bigint id PK
        varchar order_number UK "TN-2026-00001"
        bigint customer_id FK
        varchar channel "WALK_IN, ONLINE"
        varchar status "DRAFT … CANCELLED (derived from garments)"
        varchar priority
        date order_date
        date promised_date
        numeric subtotal
        numeric discount_amount
        numeric total_amount
        bigint row_version
    }
    order_items {
        bigint id PK
        bigint order_id FK
        varchar garment_code UK "TN-2026-00001-01"
        bigint garment_type_id FK
        int quantity
        numeric unit_price
        numeric line_total
        date due_date
        varchar status "RECEIVED … DELIVERED, CANCELLED"
        bigint current_snapshot_id FK
        varchar style_fabric_colour_etc "design columns"
    }
    order_item_measurement_snapshots {
        bigint id PK
        bigint order_item_id FK
        varchar source_type "PROFILE_VERSION, ORDER_ONLY"
        bigint source_profile_id FK
        int source_version_no
        int template_revision
        varchar unit
    }
    order_payments {
        bigint id PK
        bigint order_id FK
        varchar payment_type "ADVANCE, PARTIAL, FINAL"
        numeric amount
        varchar method "CASH, UPI, CARD, BANK_TRANSFER"
    }
```

- Snapshot rows and their values reject `UPDATE` always, and reject `DELETE` unless the owning order is still a
  draft. A confirmed garment whose measurements are replaced keeps the old snapshot as history.
- `order_item_status_history` and `order_payments` are append-only.
- Balances are never stored: `paid = sum(order_payments.amount)` and `balance = total_amount − paid`.
- Money uses `numeric(12,2)`. Attachment files live in `TNK_ATTACHMENTS_DIR` under random 32-character keys; the
  table stores only their metadata.

### Production (V3)

```mermaid
erDiagram
    order_items ||--o{ production_tasks : "work"
    staff_users |o--o{ production_tasks : "assigned_to"
    production_tasks ||--o{ production_task_events : "history"
    order_items ||--o{ trial_appointments : "fittings"
    order_items ||--o{ alteration_records : "rework"
    order_items ||--o{ quality_checks : "inspections"
    trial_appointments |o--o| alteration_records : "led to"
    quality_checks |o--o| alteration_records : "led to"
    alteration_records |o--o{ production_tasks : "alteration task"

    production_stages {
        varchar code PK "RECEIVED … DELIVERED"
        boolean optional "EMBROIDERY, TRIAL"
        boolean enabled
        int display_order
    }
    production_tasks {
        bigint id PK
        bigint order_item_id FK
        varchar task_type "CUTTING, STITCHING, EMBROIDERY, ALTERATION, FINISHING"
        varchar status "PENDING, IN_PROGRESS, ON_HOLD, DONE, CANCELLED"
        bigint assigned_to FK
        date due_date
        timestamptz started_at
        timestamptz completed_at
        bigint alteration_id FK
        bigint row_version
    }
    production_task_events {
        bigint id PK
        bigint task_id FK
        varchar event_type "CREATED, ASSIGNED, UNASSIGNED, STATUS_CHANGED, UPDATED"
        varchar from_status
        varchar to_status
        varchar to_assignee_name
        varchar actor_name
    }
    trial_appointments {
        bigint id PK
        bigint order_item_id FK
        int trial_no
        timestamptz scheduled_at
        varchar status "SCHEDULED, COMPLETED, CANCELLED"
        varchar outcome "APPROVED, ALTERATION_NEEDED"
        varchar feedback
    }
    alteration_records {
        bigint id PK
        bigint order_item_id FK
        int alteration_no
        varchar source "TRIAL, QUALITY_CHECK, REQUEST"
        varchar reason
        date due_date
        varchar status "OPEN, DONE, CANCELLED"
    }
    quality_checks {
        bigint id PK
        bigint order_item_id FK
        int check_no
        varchar result "PASS, FAIL"
        jsonb checklist
        varchar defects
        varchar reviewer_name
    }
```

- `production_task_events` and `quality_checks` are append-only (triggers reject `UPDATE` and `DELETE`).
- Partial unique indexes keep one open task of each type per garment, one scheduled trial per garment and one open
  alteration per garment.
- Indexes cover tasks by assignee and status, by status and due date, and trials by time, for the board, workloads
  and calendar.

### Inventory and notifications (V4)

```mermaid
erDiagram
    suppliers ||--o{ inventory_items : "preferred for"
    suppliers ||--o{ purchase_receipts : bills
    purchase_receipts ||--o{ inventory_transactions : "received in"
    inventory_items ||--o{ inventory_transactions : moves
    order_items |o--o{ inventory_transactions : "used for"
    staff_users ||--o{ notification_reads : read
    inventory_items {
        bigint id PK
        varchar sku UK
        varchar category "FABRIC, ACCESSORY"
        varchar unit
        numeric reorder_level
        numeric stock_quantity "never negative"
        timestamptz low_stock_since
    }
    inventory_transactions {
        bigint id PK
        bigint item_id FK
        varchar transaction_type "RECEIPT, CONSUMPTION, ADJUSTMENT"
        numeric quantity "signed change"
        numeric balance_after
        numeric unit_cost
        bigint receipt_id FK
        bigint order_item_id FK
        varchar reason
    }
    notification_reads {
        bigint staff_id PK
        varchar notification_key PK
    }
```

- `purchase_receipts` and `inventory_transactions` are append-only (triggers reject `UPDATE` and `DELETE`).
- `stock_quantity` is updated with each movement under a row lock on the item.
- Notifications themselves aren't stored; they are computed from live data.

### Customer files and password reset (V5)

```mermaid
erDiagram
    customers ||--o{ customer_attachments : "files"
    measurement_profiles |o--o{ customer_attachments : "reference images"
    staff_users ||--o{ password_reset_tokens : "reset links"
    customer_attachments {
        bigint id PK
        bigint customer_id FK
        bigint profile_id FK "null for customer files"
        varchar file_name
        varchar content_type
        bigint size_bytes
        varchar storage_key UK
        varchar caption
    }
    password_reset_tokens {
        bigint id PK
        bigint staff_id FK
        char token_hash UK "SHA-256, token itself never stored"
        int session_version "link dies when the account's changes"
        timestamptz expires_at
        timestamptz used_at
    }
```

- Attachment files share `TNK_ATTACHMENTS_DIR` with order files; back it up with the database.

## English-only baseline

The original V1 was bilingual (English/Telugu), and an interim `V2__english_only.sql` removed the Telugu structures.
Because the system hasn't been released, the migration folder was then **regenerated from scratch**: a single
`V1__foundation.sql` that never creates any multilingual structure, with V2 deleted. Columns that had an `_en` language
suffix were also renamed to neutral names, so no column name implies a language.

Not present in the baseline (they existed in the bilingual original):

| Table | Structure | Purpose it served |
|---|---|---|
| `roles` | `name_te` | Telugu role names |
| `garment_types` | `name_te` | Telugu garment names |
| `measurement_fields` | `label_te`; `labelTe` key in `choices` JSON | Telugu field and option labels |
| `measurement_values` | `label_te` | Telugu label snapshot on immutable versions (English `label` snapshot kept) |
| `staff_users` | `preferred_language` with `CHECK (… IN ('EN','TE'))` | Staff UI-language preference |

Renamed (language suffix removed):

| Table | Before | Now |
|---|---|---|
| `roles` | `name_en` | `name` |
| `garment_types` | `name_en` | `name` |
| `measurement_fields` | `label_en`; `labelEn` key in `choices` JSON | `label`; `label` key |
| `measurement_values` | `label_en` | `label` |

None of these had indexes or foreign keys. There were never language master, translation or locale tables.

Deliberately **kept**: `customers.preferred_language` (`EN`/`TE`, with its CHECK constraint). This is business data
that records which language to use when contacting the customer, not a UI setting.

Verification of the baseline:

- A database upgraded from earlier states (see below) has a schema **identical** to one built from the current V1
  (`pg_dump --schema-only` comparison, 375 DDL lines). The seed data (roles, permissions, 8 garment types, 37 template
  fields including choice JSON) is also identical.
- Every upgrade step preserved all business rows (row-level fingerprints of all 12 business tables matched before and
  after).

### Databases created with earlier migration files

Flyway validation fails until such a database is realigned. Back up first, and stop old backend instances. Check
`SELECT version, description, checksum FROM flyway_schema_history;` and pick the matching case:

| History shows | Steps |
|---|---|
| Any state, data not needed | Drop and recreate the database; Flyway rebuilds it from the current V1 |
| V1 `1874609906` only (bilingual, V2 never applied) | Run the previous release once so V2 applies, then continue with the next row |
| V1 `1874609906` and V2 `english only` | `DELETE FROM flyway_schema_history WHERE version = '2' AND description = 'english only';` then run the script below |
| V1 `-488103701` only (English-only, `_en` names) | Run the script below |
| V1 `336905708` only | Already current |

```sql
BEGIN;
ALTER TABLE roles RENAME COLUMN name_en TO name;
ALTER TABLE garment_types RENAME COLUMN name_en TO name;
ALTER TABLE measurement_fields RENAME COLUMN label_en TO label;
ALTER TABLE measurement_values RENAME COLUMN label_en TO label; -- DDL: immutability triggers don't fire
UPDATE measurement_fields
SET choices = (SELECT jsonb_agg((c - 'labelEn') || jsonb_build_object('label', c -> 'labelEn') ORDER BY o)
               FROM jsonb_array_elements(choices) WITH ORDINALITY AS x(c, o))
WHERE choices IS NOT NULL AND jsonb_typeof(choices) = 'array' AND jsonb_path_exists(choices, '$[*].labelEn');
UPDATE flyway_schema_history SET checksum = 336905708 WHERE version = '1' AND description = 'foundation';
COMMIT;
```

`336905708` is the checksum Flyway computes for the current `V1__foundation.sql`, so the last statement is what
`flyway repair` would do. The local `threads_knots_dev` database went through these steps with all business data
intact.

Audit snapshots written before these changes may still contain `nameEn` / `labelEn` / `nameTe` / `labelTe` keys. The
audit log is append-only by design and is not rewritten.
