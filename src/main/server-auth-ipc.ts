/**
 * server-auth-ipc.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Handlers IPC pour la communication Renderer → Main → API Campus360.
 *
 * Architecture respectée :
 *   Renderer → preload/contextBridge → IPC → [ce fichier] → campus360ApiClient → HTTPS
 *
 * Règles de sécurité :
 * - Le token serveur ne transite JAMAIS vers le Renderer.
 * - Seules des données publiques (user, établissement, rôle, statut) sont renvoyées.
 * - Aucun secret Supabase ni clé API dans ce fichier.
 * - contextIsolation reste activé, nodeIntegration reste désactivé.
 * - En cas d'erreur réseau, les fonctionnalités locales continuent de fonctionner.
 *
 * Canaux IPC exposés :
 *   server:auth:login     → POST /api/v1/auth/login
 *   server:auth:me        → GET  /api/v1/auth/me
 *   server:auth:logout    → POST /api/v1/auth/logout
 *   server:auth:register  → POST /api/v1/auth/register (onboarding)
 *   server:auth:session   → Retourne les infos publiques de session (sans token)
 *   server:auth:status    → Vérifie si une session serveur valide existe
 */

import { ipcMain } from 'electron';
import campus360ApiClient, { ApiError } from './campus360-api-client';
import serverSessionStore from './server-session-store';

// ── Types retournés au Renderer (sans token) ──────────────────────────────────

export interface RendererSessionInfo {
  user_id: string;
  email: string;
  role: string;
  expires_at: string;
  // Données enrichies depuis le dernier /me
  full_name?: string;
  establishment?: {
    id: string;
    name: string;
    type: string;
    status: string;
  };
  account_status?: {
    status: string;
    subscription_plan?: string;
    expires_at?: string;
  };
  email_verified?: boolean;
}

// ── Helper : enveloppe de réponse IPC ─────────────────────────────────────────

function ok<T>(data: T) {
  return { success: true, data };
}

function fail(message: string, code?: string) {
  return { success: false, error: message, code };
}

/**
 * Traduit une ApiError ou Error générique en message français safe.
 * Ne logue JAMAIS de token, header Authorization ou secret.
 */
function errorToFrench(err: unknown): { message: string; code?: string } {
  if (err instanceof ApiError) {
    return { message: err.message, code: err.code };
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes('network') || msg.includes('econnrefused') || msg.includes('enotfound')) {
      return {
        message: 'Serveur inaccessible. Les fonctionnalités locales restent disponibles.',
        code: 'NETWORK_ERROR',
      };
    }
    return { message: err.message };
  }
  return { message: 'Une erreur inattendue est survenue.' };
}

// ── Enregistrement des handlers ───────────────────────────────────────────────

