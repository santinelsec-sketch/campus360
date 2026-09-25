import http from 'node:http';
import { createApp } from './app';
import { config, getSafeConfigSummary } from '../config/environment';
import { pingDatabase, closeDatabasePool } from '../database/connection';

export async function startServer(): Promise<http.Server> {
  const app = createApp();
  const port = config.port;

  // Créer le serveur HTTP
  const server = http.createServer(app);

  // Vérification de la connectivité initiale PostgreSQL
  try {
    const dbPing = await pingDatabase(2500);
    if (dbPing.ok) {
      console.log(`[Database] PostgreSQL connected successfully (latency: ${dbPing.latencyMs}ms)`);
    } else {
      console.warn(`[Database Warning] PostgreSQL not reachable at startup: ${dbPing.error}. Server running in degraded mode.`);
    }
  } catch (err: any) {
    console.warn(`[Database Warning] Startup check error: ${err.message}`);
  }

  // Démarrage de l'écoute réseau
  server.listen(port, () => {
    console.log(`[Campus360 Server] Running on http://localhost:${port}`);
    console.log(`[Campus360 Server] Health check available at: http://localhost:${port}${config.apiPrefix}/health`);
    console.log('[Campus360 Server] Safe configuration summary:', JSON.stringify(getSafeConfigSummary(), null, 2));
  });

  // Gestion de l'arrêt gracieux
  const gracefulShutdown = (signal: string) => {
    console.log(`\n[Campus360 Server] Received ${signal}. Starting graceful shutdown...`);

    server.close(async () => {
      console.log('[Campus360 Server] HTTP server closed.');
      try {
        await closeDatabasePool();
        console.log('[Campus360 Server] PostgreSQL connection pool closed.');
      } catch (poolErr: any) {
        console.error('[Campus360 Server] Error closing pool:', poolErr.message);
      }
      console.log('[Campus360 Server] Shutdown complete.');
      process.exit(0);
    });

    // Forcer l'arrêt après 10s si des connexions traînent
    setTimeout(() => {
      console.error('[Campus360 Server] Forceful shutdown timeout exceeded.');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  return server;
}

// Démarrer automatiquement si ce fichier est le point d'entrée principal
if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Campus360 Server] Fatal startup failure:', err.message);
    process.exit(1);
  });
}
