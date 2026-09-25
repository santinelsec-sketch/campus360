import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';

/**
 * Middleware appliquant des en-têtes de sécurité stricts conformes aux meilleures pratiques.
 */
export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  // Protection contre le sniffing MIME
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Empêcher l'intégration en iframe (anti-clickjacking)
  res.setHeader('X-Frame-Options', 'DENY');

  // Politique de referrer stricte
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Content Security Policy restrictive pour une API REST
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");

  // Désactiver la mise en cache des réponses d'API contenant des données sensibles
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  // HSTS en production
  if (config.isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  next();
}
