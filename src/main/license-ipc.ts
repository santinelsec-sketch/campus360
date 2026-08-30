import { ipcMain } from 'electron';
import licenseManager from './license-manager';
import backupManager from './backup-manager';

/**
 * Enregistre tous les handlers IPC pour:
 * - Gestion des licences
 * - Gestion des sauvegardes chiffrées
 */

export function registerLicenseHandlers() {
  /**
   * Vérifie si la licence est valide
   */
  ipcMain.handle('license:check', () => {
    try {
      const isValid = licenseManager.isLicenseValid();
      return { success: true, valid: isValid };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  /**
   * Obtient les informations de la licence
   */
  ipcMain.handle('license:info', () => {
    try {
      const info = licenseManager.getLicenseInfo();
      return { success: true, license: info };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  /**
   * Sauvegarde une nouvelle licence (depuis une activation en ligne)
   */
  ipcMain.handle('license:activate', (_event, licenseFile) => {
    try {
      const success = licenseManager.saveLicense(licenseFile);
      return { success };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

}
