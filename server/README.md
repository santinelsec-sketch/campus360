# Campus360 Server

This service owns commercial data and never receives the local school SQLite database.

## Responsibilities

- Users, sessions and secure email activation links
- Establishments, plans, subscriptions and licenses
- Payment intents and provider webhooks
- Resend email delivery
- Supabase-backed synchronization of school data for the Windows and Android apps

The Electron client should call this service over HTTPS only. `RESEND_API_KEY`, database credentials and payment provider credentials must remain on the server.

## Production configuration

```env
SERVER_PORT=8443
DATABASE_URL=postgres://user:password@localhost:5432/campus360
RESEND_API_KEY=replace_on_server_only
RESEND_FROM=Campus360 <no-reply@campus360.example>
PUBLIC_APP_URL=https://app.campus360.example
LICENSE_SIGNING_KEY_FILE=/run/secrets/campus360-license-signing-key.pem
```

Never commit a real `.env` or any value above containing a secret.

## Windows/Android synchronization

The sync API at `POST /api/sync/push` and `POST /api/sync/pull` uses the
existing Campus360 Supabase project. Configure these variables on the API
server only:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
SYNC_CURSOR_SECRET=at_least_32_random_characters
```

The sync API accepts these standard Next.js variable names directly; it also
supports `SUPABASE_URL` and `SUPABASE_ANON_KEY` as aliases. It checks the
signed-in user's profile under RLS, and its restricted RPCs recheck `auth.uid()`,
role, account status, and establishment before accessing data. These routes do
not need a service-role key.

Keep `SYNC_CURSOR_SECRET` only in the API server's environment; do not put it
in the Windows installer, Android application, or renderer/preload code.
Apply [`docs/cloud-sync-migration.sql`](../docs/cloud-sync-migration.sql)
to a staging Supabase project first. The migration adds change tracking for
grades and attendance and atomic, tenant-checked RPCs for classes, students,
and subjects. Review the existing Supabase schema and RLS policies before
applying it; the API does not deploy migrations automatically.

The Electron app stores local records in SQLite and queues legacy records as
pending during its migration. Once an authenticated administrator opens the
updated app, it pushes pending classes, subjects, and students and periodically
pulls portal grades and attendance. Failed/offline batches remain pending for
retry. Android must read from the same Supabase project and establishment.
Keep the desktop runtime's `SYNC_ENABLED` unset or set it to `true`; setting it
to `false` explicitly disables the automatic sync worker.

## Database

Apply `server/schema.sql` to a PostgreSQL database. All payment and webhook operations must use the unique constraints and idempotency keys defined there.

## Email activation rules

The API must generate a 32-byte random activation token, store only its SHA-256 hash, expire it after 15 minutes, invalidate previous tokens, and mark it used atomically. Rate-limit by IP and normalized email. Account creation and resend responses must stay generic to prevent account enumeration. The token must never be logged or rendered back to the user.

## Payment rules

Prices and durations are selected by server-side plan IDs. The client cannot submit an amount, duration, paid status, or activation status. A provider webhook is accepted only after signature verification, timestamp/replay checks, and an idempotent transaction update.
