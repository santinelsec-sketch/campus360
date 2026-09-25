/**
 * Routes : /api/v1/payment-requests
 *
 * Système de paiement MANUEL Campus360.
 * Aucun appel vers CinetPay, Airtel API ou Moov API.
 * L'approbation est effectuée manuellement par un administrateur Campus360.
 *
 * SÉCURITÉ :
 *  - amount calculé côté serveur d'après `plan` — jamais accepté du client.
 *  - expiresAt calculé côté serveur d'après `plan` — jamais accepté du client.
 *  - Seul un utilisateur avec role = 'CAMPUS360_ADMIN' peut approuver/rejeter.
 *  - Les preuves de paiement sont stockées avec un nom opaque et non exposées publiquement.
 */

import express, { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { query } from '../database/connection';
import { requireAuth, AuthenticatedRequest } from './auth';
import { v, validateBody } from '../utils/validation';
import { config } from '../config/environment';

export const paymentRequestRouter = express.Router();

// ── Constantes serveur – source de vérité pour montants et durées ─────────────

const PLAN_AMOUNTS: Record<string, number> = {
  monthly: 5000,
  half_year: 30000,
  annual: 60000,
};

const PLAN_DAYS: Record<string, number> = {
  monthly: 30,
  half_year: 180,
  annual: 365,
};

// ── Répertoire de stockage des preuves ────────────────────────────────────────

const PROOFS_DIR = process.env.PROOF_UPLOAD_DIR
  ? path.resolve(process.env.PROOF_UPLOAD_DIR)
  : path.resolve(__dirname, '../../data/proofs');

function ensureProofsDir(): void {
  if (!fs.existsSync(PROOFS_DIR)) {
    fs.mkdirSync(PROOFS_DIR, { recursive: true });
  }
}

// Types MIME autorisés pour les preuves de paiement
const ALLOWED_PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 Mo

// ── Helpers ───────────────────────────────────────────────────────────────────

async function getEstablishmentId(userId: string): Promise<string | null> {
  const result = await query<{ id: string }>(
    'SELECT id FROM establishments WHERE owner_user_id = $1 LIMIT 1',
    [userId],
  );
  return result.rows[0]?.id ?? null;
}

async function getUserRole(userId: string): Promise<string | null> {
  const result = await query<{ role: string }>(
    'SELECT role FROM users WHERE id = $1 LIMIT 1',
    [userId],
  );
  return result.rows[0]?.role ?? null;
}

async function writeAuditLog(
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await query(
    `INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), actorUserId, action, targetType, targetId, metadata ? JSON.stringify(metadata) : null],
  );
}

/** Middleware : rejette si l'utilisateur n'est pas CAMPUS360_ADMIN */
async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = (req as AuthenticatedRequest).authUserId;
  const role = await getUserRole(userId);
  if (role !== 'CAMPUS360_ADMIN') {
    res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Accès réservé aux administrateurs Campus360' },
    });
    return;
  }
  next();
}

// ── Schémas de validation ─────────────────────────────────────────────────────

const createRequestSchema = v.object({
  plan: v.string().enum(['monthly', 'half_year', 'annual']),
  provider: v.string().enum(['AIRTEL_MONEY', 'MOOV_MONEY']),
  payerPhone: v.string().min(6).max(20),
  transactionReference: v.string().min(3).max(100).optional(),
});

const submitProofSchema = v.object({
  transactionReference: v.string().min(3).max(100),
  payerPhone: v.string().min(6).max(20),
  // proof est envoyé comme base64 JSON field ou via multipart géré manuellement
  proofBase64: v.string().min(10).optional(),
  proofMimeType: v.string().optional(),
});

const rejectSchema = v.object({
  reason: v.string().min(5).max(500),
});

// ── POST /api/v1/payment-requests ─────────────────────────────────────────────
// Crée une demande PENDING. Le montant est imposé par le serveur.

paymentRequestRouter.post(
  '/',
  requireAuth,
  validateBody(createRequestSchema),
  async (req: Request, res: Response): Promise<void> => {
    const userId = (req as AuthenticatedRequest).authUserId;

    const establishmentId = await getEstablishmentId(userId);
    if (!establishmentId) {
      res.status(404).json({
        success: false,
        error: { code: 'ESTABLISHMENT_NOT_FOUND', message: 'Établissement introuvable' },
      });
      return;
    }

    const { plan, provider, payerPhone, transactionReference } = req.body as {
      plan: string;
      provider: string;
      payerPhone: string;
      transactionReference?: string;
    };

    // Montant calculé côté serveur — le client ne peut pas influencer la valeur.
    const amount = PLAN_AMOUNTS[plan];
    if (!amount) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_PLAN', message: 'Plan non reconnu' },
      });
      return;
    }

    // Vérifier qu'il n'existe pas déjà une demande PENDING pour cet établissement
    const existingPending = await query(
      `SELECT id FROM payment_requests WHERE establishment_id = $1 AND status = 'PENDING' LIMIT 1`,
      [establishmentId],
    );
    if (existingPending.rows.length > 0) {
      res.status(409).json({
        success: false,
        error: {
          code: 'PENDING_REQUEST_EXISTS',
          message: 'Une demande de paiement est déjà en attente. Veuillez attendre son traitement ou l\'annuler.',
        },
      });
      return;
    }

    const id = randomUUID();
    await query(
      `INSERT INTO payment_requests
         (id, establishment_id, user_id, plan, amount, currency, provider, payer_phone, transaction_reference, status)
       VALUES ($1, $2, $3, $4, $5, 'XAF', $6, $7, $8, 'PENDING')`,
      [id, establishmentId, userId, plan, amount, provider, payerPhone, transactionReference ?? null],
    );

    // Instructions d'utilisation selon le provider
    const providerInstructions =
      provider === 'AIRTEL_MONEY'
        ? `Composez *555# et sélectionnez "Payer une facture". Entrez le code marchand Campus360 et le montant de ${amount.toLocaleString('fr-FR')} FCFA.`
        : `Composez *155# et sélectionnez "Paiement marchand". Entrez le code Campus360 et payez ${amount.toLocaleString('fr-FR')} FCFA.`;

    res.status(201).json({
      success: true,
      data: {
        id,
        plan,
        amount,
        currency: 'XAF',
        provider,
        status: 'PENDING',
        durationDays: PLAN_DAYS[plan],
        instructions: {
          text: providerInstructions,
          nextStep: 'Après le paiement, soumettez votre référence de transaction et une capture d\'écran via PATCH /api/v1/payment-requests/' + id + '/proof',
        },
      },
    });
  },
);

// ── GET /api/v1/payment-requests ──────────────────────────────────────────────
// Liste les demandes. Admin : toutes. Établissement : les siennes.

paymentRequestRouter.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as AuthenticatedRequest).authUserId;
  const role = await getUserRole(userId);

  let rows: any[];

  if (role === 'CAMPUS360_ADMIN') {
    const result = await query(
      `SELECT pr.*, e.name AS establishment_name
         FROM payment_requests pr
         JOIN establishments e ON e.id = pr.establishment_id
        ORDER BY pr.created_at DESC`,
    );
    rows = result.rows;
  } else {
    const establishmentId = await getEstablishmentId(userId);
    if (!establishmentId) {
      res.status(404).json({
        success: false,
        error: { code: 'ESTABLISHMENT_NOT_FOUND', message: 'Établissement introuvable' },
      });
      return;
    }
    const result = await query(
      `SELECT pr.*
         FROM payment_requests pr
        WHERE pr.establishment_id = $1
        ORDER BY pr.created_at DESC`,
      [establishmentId],
    );
    rows = result.rows;
  }

  res.status(200).json({ success: true, data: rows });
});

