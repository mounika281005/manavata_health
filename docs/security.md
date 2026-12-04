# Security foundation

The initial live authentication routes are implemented in `src/app/api/auth` and `src/app/api/session`.

- Passwords are stored as scrypt hashes with random salts and compared using a timing-safe check.
- The browser receives a random opaque session token in an HTTP-only, SameSite=Lax cookie; PostgreSQL stores only its SHA-256 hash. Sessions expire and are checked against the active user record on requests.
- Sign-in failures are recorded. Eight recent failures for the same normalized email trigger a 15-minute throttle; account failures also apply a temporary lock.
- Mutating local API routes check the request origin. Village reads require `masters:read`; create and update require `masters:manage`. The API, not only the UI, enforces these permissions.
- Coordinate edits produce both a location-specific history entry and a general audit log entry.

This is an initial security layer, not a completed security review. Password reset delivery, user administration, global CSRF review, proxy configuration, secure file handling, audit retention, backup/restore and deployment hardening remain to be implemented and verified. Do not deploy the live mode until a real database, HTTPS, bootstrap credentials and operational secrets are configured.
