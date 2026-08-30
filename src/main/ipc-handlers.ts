import { ipcMain, app } from 'electron';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database/connection';
import {
  hashPassword,
  verifyPassword,
  generateToken,
  generateVerificationCode,
} from './security';

// ── Helpers ────────────────────────────────────────────────────────────────

const GENERIC_ERROR = { success: false, error: 'Une erreur est survenue.' };

/** Wrap an IPC handler so it always returns a safe shape on error. */
function safeHandler<T extends (...args: any[]) => any>(
  fn: T,
): (...args: Parameters<T>) => Promise<unknown> {
  return async (...args: Parameters<T>) => {
    try {
      return await fn(...args);
    } catch (err) {
      console.error('[IPC]', err);
      return GENERIC_ERROR;
    }
  };
}

/** Generate the next sequential matricule for a given prefix. */
function generateMatricule(prefix: string): string {
  const year = new Date().getFullYear();
  const db = getDatabase();
  const like = `${prefix}-${year}-%`;
  const row = db
    .prepare(`SELECT matricule FROM students WHERE matricule LIKE ? UNION ALL SELECT matricule FROM staff WHERE matricule LIKE ? ORDER BY matricule DESC LIMIT 1`)
    .get(like, like) as { matricule: string } | undefined;

  let next = 1;
  if (row) {
    const parts = row.matricule.split('-');
    const num = parseInt(parts[2], 10);
    if (!isNaN(num)) next = num + 1;
  }
  return `${prefix}-${year}-${String(next).padStart(4, '0')}`;
}

// ── Allowed image extensions & max size ───────────────────────────────────

const ALLOWED_IMG_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.svg']);
const MAX_UPLOAD_SIZE = 2 * 1024 * 1024; // 2 MB

function validateUpload(originalName: string, buffer: ArrayBuffer): string | null {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_IMG_EXTENSIONS.has(ext)) {
    return 'Extension non autorisee. Utilisez png, jpg ou svg.';
  }
  if (buffer.byteLength > MAX_UPLOAD_SIZE) {
    return 'Fichier trop volumineux. Maximum 2 Mo.';
  }
  return null;
}

// ── Registration entry point ───────────────────────────────────────────────

