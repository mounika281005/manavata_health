# Manavata Health implementation status

This checklist is based on the master prompt dated 3 December 2026. “Implemented” means working in the frontend and local API code; it does not imply a live database connection. The project has Prisma/PostgreSQL schema and server API routes, but this workspace has no `.env`/`DATABASE_URL` and no production database was available.

## Phase summary

| Phase | Status | Current evidence | Remaining |
|---|---|---|---|
| 1. Foundation | Partial | Existing Next.js/React/TypeScript app; Prisma 7/PostgreSQL schema, initial migration and non-destructive seed; server Prisma client; `.env.example`; setup/security docs | Apply migration and seed to a provisioned PostgreSQL; finish backend modules, API docs and deployment config |
| 2. Master data | Partial | Doctor and volunteer views; health-centre list/create/edit/detail and schedule APIs; 68 English source schedules and 46 retained Telugu source rows; 45 approved village names and separate village APIs | Apply additive migration after a verified database backup; reconcile Telugu rows; assistant master, user management and configurable settings |
| 3. Medical camps | Partial | Camp create/list/detail/edit, daily camp entry, calendar and demo attachments | Full status lifecycle, assignments/availability conflicts, archive, durable file storage and history |
| 4. Patient management | Partial | Patient list/profile/registration, visits, case sheets, protected UI access, CSV/XLSX import/export | Patient portal, server authorization and persistence, full identifiers/address/consent workflow, identity audit |
| 5. Daily reports | Partial | Daily report submission/list/detail and demo scenarios | Draft/submit/review/approve workflow, durable uploads, notifications and server transactions |
| 6. Attendance | Partial | Manual/QR check-in, check-out, corrections/history in demo adapter | Authenticated server persistence, assignments, correction approval and reporting |
| 7. Import/export | Partial | Browser CSV/XLSX parser reads all workbook sheets; Health Centres import preview retains raw rows and review flags, records history and audits admin imports; CSV/XLSX downloads | `.xls`, database-backed import verification and authorized PDF/other exports |
| 8. Analytics | Partial | Dashboard charts and filters over API-shaped responses; demo records labeled | Complete live aggregate queries and all requested metrics/filters |
| 9. Additional features | Partial | Global search over approved masters; some attendance/location audit history | Notifications, task centre, completion checklist, data-quality centre, backup management, OCR |
| 10. Finalization | Partial | Prisma schema validation, typecheck, production build and six focused location-master tests pass | Database-backed integration/E2E suites, PWA/offline behavior, responsive QA, security and deployment review |

## Requirement checklist

### Workspace, architecture and design

- [x] Inspected existing Next.js App Router, React, TypeScript, dependencies, public assets, README and application modules. No `AGENTS.md`, backend, database, authentication provider or operational data store was present.
- [x] Preserved the existing Next.js application instead of migrating to Vite; it already provides React, TypeScript, routing, Leaflet, Recharts, calendar and form libraries.
- [x] Add PostgreSQL/Prisma schema and client, initial migration SQL, a master-data/role seed command and a server-side transaction layer. Migration/seed still need to run against a provisioned PostgreSQL instance.
- [x] Add `.env.example`, database/security setup notes and Windows database setup instructions. Full API and deployment documentation remain.
- [x] Existing forest-green identity, Manavata logo, sidebar/top bar, cards, tables, charts and responsive styles.
- [ ] Add the requested Manrope/Plus Jakarta Sans heading font, bottom mobile navigation, table-to-card treatment and responsive QA at all five target widths.

### Identity, permissions and users

- [x] Frontend hides or gates patient read/write/export and other sensitive actions using API-provided permissions; patient details are not fetched before `patients:read`.
- [x] Admin/volunteer/patient sign-in roles, logout, scrypt password hashing, expiring server-side sessions, failed-login tracking, temporary lockout and login history.
- [ ] Password reset/change and email delivery.
- [x] Server-side authorization on session and village routes using seeded role permissions.
- [ ] Complete authorization coverage for all CRUD, approve, export and user-management routes.
- [ ] Patient self-service portal and profile correction requests.
- [ ] Administrator user management, account status, assignments and last-login history.

### Dashboard and navigation

- [x] Dashboard KPIs, camp/patient charts, village coverage map, attendance summaries and demo labeling.
- [ ] Complete live database-backed KPI definitions for today's camps, pending reports, attendance completion, recent patient registrations, tasks and notifications.
- [x] Existing global search covers sections plus the approved village and doctor masters.
- [ ] Permission-aware global search across persisted patients, files, visits and camps; task centre and notification centre.

### Camps, reports and scheduling

- [x] Camp list/create/detail/edit, village linkage, doctor selection, daily report entry, camp calendar, demo photographs and report exports.
- [ ] Draft/scheduled/in-progress/completed/cancelled/archived lifecycle, duplicate templates, cancel reasons, archive/history and full camp exports.
- [ ] Assistant and volunteer assignments, availability, conflict detection/override audit and camp completion checklist.
- [ ] Report draft/review/approve/reject workflow, approval permissions, pending queues and transactional persistence.
- [ ] Secure permanent camp/document/photo storage and access-controlled downloads.

### Patients and case sheets

