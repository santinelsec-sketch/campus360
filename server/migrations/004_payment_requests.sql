-- Migration: 004_payment_requests.sql
-- Description: Demandes de paiement manuel (Airtel Money / Moov Money)
--              et table d'audit pour les actions administrateur.

-- ── Table principale des demandes de paiement manuel ─────────────────────────
CREATE TABLE IF NOT EXISTS payment_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id     UUID NOT NULL REFERENCES establishments(id) ON DELETE RESTRICT,
  user_id              UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  plan                 TEXT NOT NULL CHECK (plan IN ('monthly', 'half_year', 'annual')),
  amount               INTEGER NOT NULL,        -- calculé côté serveur, jamais accepté du client
  currency             TEXT NOT NULL DEFAULT 'XAF' CHECK (currency = 'XAF'),
  provider             TEXT NOT NULL CHECK (provider IN ('AIRTEL_MONEY', 'MOOV_MONEY')),
  payer_phone          TEXT,
  transaction_reference TEXT,
  proof_url            TEXT,                    -- chemin sécurisé, jamais exposé directement
  status               TEXT NOT NULL DEFAULT 'PENDING'
                         CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  submitted_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at          TIMESTAMPTZ,
  reviewed_by          UUID REFERENCES users(id),
  rejection_reason     TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_requests_establishment_idx
  ON payment_requests (establishment_id);
CREATE INDEX IF NOT EXISTS payment_requests_user_idx
  ON payment_requests (user_id);
CREATE INDEX IF NOT EXISTS payment_requests_status_idx
  ON payment_requests (status);

-- ── Table d'audit des opérations admin ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id  UUID NOT NULL REFERENCES users(id),
  action         TEXT NOT NULL,
  target_type    TEXT NOT NULL,     -- 'payment_request', 'subscription', 'license', etc.
  target_id      UUID NOT NULL,
  metadata       JSONB,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_actor_idx   ON audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS audit_logs_target_idx  ON audit_logs (target_type, target_id);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs (created_at DESC);

-- ── Colonne role sur la table users (si pas encore présente) ─────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'USER'
  CHECK (role IN ('USER', 'CAMPUS360_ADMIN'));
