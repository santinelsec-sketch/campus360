/**
 * campus360-api-client.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Client HTTP sécurisé pour l'API Campus360.
 * S'exécute UNIQUEMENT dans le processus Main d'Electron.
 * Aucun appel réseau direct ne doit être fait depuis le Renderer.
 *
 * Endpoints couverts (couche 1) :
 *   POST /api/v1/auth/login
 *   GET  /api/v1/auth/me
 *   POST /api/v1/auth/logout
 *   POST /api/v1/auth/register   (onboarding uniquement)
 *
 * Structure prévue pour les couches futures (NON implémentées ici) :
 *   /api/v1/subscriptions
 *   /api/v1/licenses
 *   /api/v1/payments
 */

import https from 'https';
import http from 'http';
import { URL } from 'url';

// ── Types publics ─────────────────────────────────────────────────────────────

export interface ApiUser {
  id: string;
  full_name: string;
  email: string;
  status: string;
}

export interface ApiEstablishment {
  id: string;
  name: string;
  type: string;
  status: string;
}

export interface ApiAccountStatus {
  status: string;
  subscriptionPlan?: string;
  expiresAt?: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: ApiUser;
  establishment: ApiEstablishment | null;
  role: string;
  accountStatus: ApiAccountStatus;
  emailVerified: boolean;
}

export interface MeResponse {
  user: ApiUser;
  establishment: ApiEstablishment | null;
  role: string;
  accountStatus: ApiAccountStatus;
  emailVerified: boolean;
}

export interface RegisterPayload {
  schoolType: string;
  schoolName: string;
  contactName: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  userId: string;
  email: string;
}

export interface ActivationResponse {
  message: string;
}

export interface ApiLicense {
  licenseId: string;
  establishmentId: string;
  plan: string;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'PENDING' | 'CANCELLED';
  paymentStatus: 'PENDING' | 'CONFIRMED' | 'FAILED' | 'REFUNDED';
  startsAt: string;
  expiresAt: string;
  activatedAt?: string | null;
  serverTime?: string;
  derniereVerificationServeur?: number;
}

export interface ApiSubscription {
  plan: string;
  status: string;
  startsAt: string;
  expiresAt: string;
  paymentStatus: string;
  canUse: boolean;
}

/** Erreur normalisée renvoyée par le client. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ── Configuration ─────────────────────────────────────────────────────────────

const DEFAULT_TIMEOUT_MS = 15_000; // 15 secondes

function getBaseUrl(): string {
  // En production : utilise la variable d'environnement CAMPUS360_API_URL
  // En développement : la variable peut cibler un serveur local.
  const fromEnv = process.env.CAMPUS360_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, ''); // supprime le slash final si présent
  return 'https://campus360.space-z.ai';
}

// ── Utilitaires internes ──────────────────────────────────────────────────────

/**
 * Traduit les erreurs réseau / HTTP en messages français compréhensibles.
 * Ne logue JAMAIS de token, clé ou secret.
 */
function humanizeError(err: unknown, statusCode?: number): string {
  if (statusCode === 401) return 'Identifiants invalides. Veuillez vérifier votre email et mot de passe.';
  if (statusCode === 403) return 'Accès refusé. Vous n\'avez pas les permissions nécessaires.';
  if (statusCode === 404) return 'Ressource Campus360 introuvable.';
  if (statusCode === 500) return 'Erreur interne du serveur Campus360. Veuillez réessayer plus tard.';
  if (statusCode === 503) return 'Le serveur Campus360 est temporairement indisponible. Veuillez réessayer dans quelques minutes.';

  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes('econnrefused') || msg.includes('enotfound') || msg.includes('econnreset')) {
      return 'Impossible de contacter le serveur Campus360. Vérifiez votre connexion internet.';
    }
    if (msg.includes('timeout') || msg.includes('etimedout')) {
      return 'La connexion au serveur a expiré. Vérifiez votre connexion internet et réessayez.';
    }
    if (msg.includes('cert') || msg.includes('ssl') || msg.includes('tls')) {
      return 'Erreur de certificat SSL. La connexion sécurisée au serveur a échoué.';
    }
  }

  return 'Une erreur de connexion est survenue. Vérifiez votre connexion internet.';
}

/**
 * Effectue une requête HTTP/HTTPS et retourne la réponse parsée.
 * Gère timeout, validation basique, et erreurs réseau.
 * Ne logue JAMAIS de token ou secret.
 */