// ── GET /api/v1/payment-requests/:id ─────────────────────────────────────────

paymentRequestRouter.get('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as AuthenticatedRequest).authUserId;
  const role = await getUserRole(userId);
  const { id } = req.params;

  const result = await query(
    `SELECT pr.*, e.name AS establishment_name
       FROM payment_requests pr
       JOIN establishments e ON e.id = pr.establishment_id
      WHERE pr.id = $1`,
    [id],
  );

  if (result.rows.length === 0) {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Demande de paiement introuvable' },
    });
    return;
  }

  const row = result.rows[0] as any;

  // Un utilisateur non-admin ne peut voir que ses propres demandes
  if (role !== 'CAMPUS360_ADMIN') {
    const establishmentId = await getEstablishmentId(userId);
    if (row.establishment_id !== establishmentId) {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Accès refusé' },
      });
      return;
    }
  }

  res.status(200).json({ success: true, data: row });
});

// ── PATCH /api/v1/payment-requests/:id/proof ─────────────────────────────────
// Soumet la preuve de paiement (base64) + référence transaction.
// Accessible par l'établissement propriétaire uniquement.

paymentRequestRouter.patch(
  '/:id/proof',
  requireAuth,
  validateBody(submitProofSchema),
  async (req: Request, res: Response): Promise<void> => {
    const userId = (req as AuthenticatedRequest).authUserId;
    const { id } = req.params;

    const establishmentId = await getEstablishmentId(userId);
    if (!establishmentId) {
      res.status(404).json({
        success: false,
        error: { code: 'ESTABLISHMENT_NOT_FOUND', message: 'Établissement introuvable' },
      });
      return;
    }

    const result = await query(
      `SELECT * FROM payment_requests WHERE id = $1 AND establishment_id = $2`,
      [id, establishmentId],
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Demande introuvable ou accès refusé' },
      });
      return;
    }

    const pr = result.rows[0] as any;

    if (pr.status !== 'PENDING') {
      res.status(409).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: 'Seules les demandes PENDING peuvent être mises à jour' },
      });
      return;
    }

    const { transactionReference, payerPhone, proofBase64, proofMimeType } = req.body as {
      transactionReference: string;
      payerPhone: string;
      proofBase64?: string;
      proofMimeType?: string;
    };

    let proofUrl: string | null = pr.proof_url ?? null;

    // Traiter la preuve base64 si fournie
    if (proofBase64 && proofMimeType) {
      if (!ALLOWED_PROOF_TYPES.includes(proofMimeType)) {
        res.status(400).json({
          success: false,
          error: { code: 'INVALID_PROOF_TYPE', message: 'Type de fichier non autorisé. Utilisez JPEG, PNG, WEBP ou PDF.' },
        });
        return;
      }

      const buf = Buffer.from(proofBase64, 'base64');
      if (buf.length > MAX_PROOF_BYTES) {
        res.status(400).json({
          success: false,
          error: { code: 'PROOF_TOO_LARGE', message: 'Fichier de preuve trop volumineux (max 5 Mo)' },
        });
        return;
      }

      ensureProofsDir();
      const ext = proofMimeType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'bin';
      const opaqueName = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
      const filePath = path.join(PROOFS_DIR, opaqueName);
      fs.writeFileSync(filePath, buf);

      // On stocke le chemin interne — jamais exposé directement
      proofUrl = `proofs/${opaqueName}`;
    }

    await query(
      `UPDATE payment_requests
          SET transaction_reference = $1, payer_phone = $2, proof_url = $3, updated_at = now()
        WHERE id = $4`,
      [transactionReference, payerPhone, proofUrl, id],
    );

    res.status(200).json({
      success: true,
      data: { id, status: 'PENDING', message: 'Preuve soumise. Un administrateur examinera votre demande.' },
    });
  },
);

