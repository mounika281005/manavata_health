# Database and migration notes

## Provisioning

The app uses PostgreSQL with Prisma 7 and the `@prisma/adapter-pg` driver adapter. Set `DATABASE_URL` in a server-only `.env` file. The checked-in migration was generated from `prisma/schema.prisma` and contains an initial relational structure for accounts and permissions, sessions, village locations and aliases, health centres, camps and assignments, patients and identifiers, visits and case sheets, reports, attendance and corrections, files, notifications, calendar events, tasks, imports, settings and audit entries.

Apply it to a provisioned database with `npm run db:migrate` during development or `npm run db:deploy` in deployment. Seed master roles, permissions and the approved village list using `npm run db:seed`. The seed is intentionally non-destructive for existing location records and does not add operational examples.

The current workspace did not include PostgreSQL credentials or an available database. The migration is generated and schema-validated, not applied. Run migrations and the seed in the target environment before enabling live APIs.

## Location invariants

- Canonical village names use `Village.normalizedName`; aliases use `VillageAlias`; `VillageNameKey` holds a single unique namespace across both to prevent canonical/alias collisions.
- `Village.healthCentreId` is nullable. A village is not automatically treated as a health centre.
- Latitude and longitude are nullable together. The migration also checks geographic bounds and prevents a verified location from having missing coordinates.
- The API requires a reason and appends a `VillageCoordinateAudit` record whenever coordinates change.
- Seed data has 45 approved locations. The known provisional map pins remain provisional and all other unknown coordinates stay null.

## First administrator

Set `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_NAME` and `INITIAL_ADMIN_PASSWORD` only in the deployment environment used for the first seed. The password must be at least 14 characters. The seed hashes it with scrypt and will not reset the password of an existing account. Remove the bootstrap secret after provisioning.
