# Developer guide

This guide covers running the application, architecture, configuration, the API, the security model, testing and
deployment for Phase 1 of the Threads & Knots Boutique Management System.

- [Running the application step by step](#running-the-application-step-by-step)
- [Architecture](#architecture)
- [Configuration](#configuration)
- [API overview](#api-overview)
- [Default roles](#default-roles)
- [Security model](#security-model)
- [Testing](#testing)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)

Related: [database.md](./database.md) (ERD and migrations), [tester-guide.md](./tester-guide.md) (manual test cases), [openapi.json](./openapi.json) (API contract),
[english-only.md](./english-only.md) (English-only conversion record).

## Running the application step by step

The commands below are for **Windows PowerShell**. macOS/Linux equivalents follow each step where they differ.
Relative paths such as `backend\pom.xml` and `cd frontend` start from the repository root, the `bms` folder.
You need three terminals: one for the backend, one for the frontend, and one spare for commands and tests.

### Step 1 – Install the prerequisites

| Tool | Version | Windows install (winget) | Check |
|---|---|---|---|
| Java JDK | 21 or newer | `winget install EclipseAdoptium.Temurin.21.JDK` | `java -version` |
| Maven | 3.9 or newer | `winget install Apache.Maven` (or unzip from maven.apache.org and add `bin` to `PATH`) | `mvn -v` |
| Node.js | 20.9 or newer (22 LTS recommended) | `winget install OpenJS.NodeJS.LTS` | `node -v` and `npm -v` |
| PostgreSQL | 16 or newer | `winget install PostgreSQL.PostgreSQL.16` | `psql --version` |
| Git (optional) | any | `winget install Git.Git` | `git --version` |

macOS: `brew install openjdk@21 maven node@22 postgresql@16`. Ubuntu: `sudo apt install openjdk-21-jdk maven postgresql`,
and install Node 22 from NodeSource or nvm.

Open a **new** terminal after installing so `PATH` changes apply. If `mvn` or `java` isn't found, set them for the
current session (adjust the paths to your install):

```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21'
$env:Path = "$env:JAVA_HOME\bin;C:\Program Files\apache-maven-3.9.9\bin;C:\Program Files\PostgreSQL\16\bin;$env:Path"
```

> **PowerShell tip:** if `npm` is blocked by the execution policy ("running scripts is disabled"), use `npm.cmd` and
> `npx.cmd` instead of `npm` and `npx` in every command below.

### Step 2 – Create the databases

The application connects as an ordinary (non-superuser) role that owns its database. Flyway creates all tables and
seed data automatically on the first backend start, so you only create empty databases.

```powershell
# Connect as the PostgreSQL superuser (enter the password chosen during installation)
psql -h 127.0.0.1 -U postgres
```

Then, at the `postgres=#` prompt:

```sql
CREATE ROLE threads_knots LOGIN PASSWORD 'choose-a-strong-password';
CREATE DATABASE threads_knots_dev  OWNER threads_knots ENCODING 'UTF8' TEMPLATE template0;
CREATE DATABASE threads_knots_test OWNER threads_knots ENCODING 'UTF8' TEMPLATE template0;  -- for automated tests
\q
```

Check the connection: `psql -h 127.0.0.1 -U threads_knots -d threads_knots_dev -c "select 1"`.

### Step 3 – Start the backend (terminal 1)

```powershell
cd C:\path\to\TnK_CODEBASE\bms\backend

$env:TNK_DB_URL         = 'jdbc:postgresql://127.0.0.1:5432/threads_knots_dev'   # default, shown for clarity
$env:TNK_DB_USER        = 'threads_knots'                                         # default
$env:TNK_DB_PASSWORD    = 'choose-a-strong-password'
$env:TNK_SECURE_COOKIES = 'false'        # REQUIRED for plain http://localhost development

# First start only: creates the Owner account when no staff exist yet
$env:TNK_OWNER_EMAIL    = 'owner@example.com'
$env:TNK_OWNER_PASSWORD = 'Owner-Start-2025'     # 12+ characters with letters and digits
$env:TNK_OWNER_NAME     = 'Lakshmi'

mvn spring-boot:run
```

macOS/Linux: use `export TNK_DB_PASSWORD=...` and so on instead of `$env:...`.

The first run downloads dependencies (a few minutes). The backend is ready when the log shows
`Started BmsApplication`. Verify from terminal 3:

```powershell
curl.exe http://127.0.0.1:8080/actuator/health          # {"status":"UP",...}
curl.exe http://127.0.0.1:8080/api/v1/auth/me           # 401 UNAUTHENTICATED — expected before sign-in
```

The owner variables are only read when the staff table is empty and never overwrite an account. Leave them out on later
starts. To build a runnable JAR instead, use `mvn -DskipTests package`, then `java -jar target\bms-backend-0.1.0.jar`
(set the same environment variables first).

### Step 4 – Start the frontend (terminal 2)

**Development mode** (hot reload):

```powershell
cd C:\path\to\TnK_CODEBASE\bms\frontend
npm ci              # first time, or after package-lock.json changes
npm run dev         # http://localhost:3000
```

**Production mode** (what you deploy; faster and closer to real behaviour):

```powershell
npm ci
npm run build       # TNK_BACKEND_URL is baked in here; default http://127.0.0.1:8080
npm run start       # http://localhost:3000
```

`npm run start` prints a notice that the build uses `output: standalone`. That's fine locally. On a server, run the
standalone bundle instead:

```powershell
Copy-Item -Recurse .next\static .next\standalone\.next\static
Copy-Item -Recurse public .next\standalone\public
$env:PORT = '3000'; node .next\standalone\server.js
```

If the backend runs elsewhere, set `$env:TNK_BACKEND_URL = 'http://host:8080'` **before** `npm run dev` or `npm run build`.

### Step 5 – First sign-in

1. Open <http://localhost:3000>. You'll be sent to the sign-in page.
2. Sign in with `TNK_OWNER_EMAIL` / `TNK_OWNER_PASSWORD`. You land on the dashboard.
3. Open **My account** (user menu, top right) and change the bootstrap password to a private one.
4. Stop the backend, remove `TNK_OWNER_EMAIL` / `TNK_OWNER_PASSWORD` from your environment, and start it again
   (recommended hygiene; leaving them set is harmless once an account exists).

The application is **English-only**: there is no language selection, and the UI, validation messages and API errors
are always in English.

### Step 6 – Walk through the features

Use this checklist to confirm everything works end to end:

1. **Customers → New customer**: enter a name and 10-digit mobile → **Save customer**. Entering a mobile that already
   exists shows a duplicate warning (allowed, because family members often share numbers).
2. On the customer page, **Add address** (PIN code must be 6 digits), then **Edit** it. **Edit** the customer's details.
3. **Measurements** tab → **New measurement profile** → choose *Blouse* → **Create & record measurements**. Enter
   values in inches or centimetres → **Save version**.
4. **Record new version**: values are prefilled from the last version; change one → save. **Compare versions** shows
   the deltas. Switch **Display unit** between inches and centimetres.
5. **Deactivate** the customer (optional reason): it disappears from the active list (status filter *All* still shows
   it) and becomes read-only. **Reactivate** restores it. The **Activity** tab lists every change.
6. **Garment templates** (Owner): create a garment type, then **Edit template** to add, reorder or deactivate fields.
   New fields appear when recording the next measurement version.
7. **Staff** (Owner): **Add staff member** with a role and temporary password. Sign in as them in a private window;
   they must change the password first and only see what their role allows (a Designer has no Staff or
   Garment templates menu). Deactivating them signs them out on their next click.
8. **Roles & permissions**: tick or untick permissions for Manager, Designer or Tailor → **Save**.
9. **Audit log**: every action above is listed with before/after details.
10. **Orders → New order** (or **Use in order** on a measurement profile): pick the customer and add two garments.
    For one, choose **Saved measurements**; for the other, **Order-only values**. Set the promised date and prices,
    enter an advance → **Confirm order**.
11. Record a new version of the customer's profile, then open the order's garment: the snapshot still shows the old
    values and offers **Use version N**.
12. Move a garment through **Start cutting → … → Mark ready**, **Record payment** for the balance, and print the
    **Receipt** and **Job card**. Also try **Save as draft**, **Cancel order** and **Reopen order**.
13. **Production**: add a staff member with the Tailor role. On a confirmed garment's page, **Add task** (cutting,
    assigned to the tailor). Sign in as the tailor in a private window: **My work** shows only that job, with the
    design and measurements but no prices. **Start work** moves the garment to Cutting; **Mark done** finishes it.
14. As the owner, open **Production board**, move the garment on, then on the garment page **Send for trial**,
    **Schedule trial**, **Record result** and **Record quality check**. Check **Tailors & workload**, **Trials** and
    **Production stages** (switch on Embroidery / external work).

### Step 7 – Run the tests (terminal 3)

```powershell
# Backend unit + API integration tests (uses the disposable threads_knots_test database; it is wiped each run)
$env:TNK_TEST_DB_URL      = 'jdbc:postgresql://127.0.0.1:5432/threads_knots_test'
$env:TNK_TEST_DB_USER     = 'threads_knots'
$env:TNK_TEST_DB_PASSWORD = 'choose-a-strong-password'
mvn -f backend\pom.xml test                       # expect: Tests run: 55, Failures: 0 … BUILD SUCCESS

# Frontend static checks and production build
cd frontend
npm run typecheck
npm run lint
npm run build

# Browser end-to-end tests: the backend (step 3) and frontend (step 4) must be running
npx playwright install chromium                   # first time only
$env:E2E_EMAIL    = 'owner@example.com'
$env:E2E_PASSWORD = '<the owner password you chose in step 5>'
npm run test:e2e                                  # expect: 14 passed
```

Without the `TNK_TEST_DB_*` variables, `mvn test` runs only the unit tests and skips the API integration tests.

### Step 8 – Stop, reset or start over

- Stop either server with **Ctrl+C** in its terminal.
- To wipe all data and start fresh, run as the `postgres` superuser:
  `DROP DATABASE threads_knots_dev;` then recreate it (step 2) and start the backend with the owner variables again.
- Sessions survive backend restarts because they're stored in PostgreSQL.

## Architecture

```text
Browser ──HTTPS──> Next.js (frontend, :3000) ──/api/v1/* rewrite──> Spring Boot (backend, :8080) ──> PostgreSQL
```

- The browser only talks to the frontend origin. Next.js rewrites `/api/v1/*` to the backend, so the session cookie
  (`TNK_SESSION`) and CSRF cookie (`XSRF-TOKEN`) stay first-party. The backend doesn't need to be publicly exposed.
- The frontend is a client-rendered app. The root layout wraps every page in `AuthGate`
  (`src/components/AuthGate.tsx`). `/login` and `/change-password` are public and render without the app shell. Every
  other route loads `/auth/me`, sends unauthenticated users to `/login?next=…`, forces `/change-password` when
  required, and renders inside the app shell. To add a public page, add its path to `PUBLIC_ROUTES` there.
- Data fetching uses RTK Query (`src/lib/api.ts`). It fetches a CSRF token on demand and retries once when the
  token was rejected.

### Backend packages (`backend/src/main/java/com/threadsandknots`)

| Package | Responsibility |
|---|---|
| `security` | Security filter chain, login and lockout, password policy, owner bootstrap, session refresh/revocation |
| `staff` | Staff accounts and role permission management |
| `customer` | Customers, addresses, mobile matching, activity |
| `catalogue` | Garment types and revisioned measurement templates |
| `measurement` | Profiles, immutable versions, validation, unit conversion, comparison |
| `order` | Orders, garments, design details, measurement snapshots, status lifecycle (`OrderRules`), payments, attachments, order numbers. `ProductionGate` lets the production module take part in every garment status change |
| `production` | Production stages, tasks and assignment history (`TaskService`), trials, alterations and quality checks (`GarmentProductionService`), board, workloads and tailor workspace (`ProductionQueryService`), task rules (`ProductionRules`) and the status-change rules (`ProductionGuard`) |
| `inventory` | Suppliers, stock items, purchase receipts and the append-only stock movement ledger (`InventoryService`) |
| `notification` | Permission-filtered in-app alerts computed from live data, and each user's read state |
| `audit` | Append-only audit events |
| `dashboard` | KPIs and recent activity |
| `common` | RFC 7807 problem responses, exceptions, paging and normalisation helpers |

The database schema is in `backend/src/main/resources/db/migration`: `V1__foundation.sql` (the English-only baseline),
`V2__orders.sql` (orders and design), `V3__production.sql` (production) and `V4__inventory_notifications.sql`
(inventory and notifications). Never edit an applied migration; add `V5__…` and so on. Databases created
with earlier migration files need a one-time Flyway history realignment (see
[database.md](./database.md#databases-created-with-earlier-migration-files)).

### Frontend structure (`frontend/src`)

| Path | Contents |
|---|---|
| `app/login`, `app/change-password` | Public auth screens |
| `app/page.tsx`, `app/{customers,orders,production,my-work,inventory,notifications,measurements,settings,admin,account}/…` | Signed-in screens (dashboard, customers, orders, production board/tasks/tailors/trials, tailor workspace, inventory items/suppliers/purchases, notifications, measurements, settings/garments and settings/production, admin: staff, roles, audit; my account), shown inside the app shell by `AuthGate` |
| `components/AuthGate.tsx` | Session check, public-route list and app shell selection for every page |
| `components/ui` | Design-system primitives (Button, fields, Dialog, Card, Badge, Tabs, Toaster, Icon…) |
| `components/` | App shell and feature components (customers, measurements, orders, production, inventory) |
| `lib/api.ts` | RTK Query endpoints; `lib/types.ts` API types |
| `lib/labels.ts` | Display labels for API enums and codes (sources, channels, roles, permissions, audit actions…) |
| `lib/errors.ts` | Maps problem `code` and field-error codes to user-facing messages |

## Configuration

### Backend environment variables

| Variable | Default | Purpose |
|---|---|---|
| `TNK_DB_URL` | `jdbc:postgresql://127.0.0.1:5432/threads_knots_dev` | JDBC URL |
| `TNK_DB_USER` | `threads_knots` | Database role (use a non-superuser) |
| `TNK_DB_PASSWORD` | – | Database password |
| `TNK_DB_POOL_SIZE` | `10` | Hikari pool size |
| `TNK_PORT` | `8080` | HTTP port |
| `TNK_SECURE_COOKIES` | `true` | `Secure` flag on cookies. Set `false` only for plain-HTTP development |
| `TNK_FORWARD_HEADERS` | `none` | Set `framework` behind a trusted TLS-terminating proxy |
| `TNK_SESSION_TIMEOUT` | `8h` | Idle session timeout |
| `TNK_OWNER_EMAIL` / `TNK_OWNER_PASSWORD` / `TNK_OWNER_NAME` | – | Creates the first Owner **only when no staff exist**. Change the password from My account after first sign-in, then remove these variables |
| `TNK_MAX_FAILED_LOGINS` / `TNK_LOCKOUT_MINUTES` | `5` / `15` | Login lockout policy |
| `TNK_BUSINESS_ZONE` | `Asia/Kolkata` | Zone used for "today" and dashboard windows |
| `TNK_API_DOCS_ENABLED` | `false` | Exposes OpenAPI JSON at `/v3/api-docs` on the backend port |
| `TNK_ATTACHMENTS_DIR` | `./data/attachments` | Folder for uploaded order and customer files and measurement images (relative to the backend's working directory). Back it up together with the database |
| `TNK_SMTP_HOST` / `TNK_SMTP_PORT` | – / `587` | SMTP server for password reset emails |
| `TNK_SMTP_USERNAME` / `TNK_SMTP_PASSWORD` | – | SMTP credentials |
| `TNK_SMTP_AUTH` / `TNK_SMTP_STARTTLS` | `true` / `true` | Authentication and required STARTTLS. Set both `false` only for a local test server. For implicit TLS (port 465) set `TNK_SMTP_STARTTLS=false` and `SPRING_MAIL_PROPERTIES_MAIL_SMTP_SSL_ENABLE=true` |
| `TNK_MAIL_FROM` | – | Sender address |
| `TNK_APP_URL` | – | Public address of the web app, used to build reset links (never taken from the request) |

Password reset is offered on the sign-in page only when `TNK_SMTP_HOST`, `TNK_MAIL_FROM` and `TNK_APP_URL` are all set.

### Frontend environment variables

| Variable | Default | Purpose |
|---|---|---|
| `TNK_BACKEND_URL` | `http://127.0.0.1:8080` | Backend address for the `/api/v1` rewrite. Read at **build** time for `next build` / Docker |

## API overview

All endpoints are under `/api/v1`, use JSON, and require an authenticated session unless noted otherwise.
State-changing requests must send the `X-XSRF-TOKEN` header that matches the `XSRF-TOKEN` cookie
(`GET /auth/csrf` issues one). The full contract is in [openapi.json](./openapi.json), exported from the running
backend; regenerate it from `/v3/api-docs` with `TNK_API_DOCS_ENABLED=true` after API changes.

The API is English-only. It takes no language parameters, returns no localized fields, and **ignores
`Accept-Language`**: the backend uses a fixed `en` locale (`spring.web.locale-resolver: fixed`), so validation
messages are always English.

| Area | Endpoints | Permission |
|---|---|---|
| Auth | `GET /auth/csrf`, `POST /auth/login` (public); `GET /auth/me`, `POST /auth/password`, `POST /auth/logout` | authenticated |
| | `GET /auth/password-reset` (`{enabled}`), `POST /auth/password-reset/request` (`email`; always `202`), `POST /auth/password-reset/confirm` (`token`, `newPassword`) | public |
| Dashboard | `GET /dashboard/summary` | `DASHBOARD_VIEW` |
| Customers | `GET /customers?q&status&source&sort&page&size`, `GET /customers/mobile-matches?mobile`, `GET /customers/{id}`, `GET /customers/{id}/activity`, `GET /customers/{id}/attachments[/{attachmentId}/content]` | `CUSTOMER_VIEW` |
| | `POST /customers`, `PUT /customers/{id}`, `POST /customers/{id}/deactivate`, `POST /customers/{id}/reactivate`, `POST/PUT/DELETE /customers/{id}/addresses[/{addressId}]`, `POST/DELETE /customers/{id}/attachments[/{attachmentId}]` (multipart `file`, optional `caption`) | `CUSTOMER_MANAGE` |
| | `GET /customers/{id}/payments?page&size`, `GET /customers/{id}/design-preferences` | `ORDER_VIEW` and `CUSTOMER_VIEW` |
| Garment types | `GET /garment-types` | `MEASUREMENT_VIEW`, `CATALOGUE_MANAGE`, `ORDER_VIEW` or `PRODUCTION_VIEW` |
| | `GET /garment-types/{id}/template` | `MEASUREMENT_VIEW`, `CATALOGUE_MANAGE`, `ORDER_VIEW` or `PRODUCTION_OWN_WORK` |
| | `POST /garment-types`, `PUT /garment-types/{id}`, `PUT /garment-types/{id}/template` | `CATALOGUE_MANAGE` |
| Measurements | `GET /customers/{id}/measurement-profiles`, `GET /measurement-profiles/{id}`, `GET /measurement-profiles/{id}/versions/{no}`, `GET /measurement-profiles/{id}/compare?from&to`, `GET /measurement-profiles/{id}/images[/{imageId}/content]` | `MEASUREMENT_VIEW` |
| | `POST /customers/{id}/measurement-profiles`, `PUT /measurement-profiles/{id}`, `POST /measurement-profiles/{id}/versions`, `POST/DELETE /measurement-profiles/{id}/images[/{imageId}]` (multipart, images only) | `MEASUREMENT_MANAGE` |
| Staff | `GET /staff`, `GET /staff/{id}` | `STAFF_VIEW` |
| | `POST /staff`, `PUT /staff/{id}`, `POST /staff/{id}/password-reset` | `STAFF_MANAGE` (owner only) |
| Roles | `GET /roles` | `STAFF_VIEW` or `ROLE_MANAGE` |
| | `PUT /roles/{code}/permissions` | `ROLE_MANAGE` (owner only) |
| Audit | `GET /audit-events?entityType&entityId&from&to&page&size` | `AUDIT_VIEW` (owner only) |
| Orders | `GET /orders?q&status&channel&priority&customerId&dueFrom&dueTo&overdue&sort&page&size` (`status` may be `OPEN`), `GET /orders/{id}`, `GET /orders/{id}/items/{itemId}`, `GET /orders/{id}/timeline`, `GET /orders/{id}/attachments/{attachmentId}/content` | `ORDER_VIEW` |
| | `GET /customers/{id}/orders` | `ORDER_VIEW` and `CUSTOMER_VIEW` |
| | `POST /orders` (`confirm: true` confirms in the same request), `PUT /orders/{id}`, `POST /orders/{id}/confirm`, `POST/PUT/DELETE /orders/{id}/items[/{itemId}]` (delete: drafts only), `POST /orders/{id}/items/{itemId}/measurements/snapshot`, `POST/DELETE /orders/{id}/attachments[/{attachmentId}]` (multipart `file`, optional `itemId`, `caption`) | `ORDER_MANAGE` |
| | `POST /orders/{id}/cancel`, `POST /orders/{id}/reopen`, `POST /orders/{id}/items/{itemId}/cancel` | `ORDER_CANCEL` |
| | `POST /orders/{id}/items/{itemId}/status` | `PRODUCTION_UPDATE` |
| | `POST /orders/{id}/payments`, and `advancePayment` on create/confirm | `PAYMENT_MANAGE` |
| Production | `GET /production/board?garmentTypeId&priority&assigneeId&overdue&dueBy&q`, `GET /production/tasks?status&type&assigneeId&unassigned&overdue&itemId&page&size` (`status` may be `OPEN` or `ALL`), `GET /production/trials?from&to&status`, `GET /orders/{id}/items/{itemId}/production` | `PRODUCTION_VIEW` |
| | `GET /production/workload` | `PRODUCTION_VIEW` or `PRODUCTION_MANAGE` |
| | `GET /production/tailors/{id}/workload` | `PRODUCTION_VIEW`, or `PRODUCTION_OWN_WORK` for your own |
| | `POST /production/tasks`, `PUT /production/tasks/{id}`, `PUT /production/tasks/{id}/assign`, `POST/PUT /orders/{id}/items/{itemId}/trials[/{trialId}]`, `POST …/trials/{trialId}/cancel`, `POST …/trials/{trialId}/result`, `POST /orders/{id}/items/{itemId}/alterations`, `POST /orders/{id}/items/{itemId}/quality-checks` | `PRODUCTION_MANAGE` |
| | `PATCH /production/tasks/{id}/status` | `PRODUCTION_MANAGE` (any task), or `PRODUCTION_OWN_WORK` (own tasks; can't cancel) |
| | `GET /production/my-work?view=OPEN\|TODAY\|OVERDUE\|COMPLETED`, `GET /production/my-work/tasks/{taskId}`, `GET /production/my-work/tasks/{taskId}/attachments/{attachmentId}/content` | `PRODUCTION_OWN_WORK` (own tasks only) |
| | `GET /production/stages` | authenticated |
| | `PUT /production/stages/{code}` (optional stages only) | `CATALOGUE_MANAGE` |
| Inventory | `GET /inventory/items?q&category&status&lowStock&page&size` (`status`: `ACTIVE`, `INACTIVE`, `ALL`), `GET /inventory/items/{id}`, `GET /inventory/items/{id}/transactions?page&size`, `GET /inventory/suppliers?includeInactive` | `INVENTORY_VIEW` (unit costs need `INVENTORY_MANAGE`) |
| | `POST/PUT /inventory/items[/{id}]`, `POST/PUT /inventory/suppliers[/{id}]`, `POST /inventory/items/{id}/consumption` (`quantity`, optional `garmentCode`, `reason`), `POST /inventory/items/{id}/adjustments` (signed `change`, `reason`), `GET/POST /inventory/receipts` | `INVENTORY_MANAGE` |
| Notifications | `GET /notifications`, `POST /notifications/read` (`keys`), `POST /notifications/read-all` | authenticated (each alert type needs its own permission) |

Inventory rules enforced by the server:
- Stock changes only through movements, each under a row lock on the item; it can't go negative
  (`INSUFFICIENT_STOCK`). Movements and purchase receipts are append-only.
- Pieces, rolls, spools and packets take whole numbers; metres and grams allow three decimals. The unit can't change
  after stock has moved (`UNIT_LOCKED`).
- Purchases need an active supplier and active items. A bill number can be recorded once per supplier
  (`BILL_ALREADY_RECORDED`).
- Usage can name a garment code; the garment must be confirmed and not cancelled.
- An active item is low when its reorder level is above zero and stock is at or below it.

Notifications:
- Alerts are computed on each request, so they clear once the condition is resolved. Types: garments overdue or due
  within two days and ready garments (`ORDER_VIEW`); pending payments on ready or delivered orders (`ORDER_VIEW` and
  `PAYMENT_MANAGE`); delayed tasks and trials up to the end of tomorrow (`PRODUCTION_VIEW`); low stock
  (`INVENTORY_VIEW`); your own waiting or overdue tasks (`PRODUCTION_OWN_WORK`).
- Each key includes what makes the condition new (due date, trial time, balance, low-stock start), so a changed
  condition is unread again. Only read state is stored. Each query returns at most 50 alerts.
- The frontend refetches on navigation instead of polling, so an open tab doesn't extend the session on its own.

Order rules enforced by the server:
- Prices, discounts, totals and balances are calculated server-side; client totals are never accepted.
- Confirmation needs a promised date, plus a price and measurements (or *not required*) for every garment. Missing
  items are listed in a `422 ORDER_INCOMPLETE` response.
- Garment status changes follow the transition matrix in `OrderRules` (`422 INVALID_TRANSITION` otherwise).
  Alterations need a note.
- Measurements can be replaced until cutting starts. Snapshot rows of confirmed orders, status history and payments
  are protected by database triggers.
- Payments can't exceed the balance (`PAYMENT_EXCEEDS_BALANCE`), and totals can't drop below the amount paid
  (`TOTAL_BELOW_PAID`).

Production rules enforced by the server:
- Garments can't enter a switched-off optional stage (`STAGE_DISABLED`). Embroidery / external work is off by default.
- One open task of each type per garment (`TASK_ALREADY_OPEN`). Work can be planned only while it can still happen
  (cutting, stitching and embroidery until the garment has passed that stage; alteration once the garment is in
  trial, alteration, quality check or ready; finishing until quality check), otherwise `TASK_OUT_OF_SEQUENCE`. Tasks
  need a tailor to start (`TASK_UNASSIGNED`), and work can start only when the garment is in that stage or may move
  into it next (`TASK_OUT_OF_SEQUENCE`). Starting a task moves the garment into its stage.
- A garment can't leave Cutting, Stitching, Embroidery or Alteration while that stage's task is open, and can't be
  marked Ready or Delivered while any of its tasks is open (`TASK_OPEN`).
- A plain status move out of Trial records the booked trial's outcome (approved, or alteration needed) with the note
  as feedback; booked trials are cancelled when a garment is marked Ready or Delivered without them.
- Holding or cancelling a task needs a note; only production managers can cancel. Task history, quality checks and
  status history are append-only (database triggers).
- Every move out of Quality check records an inspection (a plain status change records a minimal one); every stay
  in Alteration has one alteration record, closed when the garment moves on.
- Trial results need the garment in Trial (`TRIAL_NOT_IN_PROGRESS`); a quality check needs it in Quality check
  (`QC_NOT_IN_PROGRESS`), and a pass needs every checklist item ticked (`QC_CHECKLIST_FAILED`).
- Cancelling a garment cancels its open tasks, scheduled trials and open alteration. Tasks of cancelled orders are
  hidden from boards and workloads and come back if the order is reopened.
- Tailors see only tasks assigned to them, with customer codes instead of names (unless their role has
  `CUSTOMER_VIEW`) and no prices; other tasks return `404 TASK_NOT_FOUND`.

### Errors

Errors are RFC 7807 problem documents with a stable machine-readable `code`, plus optional `fieldErrors`:

```json
{ "status": 400, "code": "VALIDATION_FAILED", "detail": "…",
  "fieldErrors": [{ "field": "values.waist", "code": "RANGE", "message": "…" }] }
```

The frontend shows messages for `code` values from the tables in `lib/errors.ts` (`ERROR_MESSAGES` and
`VALIDATION_MESSAGES`). When you add a new code, add its message there; unknown codes fall back to the server's text.

### Concurrency

Updatable records carry a `rowVersion`. Send back the version **the edit started from** (the UI captures it when a
form opens); a stale value returns `409 STALE_RECORD`, and the user must reopen the form to see the latest data.
Never resubmit a draft with a freshly fetched `rowVersion`, because that silently overwrites the other person's change.
Moving the default address also advances the previous default's version.
New measurement versions send `basedOnVersionNo` (fixed when the form opens); if someone saved in between, the API
returns `409 VERSION_CONFLICT`. The UI keeps the typed values and asks the user to review the latest version.
Login re-checks under a row lock that the password and session version haven't changed since verification.

## Default roles

| Permission | Owner | Manager | Designer | Tailor |
|---|:-:|:-:|:-:|:-:|
| DASHBOARD_VIEW | ✓ | ✓ | ✓ | ✓ |
| CUSTOMER_VIEW | ✓ | ✓ | ✓ | |
| CUSTOMER_MANAGE | ✓ | ✓ | | |
| MEASUREMENT_VIEW | ✓ | ✓ | ✓ | |
| MEASUREMENT_MANAGE | ✓ | ✓ | ✓ | |
| CATALOGUE_MANAGE | ✓ | | | |
| STAFF_VIEW | ✓ | ✓ | | |
| ORDER_VIEW, ORDER_MANAGE | ✓ | ✓ | ✓ | |
| ORDER_CANCEL | ✓ | ✓ | | |
| PRODUCTION_UPDATE | ✓ | ✓ | ✓ | |
| PRODUCTION_VIEW, PRODUCTION_MANAGE | ✓ | ✓ | ✓ | |
| PRODUCTION_OWN_WORK | ✓ | | | ✓ |
| PAYMENT_MANAGE | ✓ | ✓ | | |
| INVENTORY_VIEW | ✓ | ✓ | ✓ | |
| INVENTORY_MANAGE | ✓ | ✓ | | |
| STAFF_MANAGE, ROLE_MANAGE, AUDIT_VIEW (owner only) | ✓ | | | |

Tailors see only **My work**: the tasks assigned to them, with the garment's design, measurement snapshot and
reference photos. Staff whose role has `PRODUCTION_OWN_WORK` appear in the tailor pickers and workload lists, so the
Owner can also take tailoring work.

The Owner can grant `CATALOGUE_MANAGE` and the view permissions to other roles from **Roles & permissions**.
Changes apply on the staff member's next request.

## Security model

- Passwords are hashed with BCrypt. The policy requires at least 12 characters (at most 72 bytes, BCrypt's limit), both
  letters and digits, and no email name. Reusing the current password is rejected.
- Login lockout: after `TNK_MAX_FAILED_LOGINS` failures the account is locked for `TNK_LOCKOUT_MINUTES` (`429 LOGIN_LOCKED`).
- Password reset: the emailed link carries a random 256-bit token in the URL fragment; only its SHA-256 hash is stored.
  It works once, for 30 minutes, and dies if the account's session version changes. At most three links per account
  are sent every 15 minutes, responses don't reveal whether an address has an account, and a successful reset ends
  all sessions and lifts the login lockout.
- Each session stores the staff member's session version. Role, status or password-reset changes increment it, so other
  sessions are rejected on their next request. Changing your own password keeps the current session and ends the others.
- CSRF: double-submit cookie with the Spring Security XOR token handler. Session cookies are `HttpOnly`, `SameSite=Lax`
  and `Secure` by default.
- Headers: a strict CSP on the API; the frontend sends CSP, `X-Frame-Options: DENY`, `nosniff`, a Referrer-Policy and a
  Permissions-Policy.
- Open-redirect protection on `/login?next=`: control characters are rejected, and the parsed URL must be same-origin.
- Validation runs server-side for every rule. The client repeats the main rules for faster feedback.

## Testing

### Backend

Unit tests always run. API integration tests run when a **disposable** PostgreSQL database is configured; Flyway
cleans and migrates it.

```powershell
$env:TNK_TEST_DB_URL = 'jdbc:postgresql://127.0.0.1:5432/threads_knots_test'
$env:TNK_TEST_DB_USER = 'threads_knots'
$env:TNK_TEST_DB_PASSWORD = '<password>'
mvn -f backend\pom.xml test
```

### Frontend

```powershell
cd frontend
npm run typecheck
npm run lint
npm run build
```

### End-to-end (Playwright)

Start the backend and frontend (`npm run build; npm run start`, or `npm run dev`), then:

```powershell
cd frontend
npx playwright install chromium
$env:E2E_EMAIL = 'owner@example.com'; $env:E2E_PASSWORD = '<current owner password>'
npm run test:e2e
```

`E2E_BASE_URL` overrides the default `http://127.0.0.1:3000`. The suite creates real customers, staff and garment
types, so run it against a development or disposable database only.

The suites (`frontend/e2e/phase1.spec.ts`, `orders.spec.ts`, `production.spec.ts`) cover:

| Test | What it proves |
|---|---|
| Sign-in guard | Protected pages redirect to sign-in; wrong passwords are rejected |
| Redirect safety | `/login?next=` can't send users to another site |
| Roles page | Current permissions show correctly even when role data is already cached |
| Measurements | Customer → profile → version 1 → out-of-range rejection → version 2 → compare with deltas → inch/cm switch |
| Customer lifecycle | Add and edit an address, edit details, deactivate (read-only, hidden from active list), reactivate, activity log |
| Garment templates | Create a garment type, design its template, then record measurements with the new field |
| Staff and RBAC | Create a Designer, forced password change, restricted menus and pages, deactivation revokes the live session, audit entry |
| Restricted links | A Tailor opening customer or measurement URLs sees an access panel, not an error |
| Phase 1 files and tabs | Password toggle; customer attachment; Payments and Design preferences tabs; add and remove a measurement image |
| English-only UI | `<html lang="en">` and no language switch anywhere |
| Orders | Reused and order-only snapshots survive profile changes; garment lifecycle, payments, receipt, job card; draft → confirm → cancel → reopen |
| Production | Assign cutting to a tailor; the tailor's My work shows only that job (no customer name or prices); starting work moves the garment; board move; trial booked and approved; quality check marks the garment ready; production events on the order history |

## Deployment

### Docker Compose

```powershell
Copy-Item .env.example .env   # then edit the secrets
docker compose up --build -d
```

This starts PostgreSQL (with a persistent volume), the backend (not published) and the frontend on port 3000. Put a
TLS-terminating reverse proxy (for example Caddy or nginx) in front of port 3000 for anything beyond a single machine,
and keep `TNK_SECURE_COOKIES=true`.

### Production checklist

- [ ] HTTPS everywhere; `TNK_SECURE_COOKIES=true`.
- [ ] A dedicated non-superuser database role that owns only the application database.
- [ ] Owner bootstrap variables removed after the first start.
- [ ] Automated PostgreSQL backups (`pg_dump` or WAL archiving) with a tested restore.
- [ ] Only the frontend exposed publicly; the backend and database stay on a private network.
- [ ] `TNK_API_DOCS_ENABLED=false`.
- [ ] Log shipping and monitoring on `/actuator/health/liveness` and `/actuator/health/readiness`.
- [ ] When upgrading an existing installation: back up the database, stop old backend instances, then start the new
      version (Flyway applies pending migrations; see [database.md](./database.md)).

## Conventions and notes

- **Dates and times** are stored in UTC. The UI formats them in `Asia/Kolkata` using the `en-IN` locale.
- **Language**: the application is English-only. UI text is written directly in the components. Enum and code
  labels live in `lib/labels.ts`, and API messages in `lib/errors.ts`. The backend uses a fixed `en` locale and
  ignores `Accept-Language`. Don't reintroduce translation keys, language parameters or `*_te` columns. A
  customer's `preferredLanguage` (EN/TE) is business data about how to contact them, not a UI setting. See
  [english-only.md](./english-only.md) and [database.md](./database.md).
- **Lengths** are stored in centimetres with 2-decimal precision. The entry unit is recorded with each version.
- **Measurement versions are immutable.** Corrections are new versions.
- **Templates** are revisioned. Field keys and types are locked once saved; deactivate fields rather than deleting them.
- **ESLint** is pinned to 9.x because `eslint-config-next` 16 plugins don't yet support ESLint 10. Use `npm run lint`
  (the `next lint` command no longer exists).
- Fonts use system/Google-free stacks, so builds work offline and behind proxies.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Sign-in loops back to the login page over plain HTTP | Set `TNK_SECURE_COOKIES=false` for local HTTP |
| `403 CSRF_REJECTED` | The client refreshes the token automatically. If it keeps happening, clear cookies for the site |
| API calls return 404 or 502 in production | `TNK_BACKEND_URL` was wrong at **build** time; rebuild the frontend |
| "Email or password is incorrect" for the owner | `TNK_OWNER_EMAIL` / `TNK_OWNER_PASSWORD` only create an account when **no staff exist**; on an existing database they're ignored. Sign in with the existing owner, or check `SELECT email FROM staff_users WHERE role_code = 'OWNER';` |
| Orders menu missing after upgrading | The `V2__orders` migration adds the order permissions when the new backend starts. Restart the backend from `bms\backend`, then sign out and in again |
| Production menus or My work missing after upgrading | The `V3__production` migration adds the production permissions. Restart the backend, then sign out and in again. If a role's permissions were customised, tick the production permissions in **Roles & permissions** |
| Inventory menu missing after upgrading | The `V4__inventory_notifications` migration adds the inventory permissions to Owner, Manager and Designer. Restart the backend, then sign out and in again |
| "Finish or cancel the open … task" when moving a garment | The stage's task is still open. Mark it done (or cancel it) under **Production tasks** on the garment page, then move the garment |
| Uploads fail with a server error | `TNK_ATTACHMENTS_DIR` must be writable by the backend process (in Docker it's the `attachments` volume) |
| `mvn` or `npm` can't find `pom.xml` / `package.json` | Since the move into `bms`, run commands from `C:\TnK_CODEBASE\bms` (the repository root) |
| With `npm run dev`, nothing happens on **Sign in** (the URL becomes `/login?`) | The page was opened as `http://127.0.0.1:3000`, and the Next.js 16 dev server blocks its scripts for origins other than `localhost`. Open <http://localhost:3000> instead (production builds aren't affected) |
| `429 LOGIN_LOCKED` | Wait `TNK_LOCKOUT_MINUTES`, or have the Owner reset the password |
| Flyway checksum error | An applied migration was edited; restore it and add a new migration instead |
