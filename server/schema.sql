-- Campus360 Central PostgreSQL Schema
-- Migration: 001_initial_schema.sql
-- Description: Core tables for users, establishments, and prepared schema for activation, plans, payments, subscriptions, licenses

-- Extension pgcrypto pour gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Table des utilisateurs (comptes centraux)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'PENDING_EMAIL' CHECK (
    status IN (
      'PENDING_EMAIL',
      'EMAIL_CONFIRMED',
      'PENDING_PAYMENT',
      'PAYMENT_CONFIRMED',
      'ACTIVE',
      'EXPIRED',
      'SUSPENDED',
      'CANCELLED'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index pour recherche rapide par email
CREATE INDEX IF NOT EXISTS users_email_idx ON users (email);
CREATE INDEX IF NOT EXISTS users_status_idx ON users (status);

-- 2. Table des établissements
CREATE TABLE IF NOT EXISTS establishments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('COLLEGE', 'LYCEE')),
  address TEXT,
  phone TEXT,
  school_year TEXT,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS establishments_owner_idx ON establishments (owner_user_id);

-- 3. Table des jetons d'activation email (préparée pour prochaine étape)
CREATE TABLE IF NOT EXISTS email_activation_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_activation_tokens_user_created_idx
  ON email_activation_tokens (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS email_activation_tokens_hash_idx
  ON email_activation_tokens (token_hash);

-- 4. Table des plans tarifaires (préparée pour prochaine étape)
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  duration_days INTEGER NOT NULL CHECK (duration_days IN (30, 180, 365)),
  price_xaf INTEGER NOT NULL CHECK (price_xaf IN (5000, 30000, 60000)),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Plans prédéfinis autorisés par le serveur
INSERT INTO plans (id, name, duration_days, price_xaf) VALUES
  ('monthly', '1 mois', 30, 5000),
  ('half_year', '6 mois', 180, 30000),
  ('annual', '12 mois', 365, 60000)
ON CONFLICT (id) DO NOTHING;

-- 5. Table des paiements (préparée pour prochaine étape)
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  establishment_id UUID NOT NULL REFERENCES establishments(id) ON DELETE RESTRICT,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  provider TEXT NOT NULL,
  provider_reference TEXT,
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'XAF' CHECK (currency = 'XAF'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  idempotency_key TEXT NOT NULL UNIQUE,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_reference_idx
  ON payments (provider, provider_reference) WHERE provider_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments (user_id);
CREATE INDEX IF NOT EXISTS payments_establishment_idx ON payments (establishment_id);

-- 6. Table des abonnements (préparée pour prochaine étape)
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  establishment_id UUID NOT NULL REFERENCES establishments(id) ON DELETE RESTRICT,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id),
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'suspended', 'cancelled')),
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscriptions_user_idx ON subscriptions (user_id);
CREATE INDEX IF NOT EXISTS subscriptions_establishment_idx ON subscriptions (establishment_id);

-- 7. Table des licences signées cryptographiquement (préparée pour prochaine étape)
CREATE TABLE IF NOT EXISTS licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  establishment_id UUID NOT NULL REFERENCES establishments(id) ON DELETE RESTRICT,
  license_key_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'suspended', 'cancelled')),
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  last_validation_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS licenses_user_idx ON licenses (user_id);
CREATE INDEX IF NOT EXISTS licenses_establishment_idx ON licenses (establishment_id);

-- 8. Table des événements de webhook de paiement (idempotence)
CREATE TABLE IF NOT EXISTS payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_events_payment_idx ON payment_events (payment_id);
