import fs from 'node:fs';
import path from 'node:path';
import { getPool, closeDatabasePool } from './connection';

export async function runMigrations(): Promise<{ success: boolean; applied: string[]; error?: string }> {
  const migrationsDir = path.resolve(__dirname, '../../migrations');

  if (!fs.existsSync(migrationsDir)) {
    return { success: false, applied: [], error: `Migrations directory not found: ${migrationsDir}` };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const applied: string[] = [];
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Table de suivi des migrations si nécessaire
    await client.query(`
      CREATE TABLE IF NOT EXISTS _schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const { rows: existingRows } = await client.query<{ version: string }>(
      'SELECT version FROM _schema_migrations'
    );
    const appliedSet = new Set(existingRows.map((r: { version: string }) => r.version));

    for (const file of files) {
      if (appliedSet.has(file)) {
        continue;
      }

      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');

      console.log(`[Migrations] Applying ${file}...`);
      await client.query(sql);
      await client.query('INSERT INTO _schema_migrations (version) VALUES ($1)', [file]);
      applied.push(file);
      console.log(`[Migrations] Successfully applied ${file}`);
    }

    await client.query('COMMIT');
    return { success: true, applied };
  } catch (err: any) {
    await client.query('ROLLBACK');
    return {
      success: false,
      applied,
      error: err?.message || 'Failed to apply migrations',
    };
  } finally {
    client.release();
  }
}

// Exécution directe via script CLI
if (require.main === module) {
  runMigrations()
    .then((result) => {
      if (result.success) {
        console.log(`[Migrations] Completed. Applied: ${result.applied.length} migration(s).`);
        process.exit(0);
      } else {
        console.error('[Migrations] Failed:', result.error);
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error('[Migrations] Fatal error:', err.message);
      process.exit(1);
    })
    .finally(() => {
      closeDatabasePool();
    });
}
