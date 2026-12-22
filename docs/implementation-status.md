# Implementation status

Status as of **22 December 2026**, compared against the
[FRS & UX Blueprint v1.1](../Threads_and_Knots_BMS_FRS_UX_Blueprint_v1.0.docx) (requirement IDs `FR-0xx`, `UX-xx`,
`NFR-xx`, `AC-xx`, `MR-xx`, `WF-xx`) and the [SRS v1.1](../requirements.docx) (modules, tables, APIs, sprints).

Legend: ✅ done · 🟡 partly done · ❌ not started · ➖ not applicable yet

## 1. Summary

**Phases 1 (Foundation) and 2 (Orders & design) of the 6-phase roadmap are complete and verified.** It covers the design system and app
shell, sign-in and role-based access, staff and role administration, customer management, configurable garment
measurement templates, measurement profiles with immutable versions and comparison, a dashboard, and an audit log.
The app is English-only.

**Phases 3–6 have not started.** Those are production and tailoring (assignments, tasks, production board), billing
(invoices, tax, refunds, gateways), inventory and suppliers, notifications and reports, and production hardening.
Orders can now be booked, tracked garment by garment through to delivery, and paid for. Of the SRS's 13 functional
modules, 6 are done, 4 are partly done and 3 haven't started.

| Area | Status | Notes |
|---|---|---|
| Roadmap Phase 1: Foundation | ✅ | Everything listed for Phase 1 is delivered and tested |
| Roadmap Phase 2: Orders & design | ✅ | Order wizard, multiple garments, design details, measurement snapshots, garment status lifecycle, advance/part payments, receipts, job cards, reference files |
| Roadmap Phase 3: Production | ❌ | |
| Roadmap Phase 4: Finance | ❌ | |
| Roadmap Phase 5: Operations | ❌ | |
| Roadmap Phase 6: Hardening | 🟡 | Phase 1 scope is hardened (security, tests, English-only, responsive); release work is outstanding |

### What exists in the code

| Item | Count |
|---|---|
| REST endpoints | 55 operations under `/api/v1`: the 37 Phase 1 endpoints plus 18 order endpoints (orders, garments, snapshots, status, payments, attachments, timeline, customer orders) |
| Database tables | 23: the 15 Phase 1 tables (`roles`, `permissions`, `role_permissions`, `staff_users`, `audit_events`, `customers`, `customer_addresses`, `garment_types`, `measurement_templates`, `measurement_fields`, `measurement_profiles`, `measurement_versions`, `measurement_values`, 2 Spring Session tables) plus `order_number_counters`, `orders`, `order_items`, `order_item_measurement_snapshots`, `order_item_measurement_values`, `order_item_status_history`, `order_payments`, `order_attachments` |
| Flyway migrations | 2 (`V1__foundation.sql` English-only baseline, `V2__orders.sql`) |
| Frontend screens | 19 routes: login, change password, dashboard, customers (list, new, detail), measurement profile, orders (list, new-order wizard, detail, garment detail, receipt, job card), garment templates (list, editor), staff, roles, audit log, my account |
| Code size | Backend 55 Java files / ~3,900 lines · frontend 43 files / ~5,200 lines · SQL ~375 lines |
| Automated tests | 41 backend (unit + PostgreSQL integration), 11 Playwright end-to-end, plus a 39-check API smoke test and a 73-check role matrix used during verification |
| Builds | Backend `mvn package` clean with 0 warnings; frontend typecheck, lint and production build clean |

## 2. SRS functional modules (SRS §2.1)

| ID | Module | Status | What exists / what's missing |
|---|---|---|---|
| FR-01 | Authentication | ✅ | Session login/logout, CSRF, lockout after failed attempts, forced password change, session revocation. Session-based design (allowed by SRS §4.1), so there's no `/auth/refresh` |
| FR-02 | User management | ✅ | Staff create/edit/deactivate, password reset, role assignment, editable role permissions |
| FR-03 | Customer management | 🟡 | Done: CRUD, auto customer code, search, filters, multiple addresses, deactivate/reactivate, duplicate-mobile warning, notes, activity history. Missing: order history (needs orders), reference images |
| FR-04 | Measurement management | 🟡 | Done: templates per garment, profiles, immutable versions, inches/cm, comparison, notes. Missing: measurement images; copying into orders (needs orders) |
| FR-05 | Garment catalogue | 🟡 | Done: garment types and measurement templates. Missing: services and pricing |
| FR-06 | Order management | ✅ | Walk-in/online orders, multiple garments, individual due dates, discounts, priority, order- and garment-level status, cancel/reopen, printable receipt |
| FR-07 | Design management | ✅ | Per-garment design details and reference images/PDFs |
| FR-08 | Production management | ❌ | |
| FR-09 | Employee management | ❌ | Staff accounts exist; tailor assignments and workload don't |
| FR-10 | Billing and payments | 🟡 | Item pricing, discount, advance/part/final payments with derived balance. Missing: invoices, tax, refunds, gateways |
| FR-11 | Inventory | ❌ | |
| FR-12 | Notifications | ❌ | |
| FR-13 | Dashboard and reports | 🟡 | Dashboard shows customer and measurement KPIs and recent activity (permission-filtered). Revenue, order, production and payment KPIs and all reports are missing |

