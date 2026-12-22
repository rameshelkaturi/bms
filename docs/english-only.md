# English-only conversion

The Threads & Knots BMS supports **English only**. The earlier English/Telugu support was removed from every layer.
This page is the record of that change.

## 1. Inventory of i18n components found

| Layer | Component | Outcome |
|---|---|---|
| Frontend | Custom translation layer `src/lib/i18n/` (`index.ts` with `useT`, `makeTranslator` and `localized`; `en.ts` with about 400 keys; `te.ts` with the Telugu dictionary) | Deleted; English text written into components |
| Frontend | `src/lib/useLanguage.ts` (language state, `localStorage` key `tnk.lang`, profile sync) | Deleted |
| Frontend | `ui.lang` Redux state and `setLang` action (`uiSlice.ts`); `LanguageSync` provider; `<html lang>` updates | Removed; `<html lang="en">` is static |
| Frontend | Language toggles (top bar, sign-in page), Language card on My account, staff "Preferred language" field | Removed |
| Frontend | Telugu inputs: garment name, template field label, dropdown option label | Removed; "Name (English)" / "Label (English)" became "Name" / "Label" |
| Frontend | Telugu tagline, Telugu font stacks and `:lang(te)` CSS rule, language icon | Removed |
| Frontend | `te-IN` locale branch in date and number formatting | Removed; fixed `en-IN` (Indian English) formatting |
| Frontend | Locale-based routing / `next.config` i18n | None existed |
| Frontend | i18n npm packages | None existed (the layer was hand-written) |
| Backend | `name_te`, `label_te`, `labelTe`, `preferredLanguage` fields in entities, DTOs, services and SQL | Removed |
| Backend | `PUT /api/v1/auth/me/preferences` (staff UI language) | Removed |
| Backend | Implicit Spring locale resolution from `Accept-Language`, which localized Bean Validation messages (German, French, Japanese and others were returned) | Disabled with a fixed `en` locale resolver |
| Backend | `MessageSource`, `ResourceBundle`, `messages*.properties`, custom `LocaleResolver`, i18n Maven dependencies | None existed |
| Database | Telugu columns, Telugu keys in choice JSON, staff language preference | Removed; the migration folder was regenerated as a single English-only `V1__foundation.sql` (see [database.md](./database.md)) |
| Database | Language master, translation or locale tables | None existed |
| Tests | Telugu language-switch e2e test; Telugu payloads in integration and unit tests | Replaced with English-only tests |
| Docs | README, developer guide, SRS (`requirements.docx`), FRS & UX Blueprint | Updated to English-only (requirement documents now version 1.1) |

Kept on purpose: the customer's **preferred language** (`EN` / `TE`). This is business data that tells staff which
language to use when contacting the customer, not a UI setting.

## 2. Frontend files

- **Deleted:**
  - `src/lib/i18n/index.ts`
  - `src/lib/i18n/en.ts`
  - `src/lib/i18n/te.ts`
  - `src/lib/useLanguage.ts`
- **Added:**
  - `src/lib/labels.ts`, with English labels for API enums and codes (sources, channels, data types, roles, modules,
    permissions, entities, audit actions, sort options, customer language).
- **Rewritten:**
  - `src/lib/errors.ts`, with English `ERROR_MESSAGES` / `VALIDATION_MESSAGES` tables and no translator argument.
  - `src/lib/format.ts`, with fixed `en-IN` and no `lang` argument.
- **Modified:**
  - `src/lib/api.ts`, `src/lib/types.ts`, `src/lib/uiSlice.ts`
  - `src/app/providers.tsx`, `src/app/globals.css`, `src/app/login/page.tsx`, `src/app/change-password/page.tsx`,
    `src/app/not-found.tsx`
  - `src/app/page.tsx`, `account/page.tsx`, `admin/{audit,roles,staff}/page.tsx`,
    `customers/{page,new/page,[id]/page}.tsx`, `measurements/[profileId]/page.tsx`,
    `settings/garments/{page,[id]/page}.tsx`
  - `src/components/{AppShell,AuthLayout,PasswordChangeForm}.tsx`
  - `src/components/customers/{ActivityTimeline,AddressesCard,AddressFields,CustomerForm}.tsx`
  - `src/components/measurements/{CompareView,ProfilesPanel,VersionForm,display}.ts(x)`
  - `src/components/ui/{Dialog,Feedback,Icon,Toaster}.tsx`
  - `e2e/phase1.spec.ts`

## 3. Backend files

No backend file was dedicated to i18n, so none were deleted.

