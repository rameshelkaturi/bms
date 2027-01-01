# Implementation status

Status as of **1 January 2027**, compared against the
[FRS & UX Blueprint v1.1](../Threads_and_Knots_BMS_FRS_UX_Blueprint_v1.0.docx) (requirement IDs `FR-0xx`, `UX-xx`,
`NFR-xx`, `AC-xx`, `MR-xx`, `WF-xx`) and the [SRS v1.1](../requirements.docx) (modules, tables, APIs, sprints).

Legend: ✅ done · 🟡 partly done · ❌ not started · ➖ not applicable yet

## 1. Summary

**Phases 1 (Foundation), 2 (Orders & design) and 3 (Production) of the 6-phase roadmap are complete and verified.**
It covers the design system and app shell, sign-in and role-based access, staff and role administration, customer
management, configurable garment measurement templates, measurement profiles with immutable versions and comparison,
orders with garment-level tracking and payments, production management (configurable stages, tailor tasks and
assignment, workload, production board, tailor workspace, trials, alterations and quality checks), a dashboard, and
an audit log. The app is English-only. The smaller gaps left in the Phase 1 areas are now closed: a password
visibility toggle, email password reset, customer attachments, measurement reference images, and the Customer 360
Design preferences, Payments and Attachments tabs. Only the Communication tab waits for Phase 5 messaging.

**Phase 4 has started with payment history and printable per-payment receipts.** Estimates, invoices, tax, refunds,
expenses and gateways are still outstanding.
**Phase 5 has started with inventory and in-app notifications**: suppliers, fabric and accessory stock, purchase
receipts, usage and adjustments, and permission-filtered alerts. Ready-made sales, external messaging, reports and
settings are outstanding, as is Phase 6 release hardening.
With Phase 3, Release 1 (SRS Sprint 4) is functionally complete:
orders can be booked, made garment by garment by assigned tailors, fitted, altered, inspected, paid for and
delivered. Of the SRS's 13 functional modules, 8 are done and 5 are partly done.

| Area | Status | Notes |
|---|---|---|
| Roadmap Phase 1: Foundation | ✅ | Everything listed for Phase 1 is delivered and tested |
| Roadmap Phase 2: Orders & design | ✅ | Order wizard, multiple garments, design details, measurement snapshots, garment status lifecycle, advance/part payments, receipts, job cards, reference files |
| Roadmap Phase 3: Production | ✅ | Configurable stages (optional Embroidery / external work and Trial), cutting/stitching/embroidery/alteration/finishing tasks, tailor assignment with history, workload, production board, tailor workspace, trials calendar, alterations, quality checks |
| Roadmap Phase 4: Finance | 🟡 | Order payment history and printable receipts for individual payments; estimates, invoices, tax, refunds, expenses and gateways are outstanding |
| Roadmap Phase 5: Operations | 🟡 | Inventory, suppliers, purchase receipts and in-app notifications; ready-made sales, external messaging, reports, full dashboard and settings are outstanding |
| Roadmap Phase 6: Hardening | 🟡 | Phases 1–3 are hardened (security, tests, English-only, responsive); release work is outstanding |

### What exists in the code