async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: {
    body?: Record<string, unknown>;
    token?: string;
    installationId?: string;
    appVersion?: string;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const baseUrl = getBaseUrl();
  const fullUrl = `${baseUrl}${path}`;

  // Validation sécurité : HTTPS uniquement en production
  if (process.env.NODE_ENV === 'production' && !fullUrl.startsWith('https://')) {
    throw new ApiError(
      'Connexion non sécurisée refusée en production.',
      'INSECURE_CONNECTION',
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(fullUrl);
  } catch {
    throw new ApiError('URL de serveur invalide.', 'INVALID_URL');
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const bodyStr = options.body ? JSON.stringify(options.body) : undefined;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Client': 'campus360-electron',
    'X-Client-Version': process.env.npm_package_version ?? '1.0.0',
  };

  if (options.installationId) headers['X-Installation-Id'] = options.installationId;
  if (options.appVersion) headers['X-Client-Version'] = options.appVersion;

  // Injection du token Bearer — le token n'est jamais loggué
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  if (bodyStr) {
    headers['Content-Length'] = Buffer.byteLength(bodyStr).toString();
  }

  const isHttps = parsedUrl.protocol === 'https:';
  const transport = isHttps ? https : http;

  return new Promise<T>((resolve, reject) => {
    const reqOptions: https.RequestOptions = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port
        ? parseInt(parsedUrl.port, 10)
        : isHttps
          ? 443
          : 80,
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      headers,
      // En production : validation stricte du certificat TLS
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    };

    let statusCode: number | undefined;

    const req = transport.request(reqOptions, (res) => {
      statusCode = res.statusCode;
      let rawBody = '';

      res.setEncoding('utf8');
      res.on('data', (chunk: string) => {
        rawBody += chunk;
        // Limite la taille de réponse (10 Mo) pour éviter les attaques
        if (rawBody.length > 10 * 1024 * 1024) {
          req.destroy();
          reject(new ApiError('Réponse du serveur trop volumineuse.', 'RESPONSE_TOO_LARGE'));
        }
      });

      res.on('end', () => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rawBody);
        } catch {
          reject(
            new ApiError(
              'Réponse du serveur invalide (non-JSON).',
              'INVALID_RESPONSE',
              statusCode,
            ),
          );
          return;
        }

        if (!isValidApiResponse(parsed)) {
          reject(
            new ApiError(
              'Format de réponse du serveur inattendu.',
              'INVALID_RESPONSE_FORMAT',
              statusCode,
            ),
          );
          return;
        }

        if (!parsed.success) {
          // Le serveur a renvoyé une erreur applicative
          const errCode = (parsed as any).error?.code as string | undefined;
          const errMsg = (parsed as any).error?.message as string | undefined;

          // Cas spécial : email non vérifié
          if (errCode === 'UNVERIFIED_EMAIL') {
            reject(
              new ApiError(
                errMsg ?? 'Email non vérifié.',
                'UNVERIFIED_EMAIL',
                statusCode,
              ),
            );
            return;
          }

          reject(
            new ApiError(
              errMsg ?? humanizeError(null, statusCode),
              errCode,
              statusCode,
            ),
          );
          return;
        }

        resolve((parsed as any).data as T);
      });
    });

    // Timeout réseau
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new ApiError(
        'La connexion au serveur a expiré. Vérifiez votre connexion internet et réessayez.',
        'TIMEOUT',
      ));
    });

    req.on('error', (err) => {
      reject(new ApiError(humanizeError(err, statusCode), 'NETWORK_ERROR'));
    });

    if (bodyStr) {
      req.write(bodyStr);
    }

    req.end();
  });
}

/** Validation minimale de l'enveloppe de réponse API. */
function isValidApiResponse(value: unknown): value is { success: boolean } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    typeof (value as any).success === 'boolean'
  );
}

// ── Client API public ─────────────────────────────────────────────────────────