export function registerServerAuthHandlers(): void {

  // ── server:auth:login ───────────────────────────────────────────────────────
  ipcMain.handle('server:auth:login', async (_event, payload: unknown) => {
    // Validation basique du payload
    if (
      typeof payload !== 'object' || payload === null ||
      typeof (payload as any).email !== 'string' ||
      typeof (payload as any).password !== 'string'
    ) {
      return fail('Données de connexion invalides.');
    }

    const { email, password } = payload as { email: string; password: string };

    if (!email.trim() || !password) {
      return fail('Veuillez renseigner votre email et votre mot de passe.');
    }

    try {
      const response = await campus360ApiClient.login(email, password);

      // Stocker les tokens côté Main — ne jamais les envoyer au Renderer.
      // accessToken : JWT court-vivant pour /me et les appels API.
      // refreshToken : token longue durée pour logout et /refresh.
      serverSessionStore.storeToken({
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
        expiresAt: response.expiresAt,
        userId: response.user.id,
        email: response.user.email,
        role: response.role,
      });

      // Retourner uniquement les données publiques au Renderer
      const publicData: RendererSessionInfo = {
        user_id: response.user.id,
        email: response.user.email,
        role: response.role,
        expires_at: response.expiresAt,
        full_name: response.user.full_name,
        establishment: response.establishment ?? undefined,
        account_status: response.accountStatus
          ? {
              status: response.accountStatus.status,
              subscription_plan: response.accountStatus.subscriptionPlan,
              expires_at: response.accountStatus.expiresAt,
            }
          : undefined,
        email_verified: response.emailVerified,
      };

      return ok(publicData);
    } catch (err) {
      // Cas spécial : email non vérifié → renvoyer le code pour que le Renderer redirige
      if (err instanceof ApiError && err.code === 'UNVERIFIED_EMAIL') {
        return fail(err.message, 'UNVERIFIED_EMAIL');
      }
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:auth:me ──────────────────────────────────────────────────────────
  ipcMain.handle('server:auth:me', async (_event) => {
    const accessToken = serverSessionStore.getToken();
    if (!accessToken) {
      return fail('Aucune session serveur active.', 'NO_SESSION');
    }

    try {
      const response = await campus360ApiClient.me(accessToken);

      // Mettre à jour les infos publiques dans le store
      const current = serverSessionStore.loadToken();
      if (current) {
        serverSessionStore.storeToken({
          ...current,
          email: response.user.email,
          role: response.role,
        });
      }

      const publicData: RendererSessionInfo = {
        user_id: response.user.id,
        email: response.user.email,
        role: response.role,
        expires_at: current?.expiresAt ?? new Date(Date.now() + 3600_000).toISOString(),
        full_name: response.user.full_name,
        establishment: response.establishment ?? undefined,
        account_status: response.accountStatus
          ? {
              status: response.accountStatus.status,
              subscription_plan: response.accountStatus.subscriptionPlan,
              expires_at: response.accountStatus.expiresAt,
            }
          : undefined,
        email_verified: response.emailVerified,
      };

      return ok(publicData);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        // Token révoqué côté serveur → nettoyer la session locale
        serverSessionStore.clearToken();
        return fail('Session expirée. Veuillez vous reconnecter.', 'SESSION_EXPIRED');
      }
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:auth:logout ──────────────────────────────────────────────────────
  ipcMain.handle('server:auth:logout', async (_event) => {
    // Récupérer le refreshToken AVANT de nettoyer la session locale.
    // C'est le refreshToken (longue durée) qui doit être révoqué côté serveur,
    // PAS l'accessToken.
    const refreshToken = serverSessionStore.getRefreshToken();

    // Toujours nettoyer localement, même si le serveur est injoignable
    serverSessionStore.clearToken();

    if (refreshToken) {
      try {
        await campus360ApiClient.logout(refreshToken);
      } catch {
        // Le serveur est peut-être injoignable — la session locale est déjà supprimée
        console.log(
          '[ServerAuth] Déconnexion serveur échouée (serveur injoignable). Session locale supprimée.',
        );
      }
    }

    return ok(null);
  });

  // ── server:auth:register ────────────────────────────────────────────────────
  // Utilisé uniquement lors de l'onboarding (création de compte)
  ipcMain.handle('server:auth:register', async (_event, payload: unknown) => {
    if (typeof payload !== 'object' || payload === null) {
      return fail("Données d'inscription invalides.");
    }

    const p = payload as Record<string, unknown>;
    if (
      typeof p.schoolType !== 'string' ||
      typeof p.schoolName !== 'string' ||
      typeof p.contactName !== 'string' ||
      typeof p.email !== 'string' ||
      typeof p.password !== 'string'
    ) {
      return fail("Tous les champs d'inscription sont requis.");
    }

    try {
      const response = await campus360ApiClient.register({
        schoolType: p.schoolType,
        schoolName: p.schoolName,
        contactName: p.contactName,
        email: p.email,
        password: p.password,
      });

      // Ne retourne que userId et email — PAS de token à ce stade
      return ok({ userId: response.userId, email: response.email });
    } catch (err) {
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });

  // ── server:auth:session ─────────────────────────────────────────────────────
  // Retourne les infos publiques de la session (sans token) pour le Renderer
  ipcMain.handle('server:auth:session', async (_event) => {
    const publicInfo = serverSessionStore.getPublicInfo();
    if (!publicInfo) {
      return ok(null); // Pas de session active — pas d'erreur
    }
    return ok(publicInfo);
  });

  // ── server:auth:status ──────────────────────────────────────────────────────
  // Indique si une session serveur valide existe (booléen uniquement)
  ipcMain.handle('server:auth:status', async (_event) => {
    const isValid = serverSessionStore.isValid();
    return ok({ authenticated: isValid });
  });

  // ── server:auth:activate ────────────────────────────────────────────────────
  // Activation d'email via le processus Main (pas de fetch direct depuis le Renderer)
  ipcMain.handle('server:auth:activate', async (_event, payload: unknown) => {
    if (
      typeof payload !== 'object' || payload === null ||
      typeof (payload as any).token !== 'string'
    ) {
      return fail('Token d\'activation invalide.');
    }

    const { token } = payload as { token: string };
    if (!token.trim()) {
      return fail('Token d\'activation manquant.');
    }

    try {
      const result = await campus360ApiClient.activate(token);
      return ok(result);
    } catch (err) {
      if (err instanceof ApiError) {
        // Propager les codes d'erreur spécifiques pour que le Renderer
        // puisse afficher le bon message (TOKEN_USED, TOKEN_EXPIRED, INVALID_TOKEN)
        return fail(err.message, err.code);
      }
      const { message, code } = errorToFrench(err);
      return fail(message, code);
    }
  });
}