| Item | Count |
|---|---|
| REST endpoints | 105 operations under `/api/v1`, including 12 inventory and 3 notification operations (see [openapi.json](./openapi.json)) |
| Database tables | 36: the 15 Phase 1 tables (`roles`, `permissions`, `role_permissions`, `staff_users`, `audit_events`, `customers`, `customer_addresses`, `garment_types`, `measurement_templates`, `measurement_fields`, `measurement_profiles`, `measurement_versions`, `measurement_values`, 2 Spring Session tables), the 8 order tables (`order_number_counters`, `orders`, `order_items`, `order_item_measurement_snapshots`, `order_item_measurement_values`, `order_item_status_history`, `order_payments`, `order_attachments`), the 6 production tables (`production_stages`, `production_tasks`, `production_task_events`, `trial_appointments`, `alteration_records`, `quality_checks`) and the 5 inventory and notification tables (`suppliers`, `inventory_items`, `purchase_receipts`, `inventory_transactions`, `notification_reads`), and `customer_attachments` and `password_reset_tokens` |
| Flyway migrations | 5 (`V1__foundation.sql` English-only baseline, `V2__orders.sql`, `V3__production.sql`, `V4__inventory_notifications.sql`, `V5__phase1_gaps.sql`) |
| Frontend screens | 35 routes: login, forgot password, reset password, change password, dashboard, customers (list, new, detail), measurement profile, orders (list, new-order wizard, detail, garment detail, order receipt, payment receipt, job card), production (board, tasks, tailors, tailor workload, trials), my work (list, job), inventory (stock items, item detail, suppliers, purchases), notifications, garment templates (list, editor), production stages, staff, roles, audit log, my account |
| Code size | Backend 111 Java files / ~13,100 lines · frontend 88 files / ~14,400 lines · SQL ~1,060 lines (physical lines, including blanks) |
| Automated tests | 55 backend (unit + PostgreSQL integration), 14 Playwright end-to-end, plus the 39-check API smoke test and 73-check role matrix used when verifying Phase 2. Manual test cases are in [tester-guide.md](./tester-guide.md) |
| Builds | Backend `mvn test` clean with 0 compiler warnings; frontend typecheck, lint and production build clean |

### Phase 1 gap verification (1 January 2027)

- **Regression:** the 52 earlier backend tests and 13 earlier end-to-end tests pass (the file-type unit test moved
  with the shared upload code), alongside 3 new backend tests and 1 new end-to-end test. The existing tests were
  run before the change as a baseline.
- **Password reset:** checked in a browser against a local SMTP test server: email delivery, the link, sign-in with
  the new password and rejection of a reused link. Without SMTP settings the sign-in page behaves as before.
- **Upgrade:** a database at V4 was upgraded to V5. Existing row counts were unchanged; only the 2 new empty tables
  were added.

### Inventory and notifications verification (31 December 2026)

- **Regression:** all 50 earlier backend tests and all 12 earlier end-to-end tests pass, alongside 2 new backend
  tests and 1 new end-to-end test.
- **Upgrade:** a database at V3 with test data was upgraded to V4. Every existing business row was unchanged; only
  the 2 new permissions, 5 default grants and the 5 new empty tables were added.

### Phase 3 verification (23 December 2026)

- **Regression:** all 41 earlier backend tests and all 11 earlier end-to-end tests pass unchanged in behaviour,
  alongside 9 new backend tests and 1 new end-to-end test.
- **Upgrade:** a copy of the development database (at V2: 43 customers, 55 measurement versions, 1 order, 409 audit
  events) was upgraded to V3. Every business table was row-for-row identical afterwards; only the 3 new permissions
  and 8 default grants were added. A 27-check API smoke test then passed on the upgraded copy, including the
  pre-existing order moving through the new task flow and the old status endpoint.
- **Code review:** an independent review found three issues, all fixed and covered by tests: task instructions
  shorter than alteration instructions, open tasks and booked trials that could outlive a finished garment, and
  production screens not refreshing after an order was confirmed, cancelled or reopened.

## 2. SRS functional modules (SRS §2.1)