// ── POST /api/v1/payment-requests/:id/approve ────────────────────────────────
// Approuve manuellement une demande. CAMPUS360_ADMIN uniquement.
// Active/prolonge l'abonnement et la licence côté serveur.

paymentRequestRouter.post(
  '/:id/approve',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const adminUserId = (req as AuthenticatedRequest).authUserId;
    const { id } = req.params;

    // 1. Vérifier que la demande existe
    const prResult = await query(
      `SELECT * FROM payment_requests WHERE id = $1`,
      [id],
    );

    if (prResult.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Demande de paiement introuvable' },
      });
      return;
    }

    const pr = prResult.rows[0] as any;

    // 2. Vérifier qu'elle est PENDING (empêche double approbation)
    if (pr.status !== 'PENDING') {
      res.status(409).json({
        success: false,
        error: {
          code: 'INVALID_STATUS',
          message: `La demande est déjà en statut ${pr.status}. Impossible d'approuver.`,
        },
      });
      return;
    }

    const { establishment_id: establishmentId, plan, user_id: ownerId } = pr;

    // 3 & 7. Calculer expiresAt côté serveur uniquement d'après le plan
    const durationDays = PLAN_DAYS[plan];
    if (!durationDays) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_PLAN', message: 'Plan non reconnu dans la demande' },
      });
      return;
    }

    // Vérifier l'abonnement actif existant pour prolonger (au lieu d'écraser)
    const existingSubResult = await query(
      `SELECT id, expires_at, status FROM subscriptions
        WHERE establishment_id = $1 AND status = 'active'
        ORDER BY expires_at DESC LIMIT 1`,
      [establishmentId],
    );

    const nowMs = Date.now();
    let startsAt: Date;

    if (existingSubResult.rows.length > 0) {
      const existingSub = existingSubResult.rows[0] as any;
      const existingExpiry = new Date(existingSub.expires_at);
      // Si l'abonnement actuel est toujours valide, prolonger depuis sa date d'expiration
      startsAt = existingExpiry.getTime() > nowMs ? existingExpiry : new Date(nowMs);
    } else {
      startsAt = new Date(nowMs);
    }

    const expiresAt = new Date(startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000);

    // Tout se fait dans une transaction atomique
    try {
      await query('BEGIN');

      // 3. Enregistrer reviewedBy / reviewedAt / statut APPROVED sur payment_request
      await query(
        `UPDATE payment_requests
            SET status = 'APPROVED', reviewed_at = now(), reviewed_by = $1, updated_at = now()
          WHERE id = $2`,
        [adminUserId, id],
      );

      // 4. Créer une entrée payment PAID (liée à la demande)
      const paymentId = randomUUID();
      await query(
        `INSERT INTO payments
           (id, user_id, establishment_id, plan_id, provider, provider_reference, amount, currency, status, idempotency_key, paid_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'XAF', 'paid', $8, now())`,
        [
          paymentId,
          ownerId,
          establishmentId,
          plan,
          pr.provider,
          pr.transaction_reference,
          pr.amount,
          `manual-approval:${id}`,
        ],
      );

      // 5. Activer ou prolonger l'abonnement
      // Désactiver les anciens abonnements actifs
      await query(
        `UPDATE subscriptions SET status = 'expired' WHERE establishment_id = $1 AND status = 'active'`,
        [establishmentId],
      );

      const subscriptionId = randomUUID();
      await query(
        `INSERT INTO subscriptions
           (id, user_id, establishment_id, plan_id, payment_id, status, starts_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, 'active', $6, $7)`,
        [subscriptionId, ownerId, establishmentId, plan, paymentId, startsAt.toISOString(), expiresAt.toISOString()],
      );

      // 6. Activer ou prolonger la licence
      // Désactiver les anciennes licences actives
      await query(
        `UPDATE licenses SET status = 'expired' WHERE establishment_id = $1 AND status = 'active'`,
        [establishmentId],
      );

      const licenseKeyId = `LIC-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
      const licenseId = randomUUID();
      await query(
        `INSERT INTO licenses
           (id, user_id, establishment_id, license_key_id, plan_id, status, payment_status, starts_at, expires_at, activated_at)
         VALUES ($1, $2, $3, $4, $5, 'active', 'confirmed', $6, $7, now())`,
        [licenseId, ownerId, establishmentId, licenseKeyId, plan, startsAt.toISOString(), expiresAt.toISOString()],
      );

      // Mettre à jour le statut du compte utilisateur vers ACTIVE
      await query(
        `UPDATE users SET status = 'ACTIVE', updated_at = now() WHERE id = $1`,
        [ownerId],
      );

      // 8. Écrire l'audit (dans la transaction)
      const auditId = randomUUID();
      await query(
        `INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata)
         VALUES ($1, $2, 'PAYMENT_REQUEST_APPROVED', 'payment_request', $3, $4)`,
        [
          auditId,
          adminUserId,
          id,
          JSON.stringify({
            plan,
            amount: pr.amount,
            provider: pr.provider,
            establishmentId,
            paymentId,
            subscriptionId,
            licenseId,
            licenseKeyId,
            startsAt: startsAt.toISOString(),
            expiresAt: expiresAt.toISOString(),
          }),
        ],
      );

      await query('COMMIT');

      res.status(200).json({
        success: true,
        data: {
          paymentRequestId: id,
          status: 'APPROVED',
          paymentId,
          subscriptionId,
          licenseId,
          licenseKeyId,
          plan,
          startsAt: startsAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          durationDays,
          message: 'Paiement approuvé. Abonnement et licence activés.',
        },
      });
    } catch (err) {
      await query('ROLLBACK');
      console.error('[PaymentRequest Approve Error]', err);
      res.status(500).json({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Erreur lors de l\'approbation du paiement' },
      });
    }
  },
);

// ── POST /api/v1/payment-requests/:id/reject ─────────────────────────────────
// Rejette une demande. CAMPUS360_ADMIN uniquement.

paymentRequestRouter.post(
  '/:id/reject',
  requireAuth,
  requireAdmin,
  validateBody(rejectSchema),
  async (req: Request, res: Response): Promise<void> => {
    const adminUserId = (req as AuthenticatedRequest).authUserId;
    const { id } = req.params;
    const { reason } = req.body as { reason: string };

    const prResult = await query(`SELECT * FROM payment_requests WHERE id = $1`, [id]);

    if (prResult.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Demande de paiement introuvable' },
      });
      return;
    }

    const pr = prResult.rows[0] as any;

    if (pr.status !== 'PENDING') {
      res.status(409).json({
        success: false,
        error: {
          code: 'INVALID_STATUS',
          message: `La demande est déjà en statut ${pr.status}. Impossible de rejeter.`,
        },
      });
      return;
    }

    try {
      await query('BEGIN');

      await query(
        `UPDATE payment_requests
            SET status = 'REJECTED', reviewed_at = now(), reviewed_by = $1,
                rejection_reason = $2, updated_at = now()
          WHERE id = $3`,
        [adminUserId, reason, id],
      );

      // Audit
      const auditId = randomUUID();
      await query(
        `INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata)
         VALUES ($1, $2, 'PAYMENT_REQUEST_REJECTED', 'payment_request', $3, $4)`,
        [
          auditId,
          adminUserId,
          id,
          JSON.stringify({ reason, establishmentId: pr.establishment_id }),
        ],
      );

      await query('COMMIT');

      res.status(200).json({
        success: true,
        data: {
          paymentRequestId: id,
          status: 'REJECTED',
          reason,
          message: 'Demande rejetée.',
        },
      });
    } catch (err) {
      await query('ROLLBACK');
      console.error('[PaymentRequest Reject Error]', err);
      res.status(500).json({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Erreur lors du rejet' },
      });
    }
  },
);

// ── POST /api/v1/payment-requests/:id/cancel ─────────────────────────────────
// Annule une demande PENDING par l'établissement lui-même.

paymentRequestRouter.post(
  '/:id/cancel',
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const userId = (req as AuthenticatedRequest).authUserId;
    const { id } = req.params;

    const establishmentId = await getEstablishmentId(userId);
    if (!establishmentId) {
      res.status(404).json({
        success: false,
        error: { code: 'ESTABLISHMENT_NOT_FOUND', message: 'Établissement introuvable' },
      });
      return;
    }

    const prResult = await query(
      `SELECT * FROM payment_requests WHERE id = $1 AND establishment_id = $2`,
      [id, establishmentId],
    );

    if (prResult.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Demande introuvable ou accès refusé' },
      });
      return;
    }

    const pr = prResult.rows[0] as any;

    if (pr.status !== 'PENDING') {
      res.status(409).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: 'Seules les demandes PENDING peuvent être annulées' },
      });
      return;
    }

    await query(
      `UPDATE payment_requests SET status = 'CANCELLED', updated_at = now() WHERE id = $1`,
      [id],
    );

    res.status(200).json({
      success: true,
      data: { paymentRequestId: id, status: 'CANCELLED' },
    });
  },
);
