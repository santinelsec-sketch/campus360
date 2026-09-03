import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load .env configuration ONLY in Main Process with fallback candidate locations
function loadEnvironment(): void {
  const possiblePaths = [
    path.join(process.cwd(), '.env'),
    path.join(__dirname, '../../.env'),
    path.join(__dirname, '../.env'),
    path.join(__dirname, '.env'),
    process.resourcesPath ? path.join(process.resourcesPath, '.env') : '',
  ].filter(Boolean);

  for (const envPath of possiblePaths) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
      break;
    }
  }
}
loadEnvironment();

import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { initDatabase } from '../database/schema';
import { getDatabase, closeDatabase } from '../database/connection';
import { registerAllHandlers } from './ipc-handlers';
import { registerLicenseHandlers } from './license-ipc';
import licenseManager from './license-manager';
import backupManager from './backup-manager';
import { isResendConfigured, verifyResendConfiguration } from './email-service';

let mainWindow: BrowserWindow | null = null;

function setupAutoUpdater() {
  if (!app.isPackaged) {
    console.log('Mises à jour désactivées en mode développement');
    return;
  }

  autoUpdater.disableWebInstaller = true;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    console.log('Vérification des mises à jour...');
  });

  autoUpdater.on('update-available', (info) => {
    console.log('Mise à jour disponible:', info.version);
  });

  autoUpdater.on('update-not-available', () => {
    console.log('Aucune mise à jour disponible');
  });

  autoUpdater.on('download-progress', (progress) => {
    console.log('Téléchargement de la mise à jour:', progress.percent.toFixed(2) + '%');
  });

  autoUpdater.on('error', (error) => {
    console.error('Erreur de mise à jour:', error);
  });

  autoUpdater.on('update-downloaded', () => {
    console.log('Mise à jour téléchargée, en attente de confirmation utilisateur...');
    dialog.showMessageBox({
      type: 'info',
      title: 'Mise à jour disponible',
      message: 'Une nouvelle version de Campus360 est disponible. Voulez-vous redémarrer maintenant pour l\'installer ?',
      buttons: ['Redémarrer maintenant', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => {
      if (response === 0) {
        autoUpdater.quitAndInstall();
      } else {
        console.log('Mise à jour reportée — installation automatique au prochain arrêt.');
      }
    });
  });

  autoUpdater.setFeedURL({
    provider: 'github',
    owner: 'santinelsec-sketch',
    repo: 'campus360',
    private: false,
    releaseType: 'release',
  });

  autoUpdater.checkForUpdatesAndNotify();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'Campus360',
    icon: path.join(__dirname, '../../public/icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
    },
  });

  // Vérifier la licence avant de charger l'interface
  const licenseValid = licenseManager.isLicenseValid();
  
  if (!licenseValid) {
    // Afficher une page d'activation si pas de licence valide
    console.warn('Pas de licence valide - affichage de la page d\'activation');
  }

  // Dev or production
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // Init database
  const dbPath = path.join(app.getPath('userData'), 'campus360.db');
  initDatabase(dbPath);
  
  // Enregistrer les handlers IPC
  registerAllHandlers();
  registerLicenseHandlers();
  setupAutoUpdater();
  
  createWindow();

  // Vérifier la configuration Resend au démarrage (sans bloquer le lancement)
  if (isResendConfigured()) {
    verifyResendConfiguration().then((res) => {
      if (res.success) {
        console.log('[EmailService] ✅ Configuration Resend prête.');
      } else {
        console.warn(`[EmailService] ⚠️ Vérification Resend : ${res.error}`);
      }
    }).catch(() => {
      console.warn('[EmailService] ⚠️ Impossible de vérifier la configuration Resend.');
    });
  } else {
    console.log('[EmailService] ℹ️ Resend non configuré (RESEND_API_KEY absente dans .env - mode dev/fallback actif).');
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  // Créer une sauvegarde automatique avant de quitter
  try {
    const license = licenseManager.getLicenseInfo();
    if (license) {
      await backupManager.createBackup(license.establishmentId);
    }
  } catch (error) {
    console.error('Erreur lors de la sauvegarde automatique:', error);
  }

  closeDatabase();
  if (process.platform !== 'darwin') app.quit();
});