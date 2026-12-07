# Health centres and 2026 schedules

The Health Centres page uses the existing `HealthCentre` model and keeps it separate from `Village`. Village association remains optional. The page reads public active centre and schedule records from `/api/health-centres/public`; admin APIs require `masters:manage` and write audit entries.

## Source workbook

`src/data/reference/Manavata health centres 2026.xlsx` is the supplied source workbook. The adjacent `.source.json` retains its non-empty cell values from both sheets for review and repeatable seeding.

- English: 68 schedule rows across 43 exact source names. English display names, mandals, week labels and source time strings are retained. Times are also parsed for filters and displayed in 12-hour format.
- Telugu: 46 source rows. Telugu strings, original row numbers, one repeated serial and two blank serials are retained. The sheet differs in names, mandals, recurring frequencies and timings; records are not paired with English entries or used to populate Telugu centre names automatically.
- GPS coordinates, district data and translations are not inferred. Centre locations remain `needs_verification`; verified markers require administrator-confirmed coordinates.
- The public page shows Telugu source rows separately for review. Workbook preview compares rows sharing a serial for review only; that comparison never links or merges records. Rows whose frequency/time format cannot be parsed remain source records and do not become schedules.

## Database rollout

The additive migration is `prisma/migrations/202612070001_health_centre_schedules/migration.sql`. It adds centre metadata, schedule rows and workbook/source-row history with coordinate and time-range checks. It does not replace the village master or delete existing records.

Before applying this migration to a real database, take and verify a database backup. Then apply the migration and run `npm run db:seed` to add the 68 English schedules and original English/Telugu source rows. This workspace has no `.env`/`DATABASE_URL`, so no migration, seed or database write has been applied here. Database persistence and authenticated admin changes need verification after connecting PostgreSQL.

The seed uses upserts and does not update existing administrator-managed health-centre records or schedules. It records Telugu source lines as `needs_human_review` without attaching them to English centres.
