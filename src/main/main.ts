import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Charger l'environnement .env au tout début du Main process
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
console.log(`[Main] Environment loaded - CAMPUS360_API_URL: ${process.env.CAMPUS360_API_URL || 'non défini'}`);

import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { initDatabase } from '../database/schema';
import { getDatabase, closeDatabase } from '../database/connection';
import { registerAllHandlers } from './ipc-handlers';
import { registerLicenseHandlers } from './license-ipc';
import { registerServerAuthHandlers } from './server-auth-ipc';
import { registerServerLicenseHandlers } from './server-license-ipc';
import { registerPaymentRequestHandlers } from './payment-requests-ipc';
import { registerSupabaseAuthHandlers } from './supabase-auth-ipc';
import licenseManager from './license-manager';
import serverLicenseStore from './server-license-store';
import backupManager from './backup-manager';

let mainWindow: BrowserWindow | null = null;

function loadLicenseBlockedPage(reason: string): void {
  if (!mainWindow) return;
  const safeReason = reason.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character] ?? character));
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Campus360 - Accès bloqué</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7fb;color:#172033;font-family:Segoe UI,Arial,sans-serif}.panel{max-width:560px;margin:24px;padding:36px;background:#fff;border:1px solid #dbe3ef;box-shadow:0 12px 35px #17203318}.mark{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#2563eb;font-weight:700}h1{font-size:28px;margin:14px 0 10px}p{line-height:1.6;color:#526078}.reason{margin-top:22px;padding:12px 14px;background:#f8fafc;border-left:3px solid #2563eb;font-size:14px}</style></head><body><main class="panel"><div class="mark">Campus360</div><h1>Accès à l’application bloqué</h1><p>Une licence valide et vérifiée par le serveur est nécessaire pour accéder aux données de l’établissement.</p><div class="reason">${safeReason}</div><p>Reconnectez le poste à Internet puis relancez l’application, ou contactez le support Campus360.</p></main></body></html>`;
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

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
    console.log('Mise à jour téléchargée, installation en cours...');
    autoUpdater.quitAndInstall(true, true);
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

  // 1. Vérification de la manipulation d'horloge au démarrage
  const hasClockAnomaly = serverLicenseStore.hasClockAnomaly() || licenseManager.isClockAnomaly();
  if (hasClockAnomaly) {
    loadLicenseBlockedPage("Anomalie détectée, veuillez vérifier la date et l'heure de votre ordinateur et vous reconnecter à internet");
    return;
  }

  // 2. Vérification du cache local et du délai de grâce hors-ligne (3 jours maximum)
  const cachedServerLicense = serverLicenseStore.load();
  if (cachedServerLicense) {
    const isOfflineUsable = serverLicenseStore.isUsableOffline();
    if (!isOfflineUsable) {
      loadLicenseBlockedPage("Accès bloqué : Le délai de grâce de 3 jours hors-ligne sans vérification serveur est dépassé ou la licence a expiré. Veuillez vous reconnecter à Internet.");
      return;
    }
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
  registerServerAuthHandlers();
  registerServerLicenseHandlers();
  registerPaymentRequestHandlers();
  registerSupabaseAuthHandlers();
  setupAutoUpdater();
  
  createWindow();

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