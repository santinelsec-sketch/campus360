import express, { Express, Request, Response } from 'express';
import { config } from '../config/environment';
import { securityHeaders } from '../middleware/security-headers';
import { cors } from '../middleware/cors';
import { defaultRateLimiter } from '../middleware/rate-limiter';
import { requestLogger } from '../middleware/request-logger';
import { errorHandler, notFoundHandler } from '../middleware/error-handler';
import { apiRouter } from '../routes/index';
import { syncRouter } from '../routes/sync';

export function createApp(): Express {
  const app = express();

  // Ne pas exposer la signature Express
  app.disable('x-powered-by');

  // Configurer trust proxy uniquement si explicitement activé (ex: derrière Nginx/Caddy)
  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy) {
    const parsedHops = Number(trustProxy);
    app.set('trust proxy', Number.isInteger(parsedHops) && parsedHops >= 0 ? parsedHops : trustProxy);
  }

  // En-têtes de sécurité stricts
  app.use(securityHeaders);

  // Politique CORS restrictive
  app.use(cors);

  // Journalisation sécurisée des requêtes
  app.use(requestLogger);

  // Parsing JSON et formulaires avec taille maximale contrôlée
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Limitation de débit par IP
  app.use(defaultRateLimiter);

  // Alias racine pour vérification immédiate
  app.get('/', (req: Request, res: Response) => {
    res.status(200).json({
      service: 'Campus360 Central Server',
      status: 'online',
      health: `${config.apiPrefix}/health`,
    });
  });

  // Alias direct /health vers /api/v1/health pour faciliter le monitoring
  app.get('/health', (req: Request, res: Response) => {
    res.redirect(307, `${config.apiPrefix}/health`);
  });

  // Alias direct /api/sync vers les routes de synchronisation
  app.use('/api/sync', syncRouter);

  // Montage des routes sous le préfixe configuré (/api/v1)
  app.use(config.apiPrefix, apiRouter);

  // Gestion des routes inconnues (404)
  app.use(notFoundHandler);

  // Gestion centralisée des erreurs (4xx / 500)
  app.use(errorHandler);

  return app;
}

export const app = createApp();