| ID | Module | Status | What exists / what's missing |
|---|---|---|---|
| FR-01 | Authentication | ✅ | Session login/logout, CSRF, lockout after failed attempts, forced password change, session revocation, self-service password reset by email. Session-based design (allowed by SRS §4.1), so there's no `/auth/refresh` |
| FR-02 | User management | ✅ | Staff create/edit/deactivate, password reset, role assignment, editable role permissions |
| FR-03 | Customer management | ✅ | CRUD, auto customer code, search, filters, multiple addresses, deactivate/reactivate, duplicate-mobile warning, notes, activity and order history, reference files |
| FR-04 | Measurement management | ✅ | Templates per garment, profiles, immutable versions, inches/cm, comparison, notes, reference images, copying into orders |
| FR-05 | Garment catalogue | 🟡 | Done: garment types and measurement templates. Missing: services and pricing |
| FR-06 | Order management | ✅ | Walk-in/online orders, multiple garments, individual due dates, discounts, priority, order- and garment-level status, cancel/reopen, printable receipt |
| FR-07 | Design management | ✅ | Per-garment design details and reference images/PDFs |
| FR-08 | Production management | ✅ | Configurable stages, separate cutting/stitching/embroidery/alteration/finishing tasks with start and completion times, trial feedback, alteration tasks, production history, tailor workloads, overdue highlighting, transitions validated by the server |
| FR-09 | Employee management | 🟡 | Tailor assignments, assignment history and workload done. Missing: attendance, piece-rate, skill tags |
| FR-10 | Billing and payments | 🟡 | Item pricing, discount, advance/part/final payments with derived balance and printable per-payment receipts. Missing: invoices, tax, refunds, gateways |
| FR-11 | Inventory | ✅ | Fabric and accessory stock with SKU, units, reorder levels, suppliers, purchase receipts, usage (optionally per garment), adjustments and movement history |
| FR-12 | Notifications | 🟡 | In-app alerts done. Email, WhatsApp and SMS are missing (they need a provider and consent rules) |
| FR-13 | Dashboard and reports | 🟡 | Dashboard shows customer, measurement, order and production KPIs (garments by stage, open/unassigned/overdue tasks, trials today and this week) and each tailor's own work, all permission-filtered. Revenue and payment KPIs and all reports are missing |

## 3. FRS functional requirements (Blueprint §5)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| FR-001 | Customer management | ✅ | Contact details, preferred contact channel, source, notes, marketing consent, deactivate |
| FR-002 | Customer 360 profile | 🟡 | Overview, Measurements, Orders, Design preferences, Payments, Attachments and Activity tabs. Missing: Communication (needs external messaging) |
| FR-003 | Measurement templates | ✅ | Label, type (length/number/choice/yes-no/text), unit, required, order, range, active; revisioned |
| FR-004 | Customer measurement profiles | ✅ | Several per customer, per garment type, with optional fit context |
| FR-005 | Measurement versioning | ✅ | Immutable versions (enforced by database triggers) with effective date, author, timestamp and notes |
| FR-006 | Measurement values | ✅ | Numeric, text, yes/no and choice values; unit plus normalized centimetres |
| FR-007 | Measurement reuse in orders | ✅ | Saved versions, order-only values, or record a new version from the wizard |
| FR-008 | Order garment snapshot | ✅ | Immutable after confirmation (database triggers) |
| FR-009 | Order management | ✅ | Source, promised date, priority, notes, discount, order status. Taxes come with billing |
| FR-010 | Garment-level tracking | ✅ | Garment code, design, snapshot, price, due date, assigned work, status lifecycle and history |
| FR-011 | Design management | ✅ | Style, fabric, colour, neckline, sleeve, lining, embellishment, instructions, reference files (fixed attributes, not yet configurable) |
| FR-012 | Job cards | ✅ | Printable per garment, without prices; shows assigned work and production history |
| FR-013 | Production stages | ✅ | Received, Cutting, Stitching, optional Embroidery / external work, Trial, Alteration, Quality check, Ready, Delivered. Embroidery and Trial can be switched on or off; stage names and order are fixed |
| FR-014 | Tailor assignment | ✅ | Assign and reassign with append-only history, workload per tailor, task due dates, order priority, task notes and instructions, hold with reason |
| FR-015 | Trial management | ✅ | Schedule, reschedule and cancel trials; garment-wise feedback, customer approval, alteration with optional tailor task, re-trial date. Trial photo attachments still missing (FR-028) |
| FR-016 | Alteration management | ✅ | Reason, instructions, tailor (via alteration task), due date, status, link to the originating trial or quality check |
| FR-017 | Quality control | ✅ | Checklist results, defects, rework decision (fail → alteration), reviewer and timestamp; every move to Ready from Quality check has a record |
| FR-018 | Billing (estimates, invoices, tax) | ❌ | |
| FR-019 | Payments ledger | 🟡 | Append-only advance, part and final payments, with order-level history, derived balances and printable receipts. Refunds and gateway integration are outstanding |
| FR-020 | Inventory | ✅ | Items, SKU, units, stock receipts, consumption, adjustments, reorder threshold and append-only movement history; stock can't go negative |
| FR-021 | Supplier / purchase | ✅ | Supplier details and purchase receipts (bill number, date, cost per unit) linked to the stock movements they create |
| FR-022 | Staff | 🟡 | Profile, role, active status and assignments done. Missing: skill tags, attendance, piece-rate |
| FR-023 | Notifications | 🟡 | In-app alerts for due and overdue garments, delayed tasks, today's and tomorrow's trials, ready garments, low stock, pending payments and tailors' own tasks, with per-user read state. External (opt-in) messaging is missing |
| FR-024 | Reports | ❌ | A live tailor workload screen exists (Phase 3); reports and exports come in Phase 5 |
| FR-025 | Language (English-only) | ✅ | See [english-only.md](./english-only.md) |
| FR-026 | Audit | ✅ | Customers, addresses, measurements, templates, orders, snapshots, garment status, payments, production tasks and assignments, trials, alterations, quality checks, production stages, stock items, suppliers, stock movements, staff, roles and sign-ins, with actor, timestamp and before/after snapshots |
| FR-027 | Search, filter, sort, pagination | ✅ | Server-side for customers, staff, audit log and stock items; movement history and purchases are paginated |
| FR-028 | Attachments | 🟡 | Order, garment and customer files (JPG/PNG/WebP/PDF) and measurement reference images (images only), content-checked, 10 MB, on server storage; tailors see their garment's order files through their own tasks only. Trial attachments still missing |
| FR-029 | Ready-made sales | ❌ | |
| FR-030 | Configuration | 🟡 | Garment types, templates and production stages done. Missing: payment methods, business settings |