- [x] Patient register/profile, duplicate lookup, repeat visits, case-sheet view, permission-gated patient reads and demo-only synthetic patients.
- [x] Browser CSV/XLSX import wizard with mapping presets, editable preview, validation, duplicate choices, explicit confirmation for updates/new possible matches, history and error downloads.
- [x] Filtered CSV/XLSX patient exports restricted to administrators; blank import cells preserve existing values and identifiers on demo updates.
- [ ] Persistent Patient/PatientIdentifier/Visit/CaseSheet API and database transactions; full identity-change audit, configurable numbering and secure identifier generation.
- [ ] Patient portal authentication, own-record-only authorization, contact updates and correction requests.
- [ ] Server-side import authorization/validation/batching, `.xls` support, persisted import jobs and integration tests.

### Masters, attendance and locations

- [x] Approved 45-location master; Sandredu display name with Gandredu alias; provisional pins remain unverified; no fabricated coordinates.
- [x] Persisted village list/create/update APIs with global normalized-name/alias reservation, coordinate validation, health-centre linkage, verified-coordinate confirmation, coordinate-change audit and general audit entries.
- [x] Health Centres responsive directory/detail/schedule pages, English 68-row schedule source, 46-row Telugu source review, filters, export and import preview/history.
- [x] Server-side centre/schedule create/edit/status APIs with role checks, duplicate review, validation and audit records; health centres remain separate from villages.
- [ ] Apply the additive health-centres migration and source seed after backing up production data; connect camps and other programme modules to the location ID.
- [x] Village search/profile/filters/management, map markers, Google Maps links and camp coverage statistics.
- [x] Doctor and volunteer screens; demo samples use the approved doctor names and synthetic volunteer identities.
- [ ] Dedicated assistant master and linked assistants; currently assistants are camp attendee entries only.
- [x] Manual/QR attendance, individual check-in/out, hours, missing check-out indicators and demo correction history.
- [ ] Server attendance persistence, own-history restriction for volunteers, correction request/approval workflow and audit immutability.

### Import/export, analytics and configuration

- [x] Browser CSV and XLSX handling, template/instructions sheet, row validation, duplicate matching, admin confirmation, import history and CSV results/error downloads.
- [x] Excel/CSV patient export and PDF/XLSX camp report exports in the existing frontend/demo adapter.
- [ ] PDF exports for all requested modules with branded headers, page numbers, role scopes and server-side sensitive-data protection.
- [x] Dashboard analytics charts calculate from current API-shaped records and clearly identify demo scenarios.
- [ ] Complete date-range/village/doctor/type/status analytics and unique-patient-versus-visit metric definitions from live records.
- [x] Settings currently includes Demo Mode enable/disable/reset/restore/view-record controls.
- [ ] Organization/service configuration, numbering, timezone, notification preferences, permission management and audit viewer.

### Notifications, files, OCR, PWA and security

- [ ] In-app notification delivery, preferences, unread state and history; no email/SMS/WhatsApp integration is configured.
- [ ] Central durable file management, patient document access rules and OCR review workflow; manual report entry remains available.
- [ ] Installable PWA manifest/icons/service worker and safe offline shell/draft sync.
- [x] Demo records are isolated in browser storage, every demo record carries `dataSource: demo` and `isDemo: true`, and live API responses are tagged `live` in the client adapter.
- [x] Initial server sessions, origin checks on mutating local routes, failed-login throttling, role checks and village audit history.
- [ ] Global CSRF review, protected file downloads, backups, restore verification, and deployment security review.
- [x] Village coordinate validation and coordinate audit; attendance correction history in the demo layer.
- [ ] Complete global timezone/date-only policy and configurable `Asia/Kolkata` organization setting.

### Data model and quality assurance

- [x] Normalized relational schema for users/roles/permissions/sessions, patients/identifiers/visits/case sheets, camps/assignments, doctors/assistants/volunteers, villages/health centres, reports, attendance/corrections, files, notifications, calendar, import jobs, audits and settings.
- [x] Current verification: Prisma schema validate/generate and TypeScript typecheck. Added schedule tests for all 68 English rows, 43 source names, repeat visits, time formatting, source-only Telugu records and duplicate-name review.
- [ ] Run the test suite and production build in an environment that permits esbuild worker processes; database-backed schedule/admin persistence remains untested because no database connection is configured.
- [ ] Add database-backed unit/integration and E2E test suites for authentication, permissions, CRUD, reporting, attendance, import, exports and transactions.
- [ ] Run responsive and browser-console QA at 1440, 1024, 768, 390 and 360 pixels.
- [ ] Test Admin/Volunteer/Patient end-to-end workflows against an authenticated persistent backend.

## Current implementation files

- Frontend shell/routes: `src/app`, `src/components/app-shell.tsx`, `src/components/screens.tsx`.
- Database/auth foundation: `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts`, `src/lib/prisma.ts`, `src/lib/auth.ts`, `src/app/api/auth/`, `src/app/api/session/`.
- Persisted location and health-centre APIs: `src/app/api/villages/`, `src/app/api/health-centres/`, `src/lib/health-centres.ts`.
- Health-centre source schedules and workbook notes: `src/data/health-centre-schedules-2026.ts`, `src/data/reference/`, `docs/health-centres.md`.
- Existing API contract adapter: `src/services/api/health-service.ts`.
- Demo-only data/service/store: `src/services/demo/`.
- Village master/map: `src/data/villages.ts`, `src/components/villages.tsx`, `src/components/location-map.tsx`.
- Patient import/export: `src/components/patient-import.tsx`, `src/services/patient-import/patient-import-service.ts`, `src/lib/spreadsheet.ts`.

## Next phase

Provision PostgreSQL and apply the checked-in migration/seed, then implement camp CRUD and connect patient, report, attendance and other programme APIs with the existing domain contracts. Continue keeping live and demo data isolated; no database was available for this run.
