/**
 * supabase-auth-ipc.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Handlers IPC pour la connexion Supabase Auth.
 * Expose les canaux IPC vers le Renderer tout en gardant les tokens
 * exclusivement dans le Main process.
 *
 * Canaux IPC exposés :
 *   supabase:auth:login      → Connexion email/mot de passe via Supabase
 *   supabase:auth:profile    → Récupère le profil (establishment_id, status)
 *   supabase:auth:session    → Vérifie si une session valide existe
 *   supabase:auth:logout     → Déconnexion
 *
 * Principes de sécurité :
 * - Les tokens Supabase ne transitent JAMAIS vers le Renderer.
 * - Seules les données publiques sont retournées.
 * - La clé anon n'est pas logguée.
 */

import { ipcMain } from 'electron';
import {
  connexion,
  recupererProfil,
  deconnexion,
  verifierSession,
} from './supabase-auth';

// ── Helper : enveloppe de réponse IPC ─────────────────────────────────────────

function ok<T>(data: T) {
  return { success: true, data };
}

function fail(message: string, code?: string) {
  return { success: false, error: message, code };
}

// ── Enregistrement des handlers ───────────────────────────────────────────────

export function registerSupabaseAuthHandlers(): void {

  // ── supabase:auth:login ─────────────────────────────────────────────────────
  ipcMain.handle('supabase:auth:login', async (_event, payload: unknown) => {
    if (
      typeof payload !== 'object' || payload === null ||
      typeof (payload as any).email !== 'string' ||
      typeof (payload as any).password !== 'string'
    ) {
      return fail('Données de connexion invalides.');
    }

    const { email, password } = payload as { email: string; password: string };

    const result = await connexion(email, password);

    if (!result.success) {
      return fail(result.message, result.code);
    }

    // Retourner uniquement les données publiques (PAS les tokens)
    return ok({
      user_id: result.userId,
      email: result.email,
      expires_at: result.expiresAt,
    });
  });

  // ── supabase:auth:profile ───────────────────────────────────────────────────
  ipcMain.handle('supabase:auth:profile', async (_event) => {
    const result = await recupererProfil();

    if (!result.success) {
      return fail(result.message, result.code);
    }

    return ok({
      user_id: result.userId,
      establishment_id: result.establishmentId,
      status: result.status,
      email: result.email,
    });
  });

  // ── supabase:auth:session ───────────────────────────────────────────────────
  ipcMain.handle('supabase:auth:session', async (_event) => {
    const session = await verifierSession();

    if (!session) {
      return ok(null); // Pas de session — pas d'erreur
    }

    return ok({
      user_id: session.userId,
      email: session.email,
      expires_at: session.expiresAt,
    });
  });

  // ── supabase:auth:logout ────────────────────────────────────────────────────
  ipcMain.handle('supabase:auth:logout', async (_event) => {
    await deconnexion();
    return ok(null);
  });
}