### Measurement domain rules (Blueprint §6)

| Rule | Status | Notes |
|---|---|---|
| MR-01 Multiple profiles per customer | ✅ | |
| MR-02 Multiple immutable versions | ✅ | |
| MR-03 Complete value set per version | ✅ | Each version copies field labels, so history stays readable after template changes |
| MR-04 Dynamic fields from template | ✅ | |
| MR-05 Explicit units, deterministic conversion | ✅ | Typed unit kept; exact centimetres stored |
| MR-06 Snapshot per order garment | ✅ | Keeps source profile and version |
| MR-07 Order changes don't update the profile | ✅ | Order-only values stay with the order; saving to the profile is an explicit action |
| MR-08 Historical orders show their snapshot | ✅ | Newer profile versions are flagged, never applied automatically |
| MR-09 Role-restricted measurement access | ✅ | `MEASUREMENT_VIEW` / `MEASUREMENT_MANAGE` |
| MR-10 Who and when, plus comparison | ✅ | |

## 4. UX screens (Blueprint §7)

| ID | Screen | Status | Notes |
|---|---|---|---|
| UX-01 | Login | ✅ | Branding, validation, responsive layout, safe redirect, password-visibility toggle and "forgot password" by email (when SMTP is configured; otherwise a hint to ask the Owner) |
| UX-02 | Application shell | ✅ | Collapsible sidebar, mobile drawer, header, breadcrumbs, global customer search, notifications, user menu, permission-filtered navigation |
| UX-03 | Dashboard | 🟡 | Customer, measurement, order and production metrics (garments by stage, open, unassigned and overdue tasks, trials today and this week), a low-stock link, plus "My work" figures for tailors. Revenue is missing |
| UX-04 | Customer list | ✅ | Includes order count, last order and balance for users who may see orders |
| UX-05 | Customer profile | 🟡 | 7 of 8 tabs (Overview, Measurements, Orders, Design preferences, Payments, Attachments, Activity). Communication is missing |
| UX-06 | Measurement workspace | ✅ | Template-driven fields, units, fit context, date, notes, new version, history, compare, validation and reference images per profile |
| UX-07 | Order wizard | ✅ | Customer → Garments & design → Measurements → Schedule → Pricing & payment → Review; draft save |
| UX-08 | Order detail | ✅ | Summary, garments, payments, documents, history (including production events) |
| UX-09 | Garment detail / job card | ✅ | Production tasks with assignment and task history, trials, alterations and quality checks on the garment page; assigned work on the job card |
| UX-10 | Production board | ✅ | A column per enabled stage, filters by garment, priority, tailor, overdue and search, garment cards with due date, priority, overdue flag, tailors and next trial, and controlled status moves |
| UX-11 | Tailor workspace | ✅ | Mobile-first My work (open, today, overdue, completed) and job view: design, read-only measurement snapshot, instructions, reference photos, due date and start/hold/resume/finish. No customer names, prices or payments |
| UX-12 | Trial calendar | 🟡 | Agenda list by day for a week or month, with status filter; feedback, approval, alteration and re-trial are recorded from the garment page. Missing: month grid view |
| UX-13 | Inventory | ✅ | Item list with search and low-stock filter, item page with stock level and movement history, suppliers, purchase receipts, use and adjustment flows |
| UX-14 | Billing | ❌ | |
| UX-15 | Reports | ❌ | |
| UX-16 | Users & roles | ✅ | Staff list, role assignment, permission matrix, activation, audit trail |
| UX-17 | Settings | 🟡 | Garment templates and production stages. Missing: boutique profile and logo, invoice settings, notification preferences, backup settings |

