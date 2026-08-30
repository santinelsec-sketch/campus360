import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { getDatabase } from '../database/connection';

/**
 * Service de sauvegarde et restauration chiffré
 * Sauvegardes locales OFFLINE avec chiffrement AES-256-GCM
 */

interface BackupMetadata {
  timestamp: number;
  version: string;
  databaseVersion: number;
  establishmentId: string;
  checksum: string; // SHA256 du contenu
}

interface BackupFile {
  metadata: BackupMetadata;
  encryptedData: string; // Données chiffrées en hex
  iv: string; // Vecteur d'initialisation
  authTag: string; // Tag d'authentification GCM
}

export class BackupManager {
  private backupDir: string;

  constructor() {
    const userDataPath = app.getPath('userData');
    this.backupDir = path.join(userDataPath, 'backups');

    // Créer le répertoire de sauvegarde s'il n'existe pas
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true, mode: 0o700 });
    }
  }

  /**
   * Effectue une sauvegarde complète de la base de données
   */
  async createBackup(establishmentId: string): Promise<string | null> {
    try {
      const db = getDatabase();
      if (!db) {
        throw new Error('Base de données non disponible');
      }

      // 1. Exporter les données de la base
      const backup = this.exportDatabase();

      // 2. Créer les métadonnées
      const metadata: BackupMetadata = {
        timestamp: Date.now(),
        version: app.getVersion(),
        databaseVersion: 1,
        establishmentId,
        checksum: this.calculateChecksum(backup),
      };

      // 3. Chiffrer les données
      const encryptedBackup = this.encryptBackup(backup);

      // 4. Créer le fichier de sauvegarde
      const backupFile: BackupFile = {
        metadata,
        encryptedData: encryptedBackup.data,
        iv: encryptedBackup.iv,
        authTag: encryptedBackup.authTag,
      };

      // 5. Sauvegarder sur disque
      const filename = `backup_${establishmentId}_${metadata.timestamp}.c360bak`;
      const filepath = path.join(this.backupDir, filename);

      fs.writeFileSync(filepath, JSON.stringify(backupFile, null, 2), {
        mode: 0o600,
      });

      console.log(`Sauvegarde créée: ${filepath}`);
      return filepath;
    } catch (error) {
      console.error('Erreur lors de la création de la sauvegarde:', error);
      return null;
    }
  }

  /**
   * Liste les sauvegardes disponibles
   */
  listBackups(establishmentId?: string): Array<{ path: string; metadata: BackupMetadata }> {
    try {
      const files = fs.readdirSync(this.backupDir).filter(f => f.endsWith('.c360bak'));

      return files
        .map(file => {
          try {
            const filepath = path.join(this.backupDir, file);
            const content = fs.readFileSync(filepath, 'utf-8');
            const backupFile = JSON.parse(content) as BackupFile;

            return {
              path: filepath,
              metadata: backupFile.metadata,
            };
          } catch {
            return null;
          }
        })
        .filter((item): item is { path: string; metadata: BackupMetadata } => {
          if (!item) return false;
          if (establishmentId) {
            return item.metadata.establishmentId === establishmentId;
          }
          return true;
        })
        .sort((a, b) => b.metadata.timestamp - a.metadata.timestamp);
    } catch (error) {
      console.error('Erreur lors de la lecture des sauvegardes:', error);
      return [];
    }
  }

  /**
   * Restaure une sauvegarde
   */
  async restoreBackup(filepath: string): Promise<boolean> {
    try {
      // 1. Lire le fichier de sauvegarde
      const content = fs.readFileSync(filepath, 'utf-8');
      const backupFile = JSON.parse(content) as BackupFile;

      // 2. Déchiffrer les données
      const decryptedData = this.decryptBackup(
        backupFile.encryptedData,
        backupFile.iv,
        backupFile.authTag
      );

      // 3. Vérifier l'intégrité
      const checksum = this.calculateChecksum(decryptedData);
      if (checksum !== backupFile.metadata.checksum) {
        throw new Error('Intégrité de la sauvegarde compromise - checksum invalide');
      }

      // 4. Importer les données
      this.importDatabase(decryptedData);

      console.log('Sauvegarde restaurée avec succès');
      return true;
    } catch (error) {
      console.error('Erreur lors de la restauration de la sauvegarde:', error);
      return false;
    }
  }

  /**
   * Supprime une sauvegarde
   */
  deleteBackup(filepath: string): boolean {
    try {
      if (fs.existsSync(filepath)) {
        // Supprimer de manière sécurisée (overwrite avant suppression)
        const stats = fs.statSync(filepath);
        const randomData = crypto.randomBytes(stats.size);
        fs.writeFileSync(filepath, randomData);
        fs.unlinkSync(filepath);
        console.log('Sauvegarde supprimée de manière sécurisée');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Erreur lors de la suppression de la sauvegarde:', error);
      return false;
    }
  }

  /**
   * Exporte les données de la base de données
   */
  private exportDatabase(): string {
    try {
      const db = getDatabase();
      if (!db) {
        throw new Error('Base de données non disponible');
      }

      // Récupérer toutes les tables
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all() as Array<{ name: string }>;

      const backup: Record<string, unknown[]> = {};

      for (const table of tables) {
        // Ignorer les tables système
        if (table.name.startsWith('sqlite_')) {
          continue;
        }

        const rows = db.prepare(`SELECT * FROM ${table.name}`).all();
        backup[table.name] = rows;
      }

      return JSON.stringify(backup);
    } catch (error) {
      console.error('Erreur lors de l\'export de la base de données:', error);
      throw error;
    }
  }

  /**
   * Importe les données dans la base de données
   */
  private importDatabase(data: string): void {
    try {
      const db = getDatabase();
      if (!db) {
        throw new Error('Base de données non disponible');
      }

      const backup = JSON.parse(data) as Record<string, unknown[]>;

      // Commencer une transaction
      const transaction = db.transaction(() => {
        for (const [tableName, rows] of Object.entries(backup)) {
          // Vider la table
          db.prepare(`DELETE FROM ${tableName}`).run();

          // Insérer les données
          if (rows.length > 0) {
            const firstRow = rows[0] as Record<string, unknown>;
            const columns = Object.keys(firstRow);
            const placeholders = columns.map(() => '?').join(', ');

            const insertStmt = db.prepare(
              `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`
            );

            for (const row of rows) {
              const values = columns.map(col => (row as Record<string, unknown>)[col]);
              insertStmt.run(...values);
            }
          }
        }
      });

      transaction();
      console.log('Données importées avec succès');
    } catch (error) {
      console.error('Erreur lors de l\'import de la base de données:', error);
      throw error;
    }
  }

  /**
   * Chiffre les données de sauvegarde
   */
  private encryptBackup(data: string): { data: string; iv: string; authTag: string } {
    const key = this.getDerivedKey();
    const iv = crypto.randomBytes(16);

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

    let encrypted = cipher.update(data, 'utf-8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return {
      data: encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
    };
  }

  /**
   * Déchiffre les données de sauvegarde
   */
  private decryptBackup(encryptedData: string, ivHex: string, authTagHex: string): string {
    const key = this.getDerivedKey();
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedData, 'hex', 'utf-8');
    decrypted += decipher.final('utf-8');

    return decrypted;
  }

  /**
   * Calcule le checksum SHA256 des données
   */
  private calculateChecksum(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Dérive une clé de chiffrement basée sur le chemin d'installation
   */
  private getDerivedKey(): Buffer {
    const appPath = app.getAppPath();
    const hash = crypto.createHash('sha256');
    hash.update(appPath);
    return hash.digest();
  }
}

export default new BackupManager();
