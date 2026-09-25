/**
 * payment-requests-ipc.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Handlers IPC pour le flux de paiement manuel Campus360.
 *   Renderer → contextBridge → IPC → [ce fichier] → campus360ApiClient → HTTPS
 *
 * Canaux exposés :
 *   server:payment:create      POST /api/v1/payment-requests
 *   server:payment:list        GET  /api/v1/payment-requests
 *   server:payment:get         GET  /api/v1/payment-requests/:id
 *   server:payment:proof       PATCH /api/v1/payment-requests/:id/proof
 *   server:payment:cancel      POST /api/v1/payment-requests/:id/cancel
 *   server:payment:approve     POST /api/v1/payment-requests/:id/approve  (admin)
 *   server:payment:reject      POST /api/v1/payment-requests/:id/reject   (admin)
 *
 * Sécurité :
 *   - Le token Bearer n'est jamais transmis au Renderer.
 *   - Toute réponse contenant proof_url est nettoyée (chemin interne supprimé).
 */

import { ipcMain } from 'electron';
import serverSessionStore from './server-session-store';
import campus360ApiClient, { ApiError } from './campus360-api-client';

// ── Types de réponse publics (sans secret) ────────────────────────────────────

export interface PaymentRequestPublic {
  id: string;
  plan: string;
  amount: number;
  currency: string;
  provider: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  payerPhone?: string;
  transactionReference?: string;
  durationDays?: number;
  instructions?: {
    text: string;
    nextStep?: string;
  };
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  establishmentName?: string;
  // Champs d'approbation (admin)
  paymentId?: string;
  subscriptionId?: string;
  licenseId?: string;
  licenseKeyId?: string;
  startsAt?: string;
  expiresAt?: string;
}

// ── Helper : enveloppe IPC ────────────────────────────────────────────────────

function ok<T>(data: T) {
  return { success: true, data };
}

function fail(message: string, code?: string) {
  return { success: false, error: message, code };
}

function errorToFrench(err: unknown): { message: string; code?: string } {
  if (err instanceof ApiError) {
    return { message: err.message, code: err.code };
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes('econnrefused') || msg.includes('enotfound') || msg.includes('network')) {
      return {
        message: 'Serveur inaccessible. Vérifiez votre connexion internet.',
        code: 'NETWORK_ERROR',
      };
    }
    return { message: err.message };
  }
  return { message: 'Une erreur inattendue est survenue.' };
}

/** Supprime proof_url des objets avant de les renvoyer au Renderer. */
function sanitize(obj: Record<string, unknown>): Record<string, unknown> {
  const { proof_url, ...safe } = obj;
  return safe;
}

// ── Enregistrement des handlers ───────────────────────────────────────────────

export function registerPaymentRequestHandlers(): void {

  // ── server:payment:create ─────────────────────────────────────────────────
  ipcMain.handle('server:payment:create', async (_event, payload: unknown) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    if (
      typeof payload !== 'object' || payload === null ||
      typeof (payload as any).plan !== 'string' ||
      typeof (payload as any).provider !== 'string' ||
      typeof (payload as any).payerPhone !== 'string'
    ) {
      return fail('Paramètres de création invalides.', 'INVALID_PARAMS');
    }

    const { plan, provider, payerPhone, transactionReference } = payload as {
      plan: string;
      provider: string;
      payerPhone: string;
      transactionReference?: string;
    };

    try {
      const data = await campus360ApiClient.paymentRequestCreate(token, {
        plan,
        provider,
        payerPhone,
        transactionReference,
      });
      return ok(data);
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:payment:list ───────────────────────────────────────────────────
  ipcMain.handle('server:payment:list', async (_event) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    try {
      const data = await campus360ApiClient.paymentRequestList(token);
      // Nettoyer proof_url sur chaque entrée
      const sanitized = Array.isArray(data)
        ? data.map((item: Record<string, unknown>) => sanitize(item))
        : data;
      return ok(sanitized);
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:payment:get ────────────────────────────────────────────────────
  ipcMain.handle('server:payment:get', async (_event, payload: unknown) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    if (typeof payload !== 'object' || payload === null || typeof (payload as any).id !== 'string') {
      return fail('Identifiant de demande invalide.', 'INVALID_PARAMS');
    }

    const { id } = payload as { id: string };

    try {
      const data = await campus360ApiClient.paymentRequestGet(token, id);
      return ok(sanitize(data as Record<string, unknown>));
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:payment:proof ──────────────────────────────────────────────────
  ipcMain.handle('server:payment:proof', async (_event, payload: unknown) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    if (
      typeof payload !== 'object' || payload === null ||
      typeof (payload as any).id !== 'string' ||
      typeof (payload as any).transactionReference !== 'string' ||
      typeof (payload as any).payerPhone !== 'string'
    ) {
      return fail('Paramètres de preuve invalides.', 'INVALID_PARAMS');
    }

    const {
      id,
      transactionReference,
      payerPhone,
      proofBase64,
      proofMimeType,
    } = payload as {
      id: string;
      transactionReference: string;
      payerPhone: string;
      proofBase64?: string;
      proofMimeType?: string;
    };

    try {
      const data = await campus360ApiClient.paymentRequestProof(token, id, {
        transactionReference,
        payerPhone,
        proofBase64,
        proofMimeType,
      });
      return ok(data);
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:payment:cancel ─────────────────────────────────────────────────
  ipcMain.handle('server:payment:cancel', async (_event, payload: unknown) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    if (typeof payload !== 'object' || payload === null || typeof (payload as any).id !== 'string') {
      return fail('Identifiant de demande invalide.', 'INVALID_PARAMS');
    }

    const { id } = payload as { id: string };

    try {
      const data = await campus360ApiClient.paymentRequestCancel(token, id);
      return ok(data);
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:payment:approve ────────────────────────────────────────────────
  // Réservé aux CAMPUS360_ADMIN — le serveur impose cette restriction aussi.
  ipcMain.handle('server:payment:approve', async (_event, payload: unknown) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    if (typeof payload !== 'object' || payload === null || typeof (payload as any).id !== 'string') {
      return fail('Identifiant de demande invalide.', 'INVALID_PARAMS');
    }

    const { id } = payload as { id: string };

    try {
      const data = await campus360ApiClient.paymentRequestApprove(token, id);
      return ok(data);
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:payment:reject ─────────────────────────────────────────────────
  ipcMain.handle('server:payment:reject', async (_event, payload: unknown) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    if (
      typeof payload !== 'object' || payload === null ||
      typeof (payload as any).id !== 'string' ||
      typeof (payload as any).reason !== 'string'
    ) {
      return fail('Paramètres de rejet invalides.', 'INVALID_PARAMS');
    }

    const { id, reason } = payload as { id: string; reason: string };

    try {
      const data = await campus360ApiClient.paymentRequestReject(token, id, reason);
      return ok(data);
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });
}
