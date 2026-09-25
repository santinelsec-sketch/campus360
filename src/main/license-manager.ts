import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as electron from 'electron';
import os from 'os';
import { execFileSync } from 'child_process';

const app = electron.app;

/**
 * Système de licence Campus360
 * 
 * Architecture:
 * - Serveur: Possède clé PRIVÉE RSA (secrète)
 * - Client: Possède clé PUBLIQUE RSA (intégrée dans l'app)
 * 
 * Flux:
 * 1. Utilisateur crée un compte et paie
 * 2. Serveur génère licence JSON signée avec clé privée
 * 3. Client reçoit licence + signature
 * 4. Client vérifie signature avec clé publique
 * 5. Client stocke localement et fonctionne OFFLINE
 * 6. À l'expiration: demande renouvellement en ligne
 */

export interface LicensePayload {
  // Identifiant unique
  licenseId: string;
  
  // Établissement
  establishmentId: string;
  establishmentName: string;
  
  // Propriétaire
  ownerEmail: string;
  ownerName: string;
  
  // Abonnement
  planId: string;
  
  // Validité
  startsAt: string;
  issuedAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'PENDING' | 'CANCELLED';
}

export interface SignedLicense {
  payload: LicensePayload;
  signature: string;
  publicKeyVersion?: number;
}

interface StoredLicenseState {
  license: SignedLicense;
  lastTrustedTime: number;
}