Design system: reusable buttons, fields, dialogs, cards, tables, badges, tabs, toasts, empty, error and loading
states. The look follows the boutique website: pink `#FF017E` pill buttons, blush `#FFF8F4` background and a deep rose
`#9D174D` sidebar.

## 5. Key workflows (Blueprint §10)

| Workflow | Status | Notes |
|---|---|---|
| WF-01 Customer to order | ✅ | Covered by the order end-to-end test |
| WF-02 Production | ✅ | Confirmed order → received → cutting → stitching → optional embroidery / external work → trial → alteration loop → quality check → ready → final payment → delivery. Covered by integration tests and the production e2e test |
| WF-03 Measurement maintenance | ✅ | Verified end to end, including reuse of a version via comparison (reuse *in orders* is WF-01) |
| WF-04 Ready-made sale | ❌ | |
| WF-05 Alteration | ✅ | Trial feedback → alteration with tailor task → tailor updates the garment → re-trial or quality check → customer approval. Covered by integration tests |

## 6. Acceptance criteria

**FRS (Blueprint §13)**

| ID | Status | Notes |
|---|---|---|
| AC-01 Open a customer, create a measurement profile | ✅ | Covered by e2e |
| AC-02 Only template fields shown; required values and units validated | ✅ | Covered by e2e and unit tests |
| AC-03 Edit creates a new version; old one unchanged | ✅ | Covered by e2e and database trigger test |
| AC-04 Order with multiple garments | ✅ | Integration and e2e tests |
| AC-05 Reuse creates a snapshot | ✅ | Integration and e2e tests |
| AC-06 Later edits don't alter snapshots | ✅ | Integration test (including database triggers) and e2e test |
| AC-07 Tailor sees only assigned work | ✅ | Tailors see only their own tasks with the garment snapshot, design and files needed for the work; other tasks return 404, orders, customers and the board stay blocked, and customer names and prices are hidden. Integration and e2e tests |
| AC-08 Production events recorded | ✅ | Stage changes (status history), task creation, assignment and status changes (append-only task history), trials, alterations, quality checks, ready and delivery are recorded with actor and timestamp, and appear on the order timeline and audit log. Integration and e2e tests |
| AC-09 Balances from transactions | 🟡 | Order balances are always derived from the append-only payment ledger; invoices and refunds come with Phase 4 |
| AC-10 English-only UI | ✅ | Covered by e2e and API test |
| AC-11 Unauthorized API requests rejected | ✅ | 73-check role matrix and integration tests, including the production permissions |
| AC-12 Existing features keep working | ✅ | Full regression suite: all 41 earlier backend tests and all 11 earlier e2e tests still pass alongside the new ones |

