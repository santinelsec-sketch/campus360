import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import type { ApiLicense } from './campus360-api-client';

const FILE_NAME = 'server_license.enc';
const KEY_CONTEXT = 'campus360-server-license-v1';
const MAX_OFFLINE_GRACE_MS = 3 * 24 * 60 * 60 * 1000; // 3 jours maximum sans vérification serveur réussie

function key(): Buffer {
  return crypto.createHash('sha256').update(`${KEY_CONTEXT}:${app.getPath('userData')}`).digest();
}

function encrypt(value: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
}

function decrypt(value: string): string {
  const [ivHex, tagHex, dataHex] = value.split(':');
  if (!ivHex || !tagHex || !dataHex) throw new Error('Format de cache licence invalide.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

class ServerLicenseStore {
  private get filePath(): string { return path.join(app.getPath('userData'), FILE_NAME); }

  save(license: ApiLicense): void {
    if (!license.derniereVerificationServeur) {
      license.derniereVerificationServeur = license.serverTime ? Date.parse(license.serverTime) : Date.now();
    }
    fs.writeFileSync(this.filePath, encrypt(JSON.stringify(license)), { encoding: 'utf8', mode: 0o600 });
  }

  load(): ApiLicense | null {
    try {
      if (!fs.existsSync(this.filePath)) return null;
      return JSON.parse(decrypt(fs.readFileSync(this.filePath, 'utf8').trim())) as ApiLicense;
    } catch {
      return null;
    }
  }

  /**
   * Vérifie si l'horloge locale est antérieure à la dernière vérification serveur enregistrée.
   */
  hasClockAnomaly(): boolean {
    const license = this.load();
    if (!license) return false;

    const lastServerCheck = license.derniereVerificationServeur ?? (license.serverTime ? Date.parse(license.serverTime) : null);
    if (lastServerCheck !== null && Number.isFinite(lastServerCheck)) {
      if (Date.now() < lastServerCheck) {
        return true;
      }
    }
    return false;
  }

  /**
   * Détermine si le cache local permet l'utilisation hors ligne.
   * Condition: cache présent, déchiffrable, pas d'anomalie d'horloge,
   * souscription ACTIVE/CONFIRMED, et dernière vérification serveur <= 3 jours.
   */
  isUsableOffline(): boolean {
    const license = this.load();
    if (!license) return false;

    if (this.hasClockAnomaly()) return false;

    const lastServerCheck = license.derniereVerificationServeur ?? (license.serverTime ? Date.parse(license.serverTime) : null);
    if (!lastServerCheck || !Number.isFinite(lastServerCheck)) return false;

    const now = Date.now();
    // Passé le délai de grâce de 3 jours sans vérification serveur réussie -> bloqué
    if (now - lastServerCheck > MAX_OFFLINE_GRACE_MS) {
      return false;
    }

    return license.status === 'ACTIVE'
      && license.paymentStatus === 'CONFIRMED'
      && now < new Date(license.expiresAt).getTime();
  }

  /**
   * Calcule les jours restants de licence uniquement après vérification de la cohérence de l'horloge.
   */
  getDaysRemaining(): { days: number; valid: boolean; clockAnomaly: boolean; reason?: string } {
    if (this.hasClockAnomaly()) {
      return {
        days: 0,
        valid: false,
        clockAnomaly: true,
        reason: "Anomalie détectée, veuillez vérifier la date et l'heure de votre ordinateur et vous reconnecter à internet",
      };
    }

    const license = this.load();
    if (!license) {
      return {
        days: 0,
        valid: false,
        clockAnomaly: false,
        reason: "Fichier de licence local introuvable ou corrompu. Une reconnexion en ligne complète est requise.",
      };
    }

    if (!this.isUsableOffline()) {
      return {
        days: 0,
        valid: false,
        clockAnomaly: false,
        reason: "Accès bloqué : Le délai de grâce de 3 jours hors-ligne sans vérification serveur est dépassé ou la licence a expiré.",
      };
    }

    const exp = new Date(license.expiresAt).getTime();
    const days = Math.max(0, Math.ceil((exp - Date.now()) / (1000 * 60 * 60 * 24)));
    return { days, valid: true, clockAnomaly: false };
  }
}

export const serverLicenseStore = new ServerLicenseStore();
export default serverLicenseStore;