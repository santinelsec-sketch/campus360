import { app, ipcMain } from 'electron';
import campus360ApiClient, { ApiError } from './campus360-api-client';
import installationStore from './installation-store';
import serverLicenseStore from './server-license-store';
import serverSessionStore from './server-session-store';
import licenseManager from './license-manager';

function fail(message: string, code?: string) {
  return { success: false, error: message, code };
}

function errorDetails(error: unknown): { message: string; code?: string } {
  if (error instanceof ApiError) return { message: error.message, code: error.code };
  return { message: 'Impossible de récupérer les informations officielles Campus360.', code: 'NETWORK_ERROR' };
}

export function registerServerLicenseHandlers(): void {
  ipcMain.handle('server:license:get', async () => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');

    const installationId = installationStore.getId();
    const appVersion = app.getVersion();
    try {
      const license = await campus360ApiClient.license(token, installationId, appVersion);
      const serverTimeMs = license.serverTime ? Date.parse(license.serverTime) : Date.now();
      license.derniereVerificationServeur = serverTimeMs;
      if (license.serverTime) licenseManager.recordServerTime(serverTimeMs);
      serverLicenseStore.save(license);
      return { success: true, data: { license, source: 'server', usableOffline: serverLicenseStore.isUsableOffline() } };
    } catch (error) {
      const details = errorDetails(error);
      if (details.code === 'NETWORK_ERROR' || details.code === 'TIMEOUT') {
        // Protection manipulation d'horloge
        if (serverLicenseStore.hasClockAnomaly() || licenseManager.isClockAnomaly()) {
          return fail(
            "Anomalie détectée, veuillez vérifier la date et l'heure de votre ordinateur et vous reconnecter à internet",
            'CLOCK_ANOMALY'
          );
        }

        const cached = serverLicenseStore.load();
        // Cas "PAS DE CACHE LOCAL TROUVÉ" / corrompu -> exiger reconnexion complète
        if (!cached) {
          return fail(
            'Fichier de licence local introuvable ou corrompu. Une reconnexion en ligne complète est requise.',
            'NO_LOCAL_CACHE'
          );
        }

        if (serverLicenseStore.isUsableOffline()) {
          return { success: true, data: { license: cached, source: 'cache', usableOffline: true } };
        }

        return fail(
          'Accès bloqué : Le délai de grâce de 3 jours hors-ligne sans vérification serveur est dépassé ou la licence a expiré.',
          'GRACE_PERIOD_EXPIRED'
        );
      }
      return fail(details.message, details.code);
    }
  });

  ipcMain.handle('server:subscription:get', async () => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');
    try {
      return { success: true, data: await campus360ApiClient.subscription(token) };
    } catch (error) {
      const details = errorDetails(error);
      return fail(details.message, details.code);
    }
  });

  ipcMain.handle('server:subscription:renew', async (_event, payload: unknown) => {
    const token = serverSessionStore.getToken();
    if (!token) return fail('Aucune session serveur active.', 'NO_SESSION');
    if (typeof payload !== 'object' || payload === null || !['monthly', 'half_year', 'annual'].includes((payload as any).planId)) {
      return fail('Plan d\'abonnement invalide.', 'INVALID_PLAN');
    }
    try {
      const result = await campus360ApiClient.requestRenewal(
        token,
        (payload as { planId: 'monthly' | 'half_year' | 'annual' }).planId,
        installationStore.getId(),
        app.getVersion(),
      );
      return { success: true, data: result };
    } catch (error) {
      const details = errorDetails(error);
      return fail(details.message, details.code);
    }
  });

  ipcMain.handle('server:license:cache', () => {
    if (serverLicenseStore.hasClockAnomaly() || licenseManager.isClockAnomaly()) {
      return fail(
        "Anomalie détectée, veuillez vérifier la date et l'heure de votre ordinateur et vous reconnecter à internet",
        'CLOCK_ANOMALY'
      );
    }
    const license = serverLicenseStore.load();
    if (!license) {
      return fail(
        'Fichier de licence local introuvable ou corrompu. Une reconnexion en ligne complète est requise.',
        'NO_LOCAL_CACHE'
      );
    }
    return {
      success: true,
      data: {
        license,
        usableOffline: serverLicenseStore.isUsableOffline(),
        daysRemaining: serverLicenseStore.getDaysRemaining().days,
      },
    };
  });
}