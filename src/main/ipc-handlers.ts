import { ipcMain, app, type IpcMainInvokeEvent } from 'electron';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDatabase } from '../database/connection';
import {
  hashPassword,
  verifyPassword,
  generateToken,
} from './security';

// ── Helpers ────────────────────────────────────────────────────────────────

const GENERIC_ERROR = { success: false, error: 'Une erreur est survenue.' };

const senderRoles = new Map<number, string>();

function requireRole(event: IpcMainInvokeEvent, allowedRoles: readonly string[]): void {
  const role = senderRoles.get(event.sender.id);
  if (!role || !allowedRoles.includes(role)) {
    throw new Error('Permission refusée.');
  }
}

const readStudentRoles = ['admin', 'secretaire', 'enseignant', 'surveillant', 'comptable'] as const;
const writeStudentRoles = ['admin', 'secretaire'] as const;

const emptyPayloadSchema = z.object({}).strict();
const idPayloadSchema = z.object({ id: z.string().uuid() }).strict();
const studentPayloadSchema = z.object({
  id: z.string().uuid().optional(),
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().min(1).max(100),
  date_of_birth: z.string().date().nullable().optional(),
  gender: z.string().trim().max(30).nullable().optional(),
  class_id: z.string().uuid().nullable().optional(),
  guardian_id: z.string().uuid().nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  photo_path: z.string().trim().max(500).nullable().optional(),
}).strict();
const guardianPayloadSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  full_name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(50).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  occupation: z.string().trim().max(100).nullable().optional(),
  relationship: z.string().trim().max(100).nullable().optional(),
}).strict();
const studentDossierSchema = z.object({ studentId: z.string().uuid() }).strict();
const adminPayloadSchema = z.object({}).strict();
const academicYearCreateSchema = z.object({
  schoolId: z.string().uuid(), year: z.string().trim().min(4).max(20),
  startDate: z.string().date(), endDate: z.string().date(),
}).strict();
const periodCreateSchema = z.object({
  academicYearId: z.string().uuid(), name: z.string().trim().min(1).max(100),
  startDate: z.string().date().nullable().optional(), endDate: z.string().date().nullable().optional(),
}).strict();
const userCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(200), email: z.string().trim().email().max(255),
  password: z.string().min(8).max(100), role: z.enum(['admin', 'secretaire', 'enseignant', 'surveillant', 'comptable']),
}).strict();
const userStatusSchema = z.object({ id: z.string().uuid(), active: z.boolean() }).strict();
const userRoleSchema = z.object({
  id: z.string().uuid(), role: z.enum(['admin', 'secretaire', 'enseignant', 'surveillant', 'comptable']),
}).strict();
const bulletinClassSchema = z.object({ classId: z.string().min(1) }).strict();
const bulletinStudentSchema = z.object({ studentId: z.string().min(1) }).strict();
const bulletinGradesSchema = z.object({ studentId: z.string().min(1), periodId: z.string().min(1) }).strict();
const bulletinSubjectAverageSchema = z.object({ subjectName: z.string().min(1).max(255), classId: z.string().min(1), periodId: z.string().min(1) }).strict();
const bulletinRankingSchema = z.object({ classId: z.string().min(1), periodId: z.string().min(1) }).strict();
const gradeClassSchema = z.object({ classId: z.string().uuid() }).strict();
const gradeQuerySchema = z.object({ classId: z.string().uuid(), subjectId: z.string().uuid(), periodId: z.string().uuid() }).strict();
const gradeCreateSchema = z.object({
  studentId: z.string().uuid(), subjectId: z.string().uuid(), periodId: z.string().uuid(),
  value: z.number().min(0).max(20), coefficient: z.number().positive().nullable().optional(), observation: z.string().max(1000).nullable().optional(),
}).strict();
const gradeUpdateSchema = gradeCreateSchema.extend({ id: z.string().uuid() }).strict();
const enrollmentCreateSchema = z.object({
  studentId: z.string().uuid(), classId: z.string().uuid(), academicYearId: z.string().uuid(),
  enrollmentDate: z.string().date(), type: z.string().trim().min(1).max(50),
}).strict();
const enrollmentStudentSchema = z.object({ studentId: z.string().uuid() }).strict();
const enrollmentIdSchema = z.object({ id: z.string().uuid() }).strict();
const attendanceDeleteSchema = z.object({ id: z.string().uuid() }).strict();
const attendanceQuickSchema = z.object({ classId: z.string().uuid(), date: z.string().date() }).strict();
const localUserByEmailSchema = z.object({ email: z.string().email() }).strict();
const localUserCreateSchema = z.object({
  id: z.string().uuid(), fullName: z.string().trim().min(2).max(200), email: z.string().email(), passwordHash: z.string().min(1),
}).strict();
const localUserVerifySchema = z.object({ id: z.string().uuid() }).strict();
const documentCustomizationSchema = z.object({
  bulletin: z.object({
    headerLines: z.array(z.string().max(200)).max(8).optional(),
    titleTemplate: z.string().max(120).optional(),
    signatureTitle: z.string().max(120).optional(),
    signatureName: z.string().max(200).optional(),
    signaturePlace: z.string().max(120).optional(),
    groups: z.array(z.object({
      label: z.string().max(80),
      subjects: z.array(z.string().max(120)).max(30),
    })).max(6).optional(),
  }).optional(),
  card: z.object({
    headerFr: z.string().max(200).optional(),
    headerAr: z.string().max(200).optional(),
    cardTitle: z.string().max(120).optional(),
    schoolTypeLabel: z.string().max(80).optional(),
    quartier: z.string().max(200).optional(),
    bp: z.string().max(60).optional(),
    directorTitle: z.string().max(120).optional(),
    directorPhones: z.string().max(120).optional(),
    validityFr: z.string().max(400).optional(),
    validityAr: z.string().max(400).optional(),
    showFlag: z.boolean().optional(),
    colors: z.object({
      background: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      title: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    }).optional(),
  }).optional(),
}).strict();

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
  // Auth
  // ========================================================================

  ipcMain.handle('ipc:auth:local-user', safeHandler((event, payload: unknown) => {
    const data = localUserByEmailSchema.parse(payload);
    const db = getDatabase();
    const row = db.prepare(`SELECT id, full_name, email FROM users WHERE email = ?`).get(data.email);
    return { success: true, data: row };
  }));

  ipcMain.handle('ipc:auth:create-local-user', safeHandler((event, payload: unknown) => {
    const data = localUserCreateSchema.parse(payload);
    const db = getDatabase();
    const role = db.prepare(`SELECT id FROM roles WHERE name = 'admin'`).get() as { id: string } | undefined;
    if (!role) throw new Error('Rôle admin introuvable.');
    db.prepare(
      `INSERT INTO users (id, full_name, email, password_hash, role_id, is_email_verified, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, 1, datetime('now'), datetime('now'))`
    ).run(data.id, data.fullName, data.email, data.passwordHash, role.id);
    return { success: true };
  }));

  ipcMain.handle('ipc:auth:verify-local-user', safeHandler((event, payload: unknown) => {
    const { id } = localUserVerifySchema.parse(payload);
    getDatabase().prepare(`UPDATE users SET is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(id);
    return { success: true };
  }));

  ipcMain.handle('auth:login', safeHandler(async (_event, credentials: { email: string; password: string }) => {
    const db = getDatabase();
    const email = credentials?.email?.trim().toLowerCase();
    const password = credentials?.password || '';

    if (!email || !password) {
      return { success: false, error: 'Veuillez saisir votre email et votre mot de passe.' };
    }

    const user = db.prepare(
      `SELECT u.*, r.name AS role_name
       FROM users u
       LEFT JOIN roles r ON r.id = u.role_id
       WHERE LOWER(u.email) = ?`
    ).get(email) as {
      id: string;
      full_name: string;
      email: string;
      password_hash: string;
      role_id: string;
      role_name?: string;
      is_email_verified: number;
      is_active: number;
    } | undefined;

    if (!user) {
      return { success: false, error: 'Identifiants invalides.' };
    }

    if (user.is_active === 0) {
      return { success: false, error: 'Ce compte utilisateur a été désactivé.' };
    }

    const isValidPassword = await verifyPassword(user.password_hash, password);
    if (!isValidPassword) {
      return { success: false, error: 'Identifiants invalides.' };
    }

    if (user.is_email_verified === 0) {
      return {
        success: false,
        unverified: true,
        userId: user.id,
        email: user.email,
        fullName: user.full_name,
        error: 'Votre adresse e-mail n\'est pas encore vérifiée.',
      };
    }

    const token = generateToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const id = uuidv4();
    db.prepare(
      `INSERT INTO sessions (id, user_id, token, expires_at, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, datetime('now'))`
    ).run(id, user.id, token, expiresAt);

    return {
      success: true,
      data: {
        token,
        expires_at: expiresAt,
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          role: user.role_name || 'admin',
          is_email_verified: true,
        },
      },
    };
  }));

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
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const id = uuidv4();
    db.prepare(
      `INSERT INTO sessions (id, user_id, token, expires_at, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, datetime('now'))`
    ).run(id, userId, token, expiresAt);
    const role = db.prepare(
      `SELECT r.name AS role_name FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?`
    ).get(userId) as { role_name?: string } | undefined;
    if (role?.role_name) senderRoles.set(_event.sender.id, role.role_name);
    return { success: true, data: { id, token, expires_at: expiresAt } };
  }));

  ipcMain.handle('auth:verify-session', safeHandler((_event, token: string) => {
    if (!token) return { success: false, data: null };
    const db = getDatabase();
    const row = db.prepare(
      `SELECT s.id AS session_id, s.token, s.expires_at,
              u.id AS user_id, u.full_name, u.email, u.role_id, r.name AS role_name,
              u.is_email_verified, u.is_active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN roles r ON r.id = u.role_id
       WHERE s.token = ? AND s.is_active = 1 AND s.expires_at > datetime('now')`
    ).get(token) as {
      session_id: string;
      token: string;
      expires_at: string;
      user_id: string;
      full_name: string;
      email: string;
      role_id: string;
      role_name?: string;
      is_email_verified: number;
      is_active: number;
    } | undefined;

    if (!row || row.is_active === 0) {
      return { success: false, data: null };
    }

    if (row.is_email_verified === 0) {
      return {
        success: false,
        unverified: true,
        userId: row.user_id,
        email: row.email,
        error: 'Adresse e-mail non vérifiée.',
      };
    }

    senderRoles.set(_event.sender.id, row.role_name || 'admin');

    return {
      success: true,
      data: {
        id: row.user_id,
        full_name: row.full_name,
        email: row.email,
        role: row.role_name || 'admin',
        token: row.token,
      },
    };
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
  ipcMain.handle('student:upload-photo', handleFileUpload('photos-eleves'));

  // ========================================================================
  // Student
  // ========================================================================

  ipcMain.handle('ipc:students:list', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { includeArchived } = z.object({ includeArchived: z.boolean().default(true) }).strict().parse(payload);
    const db = getDatabase();
    const statusClause = includeArchived ? '' : `WHERE s.status = 'active'`;
    const rows = db.prepare(
      `SELECT s.*, c.name AS class_name
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       ${statusClause}
       ORDER BY s.last_name, s.first_name`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:classes:options', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    emptyPayloadSchema.parse(payload);
    const db = getDatabase();
    const rows = db.prepare(`SELECT id, name FROM classes ORDER BY name`).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:classes:students', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { id } = idPayloadSchema.parse(payload);
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT id, matricule, first_name, last_name, gender, phone, status
       FROM students WHERE class_id = ? AND status = 'active'
       ORDER BY last_name, first_name`
    ).all(id);
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:guardians:get', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { id } = idPayloadSchema.parse(payload);
    const db = getDatabase();
    const row = db.prepare(`SELECT * FROM guardians WHERE id = ?`).get(id);
    return { success: true, data: row };
  }));

  ipcMain.handle('ipc:students:dossier', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { studentId } = studentDossierSchema.parse(payload);
    const db = getDatabase();
    const grades = db.prepare(
      `SELECT g.*, sub.name AS subject_name, sub.coefficient
       FROM grades g JOIN subjects sub ON sub.id = g.subject_id
       WHERE g.student_id = ? ORDER BY g.created_at DESC`
    ).all(studentId);
    const attendance = db.prepare(
      `SELECT a.* FROM attendance a WHERE a.student_id = ?
       ORDER BY a.date DESC LIMIT 30`
    ).all(studentId);
    const payments = db.prepare(
      `SELECT p.* FROM payments p
       WHERE p.student_id = ? ORDER BY p.date DESC`
    ).all(studentId);
    return { success: true, data: { grades, attendance, payments } };
  }));

  ipcMain.handle('ipc:guardians:save', safeHandler((event, payload: unknown) => {
    requireRole(event, writeStudentRoles);
    const data = guardianPayloadSchema.parse(payload);
    const db = getDatabase();
    const id = data.id ?? uuidv4();
    if (data.id) {
      db.prepare(
        `UPDATE guardians SET full_name = ?, phone = ?, email = ?, occupation = ?, relationship = ? WHERE id = ?`
      ).run(data.full_name, data.phone ?? null, data.email ?? null, data.occupation ?? null, data.relationship ?? null, id);
    } else {
      db.prepare(
        `INSERT INTO guardians (id, full_name, phone, email, occupation, relationship, created_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
      ).run(id, data.full_name, data.phone ?? null, data.email ?? null, data.occupation ?? null, data.relationship ?? null);
    }
    return { success: true, data: db.prepare(`SELECT * FROM guardians WHERE id = ?`).get(id) };
  }));

  ipcMain.handle('ipc:students:create', safeHandler((event, payload: unknown) => {
    requireRole(event, writeStudentRoles);
    const data = studentPayloadSchema.omit({ id: true }).parse(payload);
    const db = getDatabase();
    const id = uuidv4();
    const matricule = generateMatricule('C360');
    db.prepare(
      `INSERT INTO students (id, matricule, first_name, last_name, date_of_birth, gender,
         class_id, guardian_id, phone, address, photo_path, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`
    ).run(id, matricule, data.first_name, data.last_name, data.date_of_birth ?? null, data.gender ?? null,
      data.class_id ?? null, data.guardian_id ?? null, data.phone ?? null, data.address ?? null, data.photo_path ?? null);
    return { success: true, data: db.prepare(`SELECT * FROM students WHERE id = ?`).get(id) };
  }));

  ipcMain.handle('ipc:students:update', safeHandler((event, payload: unknown) => {
    requireRole(event, writeStudentRoles);
    const data = studentPayloadSchema.required({ id: true }).parse(payload);
    const db = getDatabase();
    db.prepare(
      `UPDATE students SET first_name = ?, last_name = ?, date_of_birth = ?, gender = ?,
       class_id = ?, guardian_id = ?, phone = ?, address = ?, photo_path = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(data.first_name, data.last_name, data.date_of_birth ?? null, data.gender ?? null,
      data.class_id ?? null, data.guardian_id ?? null, data.phone ?? null, data.address ?? null, data.photo_path ?? null, data.id);
    return { success: true, data: db.prepare(`SELECT * FROM students WHERE id = ?`).get(data.id) };
  }));

  ipcMain.handle('ipc:students:archive', safeHandler((event, payload: unknown) => {
    requireRole(event, writeStudentRoles);
    const { id } = idPayloadSchema.parse(payload);
    const db = getDatabase();
    db.prepare(`UPDATE students SET status = 'archived', updated_at = datetime('now') WHERE id = ?`).run(id);
    return { success: true };
  }));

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

  ipcMain.handle('ipc:staff:list', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    emptyPayloadSchema.parse(payload);
    const db = getDatabase();
    const rows = db.prepare(`SELECT * FROM staff ORDER BY last_name, first_name`).all();
    return { success: true, data: rows };
  }));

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

  ipcMain.handle('ipc:bulletins:bootstrap', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    emptyPayloadSchema.parse(payload);
    const db = getDatabase();
    const classes = db.prepare(`SELECT id, name FROM classes ORDER BY name`).all();
    const periods = db.prepare(
      `SELECT gp.id, gp.name FROM grade_periods gp JOIN academic_years ay ON ay.id = gp.academic_year_id
       WHERE ay.is_current = 1 ORDER BY gp.order_num`
    ).all();
    const school = db.prepare(`SELECT * FROM schools LIMIT 1`).get();
    const year = db.prepare(`SELECT year FROM academic_years WHERE is_current = 1 LIMIT 1`).get();
    return { success: true, data: { classes, periods, school, year } };
  }));

  ipcMain.handle('ipc:bulletins:students-by-class', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { classId } = bulletinClassSchema.parse(payload);
    const rows = getDatabase().prepare(
      `SELECT id, last_name || ' ' || first_name AS label, matricule FROM students
       WHERE class_id = ? AND status = 'active' ORDER BY last_name, first_name`
    ).all(classId);
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:bulletins:student', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { studentId } = bulletinStudentSchema.parse(payload);
    return { success: true, data: getDatabase().prepare(
      `SELECT last_name || ' ' || first_name AS name, matricule FROM students WHERE id = ?`
    ).get(studentId) };
  }));

  ipcMain.handle('ipc:bulletins:grades', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { studentId, periodId } = bulletinGradesSchema.parse(payload);
    const rows = getDatabase().prepare(
      `SELECT g.value, g.coefficient, g.observation, g.evaluation_type, s.name AS subject_name
       FROM grades g JOIN subjects s ON s.id = g.subject_id
       WHERE g.student_id = ? AND g.period_id = ? ORDER BY s.name`
    ).all(studentId, periodId);
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:bulletins:subject-average', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const data = bulletinSubjectAverageSchema.parse(payload);
    const row = getDatabase().prepare(
      `SELECT AVG(g.value) AS avg FROM grades g JOIN subjects s ON s.id = g.subject_id
       WHERE s.name = ? AND s.class_id = ? AND g.period_id = ?`
    ).get(data.subjectName, data.classId, data.periodId);
    return { success: true, data: row };
  }));

  ipcMain.handle('ipc:bulletins:ranking', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    const { classId, periodId } = bulletinRankingSchema.parse(payload);
    const rows = getDatabase().prepare(
      `SELECT g.student_id,
       ROUND(SUM(g.value * COALESCE(g.coefficient, 1)) / SUM(COALESCE(g.coefficient, 1)), 2) AS avg
       FROM grades g JOIN students s ON s.id = g.student_id
       WHERE s.class_id = ? AND s.status = 'active' AND g.period_id = ?
       GROUP BY g.student_id ORDER BY avg DESC`
    ).all(classId, periodId);
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:settings:academic-years:list', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    adminPayloadSchema.parse(payload);
    return { success: true, data: getDatabase().prepare(`SELECT * FROM academic_years ORDER BY year DESC`).all() };
  }));

  // ── Personnalisation des documents (bulletins / cartes) ────────────────

  ipcMain.handle('ipc:settings:document-customization:get', safeHandler((event, payload: unknown) => {
    requireRole(event, readStudentRoles);
    emptyPayloadSchema.parse(payload);
    const row = getDatabase().prepare(
      `SELECT ss.value FROM school_settings ss WHERE ss.key = 'document_customization' LIMIT 1`
    ).get() as { value: string } | undefined;
    if (!row?.value) return { success: true, data: {} };
    try {
      return { success: true, data: JSON.parse(row.value) };
    } catch {
      return { success: true, data: {} };
    }
  }));

  ipcMain.handle('ipc:settings:document-customization:set', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    const data = documentCustomizationSchema.parse(payload);
    const json = JSON.stringify(data);
    const db = getDatabase();
    const existing = db.prepare(
      `SELECT ss.id FROM school_settings ss WHERE ss.key = 'document_customization' LIMIT 1`
    ).get() as { id: string } | undefined;
    if (existing) {
      db.prepare(
        `UPDATE school_settings SET value = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(json, existing.id);
    } else {
      const school = db.prepare(`SELECT id FROM schools LIMIT 1`).get() as { id: string } | undefined;
      if (!school) throw new Error('Aucun établissement trouvé.');
      db.prepare(
        `INSERT INTO school_settings (id, school_id, key, value) VALUES (?, ?, 'document_customization', ?)`
      ).run(uuidv4(), school.id, json);
    }
    return { success: true };
  }));

  ipcMain.handle('ipc:settings:periods:list', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    const { academicYearId } = z.object({ academicYearId: z.string().uuid() }).strict().parse(payload);
    return { success: true, data: getDatabase().prepare(`SELECT * FROM grade_periods WHERE academic_year_id = ? ORDER BY start_date`).all(academicYearId) };
  }));

  ipcMain.handle('ipc:settings:academic-years:create', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    const data = academicYearCreateSchema.parse(payload);
    const id = uuidv4();
    getDatabase().prepare(
      `INSERT INTO academic_years (id, school_id, year, start_date, end_date, is_current)
       VALUES (?, ?, ?, ?, ?, 1)`
    ).run(id, data.schoolId, data.year, data.startDate, data.endDate);
    return { success: true, data: { id } };
  }));

  ipcMain.handle('ipc:settings:periods:create', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    const data = periodCreateSchema.parse(payload);
    const id = uuidv4();
    getDatabase().prepare(
      `INSERT INTO grade_periods (id, academic_year_id, name, start_date, end_date)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, data.academicYearId, data.name, data.startDate ?? null, data.endDate ?? null);
    return { success: true, data: { id } };
  }));

  ipcMain.handle('ipc:settings:periods:delete', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    const { id } = idPayloadSchema.parse(payload);
    getDatabase().prepare(`DELETE FROM grade_periods WHERE id = ?`).run(id);
    return { success: true };
  }));

  ipcMain.handle('ipc:settings:users:list', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    adminPayloadSchema.parse(payload);
    const rows = getDatabase().prepare(
      `SELECT u.id, u.full_name, u.email, r.name AS role,
       CASE u.is_active WHEN 1 THEN 'active' ELSE 'inactive' END AS status, u.created_at
       FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.created_at DESC`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:settings:sessions:list', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    adminPayloadSchema.parse(payload);
    const rows = getDatabase().prepare(
      `SELECT s.id, u.full_name AS user_name, '' AS device, s.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.is_active = 1 ORDER BY s.created_at DESC`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('ipc:settings:backups:list', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    adminPayloadSchema.parse(payload);
    return { success: true, data: getDatabase().prepare(`SELECT id, created_at AS date, size FROM backups ORDER BY created_at DESC`).all() };
  }));

  ipcMain.handle('ipc:settings:users:create', safeHandler(async (event, payload: unknown) => {
    requireRole(event, ['admin']);
    const data = userCreateSchema.parse(payload);
    const db = getDatabase();
    const role = db.prepare(`SELECT id FROM roles WHERE name = ?`).get(data.role) as { id: string } | undefined;
    if (!role) throw new Error('Rôle introuvable.');
    const id = uuidv4();
    const passwordHash = await hashPassword(data.password);
    db.prepare(
      `INSERT INTO users (id, full_name, email, password_hash, role_id, is_email_verified, is_active)
       VALUES (?, ?, ?, ?, ?, 1, 1)`
    ).run(id, data.fullName, data.email, passwordHash, role.id);
    return { success: true, data: { id } };
  }));

  ipcMain.handle('ipc:settings:users:set-status', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    const data = userStatusSchema.parse(payload);
    getDatabase().prepare(`UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(data.active ? 1 : 0, data.id);
    return { success: true };
  }));

  ipcMain.handle('ipc:settings:users:set-role', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    const data = userRoleSchema.parse(payload);
    getDatabase().prepare(
      `UPDATE users SET role_id = (SELECT id FROM roles WHERE name = ?), updated_at = datetime('now') WHERE id = ?`
    ).run(data.role, data.id);
    return { success: true };
  }));

  ipcMain.handle('ipc:settings:sessions:logout-all', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin']);
    adminPayloadSchema.parse(payload);
    getDatabase().prepare(`UPDATE sessions SET is_active = 0`).run();
    senderRoles.clear();
    return { success: true };
  }));

  ipcMain.handle('class:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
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
      `INSERT INTO classes (id, school_id, name, level, division, series, capacity, main_teacher_id, established_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      schoolId,
      data.name,
      data.level ?? null,
      data.division ?? null,
      data.series ?? null,
      data.capacity ?? null,
      data.main_teacher_id ?? null,
    );

    const cls = db.prepare(`SELECT * FROM classes WHERE id = ?`).get(id);
    return { success: true, data: cls };
  }));

  ipcMain.handle('class:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT c.*,
              st.first_name || ' ' || st.last_name AS main_teacher_name,
              COUNT(s.id) AS student_count
       FROM classes c
       LEFT JOIN students s ON s.class_id = c.id AND s.status = 'active'
       LEFT JOIN staff st ON st.id = c.main_teacher_id
       GROUP BY c.id
       ORDER BY c.level, c.division`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('class:get', safeHandler((_event, id: string) => {
    const db = getDatabase();
    const row = db.prepare(
      `SELECT c.*,
              st.first_name || ' ' || st.last_name AS main_teacher_name,
              COUNT(s.id) AS student_count
       FROM classes c
       LEFT JOIN students s ON s.class_id = c.id AND s.status = 'active'
       LEFT JOIN staff st ON st.id = c.main_teacher_id
       WHERE c.id = ?
       GROUP BY c.id`
    ).get(id);
    return { success: true, data: row };
  }));

  ipcMain.handle('class:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE classes SET name = ?, level = ?, division = ?, series = ?, capacity = ?, main_teacher_id = ? WHERE id = ?`
    ).run(
      data.name,
      data.level ?? null,
      data.division ?? null,
      data.series ?? null,
      data.capacity ?? null,
      data.main_teacher_id ?? null,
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

  ipcMain.handle('ipc:enrollments:bootstrap', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'secretaire']);
    emptyPayloadSchema.parse(payload);
    const db = getDatabase();
    return { success: true, data: {
      enrollments: db.prepare(
        `SELECT e.*, s.last_name || ' ' || s.first_name AS student_name, c.name AS class_name, ay.year AS academic_year
         FROM enrollments e JOIN students s ON s.id = e.student_id JOIN classes c ON c.id = e.class_id
         JOIN academic_years ay ON ay.id = e.academic_year_id ORDER BY e.created_at DESC`
      ).all(),
      classes: db.prepare(`SELECT id, name FROM classes ORDER BY name`).all(),
      students: db.prepare(`SELECT id, last_name || ' ' || first_name AS label FROM students WHERE status = 'active' ORDER BY last_name, first_name`).all(),
      academicYears: db.prepare(`SELECT id, year FROM academic_years ORDER BY year DESC`).all(),
    } };
  }));

  ipcMain.handle('ipc:enrollments:history', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'secretaire']);
    const { studentId } = enrollmentStudentSchema.parse(payload);
    return { success: true, data: getDatabase().prepare(
      `SELECT e.*, c.name AS class_name, ay.year AS academic_year FROM enrollments e
       JOIN classes c ON c.id = e.class_id JOIN academic_years ay ON ay.id = e.academic_year_id
       WHERE e.student_id = ? ORDER BY e.created_at DESC`
    ).all(studentId) };
  }));

  ipcMain.handle('ipc:enrollments:create', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'secretaire']);
    const data = enrollmentCreateSchema.parse(payload);
    const db = getDatabase();
    const id = uuidv4();
    const transaction = db.transaction(() => {
      db.prepare(
        `INSERT INTO enrollments (id, student_id, class_id, academic_year_id, enrollment_date, type, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', datetime('now'))`
      ).run(id, data.studentId, data.classId, data.academicYearId, data.enrollmentDate, data.type);
      db.prepare(`UPDATE students SET class_id = ?, updated_at = datetime('now') WHERE id = ?`).run(data.classId, data.studentId);
    });
    transaction();
    return { success: true, data: { id } };
  }));

  ipcMain.handle('ipc:enrollments:withdraw', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'secretaire']);
    const { id } = enrollmentIdSchema.parse(payload);
    getDatabase().prepare(`UPDATE enrollments SET status = 'withdrawn' WHERE id = ?`).run(id);
    return { success: true };
  }));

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

  ipcMain.handle('ipc:grades:bootstrap', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant']);
    emptyPayloadSchema.parse(payload);
    const db = getDatabase();
    return { success: true, data: {
      classes: db.prepare(`SELECT id, name FROM classes ORDER BY name`).all(),
      periods: db.prepare(`SELECT gp.id, gp.name FROM grade_periods gp JOIN academic_years ay ON ay.id = gp.academic_year_id WHERE ay.is_current = 1 ORDER BY gp.order_num`).all(),
    } };
  }));

  ipcMain.handle('ipc:grades:subjects-by-class', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant']);
    const { classId } = gradeClassSchema.parse(payload);
    return { success: true, data: getDatabase().prepare(`SELECT id, name, coefficient FROM subjects WHERE class_id = ? ORDER BY name`).all(classId) };
  }));

  ipcMain.handle('ipc:grades:students-by-class', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant']);
    const { classId } = gradeClassSchema.parse(payload);
    return { success: true, data: getDatabase().prepare(
      `SELECT id AS student_id, last_name || ' ' || first_name AS name, matricule FROM students WHERE class_id = ? AND status = 'active' ORDER BY last_name, first_name`
    ).all(classId) };
  }));

  ipcMain.handle('ipc:grades:list', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant']);
    const data = gradeQuerySchema.parse(payload);
    return { success: true, data: getDatabase().prepare(
      `SELECT g.*, s.first_name, s.last_name, s.matricule FROM grades g JOIN students s ON s.id = g.student_id
       WHERE s.class_id = ? AND g.subject_id = ? AND g.period_id = ? ORDER BY s.last_name, s.first_name`
    ).all(data.classId, data.subjectId, data.periodId) };
  }));

  ipcMain.handle('ipc:grades:create', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant']);
    const data = gradeCreateSchema.parse(payload);
    const id = uuidv4();
    getDatabase().prepare(
      `INSERT INTO grades (id, student_id, subject_id, period_id, value, coefficient, observation, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    ).run(id, data.studentId, data.subjectId, data.periodId, data.value, data.coefficient ?? null, data.observation ?? null);
    return { success: true, data: { id } };
  }));

  ipcMain.handle('ipc:grades:update', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant']);
    const data = gradeUpdateSchema.parse(payload);
    getDatabase().prepare(`UPDATE grades SET value = ?, coefficient = ?, observation = ?, updated_at = datetime('now') WHERE id = ?`).run(
      data.value, data.coefficient ?? null, data.observation ?? null, data.id
    );
    return { success: true };
  }));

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

  ipcMain.handle('ipc:attendance:delete', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant', 'surveillant']);
    const { id } = attendanceDeleteSchema.parse(payload);
    getDatabase().prepare(`DELETE FROM attendance WHERE id = ?`).run(id);
    return { success: true };
  }));

  ipcMain.handle('ipc:attendance:quick-list', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'enseignant', 'surveillant']);
    const data = attendanceQuickSchema.parse(payload);
    const rows = getDatabase().prepare(
      `SELECT s.id, s.last_name || ' ' || s.first_name AS name,
       COALESCE(a.status, 'present') AS status, COALESCE(a.time_slot, 'Matin (07h-12h)') AS time_slot
       FROM students s LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
       WHERE s.class_id = ? AND s.status = 'active' ORDER BY s.last_name, s.first_name`
    ).all(data.date, data.classId);
    return { success: true, data: rows };
  }));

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

  ipcMain.handle('ipc:payments:delete', safeHandler((event, payload: unknown) => {
    requireRole(event, ['admin', 'comptable']);
    const { id } = idPayloadSchema.parse(payload);
    getDatabase().prepare(`DELETE FROM payments WHERE id = ?`).run(id);
    return { success: true };
  }));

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
  // Subjects
  // ========================================================================

  ipcMain.handle('subject:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();
    db.prepare(
      `INSERT INTO subjects (id, name, coefficient, class_id, teacher_id)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      id,
      data.name,
      Number(data.coefficient) || 1,
      data.class_id,
      data.teacher_id ?? null,
    );
    const sub = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(id);
    return { success: true, data: sub };
  }));

  ipcMain.handle('subject:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT s.*, c.name AS class_name, c.level AS class_level,
              st.first_name || ' ' || st.last_name AS teacher_name
       FROM subjects s
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN staff st ON st.id = s.teacher_id
       ORDER BY c.name, s.name`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('subject:get-by-class', safeHandler((_event, classId: string) => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT s.*, c.name AS class_name,
              st.first_name || ' ' || st.last_name AS teacher_name
       FROM subjects s
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN staff st ON st.id = s.teacher_id
       WHERE s.class_id = ?
       ORDER BY s.name`
    ).all(classId);
    return { success: true, data: rows };
  }));

  ipcMain.handle('subject:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE subjects SET name = ?, coefficient = ?, class_id = ?, teacher_id = ? WHERE id = ?`
    ).run(
      data.name,
      Number(data.coefficient) || 1,
      data.class_id,
      data.teacher_id ?? null,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  ipcMain.handle('subject:delete', safeHandler((_event, id: string) => {
    const db = getDatabase();
    db.prepare(`DELETE FROM subjects WHERE id = ?`).run(id);
    return { success: true };
  }));

  ipcMain.handle('subject:batch-create', safeHandler((_event, payload: unknown) => {
    const db = getDatabase();
    const list = Array.isArray(payload)
      ? payload
      : (payload && typeof payload === 'object' && 'subjects' in payload && Array.isArray((payload as any).subjects))
      ? (payload as any).subjects
      : [];

    const checkStmt = db.prepare(`SELECT id FROM subjects WHERE class_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`);
    const insertStmt = db.prepare(
      `INSERT INTO subjects (id, name, coefficient, class_id, teacher_id)
       VALUES (?, ?, ?, ?, ?)`
    );

    const transaction = db.transaction((items: Array<Record<string, unknown>>) => {
      for (const item of items) {
        if (!item.name || !item.class_id) continue;
        const nameStr = String(item.name).trim();
        const classIdStr = String(item.class_id);
        const exists = checkStmt.get(classIdStr, nameStr.toLowerCase());
        if (exists) continue;

        insertStmt.run(
          uuidv4(),
          nameStr,
          Number(item.coefficient) || 1,
          classIdStr,
          item.teacher_id ? String(item.teacher_id) : null,
        );
      }
    });

    transaction(list);
    return { success: true };
  }));

  // ========================================================================
  // Timetable
  // ========================================================================

  ipcMain.handle('timetable:create', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = uuidv4();
    db.prepare(
      `INSERT INTO timetables (id, school_id, class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      data.school_id ?? null,
      data.class_id,
      data.subject_id,
      data.teacher_id ?? null,
      data.day_of_week,
      data.start_time,
      data.end_time,
      data.room ?? null,
    );
    const row = db.prepare(`SELECT * FROM timetables WHERE id = ?`).get(id);
    return { success: true, data: row };
  }));

  ipcMain.handle('timetable:get-by-class', safeHandler((_event, classId: string) => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT t.*, c.name AS class_name, sub.name AS subject_name, sub.coefficient AS subject_coefficient,
              st.first_name || ' ' || st.last_name AS teacher_name
       FROM timetables t
       LEFT JOIN classes c ON c.id = t.class_id
       LEFT JOIN subjects sub ON sub.id = t.subject_id
       LEFT JOIN staff st ON st.id = t.teacher_id
       WHERE t.class_id = ?
       ORDER BY CASE t.day_of_week
         WHEN 'Lundi' THEN 1
         WHEN 'Mardi' THEN 2
         WHEN 'Mercredi' THEN 3
         WHEN 'Jeudi' THEN 4
         WHEN 'Vendredi' THEN 5
         WHEN 'Samedi' THEN 6
         ELSE 7 END, t.start_time`
    ).all(classId);
    return { success: true, data: rows };
  }));

  ipcMain.handle('timetable:get-by-teacher', safeHandler((_event, teacherId: string) => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT t.*, c.name AS class_name, sub.name AS subject_name,
              st.first_name || ' ' || st.last_name AS teacher_name
       FROM timetables t
       LEFT JOIN classes c ON c.id = t.class_id
       LEFT JOIN subjects sub ON sub.id = t.subject_id
       LEFT JOIN staff st ON st.id = t.teacher_id
       WHERE t.teacher_id = ?
       ORDER BY CASE t.day_of_week
         WHEN 'Lundi' THEN 1
         WHEN 'Mardi' THEN 2
         WHEN 'Mercredi' THEN 3
         WHEN 'Jeudi' THEN 4
         WHEN 'Vendredi' THEN 5
         WHEN 'Samedi' THEN 6
         ELSE 7 END, t.start_time`
    ).all(teacherId);
    return { success: true, data: rows };
  }));

  ipcMain.handle('timetable:check-conflicts', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const { teacher_id, room, day_of_week, start_time, end_time, exclude_id } = data as {
      teacher_id?: string;
      room?: string;
      day_of_week: string;
      start_time: string;
      end_time: string;
      exclude_id?: string;
    };

    const conflicts: string[] = [];

    // Check teacher overlap
    if (teacher_id) {
      const teacherConflict = db.prepare(
        `SELECT t.*, c.name AS class_name, sub.name AS subject_name
         FROM timetables t
         JOIN classes c ON c.id = t.class_id
         JOIN subjects sub ON sub.id = t.subject_id
         WHERE t.teacher_id = ? AND t.day_of_week = ?
           AND (t.start_time < ? AND t.end_time > ?)
           AND (? IS NULL OR t.id != ?)`
      ).get(teacher_id, day_of_week, end_time, start_time, exclude_id ?? null, exclude_id ?? null) as {
        class_name: string;
        subject_name: string;
        start_time: string;
        end_time: string;
      } | undefined;

      if (teacherConflict) {
        conflicts.push(
          `L'enseignant est déjà assigné au cours de ${teacherConflict.subject_name} en classe de ${teacherConflict.class_name} de ${teacherConflict.start_time} à ${teacherConflict.end_time}.`
        );
      }
    }

    // Check room overlap
    if (room && room.trim()) {
      const roomConflict = db.prepare(
        `SELECT t.*, c.name AS class_name, sub.name AS subject_name
         FROM timetables t
         JOIN classes c ON c.id = t.class_id
         JOIN subjects sub ON sub.id = t.subject_id
         WHERE t.room = ? AND t.day_of_week = ?
           AND (t.start_time < ? AND t.end_time > ?)
           AND (? IS NULL OR t.id != ?)`
      ).get(room.trim(), day_of_week, end_time, start_time, exclude_id ?? null, exclude_id ?? null) as {
        class_name: string;
        subject_name: string;
        start_time: string;
        end_time: string;
      } | undefined;

      if (roomConflict) {
        conflicts.push(
          `La salle ${room} est déjà occupée par la classe ${roomConflict.class_name} (${roomConflict.subject_name}) de ${roomConflict.start_time} à ${roomConflict.end_time}.`
        );
      }
    }

    return { success: true, hasConflicts: conflicts.length > 0, conflicts };
  }));

  ipcMain.handle('timetable:update', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    db.prepare(
      `UPDATE timetables SET class_id = ?, subject_id = ?, teacher_id = ?, day_of_week = ?, start_time = ?, end_time = ?, room = ?
       WHERE id = ?`
    ).run(
      data.class_id,
      data.subject_id,
      data.teacher_id ?? null,
      data.day_of_week,
      data.start_time,
      data.end_time,
      data.room ?? null,
      data.id,
    );
    const updated = db.prepare(`SELECT * FROM timetables WHERE id = ?`).get(data.id);
    return { success: true, data: updated };
  }));

  ipcMain.handle('timetable:delete', safeHandler((_event, id: string) => {
    const db = getDatabase();
    db.prepare(`DELETE FROM timetables WHERE id = ?`).run(id);
    return { success: true };
  }));

  // ========================================================================
  // Teachers (dedicated API)
  // ========================================================================

  ipcMain.handle('teacher:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(
      `SELECT st.*, u.email AS user_email,
              (SELECT COUNT(DISTINCT s.id) FROM subjects s WHERE s.teacher_id = st.id) AS subject_count,
              (SELECT COUNT(DISTINCT s.class_id) FROM subjects s WHERE s.teacher_id = st.id) AS class_count
       FROM staff st
       LEFT JOIN users u ON u.id = st.user_id
       WHERE st.function = 'Enseignant' AND st.status = 'active'
       ORDER BY st.last_name, st.first_name`
    ).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('teacher:get-details', safeHandler((_event, id: string) => {
    const db = getDatabase();
    const teacher = db.prepare(
      `SELECT st.*, u.email AS user_email, u.full_name AS user_name
       FROM staff st
       LEFT JOIN users u ON u.id = st.user_id
       WHERE st.id = ?`
    ).get(id);

    if (!teacher) return { success: false, error: 'Enseignant introuvable.' };

    const subjects = db.prepare(
      `SELECT s.*, c.name AS class_name
       FROM subjects s
       JOIN classes c ON c.id = s.class_id
       WHERE s.teacher_id = ?
       ORDER BY c.name, s.name`
    ).all(id);

    const classes = db.prepare(
      `SELECT DISTINCT c.*
       FROM classes c
       WHERE c.main_teacher_id = ? OR c.id IN (SELECT class_id FROM subjects WHERE teacher_id = ?)`
    ).all(id, id);

    const schedule = db.prepare(
      `SELECT t.*, c.name AS class_name, sub.name AS subject_name
       FROM timetables t
       JOIN classes c ON c.id = t.class_id
       JOIN subjects sub ON sub.id = t.subject_id
       WHERE t.teacher_id = ?
       ORDER BY CASE t.day_of_week
         WHEN 'Lundi' THEN 1
         WHEN 'Mardi' THEN 2
         WHEN 'Mercredi' THEN 3
         WHEN 'Jeudi' THEN 4
         WHEN 'Vendredi' THEN 5
         WHEN 'Samedi' THEN 6
         ELSE 7 END, t.start_time`
    ).all(id);

    return {
      success: true,
      data: {
        teacher,
        subjects,
        classes,
        schedule,
      },
    };
  }));

  // ========================================================================
  // Notifications Settings
  // ========================================================================

  ipcMain.handle('notification:get-all', safeHandler(() => {
    const db = getDatabase();
    const rows = db.prepare(`SELECT * FROM notification_settings ORDER BY event_type`).all();
    return { success: true, data: rows };
  }));

  ipcMain.handle('notification:save', safeHandler((_event, data: Record<string, unknown>) => {
    const db = getDatabase();
    const id = (data.id as string) || uuidv4();
    db.prepare(
      `INSERT INTO notification_settings (id, event_type, template, channel, is_enabled, created_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET template = excluded.template, channel = excluded.channel, is_enabled = excluded.is_enabled`
    ).run(
      id,
      data.event_type,
      data.template,
      data.channel || 'SMS',
      data.is_enabled ? 1 : 0,
    );
    return { success: true };
  }));

  // ========================================================================
  // Comprehensive Stats & Analytics
  // ========================================================================

  ipcMain.handle('stats:get-comprehensive', safeHandler(() => {
    const db = getDatabase();

    // 1. Enrollment stats
    const totalStudents = (
      db.prepare(`SELECT COUNT(*) AS count FROM students WHERE status = 'active'`).get() as { count: number }
    ).count;

    const boysCount = (
      db.prepare(`SELECT COUNT(*) AS count FROM students WHERE status = 'active' AND gender = 'M'`).get() as { count: number }
    ).count;

    const girlsCount = (
      db.prepare(`SELECT COUNT(*) AS count FROM students WHERE status = 'active' AND gender = 'F'`).get() as { count: number }
    ).count;

    const classDistribution = db.prepare(
      `SELECT c.name AS class_name, c.level, COUNT(s.id) AS count, c.capacity
       FROM classes c
       LEFT JOIN students s ON s.class_id = c.id AND s.status = 'active'
       GROUP BY c.id
       ORDER BY c.level, c.division`
    ).all();

    // 2. Academic results
    const gradeStats = db.prepare(
      `SELECT c.name AS class_name,
              ROUND(AVG(g.value), 2) AS average,
              COUNT(g.id) AS total_grades,
              SUM(CASE WHEN g.value >= 10 THEN 1 ELSE 0 END) AS passing_grades
       FROM classes c
       JOIN students s ON s.class_id = c.id AND s.status = 'active'
       JOIN grades g ON g.student_id = s.id
       GROUP BY c.id`
    ).all();

    const overallAverageRow = db.prepare(
      `SELECT ROUND(AVG(value), 2) AS overall_avg FROM grades`
    ).get() as { overall_avg: number | null };

    const passRateRow = db.prepare(
      `SELECT ROUND((SUM(CASE WHEN avg_val >= 10 THEN 1.0 ELSE 0.0 END) / COUNT(*)) * 100, 1) AS pass_rate
       FROM (
         SELECT student_id, AVG(value) AS avg_val
         FROM grades
         GROUP BY student_id
       )`
    ).get() as { pass_rate: number | null };

    // 3. Attendance stats
    const attendanceStats = db.prepare(
      `SELECT status, COUNT(*) AS count
       FROM attendance
       GROUP BY status`
    ).all();

    const absencesByClass = db.prepare(
      `SELECT c.name AS class_name, COUNT(a.id) AS count
       FROM classes c
       JOIN attendance a ON a.class_id = c.id AND a.status IN ('absent', 'late')
       GROUP BY c.id
       ORDER BY count DESC
       LIMIT 10`
    ).all();

    // 4. Financial stats
    const financialSummary = db.prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total_expected,
              COALESCE(SUM(paid_amount), 0) AS total_collected,
              COALESCE(SUM(amount - paid_amount), 0) AS total_remaining,
              COUNT(id) AS total_invoices,
              SUM(CASE WHEN status = 'paye' OR paid_amount >= amount THEN 1 ELSE 0 END) AS fully_paid_count,
              SUM(CASE WHEN status = 'partiel' OR (paid_amount > 0 AND paid_amount < amount) THEN 1 ELSE 0 END) AS partial_paid_count,
              SUM(CASE WHEN status = 'impaye' OR paid_amount = 0 THEN 1 ELSE 0 END) AS unpaid_count
       FROM payments`
    ).get();

    const revenueByFeeType = db.prepare(
      `SELECT fee_type,
              COALESCE(SUM(paid_amount), 0) AS collected,
              COALESCE(SUM(amount), 0) AS total
       FROM payments
       GROUP BY fee_type`
    ).all();

    return {
      success: true,
      data: {
        totalStudents,
        boysCount,
        girlsCount,
        classDistribution,
        gradeStats,
        overallAverage: overallAverageRow?.overall_avg ?? 0,
        passRate: passRateRow?.pass_rate ?? 0,
        attendanceStats,
        absencesByClass,
        financialSummary,
        revenueByFeeType,
      },
    };
  }));

  // ========================================================================
  // Enhanced App Stats (Dashboard)
  // ========================================================================

  ipcMain.handle('app:get-stats', safeHandler(() => {
    const db = getDatabase();

    const totalStudents = (
      db.prepare(`SELECT COUNT(*) AS count FROM students WHERE status = 'active'`).get() as { count: number }
    ).count;

    const totalStaff = (
      db.prepare(`SELECT COUNT(*) AS count FROM staff WHERE status = 'active'`).get() as { count: number }
    ).count;

    const totalTeachers = (
      db.prepare(`SELECT COUNT(*) AS count FROM staff WHERE status = 'active' AND function = 'Enseignant'`).get() as { count: number }
    ).count;

    const totalClasses = (
      db.prepare(`SELECT COUNT(*) AS count FROM classes`).get() as { count: number }
    ).count;

    const totalPayments = (
      db.prepare(`SELECT COALESCE(SUM(paid_amount), 0) AS total FROM payments`).get() as { total: number }
    ).total;

    const absencesToday = (
      db.prepare(
        `SELECT COUNT(*) AS count FROM attendance
         WHERE date = date('now') AND status IN ('absent', 'late')`
      ).get() as { count: number }
    ).count;

    const passRateRow = db.prepare(
      `SELECT ROUND((SUM(CASE WHEN avg_val >= 10 THEN 1.0 ELSE 0.0 END) / COUNT(*)) * 100, 1) AS pass_rate
       FROM (
         SELECT student_id, AVG(value) AS avg_val
         FROM grades
         GROUP BY student_id
       )`
    ).get() as { pass_rate: number | null };

    // Important Alerts
    const alerts: Array<{ id: string; type: 'warning' | 'info' | 'error'; title: string; message: string }> = [];

    // Alert 1: Unpaid students count
    const unpaidRow = db.prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(amount - paid_amount), 0) AS remaining
       FROM payments WHERE amount > paid_amount`
    ).get() as { count: number; remaining: number };
    if (unpaidRow && unpaidRow.count > 0) {
      alerts.push({
        id: 'unpaid-fees',
        type: 'warning',
        title: 'Paiements en attente',
        message: `${unpaidRow.count} paiement(s) ont un solde restant dû de ${unpaidRow.remaining.toLocaleString('fr-FR')} FCFA.`,
      });
    }

    // Alert 2: Recurring absences
    const heavyAbsences = db.prepare(
      `SELECT s.first_name, s.last_name, c.name AS class_name, COUNT(a.id) AS abs_count
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       JOIN classes c ON c.id = a.class_id
       WHERE a.status IN ('absent', 'late')
       GROUP BY a.student_id
       HAVING abs_count >= 5
       LIMIT 3`
    ).all() as Array<{ first_name: string; last_name: string; class_name: string; abs_count: number }>;

    if (heavyAbsences.length > 0) {
      alerts.push({
        id: 'heavy-absences',
        type: 'error',
        title: 'Absences critiques',
        message: `${heavyAbsences.map(h => `${h.first_name} ${h.last_name} (${h.class_name}: ${h.abs_count} abs.)`).join(', ')} ont cumulé 5 absences ou plus.`,
      });
    }

    return {
      success: true,
      data: {
        totalStudents,
        totalStaff,
        totalTeachers,
        totalClasses,
        totalPayments,
        absencesToday,
        passRate: passRateRow?.pass_rate ?? 0,
        alerts,
      },
    };
  }));

  // ── App version ────────────────────────────────────────────────────────────
  ipcMain.handle('app:get-version', () => {
    return { success: true, data: app.getVersion() };
  });
}
