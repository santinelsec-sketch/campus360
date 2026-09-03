import Database from 'better-sqlite3';

/**
 * A single migration step.
 * - version:  unique sequential integer
 * - name:    human-readable label
 * - up:      DDL / DML statements executed when applying the migration
 */
interface Migration {
  version: number;
  name: string;
  up: string[];
}

/**
 * Ordered list of all known migrations.
 * Version 1 creates the schema_version tracking table and delegates
 * the actual schema creation to initDatabase() – this file only
 * handles incremental deltas applied after the initial schema.
 *
 * Future migrations are added here with version N+1.
 */
const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: [
      // The full schema is created by initDatabase().
      // This placeholder migration records that the base schema exists.
    ],
  },
  {
    version: 2,
    name: 'students_class_id_nullable',
    up: [
      // Rebuild the students table so class_id is nullable (a student may be
      // enrolled without an assigned class). SQLite cannot ALTER a NOT NULL
      // constraint, so the table is rebuilt; foreign keys must be disabled
      // around the migration (handled by the caller).
      `CREATE TABLE students_v2 (
        id             TEXT PRIMARY KEY,
        matricule      TEXT NOT NULL UNIQUE,
        first_name     TEXT NOT NULL,
        last_name      TEXT NOT NULL,
        date_of_birth  TEXT,
        gender         TEXT,
        class_id       TEXT REFERENCES classes(id) ON DELETE SET NULL,
        guardian_id    TEXT REFERENCES guardians(id) ON DELETE SET NULL,
        phone          TEXT,
        address        TEXT,
        photo_path     TEXT,
        status         TEXT NOT NULL DEFAULT 'active',
        created_at     TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `INSERT INTO students_v2
        (id, matricule, first_name, last_name, date_of_birth, gender, class_id,
         guardian_id, phone, address, photo_path, status, created_at, updated_at)
       SELECT id, matricule, first_name, last_name, date_of_birth, gender, class_id,
         guardian_id, phone, address, photo_path, status, created_at, updated_at
       FROM students`,
      `DROP TABLE students`,
      `ALTER TABLE students_v2 RENAME TO students`,
      `CREATE INDEX IF NOT EXISTS idx_students_class_id ON students(class_id)`,
      `CREATE INDEX IF NOT EXISTS idx_students_matricule ON students(matricule)`,
    ],
  },
  {
    version: 3,
    name: 'campus360_complete_modules',
    up: [
      `CREATE TABLE IF NOT EXISTS timetables (
        id          TEXT PRIMARY KEY,
        school_id   TEXT REFERENCES schools(id) ON DELETE CASCADE,
        class_id    TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        subject_id  TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
        teacher_id  TEXT REFERENCES staff(id) ON DELETE SET NULL,
        day_of_week TEXT NOT NULL,
        start_time  TEXT NOT NULL,
        end_time    TEXT NOT NULL,
        room        TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_timetables_class_id  ON timetables(class_id)`,
      `CREATE INDEX IF NOT EXISTS idx_timetables_teacher_id ON timetables(teacher_id)`,
      `CREATE TABLE IF NOT EXISTS notification_settings (
        id          TEXT PRIMARY KEY,
        school_id   TEXT REFERENCES schools(id) ON DELETE CASCADE,
        event_type  TEXT NOT NULL,
        template    TEXT NOT NULL,
        channel     TEXT NOT NULL DEFAULT 'SMS',
        is_enabled  INTEGER NOT NULL DEFAULT 1,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    ],
  },
  {
    version: 4,
    name: 'email_verification_support',
    up: [
      `CREATE TABLE IF NOT EXISTS email_verifications (
        id          TEXT PRIMARY KEY,
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code        TEXT NOT NULL,
        expires_at  TEXT NOT NULL,
        used        INTEGER NOT NULL DEFAULT 0,
        attempts    INTEGER NOT NULL DEFAULT 0,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_email_verifications_user_id ON email_verifications(user_id)`,
    ],
  },
];

/**
 * Ensures the schema_version tracking table exists, then runs every
 * migration whose version is greater than the currently stored version.
 *
 * Each migration is executed inside a transaction so a failed migration
 * does not leave the database in a half-migrated state.
 *
 * @param db - An open better-sqlite3 database instance
 */
export function runMigrations(db: Database.Database): void {
  // Create the tracking table itself (idempotent)
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version     INTEGER NOT NULL PRIMARY KEY,
      name        TEXT NOT NULL,
      applied_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Determine the current version – default to 0 when the table is empty
  const currentRow = db
    .prepare('SELECT MAX(version) AS v FROM schema_version')
    .get() as { v: number | null } | undefined;

  const currentVersion: number = currentRow?.v ?? 0;

  // Find and apply pending migrations
  const pending = migrations.filter((m) => m.version > currentVersion);

  const insertVersion = db.prepare(
    `INSERT INTO schema_version (version, name, applied_at)
     VALUES (?, ?, datetime('now'))`
  );

  for (const migration of pending) {
    const applyMigration = db.transaction(() => {
      for (const stmt of migration.up) {
        db.exec(stmt);
      }
      insertVersion.run(migration.version, migration.name);
    });

    applyMigration();
  }
}

/**
 * Returns the current schema version number stored in the database.
 * Returns 0 if no migrations have been applied yet.
 */
export function getCurrentVersion(db: Database.Database): number {
  const row = db
    .prepare('SELECT MAX(version) AS v FROM schema_version')
    .get() as { v: number | null } | undefined;
  return row?.v ?? 0;
}