export function registerAllHandlers(): void {
  const uploadsDir = path.join(app.getPath('userData'), 'uploads');
  const backupsDir = path.join(app.getPath('userData'), 'backups');

  // Ensure required directories exist
  for (const dir of [uploadsDir, backupsDir]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  // ========================================================================
  // DB raw helpers
  // ========================================================================

  ipcMain.handle('db:query', safeHandler((_event, sql: string, params?: unknown[]) => {
    const db = getDatabase();
    const stmt = db.prepare(sql);
    const rows = params ? stmt.all(...params) : stmt.all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('db:run', safeHandler((_event, sql: string, params?: unknown[]) => {
    const db = getDatabase();
    const stmt = db.prepare(sql);
    const result = params ? stmt.run(...params) : stmt.run();
    return { success: true, data: result };
  }));

  ipcMain.handle('db:all', safeHandler((_event, sql: string, params?: unknown[]) => {
    const db = getDatabase();
    const stmt = db.prepare(sql);
    const rows = params ? stmt.all(...params) : stmt.all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('db:get', safeHandler((_event, sql: string, params?: unknown[]) => {
    const db = getDatabase();
    const stmt = db.prepare(sql);
    const row = params ? stmt.get(...params) : stmt.get();
    return { success: true, data: row };
  }));

  // ========================================================================
  // Auth
  // ========================================================================

  ipcMain.handle('auth:hash-password', safeHandler(async (_event, password: string) => {
    const hash = await hashPassword(password);
    return { success: true, data: hash };
  }));

  ipcMain.handle('auth:verify-password', safeHandler(async (_event, hash: string, password: string) => {
    const valid = await verifyPassword(hash, password);
    return { success: true, data: valid };
  }));

  ipcMain.handle('auth:create-session', safeHandler(async (_event, userId: string) => {
    const db = getDatabase();
    const token = generateToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const id = uuidv4();
    db.prepare(
      `INSERT INTO sessions (id, user_id, token, expires_at, is_active)
       VALUES (?, ?, ?, ?, 1)`
    ).run(id, userId, token, expiresAt);
    return { success: true, data: { id, token, expires_at: expiresAt } };
  }));

  ipcMain.handle('auth:verify-session', safeHandler((_event, token: string) => {
    const db = getDatabase();
    const row = db.prepare(
      `SELECT s.*, u.full_name, u.email, u.role_id, u.is_active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.is_active = 1 AND s.expires_at > datetime('now')`
    ).get(token);
    if (!row) {
      return { success: false, data: null };
    }
    return { success: true, data: row };
  }));

  ipcMain.handle('auth:invalidate-session', safeHandler((_event, token: string) => {
    const db = getDatabase();
    db.prepare(`UPDATE sessions SET is_active = 0 WHERE token = ?`).run(token);
    return { success: true };
  }));

  // ========================================================================
  // School
  // ========================================================================

  ipcMain.handle('school:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();
    const academicYear = data.academic_year as string | undefined;

    const insertSchool = db.prepare(
      `INSERT INTO schools (id, name, type, address, phone, email, logo_path, stamp_path, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    );
    insertSchool.run(
      id,
      data.name,
      data.type || 'COLLEGE',
      data.address ?? null,
      data.phone ?? null,
      data.email ?? null,
      data.logo_path ?? null,
      data.stamp_path ?? null,
    );

    // Create first academic year
    if (academicYear) {
      const ayId = uuidv4();
      db.prepare(
        `INSERT INTO academic_years (id, school_id, year, start_date, end_date, is_current, created_at)
         VALUES (?, ?, ?, ?, ?, 1, datetime('now'))`
      ).run(ayId, id, academicYear, data.start_date ?? null, data.end_date ?? null);
    }

    const school = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(id);
    return { success: true, data: school };
  }));

  ipcMain.handle('school:get', safeHandler(() => {
    const db = getDatabase();
    const school = db.prepare(`SELECT * FROM schools LIMIT 1`).get();
    if (school) {
      const ay = db.prepare(
        `SELECT * FROM academic_years WHERE school_id = ? AND is_current = 1 LIMIT 1`
      ).get((school as { id: string }).id);
      return { success: true, data: { ...school, academic_year: ay } };
    }
    return { success: true, data: null };
  }));

  ipcMain.handle('school:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE schools SET name = ?, type = ?, address = ?, phone = ?, email = ?,
         logo_path = ?, stamp_path = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.name,
      data.type,
      data.address ?? null,
      data.phone ?? null,
      data.email ?? null,
      data.logo_path ?? null,
      data.stamp_path ?? null,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  const handleFileUpload = (subdir: string) =>
    safeHandler((_event, uploadData: { buffer: ArrayBuffer; originalName: string }) => {
      const error = validateUpload(uploadData.originalName, uploadData.buffer);
      if (error) return { success: false, error };

      const ext = path.extname(uploadData.originalName).toLowerCase();
      const filename = `${uuidv4()}${ext}`;
      const filePath = path.join(uploadsDir, subdir, filename);

      // Ensure subdirectory exists
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(filePath, Buffer.from(uploadData.buffer));
      return { success: true, data: filePath };
    });

  ipcMain.handle('school:upload-logo', handleFileUpload('logos'));
  ipcMain.handle('school:upload-stamp', handleFileUpload('stamps'));

  // ========================================================================
  // Student
  // ========================================================================

  ipcMain.handle('student:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();
    const matricule = generateMatricule('C360');

    db.prepare(
      `INSERT INTO students (id, matricule, first_name, last_name, date_of_birth, gender,
         class_id, guardian_id, phone, address, photo_path, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`
    ).run(
      id,
      matricule,
      data.first_name,
      data.last_name,
      data.date_of_birth ?? null,
      data.gender ?? null,
      data.class_id,
      data.guardian_id ?? null,
      data.phone ?? null,
      data.address ?? null,
      data.photo_path ?? null,
    );

    const student = db.prepare(`SELECT * FROM students WHERE id = ?`).get(id);
    return { success: true, data: student };
  }));

  ipcMain.handle('student:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT s.*, c.name AS class_name
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       WHERE s.status = 'active'
       ORDER BY s.last_name, s.first_name`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('student:get', safeHandler((_event, id: string) => {
    const db = getDatabase();
    const row = db.prepare(
      `SELECT s.*, c.name AS class_name
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?`
    ).get(id);
    return { success: true, data: row };
  }));

  ipcMain.handle('student:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE students SET first_name = ?, last_name = ?, date_of_birth = ?, gender = ?,
         class_id = ?, guardian_id = ?, phone = ?, address = ?, photo_path = ?,
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.first_name,
      data.last_name,
      data.date_of_birth ?? null,
      data.gender ?? null,
      data.class_id,
      data.guardian_id ?? null,
      data.phone ?? null,
      data.address ?? null,
      data.photo_path ?? null,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM students WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  ipcMain.handle('student:archive', safeHandler((_event, id: string) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE students SET status = 'archived', updated_at = datetime('now') WHERE id = ?`
    ).run(id);
    return { success: true };
  }));

  // ========================================================================
  // Staff
  // ========================================================================

  ipcMain.handle('staff:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();
    const matricule = generateMatricule('STF');

    db.prepare(
      `INSERT INTO staff (id, matricule, first_name, last_name, function, phone, email,
         status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`
    ).run(
      id,
      matricule,
      data.first_name,
      data.last_name,
      data.function ?? null,
      data.phone ?? null,
      data.email ?? null,
    );

    const staff = db.prepare(`SELECT * FROM staff WHERE id = ?`).get(id);
    return { success: true, data: staff };
  }));

  ipcMain.handle('staff:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT * FROM staff WHERE status = 'active' ORDER BY last_name, first_name`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('staff:get', safeHandler((_event, id: string) => {
    const db = getDatabase();
    const row = db.prepare(`SELECT * FROM staff WHERE id = ?`).get(id);
    return { success: true, data: row };
  }));

  ipcMain.handle('staff:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE staff SET first_name = ?, last_name = ?, function = ?, phone = ?, email = ?,
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.first_name,
      data.last_name,
      data.function ?? null,
      data.phone ?? null,
      data.email ?? null,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM staff WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  ipcMain.handle('staff:archive', safeHandler((_event, id: string) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE staff SET status = 'archived', updated_at = datetime('now') WHERE id = ?`
    ).run(id);
    return { success: true };
  }));

  // ========================================================================
  // Class
  // ========================================================================

  ipcMain.handle('class:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    // Resolve school_id server-side when the renderer doesn't supply it
    // (the app is single-establishment).
    let schoolId = data.school_id as string | undefined;
    if (!schoolId) {
      const school = db.prepare(`SELECT id FROM schools LIMIT 1`).get() as { id: string } | undefined;
      schoolId = school?.id;
    }
    if (!schoolId) {
      return { success: false, error: 'Aucun etablissement configure.' };
    }

    const id = uuidv4();

    db.prepare(
      `INSERT INTO classes (id, school_id, name, level, division, capacity, established_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      schoolId,
      data.name,
      data.level ?? null,
      data.division ?? null,
      data.capacity ?? null,
    );

    const cls = db.prepare(`SELECT * FROM classes WHERE id = ?`).get(id);
    return { success: true, data: cls };
  }));

  ipcMain.handle('class:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT c.*, COUNT(s.id) AS student_count
       FROM classes c
       LEFT JOIN students s ON s.class_id = c.id AND s.status = 'active'
       GROUP BY c.id
       ORDER BY c.level, c.division`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('class:get', safeHandler((_event, id: string) => {
    const db = getDatabase();
    const row = db.prepare(
      `SELECT c.*, COUNT(s.id) AS student_count
       FROM classes c
       LEFT JOIN students s ON s.class_id = c.id AND s.status = 'active'
       WHERE c.id = ?
       GROUP BY c.id`
    ).get(id);
    return { success: true, data: row };
  }));

  ipcMain.handle('class:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE classes SET name = ?, level = ?, division = ?, capacity = ? WHERE id = ?`
    ).run(
      data.name,
      data.level ?? null,
      data.division ?? null,
      data.capacity ?? null,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM classes WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  ipcMain.handle('class:delete', safeHandler((_event, id: string) => {
    const db = getDatabase();
    db.prepare(`DELETE FROM classes WHERE id = ?`).run(id);
    return { success: true };
  }));

  // ========================================================================
  // Enrollment
  // ========================================================================

  ipcMain.handle('enrollment:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();

    db.prepare(
      `INSERT INTO enrollments (id, student_id, class_id, academic_year_id, enrollment_date,
         type, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      data.student_id,
      data.class_id,
      data.academic_year_id,
      data.enrollment_date ?? new Date().toISOString().slice(0, 10),
      data.type ?? 'new',
      data.status ?? 'active',
    );

    const enrollment = db.prepare(`SELECT * FROM enrollments WHERE id = ?`).get(id);
    return { success: true, data: enrollment };
  }));

  ipcMain.handle('enrollment:get-by-student', safeHandler((_event, studentId: string) => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT e.*, c.name AS class_name, ay.year AS academic_year
       FROM enrollments e
       JOIN classes c ON c.id = e.class_id
       JOIN academic_years ay ON ay.id = e.academic_year_id
       WHERE e.student_id = ?
       ORDER BY e.created_at DESC`
    ).all(studentId);
    return { success: true, data: rows };
  }));

  // ========================================================================
  // Grade
  // ========================================================================

  ipcMain.handle('grade:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const value = Number(data.value);
    if (isNaN(value) || value < 0 || value > 20) {
      return { success: false, error: 'La note doit etre entre 0 et 20.' };
    }

    const id = uuidv4();
    db.prepare(
      `INSERT INTO grades (id, student_id, subject_id, period_id, value, coefficient,
         observation, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    ).run(
      id,
      data.student_id,
      data.subject_id,
      data.period_id,
      value,
      data.coefficient ?? null,
      data.observation ?? null,
    );

    const grade = db.prepare(`SELECT * FROM grades WHERE id = ?`).get(id);
    return { success: true, data: grade };
  }));

  ipcMain.handle('grade:get-by-class-subject-period', safeHandler(
    (_event, classId: string, subjectId: string, periodId: string) => {
      const db = getDatabase();
      const rows = db.prepare(
        `SELECT g.*, s.first_name, s.last_name, s.matricule
         FROM grades g
         JOIN students s ON s.id = g.student_id
         WHERE s.class_id = ? AND g.subject_id = ? AND g.period_id = ?
         ORDER BY s.last_name, s.first_name`
      ).all(classId, subjectId, periodId);
      return { success: true, data: rows };
    },
  ));

  ipcMain.handle('grade:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const value = Number(data.value);
    if (isNaN(value) || value < 0 || value > 20) {
      return { success: false, error: 'La note doit etre entre 0 et 20.' };
    }

    db.prepare(
      `UPDATE grades SET value = ?, coefficient = ?, observation = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      value,
      data.coefficient ?? null,
      data.observation ?? null,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM grades WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  // ========================================================================
  // Attendance
  // ========================================================================

  ipcMain.handle('attendance:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();

    db.prepare(
      `INSERT INTO attendance (id, student_id, class_id, date, status, reason, duration,
         justification, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      data.student_id,
      data.class_id,
      data.date,
      data.status,
      data.reason ?? null,
      data.duration ?? null,
      data.justification ?? null,
    );

    const record = db.prepare(`SELECT * FROM attendance WHERE id = ?`).get(id);
    return { success: true, data: record };
  }));

  ipcMain.handle('attendance:get-by-date', safeHandler(
    (_event, date: string, classId?: string) => {
      const db = getDatabase();
      let rows;
      if (classId) {
        rows = db.prepare(
          `SELECT a.*, s.first_name, s.last_name, s.matricule, c.name AS class_name
           FROM attendance a
           JOIN students s ON s.id = a.student_id
           JOIN classes c ON c.id = a.class_id
           WHERE a.date = ? AND a.class_id = ?
           ORDER BY c.name, s.last_name, s.first_name`
        ).all(date, classId);
      } else {
        rows = db.prepare(
          `SELECT a.*, s.first_name, s.last_name, s.matricule, c.name AS class_name
           FROM attendance a
           JOIN students s ON s.id = a.student_id
           JOIN classes c ON c.id = a.class_id
           WHERE a.date = ?
           ORDER BY c.name, s.last_name, s.first_name`
        ).all(date);
      }
      return { success: true, data: rows };
    },
  ));

  // ========================================================================
  // Payment
  // ========================================================================

  ipcMain.handle('payment:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();

    db.prepare(
      `INSERT INTO payments (id, student_id, amount, paid_amount, date, fee_type, reference,
         status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    ).run(
      id,
      data.student_id,
      data.amount,
      data.paid_amount ?? 0,
      data.date ?? new Date().toISOString().slice(0, 10),
      data.fee_type ?? null,
      data.reference ?? null,
      data.status ?? 'unpaid',
    );

    const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(id);
    return { success: true, data: payment };
  }));

  ipcMain.handle('payment:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT p.*, s.first_name, s.last_name, s.matricule
       FROM payments p
       JOIN students s ON s.id = p.student_id
       ORDER BY p.created_at DESC`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('payment:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE payments SET paid_amount = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.paid_amount,
      data.status,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  // ========================================================================
  // Subscription
  // ========================================================================

  ipcMain.handle('subscription:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();

    db.prepare(
      `INSERT INTO subscriptions (id, user_id, school_id, pack, amount, status,
         activation_date, expiration_date, transaction_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      data.user_id,
      data.school_id,
      data.pack ?? null,
      data.amount ?? null,
      data.status ?? 'active',
      data.activation_date ?? new Date().toISOString().slice(0, 10),
      data.expiration_date ?? null,
      data.transaction_id ?? null,
    );

    const sub = db.prepare(`SELECT * FROM subscriptions WHERE id = ?`).get(id);
    return { success: true, data: sub };
  }));

  ipcMain.handle('subscription:get-current', safeHandler((_event, schoolId: string) => {
    const db = getDatabase();
    const row = db.prepare(
      `SELECT * FROM subscriptions
       WHERE school_id = ? AND status = 'active' AND expiration_date > datetime('now')
       ORDER BY created_at DESC LIMIT 1`
    ).get(schoolId);
    return { success: true, data: row };
  }));

  // ========================================================================
  // Email verification
  // ========================================================================

  ipcMain.handle('email-verification:create', safeHandler((_event, userId: string) => {
    const db = getDatabase();
    const id = uuidv4();
    const code = generateVerificationCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

    db.prepare(
      `INSERT INTO email_verifications (id, user_id, code, expires_at, used, attempts, created_at)
       VALUES (?, ?, ?, ?, 0, 0, datetime('now'))`
    ).run(id, userId, code, expiresAt);

    return { success: true, data: { id, code, expires_at: expiresAt } };
  }));

  ipcMain.handle('email-verification:verify', safeHandler(
    (_event, userId: string, code: string) => {
      const db = getDatabase();

      const row = db.prepare(
        `SELECT * FROM email_verifications
         WHERE user_id = ? AND used = 0
         ORDER BY created_at DESC LIMIT 1`
      ).get(userId) as {
        id: string;
        attempts: number;
        expires_at: string;
        used: number;
        code: string;
      } | undefined;

      if (!row) {
        return { success: false, error: 'Aucun code de verification trouve.' };
      }

      // Check if expired
      if (new Date(row.expires_at) < new Date()) {
        return { success: false, error: 'Le code a expire.' };
      }

      // Check if already used
      if (row.used === 1) {
        return { success: false, error: 'Le code a deja ete utilise.' };
      }

      // Check max attempts
      if (row.attempts >= 5) {
        return { success: false, error: 'Trop de tentatives. Veuillez demander un nouveau code.' };
      }

      // Validate code
      if (row.code !== code) {
        db.prepare(
          `UPDATE email_verifications SET attempts = attempts + 1 WHERE id = ?`
        ).run(row.id);
        const remaining = 5 - row.attempts - 1;
        return { success: false, error: `Code incorrect. ${remaining} tentative(s) restante(s).` };
      }

      // Success – mark as used
      db.prepare(
        `UPDATE email_verifications SET used = 1 WHERE id = ?`
      ).run(row.id);

      // Mark user email as verified
      db.prepare(
        `UPDATE users SET is_email_verified = 1 WHERE id = ?`
      ).run(userId);

      return { success: true };
    },
  ));

  // ========================================================================
  // Audit
  // ========================================================================

  ipcMain.handle('audit:log', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();

    db.prepare(
      `INSERT INTO audit_logs (id, user_id, action, module, details, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      data.user_id ?? null,
      data.action,
      data.module,
      data.details ?? null,
      data.ip_address ?? null,
    );

    return { success: true, data: { id } };
  }));

  ipcMain.handle('audit:get-logs', safeHandler((_event, limit?: number) => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT al.*, u.full_name AS user_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.created_at DESC
       LIMIT ?`
    ).all(limit ?? 100);
    return { success: true, data: rows };
  }));

  // ========================================================================
  // Backup
  // ========================================================================

  ipcMain.handle('backup:create', safeHandler(() => {
    const db = getDatabase();
    const dbPath = db.name;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFilename = `campus360-backup-${timestamp}.db`;
    const backupPath = path.join(backupsDir, backupFilename);

    fs.copyFileSync(dbPath, backupPath);

    const stats = fs.statSync(backupPath);
    const id = uuidv4();

    db.prepare(
      `INSERT INTO backups (id, file_path, size, created_at)
       VALUES (?, ?, ?, datetime('now'))`
    ).run(id, backupPath, stats.size);

    return { success: true, data: { id, file_path: backupPath, size: stats.size } };
  }));

  ipcMain.handle('backup:restore', safeHandler((_event, backupId: string) => {
    const db = getDatabase();
    const dbPath = db.name;

    const backup = db.prepare(`SELECT * FROM backups WHERE id = ?`).get(backupId) as {
      file_path: string;
    } | undefined;

    if (!backup) {
      return { success: false, error: 'Sauvegarde non trouvee.' };
    }

    if (!fs.existsSync(backup.file_path)) {
      return { success: false, error: 'Fichier de sauvegarde introuvable.' };
    }

    // Safety check: ensure target is a .db file
    if (path.extname(dbPath).toLowerCase() !== '.db') {
      return { success: false, error: 'Chemin de base de donnees invalide.' };
    }

    fs.copyFileSync(backup.file_path, dbPath);
    return { success: true };
  }));

  // ========================================================================
  // Document (placeholder)
  // ========================================================================

  ipcMain.handle('document:generate-bulletin-pdf', safeHandler(
    (_event, _data: Record<string, unknown>) => {
      // Placeholder – full PDF generation will be implemented later
      return {
        success: true,
        data: { message: 'Generation du bulletin PDF – fonctionnalite a venir.' },
      };
    },
  ));

  // ========================================================================
  // File helpers
  // ========================================================================

  ipcMain.handle('file:save', safeHandler((_event, filePath: string, data: ArrayBuffer) => {
    // Only allow paths inside userData
    const userDataPath = app.getPath('userData');
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(userDataPath)) {
      return { success: false, error: 'Chemin non autorise.' };
    }

    const dir = path.dirname(resolved);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(resolved, Buffer.from(data));
    return { success: true, data: resolved };
  }));

  ipcMain.handle('file:read', safeHandler((_event, filePath: string) => {
    const userDataPath = app.getPath('userData');
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(userDataPath)) {
      return { success: false, error: 'Chemin non autorise.' };
    }

    if (!fs.existsSync(resolved)) {
      return { success: false, error: 'Fichier introuvable.' };
    }

    const buffer = fs.readFileSync(resolved);
    return { success: true, data: buffer.buffer };
  }));

  // ========================================================================
  // App stats
  // ========================================================================

  ipcMain.handle('app:get-stats', safeHandler(() => {
    const db = getDatabase();

    const totalStudents = (
      db.prepare(`SELECT COUNT(*) AS count FROM students WHERE status = 'active'`).get() as {
        count: number;
      }
    ).count;

    const totalStaff = (
      db.prepare(`SELECT COUNT(*) AS count FROM staff WHERE status = 'active'`).get() as {
        count: number;
      }
    ).count;

    const totalClasses = (
      db.prepare(`SELECT COUNT(*) AS count FROM classes`).get() as { count: number }
    ).count;

    const absencesToday = (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM attendance
           WHERE date = date('now') AND status IN ('absent', 'late')`
        )
        .get() as { count: number }
    ).count;

    return {
      success: true,
      data: { totalStudents, totalStaff, totalClasses, absencesToday },
    };
  }));
}