**SRS (§10)**: AC-01 to AC-09 ✅ (AC-07 *tailors view and update their assigned tasks*, AC-08 *manager tracks the
complete production lifecycle* and AC-09 *trial and alteration history is maintained* are delivered by Phase 3),
AC-11 (same workflow for walk-in and online orders) ✅, AC-12 (English-only) ✅, AC-13 (desktop, tablet and mobile)
✅ for desktop and mobile (tablet layouts not separately tested), AC-14 (unauthorized users blocked) ✅.
AC-10 (payments and balances) 🟡: advance, part and final payments with server-derived balances work; invoices, tax
and refunds come with Phase 4.

## 7. Non-functional requirements

| ID | Status | Notes |
|---|---|---|
| NFR-01 Security | 🟡 | Done: server-side RBAC (including per-tailor task scoping), CSRF, BCrypt, login lockout, session revocation, security headers/CSP, open-redirect protection, input validation, content-checked uploads, SQL via JPA/parameters. Missing: dependency vulnerability scanning in CI, formal security test (OWASP ZAP) |
| NFR-02 Performance | 🟡 | Paginated APIs and indexed search (including trigram name search); production tables are indexed by garment, assignee/status, status/due date and trial time, and the board is capped at 500 cards. No load testing against the 500 ms target |
| NFR-03 Reliability | 🟡 | Transactions, optimistic locking (`rowVersion`), order row locks for production changes, partial unique indexes against duplicate open tasks/trials/alterations, immutable history. Backups and restore are documented but not automated |
| NFR-04 Auditability | ✅ | Append-only audit log with before/after values |
| NFR-05 Maintainability | ✅ | Modular packages, typed DTOs, OpenAPI spec ([openapi.json](./openapi.json)), reusable components, docs |
| NFR-06 Compatibility | 🟡 | Responsive desktop and mobile verified; tablet not separately tested |
| NFR-07 Language | ✅ | English-only; `Accept-Language` ignored |
| NFR-08 Testability | 🟡 | Unit, integration and e2e in place, plus a manual [tester guide](./tester-guide.md). Missing: frontend component tests (Jest / React Testing Library), automated accessibility tests, API contract tests against the OpenAPI spec |

## 8. Database (SRS §3 / Blueprint §11)

**Built:** users and security (`staff_users` with one role each, `roles`, `permissions`, `role_permissions`,
`password_reset_tokens`), customers (`customers`, `customer_addresses`, `customer_attachments`), measurements (`garment_types` plus templates, fields, profiles, versions, values),
orders (orders, order items with design columns, measurement snapshots and values, status history, payments,
attachments), production (`production_stages`, `production_tasks`, `production_task_events`, `trial_appointments`,
`alteration_records`, `quality_checks`), inventory (`suppliers`, `inventory_items`, `inventory_transactions`,
`purchase_receipts`), notification read state (`notification_reads`) and governance (`audit_events`, sessions). See
[database.md](./database.md).

**Not built yet:** finance (invoices, invoice items, gateway transactions, refunds, expenses), notification templates
(needed for external messaging), application settings, staff profiles and attendance.

Deliberate differences from the SRS's suggested design (documented, can be revisited):

| SRS suggestion | Implemented | Reason |
|---|---|---|
| UUID primary keys | `bigint` identity keys | Simpler and faster; public identifiers are separate codes |
| Customer ID `TNC-CUST-00001` | `TNK-C000001` | Format can be changed in one place (database default) |
| Measurement values `NUMERIC(10,3)` | `NUMERIC(10,2)` entered, `NUMERIC(12,4)` normalized cm | 2 decimals for entry; extra precision for conversion |
| Soft delete via `deleted_at` | `active` flags and deactivation | Matches the "deactivate" requirements |
| `user_roles` (many roles per user) | One role per staff member | Matches the four-role model |
| Token auth with refresh rotation | Server-side sessions in PostgreSQL | Allowed by SRS §4.1; no tokens in browser storage |
| Endpoints `/customers/{id}/measurements`, `/measurements/{id}/new-version` | `/customers/{id}/measurement-profiles`, `/measurement-profiles/{id}/versions` | Clearer resource naming; see [openapi.json](./openapi.json) |
| `production_history` (task status changes only) | `production_task_events` (creation, assignment and status changes) plus the existing garment `order_item_status_history` | Keeps assignment history (FR-014) and garment stage history separately |
| `trial_sessions`, `alterations` | `trial_appointments`, `alteration_records` | Blueprint §11 names; trials and alterations also link to each other and to quality checks |
| Fixed stage list | Fixed lifecycle codes with optional stages switched on or off in `production_stages` | Keeps the server's transition matrix and reports reliable while allowing optional stages |
| `notifications` table | Alerts computed from live data; only read state stored in `notification_reads` | Alerts clear themselves once resolved and no background job is needed. A stored table will be needed for external messages |
| Purchase orders (Blueprint §11) | Purchase receipts of goods received | FR-020/021 ask for receipts and purchase records; ordering ahead isn't specified yet |

