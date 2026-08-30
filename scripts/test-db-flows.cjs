// Simulates the app's data flows against a temp database using the compiled
// main-process code. Run with Electron's Node so the native modules match:
//   ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron.exe scripts/test-db-flows.js
const fs = require('fs');
const path = require('path');
const os = require('os');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'c360-test-'));
const dbPath = path.join(tmp, 'campus360.db');

// 1. Simulate a legacy database: students with NOT NULL class_id (old shape)
const Database = require('better-sqlite3');
const legacy = new Database(dbPath);
legacy.exec(`
  CREATE TABLE classes (id TEXT PRIMARY KEY, school_id TEXT, name TEXT, level TEXT, division TEXT, capacity INTEGER, established_at TEXT);
  CREATE TABLE students (
    id TEXT PRIMARY KEY, matricule TEXT NOT NULL UNIQUE, first_name TEXT NOT NULL, last_name TEXT NOT NULL,
    date_of_birth TEXT, gender TEXT, class_id TEXT NOT NULL, guardian_id TEXT, phone TEXT, address TEXT,
    photo_path TEXT, status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  INSERT INTO classes (id, name) VALUES ('cls-1', '6eme A');
  INSERT INTO students (id, matricule, first_name, last_name, class_id) VALUES ('stu-old', 'C360-2026-0001', 'Ali', 'Oued', 'cls-1');
`);
legacy.close();

// 2. Init through the app code (DDL IF NOT EXISTS keeps old tables → migration rebuilds)
const { initDatabase } = require(path.join(__dirname, '..', 'dist', 'database', 'schema.js'));
const db = initDatabase(dbPath);

const assert = (cond, label) => {
  console.log((cond ? 'PASS' : 'FAIL') + ' - ' + label);
  if (!cond) process.exitCode = 1;
};

// 3. Admin role lookup (App.tsx onboarding flow)
const roleRow = db.prepare(`SELECT id FROM roles WHERE name = 'admin'`).get();
assert(!!roleRow, 'role admin trouvé par nom');

// 4. Insert admin user (previously failed with role_id = 1 FK violation)
db.prepare(
  `INSERT INTO users (id, full_name, email, password_hash, role_id, is_email_verified, is_active, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, 0, 1, datetime('now'), datetime('now'))`
).run('usr-1', 'Admin Test', 'admin@test.ci', 'argon2hash', roleRow.id);
assert(true, 'insertion utilisateur avec role_id UUID');

// 5. School + academic year
db.prepare(
  `INSERT INTO schools (id, name, type, created_at, updated_at) VALUES (?, ?, 'COLLEGE', datetime('now'), datetime('now'))`
).run('sch-1', 'EPP Test');
db.prepare(
  `INSERT INTO academic_years (id, school_id, year, is_current, created_at) VALUES (?, ?, '2026-2027', 1, datetime('now'))`
).run('ay-1', 'sch-1');

// 6. Class without school_id (class:create fallback) + student WITHOUT class (nullable)
db.prepare(
  `INSERT INTO classes (id, school_id, name, level, division, capacity, established_at)
   VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
).run('cls-new', 'sch-1', '5eme B', '5eme', 'B', 40);
db.prepare(
  `INSERT INTO students (id, matricule, first_name, last_name, date_of_birth, gender, class_id, guardian_id, phone, address, photo_path, status, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`
).run('stu-new', 'C360-2026-0002', 'Fatou', 'Kone', null, 'F', null, null, null, null, null);
assert(true, 'élève créé sans classe (class_id nullable)');

// 7. Legacy row preserved by migration
const old = db.prepare(`SELECT * FROM students WHERE id = 'stu-old'`).get();
assert(!!old && old.class_id === 'cls-1', 'données existantes conservées par la migration');

// 8. SettingsPage queries fixed
db.prepare(`SELECT * FROM grade_periods WHERE academic_year_id = ? ORDER BY start_date`).all('ay-1');
db.prepare("INSERT INTO grade_periods (id, academic_year_id, name, start_date, end_date) VALUES (?, ?, ?, ?, ?)")
  .run('gp-1', 'ay-1', 'Trimestre 1', '2026-10-01', '2026-12-31');
db.prepare("SELECT u.id, u.full_name, u.email, r.name AS role, CASE u.is_active WHEN 1 THEN 'active' ELSE 'inactive' END AS status, u.created_at FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.created_at DESC").all();
db.prepare("SELECT s.id, u.full_name AS user_name, '' AS device, s.created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.is_active = 1 ORDER BY s.created_at DESC").all();
db.prepare('SELECT id, created_at AS date, size FROM backups ORDER BY created_at DESC').all();
db.prepare('UPDATE sessions SET is_active = 0').run();
db.prepare("UPDATE users SET role_id = (SELECT id FROM roles WHERE name = ?) WHERE id = ?").run('enseignant', 'usr-1');
db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(0, 'usr-1');
assert(true, 'toutes les requêtes SettingsPage passent');

// 9. Grade on a created period
db.prepare(`INSERT INTO subjects (id, name, class_id) VALUES (?, ?, ?)`).run('sub-1', 'Maths', 'cls-new');
db.prepare(
  `INSERT INTO grades (id, student_id, subject_id, period_id, value, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
).run('g-1', 'stu-old', 'sub-1', 'gp-1', 15.5);
assert(true, 'note insérée (FK grade_periods OK)');

const v = db.prepare('SELECT MAX(version) AS v FROM schema_version').get();
console.log('schema_version =', v.v);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('DONE');
