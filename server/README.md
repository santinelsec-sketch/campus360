# Campus360 Server

This service owns commercial data and never receives the local school SQLite database.

## Responsibilities

- Users, sessions and secure email activation links
- Establishments, plans, subscriptions and licenses
- Payment intents and provider webhooks
- Resend email delivery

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

## Database

Apply `server/schema.sql` to a PostgreSQL database. All payment and webhook operations must use the unique constraints and idempotency keys defined there.

## Email activation rules

The API must generate a 32-byte random activation token, store only its SHA-256 hash, expire it after 15 minutes, invalidate previous tokens, and mark it used atomically. Rate-limit by IP and normalized email. Account creation and resend responses must stay generic to prevent account enumeration. The token must never be logged or rendered back to the user.

## Payment rules

Prices and durations are selected by server-side plan IDs. The client cannot submit an amount, duration, paid status, or activation status. A provider webhook is accepted only after signature verification, timestamp/replay checks, and an idempotent transaction update.
