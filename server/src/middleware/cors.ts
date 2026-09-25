import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';

/**
 * Middleware CORS restrictif et configurable.
 * Autorise uniquement les origines spécifiées dans la configuration environnementale.
 */
export function cors(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get('origin');
  const allowedOrigins = config.cors.allowedOrigins;

  // Requêtes sans en-tête Origin (ex: clients desktop natifs, curl, appels système directs)
  if (!origin) {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
    return;
  }

  // Vérifier si l'origine fait partie de la liste blanche
  const isAllowed = allowedOrigins.includes(origin) || allowedOrigins.includes('*');

  if (isAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With, Idempotency-Key, Accept'
    );
    res.setHeader('Access-Control-Max-Age', '86400'); // 24h cache preflight

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  } else {
    // Origine interdite
    if (req.method === 'OPTIONS') {
      res.status(403).end();
      return;
    }

    res.status(403).json({
      success: false,
      error: {
        code: 'CORS_FORBIDDEN',
        message: `Origine non autorisée par la politique CORS : ${origin}`,
      },
      timestamp: new Date().toISOString(),
    });
  }
}