## 3. FRS functional requirements (Blueprint §5)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| FR-001 | Customer management | ✅ | Contact details, preferred contact channel, source, notes, marketing consent, deactivate |
| FR-002 | Customer 360 profile | 🟡 | Overview, Measurements and Activity tabs. Missing: Orders, Design Preferences, Payments, Communication, Attachments |
| FR-003 | Measurement templates | ✅ | Label, type (length/number/choice/yes-no/text), unit, required, order, range, active; revisioned |
| FR-004 | Customer measurement profiles | ✅ | Several per customer, per garment type, with optional fit context |
| FR-005 | Measurement versioning | ✅ | Immutable versions (enforced by database triggers) with effective date, author, timestamp and notes |
| FR-006 | Measurement values | ✅ | Numeric, text, yes/no and choice values; unit plus normalized centimetres |
| FR-007 | Measurement reuse in orders | ✅ | Saved versions, order-only values, or record a new version from the wizard |
| FR-008 | Order garment snapshot | ✅ | Immutable after confirmation (database triggers) |
| FR-009 | Order management | ✅ | Source, promised date, priority, notes, discount, order status. Taxes come with billing |
| FR-010 | Garment-level tracking | ✅ | Garment code, design, snapshot, price, due date, status lifecycle and history. Assignment comes in Phase 3 |
| FR-011 | Design management | ✅ | Style, fabric, colour, neckline, sleeve, lining, embellishment, instructions, reference files (fixed attributes, not yet configurable) |
| FR-012 | Job cards | ✅ | Printable per garment, without prices |
| FR-013 | Production stages | ❌ | |
| FR-014 | Tailor assignment | ❌ | |
| FR-015 | Trial management | ❌ | |
| FR-016 | Alteration management | ❌ | |
| FR-017 | Quality control | ❌ | |
| FR-018 | Billing (estimates, invoices, tax) | ❌ | |
| FR-019 | Payments ledger | ❌ | |
| FR-020 | Inventory | ❌ | |
| FR-021 | Supplier / purchase | ❌ | |
| FR-022 | Staff | 🟡 | Profile, role and active status done. Missing: skill tags, assignments, attendance, piece-rate |
| FR-023 | Notifications | ❌ | |
| FR-024 | Reports | ❌ | |
| FR-025 | Language (English-only) | ✅ | See [english-only.md](./english-only.md) |
| FR-026 | Audit | 🟡 | Done for everything that exists (customers, addresses, measurements, templates, staff, roles, sign-ins), with before/after snapshots. Orders, payments and production will need it when built |
| FR-027 | Search, filter, sort, pagination | ✅ | Server-side for customers, staff and audit log |
| FR-028 | Attachments | 🟡 | Order and garment files (JPG/PNG/WebP/PDF, content-checked, 10 MB) on server storage. Customer and trial attachments still missing |
| FR-029 | Ready-made sales | ❌ | |
| FR-030 | Configuration | 🟡 | Garment types and templates done. Missing: production stages, payment methods, business settings |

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
| UX-01 | Login | 🟡 | Branding, validation, responsive layout, safe redirect. Missing: password-visibility toggle; "forgot password" is a hint to ask the Owner, with no self-service reset |
| UX-02 | Application shell | 🟡 | Collapsible sidebar, mobile drawer, header, breadcrumbs, global customer search, user menu, permission-filtered navigation. Missing: notifications |
| UX-03 | Dashboard | 🟡 | Customer, measurement and order metrics (open, due in 7 days, overdue, balance to collect, ready garments, recent orders). Revenue, trials and stock are missing |
| UX-04 | Customer list | ✅ | Includes order count, last order and balance for users who may see orders |
| UX-05 | Customer profile | 🟡 | 4 of 8 tabs (Overview, Measurements, Orders, Activity) |
| UX-06 | Measurement workspace | 🟡 | Template-driven fields, units, fit context, date, notes, new version, history, compare, validation. Missing: image references |
| UX-07 | Order wizard | ✅ | Customer → Garments & design → Measurements → Schedule → Pricing & payment → Review; draft save |
| UX-08 | Order detail | ✅ | Summary, garments, payments, documents, history |
| UX-09 | Garment detail / job card | ✅ | Tailor assignment comes in Phase 3 |
| UX-10 | Production board | ❌ | |
| UX-11 | Tailor workspace | ❌ | The Tailor role currently sees only the dashboard |
| UX-12 | Trial calendar | ❌ | |
| UX-13 | Inventory | ❌ | |
| UX-14 | Billing | ❌ | |
| UX-15 | Reports | ❌ | |
| UX-16 | Users & roles | ✅ | Staff list, role assignment, permission matrix, activation, audit trail |
| UX-17 | Settings | 🟡 | Garment templates only. Missing: boutique profile and logo, invoice settings, production stages, notification preferences, backup settings |

