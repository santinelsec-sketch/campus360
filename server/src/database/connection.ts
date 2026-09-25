import pg, { Pool, PoolConfig, QueryResult, QueryResultRow } from 'pg';
import { config } from '../config/environment';

let poolInstance: Pool | null = null;

export function getPool(): Pool {
  if (!poolInstance) {
    const poolConfig: PoolConfig = config.database.url
      ? {
          connectionString: config.database.url,
          ssl: config.database.ssl ? { rejectUnauthorized: false } : undefined,
          max: config.database.maxConnections,
          idleTimeoutMillis: config.database.idleTimeoutMillis,
          connectionTimeoutMillis: config.database.connectionTimeoutMillis,
        }
      : {
          host: config.database.host,
          port: config.database.port,
          database: config.database.database,
          user: config.database.user,
          password: config.database.password,
          ssl: config.database.ssl ? { rejectUnauthorized: false } : undefined,
          max: config.database.maxConnections,
          idleTimeoutMillis: config.database.idleTimeoutMillis,
          connectionTimeoutMillis: config.database.connectionTimeoutMillis,
        };

    poolInstance = new Pool(poolConfig);

    // Écouter les erreurs sur les clients inactifs pour éviter les crashs inattendus
    poolInstance.on('error', (err: Error) => {
      console.error('[Database Pool Warning] Idle client error:', err.message);
    });
  }

  return poolInstance;
}

export interface PingResult {
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

/**
 * Vérifie la santé de la connexion PostgreSQL avec timeout.
 */
export async function pingDatabase(timeoutMs = 3000): Promise<PingResult> {
  const start = Date.now();
  const pool = getPool();

  try {
    const queryPromise = pool.query('SELECT 1 AS alive');
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`Database ping timed out after ${timeoutMs}ms`)), timeoutMs);
    });

    await Promise.race([queryPromise, timeoutPromise]);
    const latencyMs = Date.now() - start;
    return { ok: true, latencyMs };
  } catch (err: any) {
    const latencyMs = Date.now() - start;
    return {
      ok: false,
      latencyMs,
      error: err?.message || 'Database connection error',
    };
  }
}

/**
 * Exécute une requête SQL typée sur le pool PostgreSQL.
 */
export async function query<R extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<R>> {
  const pool = getPool();
  return pool.query<R>(text, params);
}

/**
 * Fermeture propre du pool pour l'arrêt gracieux du serveur.
 */
export async function closeDatabasePool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
