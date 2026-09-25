import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';

/**
 * Journalise les requêtes HTTP de façon sécurisée SANS jamais enregistrer
 * de tokens, mots de passe, en-têtes Authorization ou données sensibles.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  // En mode test, silence pour des tests propres
  if (config.isTest) {
    next();
    return;
  }

  const start = Date.now();
  const { method, originalUrl, url } = req;
  const targetUrl = originalUrl || url;

  res.on('finish', () => {
    const duration = Date.now() - start;
    const statusCode = res.statusCode;

    // Log sobre et sécurisé
    const logLine = `[HTTP] ${method} ${targetUrl} ${statusCode} (${duration}ms)`;
    if (statusCode >= 500) {
      console.error(logLine);
    } else if (statusCode >= 400) {
      console.warn(logLine);
    } else {
      console.log(logLine);
    }
  });

  next();
}