export const campus360ApiClient = {
  /**
   * POST /api/v1/auth/login
   * Authentifie un utilisateur sur le serveur Campus360.
   */
  async login(email: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>('POST', '/api/v1/auth/login', {
      body: { email: email.trim().toLowerCase(), password },
    });
  },

  /**
   * GET /api/v1/auth/me
   * Récupère le profil de l'utilisateur authentifié (user, établissement, rôle, statut).
   */
  async me(token: string): Promise<MeResponse> {
    return request<MeResponse>('GET', '/api/v1/auth/me', { token });
  },

  /**
   * POST /api/v1/auth/logout
   * Invalide le token serveur.
   */
  async logout(refreshToken: string): Promise<void> {
    await request<void>('POST', '/api/v1/auth/logout', {
      body: { refreshToken },
    });
  },

  /**
   * POST /api/v1/auth/register
   * Inscrit un nouvel établissement (onboarding uniquement).
   */
  async register(payload: RegisterPayload): Promise<RegisterResponse> {
    return request<RegisterResponse>('POST', '/api/v1/auth/register', {
      body: payload as unknown as Record<string, unknown>,
    });
  },

  /**
   * GET /api/v1/auth/activate/:token
   * Active une adresse email depuis le processus Main.
   */
  async activate(token: string): Promise<ActivationResponse> {
    return request<ActivationResponse>('GET', `/api/v1/auth/activate/${encodeURIComponent(token)}`);
  },

  async license(token: string, installationId: string, appVersion: string): Promise<ApiLicense> {
    return request<ApiLicense>('GET', '/api/v1/license', {
      token,
      installationId,
      appVersion,
    });
  },

  async subscription(token: string): Promise<ApiSubscription> {
    return request<ApiSubscription>('GET', '/api/v1/subscription', { token });
  },

  async requestRenewal(
    token: string,
    planId: 'monthly' | 'half_year' | 'annual',
    installationId: string,
    appVersion: string,
  ): Promise<{ paymentId: string; plan: string; durationDays: number; status: string; checkoutUrl: string; message: string }> {
    return request('POST', '/api/v1/subscription/renew', {
      token,
      installationId,
      appVersion,
      body: { planId, installationId, appVersion },
    });
  },

  // ── Payment Requests (paiement manuel Airtel / Moov) ──────────────────────

  /**
   * POST /api/v1/payment-requests
   * Crée une demande de paiement manuel. Montant calculé côté serveur.
   */
  async paymentRequestCreate(
    token: string,
    payload: {
      plan: string;
      provider: string;
      payerPhone: string;
      transactionReference?: string;
    },
  ): Promise<unknown> {
    return request('POST', '/api/v1/payment-requests', {
      token,
      body: payload as Record<string, unknown>,
    });
  },

  /**
   * GET /api/v1/payment-requests
   * Liste les demandes (toutes pour admin, les siennes pour établissement).
   */
  async paymentRequestList(token: string): Promise<unknown> {
    return request('GET', '/api/v1/payment-requests', { token });
  },

  /**
   * GET /api/v1/payment-requests/:id
   */
  async paymentRequestGet(token: string, id: string): Promise<unknown> {
    return request('GET', `/api/v1/payment-requests/${encodeURIComponent(id)}`, { token });
  },

  /**
   * PATCH /api/v1/payment-requests/:id/proof
   * Soumet la preuve de paiement (optionnellement en base64) + référence.
   */
  async paymentRequestProof(
    token: string,
    id: string,
    payload: {
      transactionReference: string;
      payerPhone: string;
      proofBase64?: string;
      proofMimeType?: string;
    },
  ): Promise<unknown> {
    return request('PATCH', `/api/v1/payment-requests/${encodeURIComponent(id)}/proof`, {
      token,
      body: payload as Record<string, unknown>,
    });
  },

  /**
   * POST /api/v1/payment-requests/:id/cancel
   */
  async paymentRequestCancel(token: string, id: string): Promise<unknown> {
    return request('POST', `/api/v1/payment-requests/${encodeURIComponent(id)}/cancel`, { token });
  },

  /**
   * POST /api/v1/payment-requests/:id/approve   (CAMPUS360_ADMIN uniquement)
   */
  async paymentRequestApprove(token: string, id: string): Promise<unknown> {
    return request('POST', `/api/v1/payment-requests/${encodeURIComponent(id)}/approve`, { token });
  },

  /**
   * POST /api/v1/payment-requests/:id/reject    (CAMPUS360_ADMIN uniquement)
   */
  async paymentRequestReject(token: string, id: string, reason: string): Promise<unknown> {
    return request('POST', `/api/v1/payment-requests/${encodeURIComponent(id)}/reject`, {
      token,
      body: { reason },
    });
  },

  /**
   * Vérifie si le serveur est joignable (health check rapide).
   * Ne lève pas d'exception, retourne un booléen.
   */
  async isServerReachable(): Promise<boolean> {
    try {
      await request('GET', '/api/v1/health', { timeoutMs: 5_000 });
      return true;
    } catch {
      return false;
    }
  },

  getBaseUrl(): string {
    return getBaseUrl();
  },

  // ── Stubs pour les futures couches (NE PAS IMPLÉMENTER MAINTENANT) ─────────

  /**
   * @future /api/v1/subscriptions — À implémenter lors de la couche abonnements
   */
  // subscriptions: { ... }

  /**
   * @future /api/v1/licenses — À implémenter lors de la couche licences
   */
  // licenses: { ... }

  /**
   * @future /api/v1/payments — À implémenter lors de la couche paiements
   */
  // payments: { ... }
};

export default campus360ApiClient;
