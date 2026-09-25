import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';

// Tenter de charger le .env spécifique au serveur ou à la racine
const serverEnvPath = path.resolve(__dirname, '../../.env');
const rootEnvPath = path.resolve(__dirname, '../../../.env');

if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
} else if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}

export type Environment = 'development' | 'production' | 'test';

export interface ServerConfig {
  readonly env: Environment;
  readonly isProduction: boolean;
  readonly isTest: boolean;
  readonly port: number;
  readonly apiPrefix: string;
  readonly database: {
    readonly url?: string;
    readonly host: string;
    readonly port: number;
    readonly database: string;
    readonly user: string;
    readonly password?: string;
    readonly ssl: boolean;
    readonly maxConnections: number;
    readonly idleTimeoutMillis: number;
    readonly connectionTimeoutMillis: number;
  };
  readonly cors: {
    readonly allowedOrigins: readonly string[];
  };
  readonly rateLimit: {
    readonly windowMs: number;
    readonly maxRequests: number;
  };
  readonly resend: {
    readonly apiKey?: string;
    readonly from?: string;
  };
  readonly publicAppUrl: string;
  readonly emailActivationBaseUrl: string;
  readonly licenseSigningKeyFile?: string;
}

function parseNumber(value: string | undefined, defaultValue: number): number {
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? defaultValue : parsed;
}

function parseBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  return value.trim().toLowerCase() === 'true' || value.trim() === '1';
}

function parseAllowedOrigins(value: string | undefined): readonly string[] {
  if (!value || value.trim() === '') {
    return ['https://app.campus360.local', 'http://localhost:5173', 'capacitor://localhost'];
  }
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

function resolveEnvironment(): Environment {
  const env = (process.env.NODE_ENV || 'development').trim().toLowerCase();
  if (env === 'production') return 'production';
  if (env === 'test') return 'test';
  return 'development';
}

export function loadConfig(): ServerConfig {
  const env = resolveEnvironment();
  const port = parseNumber(process.env.PORT || process.env.SERVER_PORT, 8443);
  const apiPrefix = (process.env.API_PREFIX || '/api/v1').replace(/\/+$/, '');

  const databaseUrl = process.env.DATABASE_URL?.trim();
  const host = process.env.PGHOST?.trim() || 'localhost';
  const dbPort = parseNumber(process.env.PGPORT, 5432);
  const database = process.env.PGDATABASE?.trim() || 'campus360';
  const user = process.env.PGUSER?.trim() || 'postgres';
  const password = process.env.PGPASSWORD;
  const ssl = parseBoolean(process.env.PGSSL, false);

  const allowedOrigins = parseAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS);
  const windowMs = parseNumber(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);
  const maxRequests = parseNumber(process.env.RATE_LIMIT_MAX_REQUESTS, 100);

  return {
    env,
    isProduction: env === 'production',
    isTest: env === 'test',
    port,
    apiPrefix,
    database: {
      url: databaseUrl,
      host,
      port: dbPort,
      database,
      user,
      password,
      ssl,
      maxConnections: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    },
    cors: {
      allowedOrigins,
    },
    rateLimit: {
      windowMs,
      maxRequests,
    },
    resend: {
      apiKey: process.env.RESEND_API_KEY?.trim(),
      from: process.env.RESEND_FROM?.trim(),
    },
    publicAppUrl: process.env.PUBLIC_APP_URL?.trim() || 'https://campus360.space-z.ai',
    emailActivationBaseUrl:
      process.env.EMAIL_ACTIVATION_BASE_URL?.trim() ||
      process.env.PUBLIC_APP_URL?.trim() ||
      `http://localhost:${port}`,
    licenseSigningKeyFile: process.env.LICENSE_SIGNING_KEY_FILE?.trim(),
  };
}

// Configuration globale mise en cache
export const config: ServerConfig = loadConfig();

/**
 * Retourne une vue expurgée de la configuration SANS aucun secret ni mot de passe.
 * Utilisable pour les logs et diagnostics sécurisés.
 */
export function getSafeConfigSummary(cfg: ServerConfig = config): Record<string, unknown> {
  return {
    environment: cfg.env,
    port: cfg.port,
    apiPrefix: cfg.apiPrefix,
    database: {
      host: cfg.database.host,
      port: cfg.database.port,
      database: cfg.database.database,
      user: cfg.database.user,
      ssl: cfg.database.ssl,
      hasPassword: Boolean(cfg.database.password),
      hasDatabaseUrl: Boolean(cfg.database.url),
    },
    cors: {
      allowedOrigins: cfg.cors.allowedOrigins,
    },
    rateLimit: {
      windowMs: cfg.rateLimit.windowMs,
      maxRequests: cfg.rateLimit.maxRequests,
    },
    resendConfigured: Boolean(cfg.resend.apiKey),
    licenseKeyFileConfigured: Boolean(cfg.licenseSigningKeyFile),
  };
}
