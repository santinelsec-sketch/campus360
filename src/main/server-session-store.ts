/**
 * server-session-store.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Stockage sécurisé des tokens serveur Campus360 côté Main process.
 *
 * Principes de sécurité :
 * - Les tokens ne sont JAMAIS exposés au Renderer.
 * - Le token est stocké chiffré sur disque (AES-256-GCM) pour la persistance.
 * - La clé de chiffrement est dérivée d'un secret machine (chemin userData).
 * - Aucun mot de passe n'est jamais stocké.
 * - Aucun token ne transite par localStorage côté Renderer.
 *
 * Cycle de vie :
 * 1. Connexion  → storeToken() chiffre et sauvegarde le token sur disque
 * 2. Redémarrage → loadToken() relit et déchiffre le token persisté
 * 3. Déconnexion → clearToken() supprime le fichier et l'état mémoire
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface StoredServerSession {
  /** JWT access token court-vivant (15 min) — ne jamais envoyer au Renderer. */
  accessToken: string;
  /** Refresh token longue durée (7 jours) — utilisé pour logout et /refresh. */
  refreshToken: string;
  /** Date d'expiration de l'access token (ISO 8601). */
  expiresAt: string;
  userId: string;
  email: string;
  role: string;
}

// ── Constantes ────────────────────────────────────────────────────────────────

const SESSION_FILE_NAME = 'server_session.enc';
const ALGORITHM = 'aes-256-gcm';

// ── Helpers de chiffrement ────────────────────────────────────────────────────

/**
 * Dérive une clé AES-256 à partir du chemin userData de l'application.
 * Cela lie les données chiffrées à ce poste Windows spécifique.
 * IMPORTANT : ne dérive pas à partir d'une clé secrète statique en dur.
 */
function getDerivedKey(): Buffer {
  const userDataPath = app.getPath('userData');
  // Utilise aussi l'appId comme sel pour différencier des autres apps
  const appId = 'campus360-server-session-v1';
  return crypto
    .createHash('sha256')
    .update(`${appId}:${userDataPath}`)
    .digest();
}

function encrypt(plaintext: string): string {
  const key = getDerivedKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();

  // Format stocké : <iv_hex>:<authTag_hex>:<encrypted_hex>
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

function decrypt(encryptedStr: string): string {
  const parts = encryptedStr.split(':');
  if (parts.length !== 3) throw new Error('Format de session chiffrée invalide.');

  const key = getDerivedKey();
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

// ── Store ─────────────────────────────────────────────────────────────────────

class ServerSessionStore {
  /** Session en mémoire (non persistée brute — toujours chiffrée sur disque). */
  private _session: StoredServerSession | null = null;

  private get sessionFilePath(): string {
    return path.join(app.getPath('userData'), SESSION_FILE_NAME);
  }

  /**
   * Sauvegarde la session serveur de manière chiffrée sur disque.
   * Écrase toute session précédente.
   */
  storeToken(session: StoredServerSession): void {
    this._session = session;
    try {
      // Ne stocke pas les tokens bruts — les chiffre d'abord
      const encrypted = encrypt(JSON.stringify(session));
      fs.writeFileSync(this.sessionFilePath, encrypted, { encoding: 'utf8', mode: 0o600 });
    } catch (err) {
      // Ne logue pas le token ni son contenu
      console.error('[ServerSession] Erreur lors de la sauvegarde de la session chiffrée.');
    }
  }

  /**
   * Charge et déchiffre la session depuis le disque.
   * Retourne null si aucune session ou si la session a expiré.
   */
  loadToken(): StoredServerSession | null {
    // Si déjà en mémoire (session courante), retourner directement
    if (this._session) {
      if (this._isExpired(this._session)) {
        this.clearToken();
        return null;
      }
      return this._session;
    }

    // Sinon, tenter de relire depuis le disque (reprise après redémarrage)
    try {
      if (!fs.existsSync(this.sessionFilePath)) return null;

      const encrypted = fs.readFileSync(this.sessionFilePath, 'utf8');
      const decrypted = decrypt(encrypted.trim());
      const session = JSON.parse(decrypted) as StoredServerSession;

      // Vérification minimale de structure
      if (!session.accessToken || !session.refreshToken || !session.expiresAt || !session.userId) {
        this.clearToken();
        return null;
      }

      // Vérification de l'expiration de l'access token
      if (this._isExpired(session)) {
        console.log('[ServerSession] Session serveur expirée — supprimée.');
        this.clearToken();
        return null;
      }

      this._session = session;
      return session;
    } catch {
      // Ne logue pas les détails (pourrait contenir des infos sensibles)
      console.error('[ServerSession] Impossible de lire la session persistée. Suppression.');
      this.clearToken();
      return null;
    }
  }

  /**
   * Retourne l'access token pour les appels API — uniquement dans le Main process.
   * Ne jamais envoyer ce token au Renderer.
   */
  getToken(): string | null {
    const session = this.loadToken();
    return session?.accessToken ?? null;
  }

  /**
   * Retourne le refresh token pour le logout — uniquement dans le Main process.
   * Ne jamais envoyer ce token au Renderer.
   */
  getRefreshToken(): string | null {
    const session = this.loadToken();
    return session?.refreshToken ?? null;
  }

  /**
   * Supprime la session en mémoire et sur disque.
   * Appelé lors de la déconnexion ou expiration.
   */
  clearToken(): void {
    this._session = null;
    try {
      if (fs.existsSync(this.sessionFilePath)) {
        fs.unlinkSync(this.sessionFilePath);
      }
    } catch {
      console.error('[ServerSession] Impossible de supprimer le fichier de session.');
    }
  }

  /**
   * Retourne les informations publiques (non-sensibles) de la session.
   * Sûr à transmettre au Renderer via contextBridge.
   * Les tokens (accessToken, refreshToken) ne sont JAMAIS inclus.
   */
  getPublicInfo(): Omit<StoredServerSession, 'accessToken' | 'refreshToken'> | null {
    const session = this.loadToken();
    if (!session) return null;
    // Exclut accessToken et refreshToken — uniquement des données publiques
    const { accessToken: _a, refreshToken: _r, ...publicInfo } = session;
    void _a;
    void _r;
    return publicInfo;
  }

  /** Vérifie si la session en mémoire est valide (non expirée). */
  isValid(): boolean {
    const session = this.loadToken();
    return session !== null;
  }

  private _isExpired(session: StoredServerSession): boolean {
    try {
      const expiresAt = new Date(session.expiresAt).getTime();
      return isNaN(expiresAt) || Date.now() >= expiresAt;
    } catch {
      return true;
    }
  }
}

// Singleton exporté — utilisé uniquement dans le Main process
export const serverSessionStore = new ServerSessionStore();
export default serverSessionStore;
