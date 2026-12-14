import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Requête invalide', details?: unknown) {
    super(400, 'BAD_REQUEST', message, details);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Données de requête non valides', details?: unknown) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Non autorisé', details?: unknown) {
    super(401, 'UNAUTHORIZED', message, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Accès interdit', details?: unknown) {
    super(403, 'FORBIDDEN', message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Ressource non trouvée', details?: unknown) {
    super(404, 'NOT_FOUND', message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflit de ressource', details?: unknown) {
    super(409, 'CONFLICT', message, details);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Trop de requêtes, veuillez réessayer plus tard') {
    super(429, 'RATE_LIMIT_EXCEEDED', message);
  }
}

export class InternalServerError extends AppError {
  constructor(message = 'Erreur interne du serveur', details?: unknown) {
    super(500, 'INTERNAL_SERVER_ERROR', message, details);
  }
}

/**
 * Middleware 404 pour les routes inconnues.
 */
export function notFoundHandler(req: Request, res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl || req.url} introuvable`));
}

/**
 * Gestionnaire d'erreurs centralisé.
 * Garantit que la réponse suit un format uniforme et ne fuite jamais de secrets en production.
 */
export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (err?.status === 413 || err?.type === 'entity.too.large') {
    res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Le corps de la requête dépasse la taille maximale autorisée.',
      },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  // Gérer les erreurs de parsing JSON d'Express
  if (err instanceof SyntaxError && 'body' in err && (err as any).status === 400) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Format JSON invalide dans le corps de la requête',
      },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  // Gérer nos erreurs applicatives contrôlées
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  // Erreur imprévue (500)
  const isProd = config.isProduction;
  const safeMessage = isProd
    ? 'Une erreur interne est survenue sur le serveur'
    : err?.message || 'Erreur interne inconnue';

  console.error('[Unhandled Error]:', {
    method: req.method,
    path: req.originalUrl || req.url,
    message: err?.message,
    ...(isProd ? {} : { stack: err?.stack }),
  });

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: safeMessage,
      ...(!isProd && err?.stack ? { stack: err.stack } : {}),
    },
    timestamp: new Date().toISOString(),
  });
}