/**
 * Clé publique RSA 2048 bits - À générer une seule fois sur le serveur
 * CETTE CLÉ EST INTÉGRÉE DANS L'APPLICATION
 * Ne change qu'en cas de rotation de clés (rare)
 */
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0Z3VS5JJcds3s8L6pYRL
dYZ5Hd+VpvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6I
y7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r
4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4K
ZvN5i6Iy7r4KZvN5i6Iy7r4KZvN5i6Iy7r4KQIDAQAB
-----END PUBLIC KEY-----`;

export class LicenseManager {
  private licensePath: string;
  private trustedTimePath: string;
  private readonly offlineGraceMs = 3 * 24 * 60 * 60 * 1000; // 3 jours maximum
  private trustedTimeForTest?: number;

  constructor() {
    const userDataPath = app?.getPath('userData') ?? path.join(process.cwd(), '.license-test-data');
    this.licensePath = path.join(userDataPath, 'license.json');
    this.trustedTimePath = path.join(userDataPath, 'license-time.enc');
  }

  /**
   * Détecte si l'horloge système a été reculée par rapport à la dernière heure de confiance / serveur.
   */
  isClockAnomaly(): boolean {
    const lastTrustedTime = this.loadTrustedTime();
    if (lastTrustedTime !== null && Date.now() < lastTrustedTime) {
      return true;
    }
    const license = this.loadLicense();
    if (license && Date.parse(license.issuedAt) > Date.now()) {
      return true;
    }
    return false;
  }

  /**
   * Vérifie la signature d'une licence avec la clé publique
   */
  verifyLicenseSignature(licenseData: LicensePayload, signature: string, publicKey = PUBLIC_KEY): boolean {
    try {
      const verifier = crypto.createVerify('sha256');
      verifier.update(JSON.stringify(licenseData));
      verifier.end();
      return verifier.verify(publicKey, signature, 'base64');
    } catch (error) {
      console.error('Erreur lors de la vérification de signature:', error);
      return false;
    }
  }

  /**
   * Sauvegarde une licence localement après vérification
   */
  saveLicense(licenseFile: SignedLicense, trustedTimeMs = Date.now()): boolean {
    try {
      if (!this.verifyLicenseSignature(licenseFile.payload, licenseFile.signature)) {
        console.error('Signature de licence invalide!');
        return false;
      }

      // 2. Vérifier l'expiration
      if (Date.parse(licenseFile.payload.expiresAt) < trustedTimeMs) {
        console.error('Licence expirée!');
        return false;
      }

      // 3. Sauvegarder localement (chiffré ultérieurement)
      const encryptedContent = this.encryptLicenseFile(licenseFile);
      fs.writeFileSync(this.licensePath, encryptedContent, { mode: 0o600 });
      this.saveTrustedTime(trustedTimeMs);

      console.log('Licence sauvegardée avec succès');
      return true;
    } catch (error) {
      console.error('Erreur lors de la sauvegarde de la licence:', error);
      return false;
    }
  }

  /**
   * Charge la licence locale
   */
  loadLicense(): LicensePayload | null {
    try {
      if (!fs.existsSync(this.licensePath)) {
        console.log('Pas de licence locale trouvée');
        return null;
      }

      const content = fs.readFileSync(this.licensePath, 'utf-8');
      const licenseFile = this.decryptLicenseFile(content) as SignedLicense;

      // Vérifier la signature
      if (!licenseFile?.payload || !this.verifyLicenseSignature(licenseFile.payload, licenseFile.signature)) {
        console.error('Licence corrompue - signature invalide');
        return null;
      }

      // Vérifier l'expiration
      return licenseFile.payload;
    } catch (error) {
      console.error('Erreur lors du chargement de la licence:', error);
      return null;
    }
  }

  /**
   * Vérifie si la licence est valide
   */
  isLicenseValid(serverTimeMs?: number): boolean {
    const license = this.loadLicense();
    
    // Cas "PAS DE CACHE LOCAL TROUVÉ" / corrompu -> ne jamais donner accès par défaut
    if (!license) {
      return false;
    }

    // Protection contre la manipulation d'horloge
    if (this.isClockAnomaly()) {
      console.error('Anomalie d horloge système détectée.');
      return false;
    }

    const now = serverTimeMs ?? Date.now();
    const lastTrustedTime = this.loadTrustedTime();
    if (lastTrustedTime === null || now < lastTrustedTime) {
      console.error('Recul de l horloge détecté ou temps de confiance absent. Revalidation serveur requise.');
      return false;
    }

    // Grace period de 3 jours max sans vérification serveur réussie
    if (serverTimeMs === undefined && now - lastTrustedTime > this.offlineGraceMs) return false;

    // Vérifier le statut
    if (license.status !== 'ACTIVE') {
      return false;
    }

    // Vérifier la protection contre la modification d'horloge
    if (Date.parse(license.issuedAt) > now || Date.parse(license.expiresAt) <= now) {
      console.error('Horloge système potentiellement modifiée!');
      return false;
    }

    this.saveTrustedTime(now);
    return true;
  }

  recordServerTime(serverTimeMs: number): void {
    if (!Number.isFinite(serverTimeMs)) throw new Error('Heure serveur invalide.');
    const current = this.loadTrustedTime();
    if (current !== null && serverTimeMs < current) throw new Error('Heure serveur incohérente.');
    this.saveTrustedTime(serverTimeMs);
  }

  /**
   * Retourne les détails de la licence
   */
  getLicenseInfo(): LicensePayload | null {
    return this.loadLicense();
  }

  /**
   * Chiffre le fichier de licence avec AES-256-GCM.
   * La clé combine MachineGuid (liaison au poste) et un composant embarqué
   * dans le binaire signé. Le composant embarqué n'est pas un secret absolu
   * contre l'analyse du binaire ; le chiffrement protège surtout le fichier
   * au repos et empêche son déplacement trivial vers un autre poste.
   */
  private encryptLicenseFile(licenseFile: SignedLicense): string {
    try {
      const key = this.getDerivedKey();
      const iv = crypto.randomBytes(16);
      
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      
      let encrypted = cipher.update(JSON.stringify(licenseFile), 'utf-8', 'hex');
      encrypted += cipher.final('hex');
      
      const authTag = cipher.getAuthTag();
      
      // Format: iv + authTag + encrypted
      const result = iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
      
      return result;
    } catch (error) {
      console.error('Erreur lors du chiffrement de la licence:', error);
      throw error;
    }
  }

  /**
   * Déchiffre le fichier de licence
   */
  private decryptLicenseFile(encryptedContent: string): unknown {
    try {
      const parts = encryptedContent.split(':');
      if (parts.length !== 3) {
        throw new Error('Format de fichier chiffré invalide');
      }

      const key = this.getDerivedKey();
      const iv = Buffer.from(parts[0], 'hex');
      const authTag = Buffer.from(parts[1], 'hex');
      const encrypted = parts[2];

      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encrypted, 'hex', 'utf-8');
      decrypted += decipher.final('utf-8');

      return JSON.parse(decrypted);
    } catch (error) {
      console.error('Erreur lors du déchiffrement de la licence:', error);
      throw error;
    }
  }

  /** Dérive une clé stable liée au poste, indépendante du chemin d'installation. */
  private getDerivedKey(): Buffer {
    const machineId = this.getMachineId();
    const embeddedSecret = 'Campus360-license-key-v2-embedded-secret';
    const hash = crypto.createHash('sha256');
    hash.update(`${machineId}:${embeddedSecret}`);
    return hash.digest();
  }

  private getMachineId(): string {
    if (process.platform === 'win32') {
      try {
        const output = execFileSync('reg', ['query', 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true });
        const match = output.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
        if (match?.[1]) return match[1].trim();
      } catch { /* fallback below */ }
    }
    return `${os.hostname()}:${os.userInfo().username}`;
  }

  private loadTrustedTime(): number | null {
    if (this.trustedTimeForTest !== undefined) return this.trustedTimeForTest;
    try {
      if (!fs.existsSync(this.trustedTimePath)) return null;
      const state = JSON.parse(this.decryptText(fs.readFileSync(this.trustedTimePath, 'utf8'))) as { lastTrustedTime: number };
      return Number.isFinite(state.lastTrustedTime) ? state.lastTrustedTime : null;
    } catch {
      return null;
    }
  }

  private saveTrustedTime(value: number): void {
    this.trustedTimeForTest = value;
    try {
      const directory = path.dirname(this.trustedTimePath);
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(this.trustedTimePath, this.encryptText(JSON.stringify({ lastTrustedTime: value })), { mode: 0o600 });
    } catch (error) {
      console.error('Impossible de persister le temps de confiance:', error);
    }
  }

  private encryptText(value: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getDerivedKey(), iv);
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decryptText(value: string): string {
    const [ivHex, tagHex, dataHex] = value.split(':');
    if (!ivHex || !tagHex || !dataHex) throw new Error('Format de temps de confiance invalide.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.getDerivedKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
  }

  /**
   * Génère une paire de clés RSA pour le serveur (À EXÉCUTER UNE SEULE FOIS)
   * Cette fonction est pour référence - à exécuter sur le serveur
   */
  static generateKeyPair(): { publicKey: string; privateKey: string } {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem',
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem',
      },
    });

    return { publicKey, privateKey };
  }

  /**
   * Crée une licence (À EXÉCUTER SUR LE SERVEUR SEULEMENT)
   * Cette fonction est pour référence - ne pas utiliser dans l'app client
   */
  static createLicense(
    licenseData: LicensePayload,
    privateKeyPem: string
  ): SignedLicense {
    const signer = crypto.createSign('sha256');
    signer.update(JSON.stringify(licenseData));
    signer.end();

    const signature = signer.sign(privateKeyPem, 'base64');

    return {
      payload: licenseData,
      signature,
    };
  }

  static verifySignedLicense(license: SignedLicense, publicKeyPem: string): boolean {
    const verifier = crypto.createVerify('sha256');
    verifier.update(JSON.stringify(license.payload));
    verifier.end();
    return verifier.verify(publicKeyPem, license.signature, 'base64');
  }
}

export default new LicenseManager();
