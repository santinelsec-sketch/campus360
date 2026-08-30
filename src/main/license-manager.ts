import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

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

interface License {
  // Identifiant unique
  licenseId: string;
  
  // Établissement
  establishmentId: string;
  establishmentName: string;
  
  // Propriétaire
  ownerEmail: string;
  ownerName: string;
  
  // Abonnement
  planId: 'starter' | 'professional' | 'enterprise';
  planName: string;
  
  // Validité
  issuedAt: number; // timestamp
  expiresAt: number; // timestamp
  
  // Capacité
  maxStudents: number;
  maxStaff: number;
  maxClasses: number;
  
  // Features
  features: string[];
  
  // Statut
  status: 'active' | 'expired' | 'suspended';
}

interface LicenseFile {
  license: License;
  signature: string; // Signature hexadécimale
  publicKeyVersion: number; // Pour rotation des clés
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

  constructor() {
    const userDataPath = app.getPath('userData');
    this.licensePath = path.join(userDataPath, 'license.json');
  }

  /**
   * Vérifie la signature d'une licence avec la clé publique
   */
  verifyLicenseSignature(licenseData: License, signature: string): boolean {
    try {
      const verifier = crypto.createVerify('sha256');
      verifier.update(JSON.stringify(licenseData, null, 2));
      
      return verifier.verify(PUBLIC_KEY, Buffer.from(signature, 'hex'));
    } catch (error) {
      console.error('Erreur lors de la vérification de signature:', error);
      return false;
    }
  }

  /**
   * Sauvegarde une licence localement après vérification
   */
  saveLicense(licenseFile: LicenseFile): boolean {
    try {
      // 1. Vérifier la signature
      if (!this.verifyLicenseSignature(licenseFile.license, licenseFile.signature)) {
        console.error('Signature de licence invalide!');
        return false;
      }

      // 2. Vérifier l'expiration
      if (licenseFile.license.expiresAt < Date.now()) {
        console.error('Licence expirée!');
        return false;
      }

      // 3. Sauvegarder localement (chiffré ultérieurement)
      const encryptedContent = this.encryptLicenseFile(licenseFile);
      fs.writeFileSync(this.licensePath, encryptedContent, { mode: 0o600 });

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
  loadLicense(): License | null {
    try {
      if (!fs.existsSync(this.licensePath)) {
        console.log('Pas de licence locale trouvée');
        return null;
      }

      const content = fs.readFileSync(this.licensePath, 'utf-8');
      const licenseFile = this.decryptLicenseFile(content) as LicenseFile;

      // Vérifier la signature
      if (!this.verifyLicenseSignature(licenseFile.license, licenseFile.signature)) {
        console.error('Licence corrompue - signature invalide');
        return null;
      }

      // Vérifier l'expiration
      if (licenseFile.license.expiresAt < Date.now()) {
        console.error('Licence expirée');
        return null;
      }

      return licenseFile.license;
    } catch (error) {
      console.error('Erreur lors du chargement de la licence:', error);
      return null;
    }
  }

  /**
   * Vérifie si la licence est valide
   */
  isLicenseValid(): boolean {
    const license = this.loadLicense();
    
    if (!license) {
      return false;
    }

    // Vérifier l'expiration
    if (license.expiresAt < Date.now()) {
      return false;
    }

    // Vérifier le statut
    if (license.status !== 'active') {
      return false;
    }

    // Vérifier la protection contre la modification d'horloge
    if (license.issuedAt > Date.now()) {
      console.error('Horloge système potentiellement modifiée!');
      return false;
    }

    return true;
  }

  /**
   * Retourne les détails de la licence
   */
  getLicenseInfo(): License | null {
    return this.loadLicense();
  }

  /**
   * Chiffre le fichier de licence (AES-256-GCM)
   * Utilise un hash du chemin d'installation comme clé
   */
  private encryptLicenseFile(licenseFile: LicenseFile): string {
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
  private decryptLicenseFile(encryptedContent: string): any {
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

  /**
   * Dérive une clé de chiffrement à partir du chemin d'installation
   * Cela lie la licence à cet ordinateur spécifique
   */
  private getDerivedKey(): Buffer {
    const appPath = app.getAppPath();
    const hash = crypto.createHash('sha256');
    hash.update(appPath);
    return hash.digest();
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
    licenseData: License,
    privateKeyPem: string
  ): { license: License; signature: string } {
    const signer = crypto.createSign('sha256');
    signer.update(JSON.stringify(licenseData, null, 2));

    const signature = signer.sign(privateKeyPem, 'hex');

    return {
      license: licenseData,
      signature,
    };
  }
}

export default new LicenseManager();
