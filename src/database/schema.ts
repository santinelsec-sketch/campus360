import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from './connection';
import { runMigrations } from './migrations';

/**
 * Creates the entire Campus360 database schema inside the given database.
 * All statements use parameterised queries where values are supplied –
 * the DDL statements themselves are constant strings with no user input.
 *
 * After creating tables and indexes it seeds the three default roles
 * (admin, secretaire, enseignant) when they do not already exist.
 */
export function initDatabase(dbPath: string): Database.Database {
  const db: Database.Database = getDatabase(dbPath);

  // ─── DDL: Tables ───────────────────────────────────────────────────────

  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS permissions (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL UNIQUE,
      module      TEXT NOT NULL,
      action      TEXT NOT NULL,
      description TEXT
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id       TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      PRIMARY KEY (role_id, permission_id)
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id                TEXT PRIMARY KEY,
      full_name         TEXT NOT NULL,
      email             TEXT NOT NULL UNIQUE,
      password_hash     TEXT NOT NULL,
      role_id           TEXT NOT NULL REFERENCES roles(id),
      is_email_verified INTEGER NOT NULL DEFAULT 0,
      is_active         INTEGER NOT NULL DEFAULT 1,
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      type        TEXT NOT NULL CHECK(type IN ('COLLEGE', 'LYCEE')),
      address     TEXT,
      phone       TEXT,
      email       TEXT,
      logo_path   TEXT,
      stamp_path  TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS academic_years (
      id               TEXT PRIMARY KEY,
      school_id        TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      year             TEXT NOT NULL,
      start_date       TEXT,
      end_date         TEXT,
      is_current       INTEGER NOT NULL DEFAULT 0,
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS grade_periods (
      id                TEXT PRIMARY KEY,
      academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      name              TEXT NOT NULL,
      start_date        TEXT,
      end_date          TEXT,
      order_num         INTEGER
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS classes (
      id            TEXT PRIMARY KEY,
      school_id     TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name          TEXT NOT NULL,
      level         TEXT,
      division      TEXT,
      series        TEXT,
      capacity      INTEGER,
      main_teacher_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
      established_at TEXT
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS guardians (
      id          TEXT PRIMARY KEY,
      full_name   TEXT NOT NULL,
      phone       TEXT,
      email       TEXT,
      address     TEXT,
      occupation  TEXT,
      relationship TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS students (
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
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS staff (
      id          TEXT PRIMARY KEY,
      matricule   TEXT NOT NULL UNIQUE,
      first_name  TEXT NOT NULL,
      last_name   TEXT NOT NULL,
      function    TEXT,
      phone       TEXT,
      email       TEXT,
      specialty   TEXT,
      user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
      status      TEXT NOT NULL DEFAULT 'active',
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS subjects (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      coefficient REAL,
      class_id    TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      teacher_id  TEXT REFERENCES staff(id) ON DELETE SET NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS timetables (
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
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS enrollments (
      id               TEXT PRIMARY KEY,
      student_id       TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id         TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      enrollment_date  TEXT,
      type             TEXT,
      status           TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS grades (
      id               TEXT PRIMARY KEY,
      student_id       TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id       TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      period_id        TEXT NOT NULL REFERENCES grade_periods(id) ON DELETE CASCADE,
      value            REAL NOT NULL CHECK(value >= 0 AND value <= 20),
      coefficient      REAL,
      evaluation_type  TEXT NOT NULL DEFAULT 'devoir',
      status           TEXT NOT NULL DEFAULT 'validated',
      observation      TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS attendance (
      id            TEXT PRIMARY KEY,
      student_id    TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id      TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      date          TEXT NOT NULL,
      time_slot     TEXT DEFAULT 'Matin',
      status        TEXT NOT NULL,
      reason        TEXT,
      duration      TEXT,
      justification TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS payments (
      id           TEXT PRIMARY KEY,
      student_id   TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      amount       REAL NOT NULL,
      paid_amount  REAL NOT NULL DEFAULT 0,
      date         TEXT,
      fee_type     TEXT,
      reference    TEXT,
      status       TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      id               TEXT PRIMARY KEY,
      user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      school_id        TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      pack             TEXT,
      amount           REAL,
      status           TEXT,
      activation_date  TEXT,
      expiration_date  TEXT,
      transaction_id   TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS email_verifications (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code        TEXT NOT NULL,
      expires_at  TEXT NOT NULL,
      used        INTEGER NOT NULL DEFAULT 0,
      attempts    INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS notification_settings (
      id          TEXT PRIMARY KEY,
      school_id   TEXT REFERENCES schools(id) ON DELETE CASCADE,
      event_type  TEXT NOT NULL,
      template    TEXT NOT NULL,
      channel     TEXT NOT NULL DEFAULT 'SMS',
      is_enabled  INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id          TEXT PRIMARY KEY,
      user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
      action      TEXT NOT NULL,
      module      TEXT NOT NULL,
      details     TEXT,
      ip_address  TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS backups (
      id          TEXT PRIMARY KEY,
      file_path   TEXT NOT NULL,
      size        INTEGER,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token       TEXT NOT NULL UNIQUE,
      expires_at  TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      is_active   INTEGER NOT NULL DEFAULT 1
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS school_settings (
      id          TEXT PRIMARY KEY,
      school_id   TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      key         TEXT NOT NULL,
      value       TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // ─── DDL: Indexes ───────────────────────────────────────────────────────

  db.exec(`CREATE INDEX IF NOT EXISTS idx_students_class_id   ON students(class_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_students_matricule   ON students(matricule);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_grades_student_id    ON grades(student_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_grades_subject_id    ON grades(subject_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_attendance_student_id ON attendance(student_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_attendance_date      ON attendance(date);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_payments_student_id  ON payments(student_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_enrollments_student_id ON enrollments(student_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_timetables_class_id  ON timetables(class_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_timetables_teacher_id ON timetables(teacher_id);`);

  // ─── Seed: Default roles ────────────────────────────────────────────────

  const defaultRoles = [
    { name: 'admin',       description: 'Administrateur principal – accès complet' },
    { name: 'secretaire',  description: 'Secrétaire – gestion des inscriptions et dossiers' },
    { name: 'enseignant',  description: 'Enseignant – gestion des notes et présences' },
    { name: 'surveillant', description: 'Surveillant général – gestion des absences et discipline' },
    { name: 'comptable',   description: 'Comptable – gestion des paiements et finances' },
  ];

  const insertRole = db.prepare(
    `INSERT OR IGNORE INTO roles (id, name, description, created_at)
     VALUES (?, ?, ?, datetime('now'))`
  );

  for (const role of defaultRoles) {
    insertRole.run(uuidv4(), role.name, role.description);
  }

  // ─── Seed: Default school ────────────────────────────────────────────────

  const checkSchool = db.prepare('SELECT id FROM schools LIMIT 1');
  const existingSchool = checkSchool.get();

  let schoolId: string;

  if (!existingSchool) {
    schoolId = uuidv4();
    const insertSchool = db.prepare(
      `INSERT INTO schools (id, name, type, created_at, updated_at)
       VALUES (?, ?, ?, datetime('now'), datetime('now'))`
    );
    insertSchool.run(schoolId, 'Établissement Par Défaut', 'COLLEGE');
  } else {
    schoolId = (existingSchool as { id: string }).id;
  }

  // ─── Seed: Default academic year ────────────────────────────────────────

  const checkAcademicYear = db.prepare('SELECT id FROM academic_years LIMIT 1');
  const existingYear = checkAcademicYear.get();

  if (!existingYear) {
    const currentYear = new Date().getFullYear();
    const insertYear = db.prepare(
      `INSERT INTO academic_years (id, school_id, year, start_date, end_date, is_current, created_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
    );
    insertYear.run(
      uuidv4(),
      schoolId,
      `${currentYear}-${currentYear + 1}`,
      `${currentYear}-09-01`,
      `${currentYear + 1}-06-30`,
      1
    );
  }

  // ─── Incremental migrations (foreign keys off: some rebuild tables) ────

  db.pragma('foreign_keys = OFF');
  runMigrations(db);
  db.pragma('foreign_keys = ON');

  return db;
}