Design system: reusable buttons, fields, dialogs, cards, tables, badges, tabs, toasts, empty, error and loading
states. The look follows the boutique website: pink `#FF017E` pill buttons, blush `#FFF8F4` background and a deep rose
`#9D174D` sidebar.

## 5. Key workflows (Blueprint §10)

| Workflow | Status | Notes |
|---|---|---|
| WF-01 Customer to order | ✅ | Covered by the order end-to-end test |
| WF-02 Production | ❌ | |
| WF-03 Measurement maintenance | ✅ | Verified end to end, including reuse of a version via comparison (reuse *in orders* is WF-01) |
| WF-04 Ready-made sale | ❌ | |
| WF-05 Alteration | ❌ | |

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
| AC-07 Tailor sees only assigned work | ❌ | No assignments yet (the Tailor is correctly blocked from customer data) |
| AC-08 Production events recorded | ❌ | |
| AC-09 Balances from transactions | ❌ | |
| AC-10 English-only UI | ✅ | Covered by e2e and API test |
| AC-11 Unauthorized API requests rejected | ✅ | 73-check role matrix and integration tests |
| AC-12 Existing features keep working | ✅ | Full regression suite |

**SRS (§10)**: AC-01 to AC-04 ✅, AC-12 (English-only) ✅, AC-13 (desktop, tablet and mobile) ✅ for desktop and mobile
(tablet layouts not separately tested), AC-14 (unauthorized users blocked) ✅. AC-05 to AC-11 ❌, because they need
orders, production and payments.

## 7. Non-functional requirements

| ID | Status | Notes |
|---|---|---|
| NFR-01 Security | 🟡 | Done: server-side RBAC, CSRF, BCrypt, login lockout, session revocation, security headers/CSP, open-redirect protection, input validation, SQL via JPA/parameters. Missing: dependency vulnerability scanning in CI, secure file handling (no uploads yet), formal security test (OWASP ZAP) |
| NFR-02 Performance | 🟡 | Paginated APIs and indexed search (including trigram name search). No load testing against the 500 ms target |
| NFR-03 Reliability | 🟡 | Transactions, optimistic locking (`rowVersion`), row locks for races, immutable history. Backups and restore are documented but not automated |
| NFR-04 Auditability | ✅ | Append-only audit log with before/after values |
| NFR-05 Maintainability | ✅ | Modular packages, typed DTOs, OpenAPI spec ([openapi.json](./openapi.json)), reusable components, docs |
| NFR-06 Compatibility | 🟡 | Responsive desktop and mobile verified; tablet not separately tested |
| NFR-07 Language | ✅ | English-only; `Accept-Language` ignored |
| NFR-08 Testability | 🟡 | Unit, integration and e2e in place. Missing: frontend component tests (Jest / React Testing Library), automated accessibility tests, API contract tests against the OpenAPI spec |

## 8. Database (SRS §3 / Blueprint §11)

**Built:** users and security (`staff_users` with one role each, `roles`, `permissions`, `role_permissions`), customers
(`customers`, `customer_addresses`), measurements (`garment_types` plus templates, fields, profiles, versions, values)
and governance (`audit_events`, sessions).

**Not built yet:** the order tables (orders, order items, order measurements/snapshots, designs, attachments),
production (tasks, history, trials, alterations, quality checks), finance (invoices, invoice items, payments, payment
transactions, refunds, expenses), inventory (items, transactions, suppliers, purchase orders), notifications and
templates, application settings, staff profiles and attendance.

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

## 9. API coverage (SRS §4)

