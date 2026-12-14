import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

export interface RateLimiterOptions {
  windowMs?: number;
  maxRequests?: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
}

export function createRateLimiter(options: RateLimiterOptions = {}) {
  const windowMs = options.windowMs ?? config.rateLimit.windowMs;
  const maxRequests = options.maxRequests ?? config.rateLimit.maxRequests;
  const message = options.message ?? 'Trop de requêtes, veuillez réessayer plus tard';
  const keyGenerator =
    options.keyGenerator ??
    ((req: Request) => {
      // Utiliser req.ip (géré de manière sûre par Express selon 'trust proxy')
      // plutôt que d'accepter aveuglément un en-tête X-Forwarded-For falsifiable.
      return req.ip || req.socket?.remoteAddress || 'unknown';
    });

  const maxStoreEntries = 10000;
  const store = new Map<string, RateLimitRecord>();

  // Nettoyage régulier de la mémoire toutes les 5 minutes
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of store.entries()) {
      if (now > record.resetTime) {
        store.delete(key);
      }
    }
  }, 5 * 60 * 1000);

  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }

  return function rateLimiter(req: Request, res: Response, next: NextFunction): void {
    const key = keyGenerator(req);
    const now = Date.now();

    let record = store.get(key);

    if (!record || now > record.resetTime) {
      if (!record && store.size >= maxStoreEntries) {
        for (const [entryKey, entry] of store.entries()) {
          if (now > entry.resetTime) {
            store.delete(entryKey);
          }
          if (store.size < maxStoreEntries) break;
        }
        if (store.size >= maxStoreEntries) {
          const oldestKey = store.keys().next().value;
          if (oldestKey !== undefined) store.delete(oldestKey);
        }
      }
      record = {
        count: 1,
        resetTime: now + windowMs,
      };
      store.set(key, record);
    } else {
      record.count += 1;
    }

    const remaining = Math.max(0, maxRequests - record.count);
    const resetSeconds = Math.ceil((record.resetTime - now) / 1000);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(record.resetTime / 1000)));

    if (record.count > maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message,
          retryAfterSeconds: resetSeconds,
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  };
}

// Rate limiter par défaut pour l'ensemble de l'API
export const defaultRateLimiter = createRateLimiter();
