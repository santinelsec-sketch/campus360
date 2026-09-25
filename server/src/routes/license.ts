import express, { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { query } from '../database/connection';
import { requireAuth, AuthenticatedRequest } from './auth';
import { v, validateBody } from '../utils/validation';
import { config } from '../config/environment';

export const licenseRouter = express.Router();
export const subscriptionRouter = express.Router();

const installationSchema = v.object({
  installationId: v.string().min(8).max(128),
  appVersion: v.string().min(1).max(50),
});

const renewalSchema = v.object({
  planId: v.string().enum(['monthly', 'half_year', 'annual']),
  installationId: v.string().min(8).max(128),
  appVersion: v.string().min(1).max(50),
});

const PLAN_DAYS: Record<string, number> = { monthly: 30, half_year: 180, annual: 365 };

function accountStatus(status: string, expiresAt: Date | string | null): string {
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now() && status === 'ACTIVE') {
    return 'EXPIRED';
  }
  return status;
}

function paymentStatus(status: string | null | undefined): string {
  return (status ?? 'pending').toUpperCase();
}

async function getEstablishmentId(userId: string): Promise<string | null> {
  const result = await query<{ id: string }>(
    'SELECT id FROM establishments WHERE owner_user_id = $1 LIMIT 1',
    [userId],
  );
  return result.rows[0]?.id ?? null;
}

async function touchInstallation(establishmentId: string, installationId: string, appVersion: string): Promise<void> {
  await query(
    `INSERT INTO installations (installation_id, establishment_id, app_version, last_seen_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (installation_id) DO UPDATE SET establishment_id = EXCLUDED.establishment_id,
       app_version = EXCLUDED.app_version, last_seen_at = now()`,
    [installationId, establishmentId, appVersion],
  );
}

async function readLicense(establishmentId: string) {
  const result = await query(
    `SELECT l.license_key_id AS license_id, l.establishment_id, l.plan_id,
            l.status, l.payment_status, l.starts_at, l.expires_at, l.activated_at
       FROM licenses l
      WHERE l.establishment_id = $1
      ORDER BY l.created_at DESC
      LIMIT 1`,
    [establishmentId],
  );
  const row = result.rows[0] as any;
  if (!row) return null;

  return {
    licenseId: row.license_id,
    establishmentId: row.establishment_id,
    plan: row.plan_id,
    status: accountStatus(String(row.status).toUpperCase(), row.expires_at),
    paymentStatus: paymentStatus(row.payment_status),
    startsAt: new Date(row.starts_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
    activatedAt: row.activated_at ? new Date(row.activated_at).toISOString() : null,
  };
}

// GET /api/v1/license - source officielle de vérité pour Windows.
licenseRouter.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as AuthenticatedRequest).authUserId;
  const establishmentId = await getEstablishmentId(userId);
  if (!establishmentId) {
    res.status(404).json({ success: false, error: { code: 'ESTABLISHMENT_NOT_FOUND', message: 'Établissement introuvable' } });
    return;
  }

  const installation = {
    installationId: req.headers['x-installation-id'],
    appVersion: req.headers['x-client-version'],
  };
  if (typeof installation.installationId === 'string' && typeof installation.appVersion === 'string') {
    await touchInstallation(establishmentId, installation.installationId, installation.appVersion);
  }

  const license = await readLicense(establishmentId);
  if (!license) {
    res.status(404).json({ success: false, error: { code: 'LICENSE_NOT_FOUND', message: 'Aucune licence active ou historique' } });
    return;
  }

  res.status(200).json({ success: true, data: { ...license, serverTime: new Date().toISOString() } });
});

// GET /api/v1/subscription - lecture seule côté Windows.
subscriptionRouter.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as AuthenticatedRequest).authUserId;
  const establishmentId = await getEstablishmentId(userId);
  if (!establishmentId) {
    res.status(404).json({ success: false, error: { code: 'ESTABLISHMENT_NOT_FOUND', message: 'Établissement introuvable' } });
    return;
  }

  const result = await query(
    `SELECT s.plan_id, s.status, s.starts_at, s.expires_at, p.status AS payment_status
       FROM subscriptions s
       JOIN payments p ON p.id = s.payment_id
      WHERE s.establishment_id = $1
      ORDER BY s.created_at DESC LIMIT 1`,
    [establishmentId],
  );
  const row = result.rows[0] as any;
  if (!row) {
    res.status(404).json({ success: false, error: { code: 'SUBSCRIPTION_NOT_FOUND', message: 'Aucun abonnement trouvé' } });
    return;
  }

  const expired = new Date(row.expires_at).getTime() <= Date.now();
  res.status(200).json({ success: true, data: {
    plan: row.plan_id,
    status: expired && row.status === 'active' ? 'EXPIRED' : String(row.status).toUpperCase(),
    startsAt: new Date(row.starts_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
    paymentStatus: paymentStatus(row.payment_status),
    canUse: !expired && row.status === 'active' && row.payment_status === 'paid',
  } });
});

// POST /api/v1/subscription/renew - prépare une demande, sans simuler un paiement.
subscriptionRouter.post('/renew', requireAuth, validateBody(renewalSchema), async (req: Request, res: Response): Promise<void> => {
  const userId = (req as AuthenticatedRequest).authUserId;
  const establishmentId = await getEstablishmentId(userId);
  if (!establishmentId) {
    res.status(404).json({ success: false, error: { code: 'ESTABLISHMENT_NOT_FOUND', message: 'Établissement introuvable' } });
    return;
  }

  const { planId, installationId, appVersion } = req.body as { planId: string; installationId: string; appVersion: string };
  await touchInstallation(establishmentId, installationId, appVersion);
  const paymentId = randomUUID();
  const amountByPlan: Record<string, number> = { monthly: 5000, half_year: 30000, annual: 60000 };
  await query(
    `INSERT INTO payments (id, user_id, establishment_id, plan_id, provider, amount, currency, status, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, 'XAF', 'pending', $7)`,
    [paymentId, userId, establishmentId, planId, 'official-site', amountByPlan[planId], `renewal:${paymentId}`],
  );
  res.status(202).json({ success: true, data: {
    paymentId,
    plan: planId,
    durationDays: PLAN_DAYS[planId],
    status: 'PENDING',
    checkoutUrl: `${config.publicAppUrl}/abonnement?paymentId=${encodeURIComponent(paymentId)}&plan=${encodeURIComponent(planId)}`,
    message: 'Paiement à finaliser sur le site officiel Campus360. Le serveur activera la licence après confirmation du fournisseur.',
  } });
});