| SRS group | Status | Notes |
|---|---|---|
| 4.1 Authentication | ✅ | login, logout, me, password change, CSRF (role assignment is via `PUT /staff/{id}`) |
| 4.2 Customers | ✅ | Including `GET /customers/{id}/orders` |
| 4.3 Measurements | ✅ | Including `POST /orders/{id}/items/{itemId}/measurements/snapshot` |
| 4.4 Orders | ✅ | All 10 specified endpoints, plus garment cancel, status, attachments and reopen |
| 4.5 Production | ❌ | 9 endpoints specified |
| 4.6 Payments and invoices | 🟡 | `POST /orders/{id}/payments` (payment history is in the order). Invoices, refunds and gateways missing |
| 4.7 Reports and dashboard | 🟡 | `GET /dashboard/summary` only |
| 4.8 Standard response format | ✅ | RFC 7807 problem responses with stable error codes |

## 10. SRS sprint plan (§6)

| Sprint | Status | Notes |
|---|---|---|
| 1 Foundation | ✅ | Project setup, Spring Boot, PostgreSQL and Flyway, auth and RBAC, English-only UI |
| 2 Customers and measurements | ✅ | Including measurement snapshots |
| 3 Order management | ✅ | Booking, design attachments, walk-in and online channels, order timeline, pending orders |
| 4 Production management | ❌ | First release is planned after this sprint |
| 5 Billing and payments | ❌ | |
| 6 Inventory and notifications | ❌ | |
| 7 Dashboard and reports | ❌ | |
| 8 Hardening and deployment | 🟡 | Testing, security review and responsive checks done for Phase 1; deployment and backup validation outstanding |

## 11. What needs to be implemented

In the order the roadmap and dependencies require:

1. ✅ **Phase 2 – Orders and design** (SRS Sprint 3) is complete. Remaining order-related items: configurable design
   attributes, and estimates/quotations (planned for billing).
2. **Phase 3 – Production** (Sprint 4): configurable production stages, separate cutting and stitching tasks, tailor
   assignment and workload, production board (UX-10), tailor workspace (UX-11, AC-07), trials calendar (UX-12) and QC
   records. The garment status lifecycle and history already exist. This completes Release 1.
3. **Phase 4 – Finance** (Sprint 5): estimates and invoices with tax/GST rules, numbering, a payment ledger (advance,
   partial, final, refund) with server-calculated balances (AC-09), receipts and PDF invoices, expenses, then
   Razorpay/Stripe with signature and webhook verification and idempotency.
4. **Phase 5 – Operations** (Sprints 6–7): inventory and suppliers with stock movements and purchase receipts,
   ready-made sales (FR-029, WF-04), notifications (in-app first, then opt-in email/WhatsApp/SMS), reports (UX-15),
   the full dashboard (UX-03) and settings (UX-17).
5. **Phase 6 – Hardening** (Sprint 8): CI pipeline with dependency scanning, frontend component and accessibility tests,
   load testing, a verified Docker deployment with HTTPS, automated backups with a tested restore, and tablet testing.

**Smaller gaps in what's already built:**
- Password-visibility toggle on sign-in.
- Self-service "forgot password" (needs email).
- Image references on customers and measurements (needs attachments).
- Staff skill tags.
- The Blueprint's visual-direction paragraph still describes burgundy and ivory.

## 12. Decisions still needed from the business (Blueprint §16)

| Decision | Status |
|---|---|
| Final garment catalogue and subtypes | Defaults seeded (8 types); confirm with the boutique |
| Measurement dictionary per garment | Defaults seeded (37 fields); the Owner can edit them in the app |
| GST and invoice rules | Open; needed for Phase 4 |
| Retail, fabric and stitching billing model | Open; needed for Phases 4–5 |
| Tailor payment model (salary, piece-rate, per stage) | Open; needed for Phases 3–5 |
| Customer messaging channels and consent | Open. Consent flag and preferred channel are already captured per customer |
| Single branch, offline operation | Built for a single branch, online only |
| Data retention, export and deletion policy | Open |

## 13. Known risks and notes

- **Not yet production-ready as a full product:** Phases 1–2 exist, so orders, garment tracking and payments work.
  Tailor assignment, invoices with tax, and inventory don't exist yet.
- **Attachment files live on the server's disk** (`TNK_ATTACHMENTS_DIR`); include that folder in backups.
- **Docker files exist but haven't been verified** (Docker isn't installed on the development machine), and there's no
  CI pipeline.
- **Development credentials** (`Boutique-Start-2025`) are in use; change them before any real use.
- **Primary-button contrast** (white on `#FF017E`, about 3.8:1) matches the website but is below the 4.5:1 guideline.
- **Older databases** built before the English-only baseline need the one-time realignment in [database.md](./database.md).
- **Not integrated with the existing e-commerce project:** this is a standalone repository on newer versions
  (Next.js 16.5.3, Spring Boot 3.5.16). SRS §9 recommends integrating the two projects; decide whether to merge.