## 9. API coverage (SRS §4)

| SRS group | Status | Notes |
|---|---|---|
| 4.1 Authentication | ✅ | login, logout, me, password change, password reset by email, CSRF (role assignment is via `PUT /staff/{id}`) |
| 4.2 Customers | ✅ | Including `GET /customers/{id}/orders`, `/payments`, `/design-preferences` and customer attachments |
| 4.3 Measurements | ✅ | Including `POST /orders/{id}/items/{itemId}/measurements/snapshot` and profile reference images |
| 4.4 Orders | ✅ | All 10 specified endpoints, plus garment cancel, status, attachments and reopen |
| 4.5 Production | ✅ | All 9 specified endpoints (`GET /production/board`, `GET/POST /production/tasks`, `PUT /production/tasks/{id}/assign`, `PATCH /production/tasks/{id}/status`, `GET /production/tailors/{id}/workload`, `POST /orders/{id}/items/{itemId}/trials`, `…/alterations`, `…/quality-checks`), plus task edit, workload list, trial calendar, trial reschedule/cancel/result, tailor workspace (`/production/my-work`), garment production view and stage settings |
| 4.6 Payments and invoices | 🟡 | `POST /orders/{id}/payments`; payment history and printable payment receipts use the existing order detail response. Invoices, refunds and gateways missing |
| 4.7 Reports and dashboard | 🟡 | `GET /dashboard/summary` (now with production and "my work" KPIs). `/reports/*` (including tailor performance) missing |
| 4.8 Standard response format | ✅ | RFC 7807 problem responses with stable error codes |

## 10. SRS sprint plan (§6)

| Sprint | Status | Notes |
|---|---|---|
| 1 Foundation | ✅ | Project setup, Spring Boot, PostgreSQL and Flyway, auth and RBAC, English-only UI |
| 2 Customers and measurements | ✅ | Including measurement snapshots |
| 3 Order management | ✅ | Booking, design attachments, walk-in and online channels, order timeline, pending orders |
| 4 Production management | ✅ | Production board, cutting/stitching (and embroidery, alteration, finishing) tasks, tailor assignments and workload, trial management, alterations and quality checks. Release 1 scope is complete |
| 5 Billing and payments | 🟡 | Payment history and printable per-payment receipts available; estimates, invoices, tax, refunds, expenses and gateways pending |
| 6 Inventory and notifications | 🟡 | Fabric and accessory stock, stock transactions, suppliers, purchases and in-app notifications done. Email and the WhatsApp/SMS integration foundation are missing |
| 7 Dashboard and reports | 🟡 | Dashboard has order and production KPIs, a low-stock link and a live tailor workload screen; reports not started |
| 8 Hardening and deployment | 🟡 | Testing, security review and responsive checks done for Phases 1–3; deployment and backup validation outstanding |

## 11. What needs to be implemented

In the order the roadmap and dependencies require:

1. ✅ **Phase 2 – Orders and design** (SRS Sprint 3) is complete. Remaining order-related items: configurable design
   attributes, and estimates/quotations (planned for billing).
2. ✅ **Phase 3 – Production** (Sprint 4) is complete, which completes Release 1. Remaining production-related
   items: a month-grid view for the trial calendar, trial photo attachments, renaming or adding custom production
   stages (stage codes are fixed; optional ones can be switched on or off) and staff skill tags to guide assignment.
