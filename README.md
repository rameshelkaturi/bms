# Threads & Knots Boutique Management System

A private, English-language back-office for the Threads & Knots boutique, built from the
[FRS & UX Blueprint](./Threads_and_Knots_BMS_FRS_UX_Blueprint_v1.0.docx) and the
[Software Requirements Specification](./requirements.docx). Both are version 1.1, updated for the English-only decision.

This repository delivers **Phase 1 – Foundation**, **Phase 2 – Orders & design** and **Phase 3 – Production**:
- the design system and app shell;
- staff sign-in with role-based access control;
- customer management and versioned measurements;
- orders with multiple garments, design details, immutable measurement snapshots, garment status tracking,
  advance and part payments, and design reference files;
- production management: configurable stages, cutting/stitching/embroidery/alteration tasks with tailor assignment
  and workload, a production board, a tailor workspace, trials, alterations and quality checks.

Phase 4 has started with printable receipts for individual payments, and Phase 5 with inventory and in-app
notifications. Invoices, refunds, ready-made sales and reports remain on the [roadmap](#roadmap).

| Layer | Technology |
|---|---|
| Backend | Java 21, Spring Boot 3.5, Spring Security (session + CSRF), Spring Data JPA, Flyway |
| Database | PostgreSQL 16+ |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Redux Toolkit Query |
| Tests | JUnit 5 + MockMvc against PostgreSQL, Playwright end-to-end |

## Phase 1 features

- **Sign-in and sessions**: server-side sessions stored in PostgreSQL, CSRF protection, login lockout after
  repeated failures, forced password change for new or reset accounts, and immediate revocation when a staff
  member's role, status or password changes. Passwords can be shown while typing, and "forgot password" emails a
  single-use reset link when SMTP is configured.
- **Customer 360**: Overview, Measurements, Orders, Design preferences, Payments, Attachments and Activity tabs.
  Customer files and measurement reference images are stored like order files.
- **Roles and permissions**: Owner, Manager, Designer and Tailor roles with twenty permissions. The Owner can tune
  non-owner roles; owner-only permissions can't be delegated.
- **Staff administration**: create, edit and deactivate staff, and reset passwords. The last active Owner is protected.
- **Customers**: register, search (name, mobile, email, code), filter and sort; multiple addresses;
  duplicate-mobile warning; deactivate/reactivate with reason; and an activity timeline.
- **Garment templates**: owner-configurable garment types and measurement templates.
  Field types are LENGTH, NUMBER, CHOICE, BOOLEAN and TEXT, with ranges and required flags. Templates are revisioned.
- **Measurements**: profiles per customer and garment, and **immutable** versions (stored canonically in cm, entered
  in inches or cm). New versions are prefilled from the latest one, protected by optimistic concurrency, and can be
  compared side by side with deltas.
- **Dashboard**: customer and measurement KPIs and recent activity.
- **Audit log**: every important change is recorded with before/after snapshots.
- **Experience**: responsive layout and keyboard and screen-reader friendly components. The interface is
  English-only; a customer's preferred communication language (English or Telugu) is still recorded on their profile.

## Phase 2 features (orders and design)

- **Order wizard**: Customer → Garments & design → Measurements → Schedule → Pricing & payment → Review. Orders can
  be saved as drafts and confirmed later. Walk-in and online orders follow the same workflow.
- **Order numbers**: `TN-<year>-00001` per year; each garment gets its own code (`TN-2026-00001-01`).
- **Garments**: several per order, each with its own quantity, price, due date, design details (style, fabric,
  colour, neckline, sleeve, lining, embellishment, instructions) and status.
- **Measurement snapshots**: each garment either copies a saved customer measurement version, stores
  *order-only* values (never written back to the profile), or is marked *not required*. Snapshots are immutable once
  the order is confirmed, so later profile changes never alter an existing order. Staff are told when a newer
  version exists and can switch to it until cutting starts.
- **Garment status**: Received → Cutting → Stitching → Trial ⇄ Alteration → Quality check → Ready → Delivered.
  The server enforces the transitions and keeps the history. The order status is derived from its garments.
- **Totals and payments**: the server calculates line totals, discount and total. The advance is taken at
  confirmation, with part and final payments recorded later (cash, UPI, card, bank transfer). Balances come from an
  append-only payment ledger.
- **Cancel and reopen**: cancel or reopen whole orders, or cancel single garments, with a mandatory reason.
- **Design references**: JPG, PNG, WebP or PDF uploads per order or garment, with the file type checked from the
  content.
- **Printable documents**: an order receipt for the customer and a job card per garment. Job cards never show prices.
- **Integration with existing screens**: Customer 360 Orders tab, order columns in the customer list, order KPIs on
  the dashboard, and **Use in order** on measurement profiles.

## Phase 3 features (production and tailoring)

- **Production stages**: Received → Cutting → Stitching → (optional Embroidery / external work) → Trial ⇄ Alteration
  → Quality check → Ready → Delivered. Embroidery (off by default) and Trial can be switched on or off in
  **Production stages**; switched-off stages can't be entered.
- **Tasks and tailor assignment**: separate cutting, stitching, embroidery, alteration and finishing tasks per
  garment, assigned and reassigned with an append-only history. Tasks record start and completion times, can be put
  on hold with a reason, and starting a task moves the garment into that stage. A garment can't leave a stage while
  that stage's task is still open, and stitching can't start before cutting.
- **Production board**: a column per stage with garment cards (due date, priority, overdue flag, tailors, next
  trial), filters by garment, priority, tailor and overdue, and permitted status moves.
- **Tailors & workload**: open, in-progress, on-hold, overdue and recently finished work per tailor.
- **Tailor workspace (My work)**: tailors see only their own tasks, with the design, read-only measurement snapshot,
  instructions and reference photos, but never customer names, prices or payments. They can start, hold, resume
  and finish their work from a phone.
- **Trials**: schedule, reschedule or cancel fittings, record customer approval or the alteration needed, optionally
  assign the alteration to a tailor and book a re-trial. A trial calendar lists fittings by day.
- **Alterations**: every alteration records its reason, instructions, due date, tailor and source (trial, quality
  check or customer request), and closes when the garment moves on.
- **Quality checks**: a checklist inspection with defects and reviewer. A pass marks the garment ready; a fail sends
  it to alteration. Every move out of Quality check has an inspection record.
- **Integration**: production panels on the garment page, assigned work on the job card, production and "my work"
  KPIs on the dashboard, and every production event on the order timeline and audit log.

## Inventory and notifications (Phase 5, part 1)

- **Stock items**: fabrics and accessories with SKU, unit, reorder level and preferred supplier. Stock changes only
  through purchases, usage (optionally linked to a garment) and adjustments with a reason; it can't go negative, and
  the history is append-only.
- **Suppliers and purchases**: supplier contacts, and purchase receipts with bill number and costs that add stock.
  The same supplier bill can't be entered twice. Costs are visible only to users who manage inventory.
- **Notifications**: a header bell and page with alerts for due, overdue and ready garments, delayed tasks, trials,
  pending payments, low stock and a tailor's own tasks. Each user sees only what their permissions allow and keeps
  their own read state; alerts disappear once resolved. Email, WhatsApp and SMS aren't built yet.

## Quick start (local development)

For a complete walkthrough (installing prerequisites, database setup, first sign-in, a feature checklist and running
every test), follow [Running the application step by step](./docs/developer-guide.md#running-the-application-step-by-step).
The short version:
Prerequisites: Java 21+, Maven 3.9+, Node.js 20.9+ and PostgreSQL 16+.

1. Create a database and an application role (as a PostgreSQL superuser):

   ```sql
   CREATE ROLE threads_knots LOGIN PASSWORD '<strong password>';
   CREATE DATABASE threads_knots_dev OWNER threads_knots ENCODING 'UTF8';
   ```

2. Start the backend (Flyway creates the schema and seed data on first start):

   ```powershell
   $env:TNK_DB_PASSWORD = '<strong password>'
   $env:TNK_OWNER_EMAIL = 'owner@example.com'      # first start only
   $env:TNK_OWNER_PASSWORD = '<at least 12 chars>' # first start only
   $env:TNK_SECURE_COOKIES = 'false'               # plain-HTTP local development only
   mvn -f backend\pom.xml spring-boot:run
   ```

3. Start the frontend in a second terminal:

   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```

4. Open <http://localhost:3000> and sign in as the owner, then change the bootstrap password from **My account**.

To run the whole stack in containers, copy `.env.example` to `.env`, fill it in, and run `docker compose up --build`.

## Documentation

- [Developer guide](./docs/developer-guide.md): architecture, configuration, API, security model, testing,
  deployment and troubleshooting.
- [Database](./docs/database.md): schema ERD, migrations and upgrade notes.
- [Tester guide](./docs/tester-guide.md): manual test cases for every feature, business scenarios, a role/access
  matrix and a sign-off checklist.
- [API contract](./docs/openapi.json): OpenAPI 3 specification exported from the backend.
- [English-only conversion](./docs/english-only.md): record of the removal of multilingual (Telugu) support,
  including API changes and verification.

## Language

The application supports **English only**: there is no language selection, and the UI, validation messages and API
errors are always in English. The backend ignores `Accept-Language`.

## Project layout

The repository root is the `bms` folder; run every command in this README from there.

```text
bms/
├── backend/    Spring Boot API (com.threadsandknots.*), Flyway migrations, tests
├── frontend/   Next.js app (src/app routes, src/components, src/lib), Playwright e2e tests
│   ├── src/app/
│   │   ├── layout.tsx       Root layout (wraps every page in AuthGate)
│   │   ├── page.tsx         Dashboard
│   │   ├── customers/, orders/, production/, my-work/, measurements/, settings/, admin/, account/   Signed-in screens
│   │   └── login/, change-password/                                       Public screens
│   └── src/components/AuthGate.tsx   Sign-in check and app shell for non-public routes
├── docs/       Developer documentation
├── docker-compose.yml, .env.example
└── requirements.docx, Threads_and_Knots_BMS_FRS_UX_Blueprint_v1.0.docx
```

## Roadmap

| Phase | Scope |
|---|---|
| 1 – Foundation ✅ | Design system, shell, auth/RBAC, staff, customers, garment templates, measurements, audit |
| 2 – Orders & design ✅ | Order wizard, multiple garments, design details, measurement snapshots, garment status lifecycle, advance/part payments, receipts, job cards, reference files |
| 3 – Production ✅ | Configurable stages, cutting/stitching/embroidery/alteration tasks, tailor assignment and workload, production board, tailor workspace, trials calendar, alterations, QC records |
| 4 – Billing | Printable per-payment receipts delivered; estimates, tax/GST invoices, refunds, payment gateways and expenses pending |
| 5 – Inventory & reports | Fabric/stock, suppliers, purchases and in-app notifications delivered; ready-made sales, external messaging, business reports and exports pending |