- **Regenerated:** `db/migration/V1__foundation.sql`, an English-only baseline without Telugu columns, seed text or the staff language column, and with language-neutral names (`name_en` → `name`, `label_en` → `label`). The interim `V2__english_only.sql` was deleted.
- **Modified (main):**
  - `application.yml` (fixed `en` locale)
  - `security/{AuthController,CurrentStaff,StaffAccessLoader}.java`
  - `staff/{Role,StaffUser,StaffDtos,StaffService,RoleController}.java`
  - `catalogue/{GarmentType,MeasurementField,CatalogueDtos,CatalogueService}.java`
  - `measurement/{MeasurementValue,MeasurementDtos,MeasurementService,MeasurementValidator}.java`
  - `dashboard/DashboardController.java`
- **Modified (tests):**
  - `api/ApiIntegrationTest.java`, with new tests `seededDataIsEnglishOnlyAfterMigration` and
    `validationMessagesStayEnglishWhateverTheAcceptLanguageHeader`
  - `measurement/MeasurementValidatorTest.java`
  - `security/PasswordPolicyTest.java`

## 4. Database

See [database.md](./database.md#english-only-baseline) for the removed structures, the kept
`customers.preferred_language`, and how to realign databases created before the baseline was regenerated.

## 5. Dependencies

None removed: `package.json`, `package-lock.json` and `pom.xml` never contained i18n libraries.

## 6. API contract changes (intentional, breaking for old clients)

| Change | Detail |
|---|---|
| Endpoint removed | `PUT /api/v1/auth/me/preferences` |
| Response fields removed | `preferredLanguage` on `GET /auth/me`, login and staff responses; `nameTe` on roles and garment types; `labelTe` on template fields, choice options, measurement values and compare rows; `garmentTypeNameTe` on measurement profiles and dashboard recent measurements |
| Request fields removed | `nameTe` (create and update garment type); `labelTe` (template fields and choice options); `preferredLanguage` (create and update staff) |
| Fields renamed (language suffix removed) | `nameEn` → `name` (roles, garment types, garment type requests); `labelEn` → `label` (template fields, choice options, measurement values, compare rows, template requests); `garmentTypeNameEn` → `garmentTypeName` (measurement profiles, dashboard recent measurements). Field-error paths follow, e.g. `fields[0].label` |
| Header behaviour | `Accept-Language` is ignored; messages are always English |
| Unchanged | `preferredLanguage` on customer requests and responses; all paths, status codes, error codes and business rules |

The API rejects unknown JSON properties (`400 MALFORMED_REQUEST`), so a client that still sends a removed request
field gets an error rather than silent data loss. The bundled Next.js frontend is the only client and ships together
with the backend. The current contract is in [openapi.json](./openapi.json).

## 7. Verification performed

| Check | Result |
|---|---|
| Backend unit and integration tests (`mvn test`, fresh database built from the regenerated V1) | 30 / 30 passed, 0 build warnings |
| Frontend `tsc`, ESLint, `next build` | Clean |
| Playwright e2e (fresh install, and the upgraded dev database) | 8 / 8 passed |
| API smoke test (39 checks) | Passed on fresh install and on the upgraded dev database |
| Upgrade of an existing V1 database holding Telugu-era data (staff and customer preferring Telugu, custom garment with Telugu names and options, immutable versions with Telugu labels, audit rows) | All 12 business tables identical before and after the interim V2 (row-level fingerprints); 19 / 19 API checks passed, including new versions on migrated templates |
| Fresh database install (regenerated V1) | Schema identical to the original V1 + V2 (`pg_dump` comparison) and seed data identical; no Telugu columns or seed text |
| Existing dev database after Flyway history realignment | Flyway validates; smoke test (39 checks) and 8 / 8 e2e passed; all business rows intact |
| `Accept-Language: de / fr-FR / te-IN / ja` | Identical English validation messages |
| OpenAPI spec | No Telugu or UI-language fields; preferences endpoint absent |

## 8. Outstanding items and risks

- **Not covered by this change:** order creation, garment production workflow, inventory, billing and payments are
  roadmap phases 2 to 5 and don't exist yet, so they couldn't be tested. They should be built English-only from the
  start.
- **Databases created before the baseline was regenerated** fail Flyway validation until their history is realigned (or the database is recreated); see [database.md](./database.md#databases-created-with-earlier-migration-files). Telugu text removed by the interim V2 can't be recovered.
- **Historical audit snapshots** may still show `nameTe` / `labelTe` values recorded while the system was bilingual (append-only by design).
- **Old backend instances** must be stopped before the upgraded database is used.
- The requirement documents were updated to version 1.1 for the English-only decision: the FRS / UX Blueprint
  (`Threads_and_Knots_BMS_FRS_UX_Blueprint_v1.0.docx`, with FR-025, NFR-07, AC-10, UX-02, UX-17, the navigation model,
  testing strategy, roadmap and dashboard wireframe revised, and a version-history entry) and the SRS
  (`requirements.docx`, with section 2.8 rewritten, the i18n folder structure and Telugu examples removed, and the
  related table rows and Sprint 1 updated). Originals were kept as backups outside the repository.
