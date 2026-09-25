import { ipcMain } from 'electron';
import licenseManager from './license-manager';
import serverLicenseStore from './server-license-store';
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
      if (serverLicenseStore.hasClockAnomaly() || licenseManager.isClockAnomaly()) {
        return {
          success: false,
          valid: false,
          code: 'CLOCK_ANOMALY',
          error: "Anomalie détectée, veuillez vérifier la date et l'heure de votre ordinateur et vous reconnecter à internet",
        };
      }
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
      if (serverLicenseStore.hasClockAnomaly() || licenseManager.isClockAnomaly()) {
        return {
          success: false,
          valid: false,
          error: "Anomalie détectée, veuillez vérifier la date et l'heure de votre ordinateur et vous reconnecter à internet",
          code: 'CLOCK_ANOMALY',
          license: null,
        };
      }
      const info = licenseManager.getLicenseInfo();
      const daysInfo = serverLicenseStore.getDaysRemaining();
      return {
        success: true,
        license: info ? { ...info, daysRemaining: daysInfo.days } : null,
        daysRemaining: daysInfo.days,
        valid: daysInfo.valid,
      };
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
