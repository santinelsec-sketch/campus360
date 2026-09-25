/**
 * supabase-client.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Client Supabase pour le processus Main d'Electron.
 * Utilise la même approche de stockage chiffré que server-session-store.ts.
 *
 * Principes de sécurité :
 * - La clé anon (publishable) n'est JAMAIS logguée.
 * - Les tokens Supabase sont stockés chiffrés sur disque (AES-256-GCM).
 * - La clé de chiffrement est dérivée du chemin userData (liée au poste).
 * - Aucun secret n'est exposé au Renderer.
 * - Utilise UNIQUEMENT la clé anon — jamais de service_role.
 */

import WebSocket from 'ws';
if (typeof global.WebSocket === 'undefined') {
  (global as any).WebSocket = WebSocket;
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

// ── Configuration Supabase ────────────────────────────────────────────────────

const SUPABASE_URL = 'https://fvawbrycdgcjrpowsmva.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_BeqrCOtzvsKfyC50HHhnPA_0gxqDVd4';

// ── Storage chiffré sur disque ────────────────────────────────────────────────

const STORAGE_FILE_NAME = 'supabase_auth_store.enc';
const ALGORITHM = 'aes-256-gcm';

/**
 * Dérive une clé AES-256 à partir du chemin userData.
 * Lie les données chiffrées à ce poste Windows spécifique.
 */
function getDerivedKey(): Buffer {
  const userDataPath = app.getPath('userData');
  const salt = 'campus360-supabase-auth-v1';
  return crypto
    .createHash('sha256')
    .update(`${salt}:${userDataPath}`)
    .digest();
}

function encrypt(plaintext: string): string {
  const key = getDerivedKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

function decrypt(encryptedStr: string): string {
  const parts = encryptedStr.split(':');
  if (parts.length !== 3) throw new Error('Format de stockage Supabase invalide.');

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

/**
 * Chemin du fichier de stockage chiffré.
 * Créé dans le dossier userData d'Electron (persisté entre redémarrages).
 */
function getStorageFilePath(): string {
  return path.join(app.getPath('userData'), STORAGE_FILE_NAME);
}

// ── Custom Storage Adapter ────────────────────────────────────────────────────

/**
 * Stocke les données d'authentification Supabase (session, tokens)
 * de manière chiffrée sur le disque au lieu de localStorage
 * (qui n'existe pas dans le processus principal Electron).
 *
 * Chaque clé est stockée comme une entrée dans un objet JSON chiffré.
 */
class ElectronEncryptedStorage {
  private cache: Record<string, string> = {};
  private loaded = false;

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;

    try {
      const filePath = getStorageFilePath();
      if (!fs.existsSync(filePath)) return;

      const encryptedData = fs.readFileSync(filePath, 'utf8').trim();
      if (!encryptedData) return;

      const decrypted = decrypt(encryptedData);
      const parsed = JSON.parse(decrypted);
      if (typeof parsed === 'object' && parsed !== null) {
        this.cache = parsed as Record<string, string>;
      }
    } catch {
      // Fichier corrompu ou clé changée → repartir à zéro
      console.error('[SupabaseStorage] Impossible de lire le stockage persisté. Réinitialisation.');
      this.cache = {};
      this.persist();
    }
  }

  private persist(): void {
    try {
      const filePath = getStorageFilePath();
      const encrypted = encrypt(JSON.stringify(this.cache));
      fs.writeFileSync(filePath, encrypted, { encoding: 'utf8', mode: 0o600 });
    } catch {
      console.error('[SupabaseStorage] Erreur lors de la sauvegarde du stockage chiffré.');
    }
  }

  async getItem(key: string): Promise<string | null> {
    this.load();
    return this.cache[key] ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.load();
    this.cache[key] = value;
    this.persist();
  }

  async removeItem(key: string): Promise<void> {
    this.load();
    delete this.cache[key];
    this.persist();
  }

  /**
   * Supprime toutes les données de session Supabase du disque.
   */
  clearAll(): void {
    this.cache = {};
    try {
      const filePath = getStorageFilePath();
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      console.error('[SupabaseStorage] Impossible de supprimer le fichier de stockage.');
    }
    this.loaded = true;
  }
}

// ── Singleton ─────────────────────────────────────────────────────────────────

const encryptedStorage = new ElectronEncryptedStorage();

/**
 * Client Supabase configuré pour le processus Main d'Electron.
 * Utilise un storage chiffré sur disque pour la persistance de session.
 */
export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: encryptedStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,  // Pas d'URL dans Electron main process
  },
  realtime: {
    transport: undefined,
  },
});

/**
 * Efface complètement la session Supabase stockée (mémoire + disque).
 * Utilisé lors de la déconnexion.
 */
export function clearSupabaseStorage(): void {
  encryptedStorage.clearAll();
}

export default supabase;
