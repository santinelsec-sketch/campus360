import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

let dbInstance: Database.Database | null = null;

/**
 * Returns a singleton better-sqlite3 database instance.
 * Creates the data/ directory if it does not exist, enables WAL journal mode,
 * and sets a busy timeout of 5000 ms.
 */
export function getDatabase(dbPath?: string): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  // Resolve the database file path
  const resolvedPath = dbPath
    ? path.resolve(dbPath)
    : path.join(process.cwd(), 'data', 'campus360.db');

  // Ensure the parent directory exists
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Create the connection
  dbInstance = new Database(resolvedPath);

  // Enable WAL mode for better concurrent read performance
  dbInstance.pragma('journal_mode = WAL');

  // Set busy timeout to 5 seconds so concurrent writers wait instead of failing
  dbInstance.pragma('busy_timeout = 5000');

  // Enable foreign keys
  dbInstance.pragma('foreign_keys = ON');

  return dbInstance;
}

/**
 * Closes the underlying database connection and resets the singleton.
 * Useful for testing or graceful shutdown.
 */
export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