3. **Phase 4 – Finance** (Sprint 5): the existing advance/part/final ledger now has a printable receipt for each
   recorded payment. Remaining work: estimates, numbered tax/GST invoices with PDF export, refunds that feed the
   server-calculated balances (AC-09), expenses, and Razorpay/Stripe with signature and webhook verification and idempotency.
4. **Phase 5 – Operations** (Sprints 6–7): inventory, suppliers, purchase receipts and in-app notifications are done.
   Remaining: ready-made sales (FR-029, WF-04), opt-in email/WhatsApp/SMS (needs a provider and consent rules),
   reports (UX-15, including inventory, production backlog and tailor performance), the full dashboard (UX-03) and
   settings (UX-17). Tailor attendance and piece-rate (FR-022) depend on the tailor payment decision below.
5. **Phase 6 – Hardening** (Sprint 8): CI pipeline with dependency scanning, frontend component and accessibility tests,
   load testing, a verified Docker deployment with HTTPS, automated backups with a tested restore, and tablet testing.

**Smaller gaps in what's already built:**
- Customer 360 Communication tab (needs external messaging).
- Staff skill tags.
- Trial calendar month grid and trial attachments.
- The Blueprint's visual-direction paragraph still describes burgundy and ivory.

## 12. Decisions still needed from the business (Blueprint §16)

| Decision | Status |
|---|---|
| Final garment catalogue and subtypes | Defaults seeded (8 types); confirm with the boutique |
| Measurement dictionary per garment | Defaults seeded (37 fields); the Owner can edit them in the app |
| GST and invoice rules | Open; needed for Phase 4 |
| Retail, fabric and stitching billing model | Open; needed for Phases 4–5 |
| Tailor payment model (salary, piece-rate, per stage) | Open; needed for piece-rate and attendance (Phase 5). Task start and completion times are already recorded, so piece-rate can be calculated from history |
| Optional production stages | Embroidery / external work is off and Trial is on by default; the Owner can change both under **Production stages**. Confirm with the boutique |
| Customer messaging channels and consent | Open. Consent flag and preferred channel are already captured per customer |
| Single branch, offline operation | Built for a single branch, online only |
| Data retention, export and deletion policy | Open |

## 13. Known risks and notes

- **Not yet production-ready as a full product:** orders, garment tracking, production, payments, inventory and
  in-app notifications work. Invoices with tax, ready-made sales, external messaging and reports don't exist yet.
- **Upgrading an existing database** applies any pending migrations (up to `V5__phase1_gaps.sql`) on the
  next backend start. Roles whose permissions were customised keep their customisation; the Owner should check the
  new production and inventory permissions in **Roles & permissions**. Garments already in production have no tasks
  until someone adds them.
- **Stock starts empty.** Enter opening quantities with **Adjust** on each item.
- **Notifications refresh when a user moves between pages**, not on a timer, so an idle tab doesn't keep the session
  alive. Each alert type shows at most 50 entries.
- **Tailors see customer codes, not names**, unless their role is given `CUSTOMER_VIEW`. Confirm this suits trials
  handled by tailors.
- **Password reset emails are off** until `TNK_SMTP_HOST`, `TNK_MAIL_FROM` and `TNK_APP_URL` are set. Delivery was
  tested with a local SMTP test server only, not with a real mail provider.
- **Attachment files live on the server's disk** (`TNK_ATTACHMENTS_DIR`), including customer files and measurement
  images; include that folder in backups.
- **Docker files exist but haven't been verified** (Docker isn't installed on the development machine), and there's no
  CI pipeline.
- **Development credentials** (`Boutique-Start-2025`) are in use; change them before any real use.
- **Primary-button contrast** (white on `#FF017E`, about 3.8:1) matches the website but is below the 4.5:1 guideline.
- **Older databases** built before the English-only baseline need the one-time realignment in [database.md](./database.md).
- **Not integrated with the existing e-commerce project:** this is a standalone repository on newer versions
  (Next.js 16.5.3, Spring Boot 3.5.16). SRS §9 recommends integrating the two projects; decide whether to merge.
