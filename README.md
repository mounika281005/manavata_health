# Manavata Health

Manavata Health is the existing Next.js App Router application for medical camp and community health operations. It retains its current responsive dashboard, camp, patient, attendance, programme, analytics and village screens. Demo Mode remains available and stays isolated from live API records.

## Run the current frontend

```powershell
npm install
npm run dev
```

Demo Mode starts enabled when no API URL or `NEXT_PUBLIC_MANAVATA_API_ENABLED=true` is configured. It uses synthetic browser-local data and marks it as demo data. Disabling Demo Mode without a configured API shows disconnected states; it does not save live records.

## PostgreSQL setup

Copy `.env.example` to `.env` and set a real PostgreSQL connection string. Prisma 7 uses the server-only `DATABASE_URL` from `prisma.config.ts`.

```powershell
Copy-Item .env.example .env
# Edit .env and set DATABASE_URL, INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD.
npm run db:migrate
npm run db:seed
```

The first administrator is created only if both initial-admin credentials are supplied. Use a unique password with at least 14 characters, then remove the bootstrap password from the deployment environment. The seed creates role and permission definitions, the approved village master and source-backed 2026 Health Centres schedules. It does not create fake patients, camps or attendance. Re-running it does not overwrite existing village edits or reset an existing admin password.

To enable the local Next.js authentication, village and Health Centres APIs, set `NEXT_PUBLIC_MANAVATA_API_ENABLED=true`, restart the development server and sign in at `/login`. Migrations have been generated and validated in this workspace but have not been applied to PostgreSQL. Back up a real database before applying a migration. A database is required before sign-in or live administration can operate.

```powershell
npm run db:generate
npm run typecheck
npm test
npm run build
```

## Implemented live foundation

- Prisma 7 PostgreSQL schema and initial migration under `prisma/`, using the existing project rather than a new application or backend.
- Session sign-in and sign-out API routes, scrypt password verification, opaque hashed session tokens, HTTP-only cookies, session expiry, origin checks, failed-login tracking and a temporary lockout.
- Seeded Admin, Volunteer and Patient roles with permission records. Protected session and village routes enforce permissions on the server.
- Persisted location master read/create/update routes with normalized canonical-name and alias uniqueness, health-centre association, latitude/longitude validation, explicit verification checks, coordinate change notes and audit records.
- Health Centres directory, detail pages, English schedule search/filters, responsive weekday/week schedule, map view, Excel export, authorized centre/schedule editing and workbook import preview/history. The supplied workbook's 68 English schedules and 46 Telugu source rows are preserved separately; Telugu records are unpaired pending human review. See [health-centres.md](docs/health-centres.md).
- The migration adds PostgreSQL checks for coordinate pairs, latitude/longitude bounds and verified locations requiring coordinates.
- A first focused test suite covers the 45-name master, duplicate detection, provisional pins, coordinate rules and CSV round-tripping.

## Current integration limits

This is an incremental implementation, not yet a completed production deployment. No PostgreSQL server or credentials were available, so migrations and seed have not been run against a live database. Camp, patient, case-sheet, report, attendance and other programme records still need persistent APIs. User administration, password recovery delivery, full file storage, PWA/offline sync, backup/restore and database-backed end-to-end tests are also outstanding. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for the requirement-by-requirement checklist.

## Existing API adapter

The frontend API adapter is `src/services/api/health-service.ts`. It supports an optional external API origin through `NEXT_PUBLIC_MANAVATA_API_URL`; otherwise `NEXT_PUBLIC_MANAVATA_API_ENABLED=true` sends requests to same-origin Next.js routes. Never expose `DATABASE_URL`, bootstrap credentials, SMTP secrets or other server-only settings as `NEXT_PUBLIC_*` values.

## Architecture and security notes

- `prisma/schema.prisma` is the normalized data model; `src/lib/prisma.ts` owns the server-side Prisma client.
- `src/data/villages.ts` remains the single approved initial location source, and the Prisma seed imports it. Health centres are separate records; village association is optional.
- `src/services/demo/` remains an isolated browser demo store. Demo data is not seeded into PostgreSQL.
- The location API rejects duplicate names across canonical names and aliases. Similar names remain separate unless their normalized names or aliases actually collide.
- Coordinate sources and verification states are retained. The five supplied pins remain provisional; other locations keep empty coordinates until verified.
- See [docs/database.md](docs/database.md) and [docs/security.md](docs/security.md) for database and authentication details.
