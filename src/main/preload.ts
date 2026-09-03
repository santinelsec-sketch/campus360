import { contextBridge, ipcRenderer } from 'electron';

/**
 * Unwraps the `{ success, data, error }` envelope returned by main-process
 * handlers: resolves with `data` on success, throws on failure.
 * Responses carrying no `data` field (e.g. `{ success: true }`) resolve to
 * the response object itself.
 */
async function invoke<T = unknown>(channel: string, ...args: unknown[]): Promise<T> {
  const res = (await ipcRenderer.invoke(channel, ...args)) as {
    success?: boolean;
    data?: unknown;
    error?: string;
  } | null | undefined;

  if (res && typeof res === 'object' && 'success' in res) {
    if (res.success) {
      return ('data' in res ? res.data : res) as T;
    }
    const err = new Error(res.error ?? 'Une erreur est survenue.');
    Object.assign(err, res);
    throw err;
  }
  return res as T;
}

/**
 * Accepts either spread bind values `all(sql, a, b)` or a single array
 * `all(sql, [a, b])` and normalises to the `params` array the main-process
 * handlers expect.
 */
function normalizeParams(params: unknown[]): unknown[] | undefined {
  if (params.length === 0) return undefined;
  if (params.length === 1 && Array.isArray(params[0])) return params[0] as unknown[];
  return params;
}

/**
 * Typed API exposed to the renderer via contextBridge.
 * Every method maps to a single ipcRenderer.invoke channel and resolves
 * with the unwrapped data (throws an Error on failure).
 */
const campusAPI = {
  // ── Raw DB helpers (for generic queries) ────────────────────────────────
  db: {
    query: (sql: string, ...params: unknown[]) => invoke('db:query', sql, normalizeParams(params)),
    run:  (sql: string, ...params: unknown[]) => invoke('db:run', sql, normalizeParams(params)),
    all:  (sql: string, ...params: unknown[]) => invoke('db:all', sql, normalizeParams(params)),
    get:  (sql: string, ...params: unknown[]) => invoke('db:get', sql, normalizeParams(params)),
  },

  // ── Auth ────────────────────────────────────────────────────────────────
  auth: {
    login:              (credentials: { email: string; password: string }) =>
                          invoke<{ user: any; token: string; expires_at: string }>('auth:login', credentials),
    hashPassword:       (password: string) => invoke<string>('auth:hash-password', password),
    verifyPassword:     (hash: string, password: string) => invoke<boolean>('auth:verify-password', hash, password),
    createSession:      (userId: string) => invoke('auth:create-session', userId),
    verifySession:      (token: string) => invoke('auth:verify-session', token),
    invalidateSession:  (token: string) => invoke('auth:invalidate-session', token),
  },

  // ── School ──────────────────────────────────────────────────────────────
  school: {
    create:      (data: Record<string, unknown>) => invoke('school:create', data),
    get:         () => invoke('school:get'),
    update:      (data: Record<string, unknown>) => invoke('school:update', data),
    uploadLogo:  (data: { buffer: ArrayBuffer; originalName: string }) =>
                  invoke('school:upload-logo', data),
    uploadStamp: (data: { buffer: ArrayBuffer; originalName: string }) =>
                  invoke('school:upload-stamp', data),
  },

  // ── Student ─────────────────────────────────────────────────────────────
  student: {
    create:   (data: Record<string, unknown>) => invoke('student:create', data),
    getAll:   () => invoke('student:get-all'),
    get:      (id: string) => invoke('student:get', id),
    update:   (data: Record<string, unknown>) => invoke('student:update', data),
    archive:  (id: string) => invoke('student:archive', id),
  },

  // ── Staff ───────────────────────────────────────────────────────────────
  staff: {
    create:   (data: Record<string, unknown>) => invoke('staff:create', data),
    getAll:   () => invoke('staff:get-all'),
    get:      (id: string) => invoke('staff:get', id),
    update:   (data: Record<string, unknown>) => invoke('staff:update', data),
    archive:  (id: string) => invoke('staff:archive', id),
  },

  // ── Class ───────────────────────────────────────────────────────────────
  class: {
    create:  (data: Record<string, unknown>) => invoke('class:create', data),
    getAll:  () => invoke('class:get-all'),
    get:     (id: string) => invoke('class:get', id),
    update:  (data: Record<string, unknown>) => invoke('class:update', data),
    delete:  (id: string) => invoke('class:delete', id),
  },

  // ── Enrollment ──────────────────────────────────────────────────────────
  enrollment: {
    create:          (data: Record<string, unknown>) => invoke('enrollment:create', data),
    getByStudent:    (studentId: string) => invoke('enrollment:get-by-student', studentId),
  },

  // ── Grade ───────────────────────────────────────────────────────────────
  grade: {
    create: (data: Record<string, unknown>) => invoke('grade:create', data),
    getByClassSubjectPeriod: (classId: string, subjectId: string, periodId: string) =>
              invoke('grade:get-by-class-subject-period', classId, subjectId, periodId),
    update: (data: Record<string, unknown>) => invoke('grade:update', data),
  },

  // ── Attendance ──────────────────────────────────────────────────────────
  attendance: {
    create:    (data: Record<string, unknown>) => invoke('attendance:create', data),
    getByDate: (date: string, classId?: string) => invoke('attendance:get-by-date', date, classId),
  },

  // ── Payment ─────────────────────────────────────────────────────────────
  payment: {
    create:  (data: Record<string, unknown>) => invoke('payment:create', data),
    getAll:  () => invoke('payment:get-all'),
    update:  (data: Record<string, unknown>) => invoke('payment:update', data),
  },

  // ── Subscription ────────────────────────────────────────────────────────
  subscription: {
    create:     (data: Record<string, unknown>) => invoke('subscription:create', data),
    getCurrent: (schoolId: string) => invoke('subscription:get-current', schoolId),
  },

  // ── Email verification ──────────────────────────────────────────────────
  emailVerification: {
    create: (userId: string) =>
              invoke<{ id: string; emailSent: boolean; emailError?: string; expires_at: string; devOtpCode?: string }>('email-verification:create', userId),
    resend: (userId: string) =>
              invoke<{ id: string; emailSent: boolean; emailError?: string; expires_at: string; devOtpCode?: string }>('email-verification:resend', userId),
    verify: (userId: string, code: string) =>
              invoke<{ success: boolean }>('email-verification:verify', userId, code),
  },

  // ── Audit ───────────────────────────────────────────────────────────────
  audit: {
    log:      (data: Record<string, unknown>) => invoke('audit:log', data),
    getLogs:  (limit?: number) => invoke('audit:get-logs', limit),
  },

  // ── License ─────────────────────────────────────────────────────────────
  license: {
    check:    () => invoke<{ valid: boolean }>('license:check'),
    info:     () => invoke<Record<string, unknown>>('license:info'),
    activate: (licenseFile: Record<string, unknown>) => 
              invoke('license:activate', licenseFile),
  },

  // ── Backup & Restore ────────────────────────────────────────────────────
  backup: {
    create:   (establishmentId: string) => invoke('backup:create', establishmentId),
    list:     (establishmentId?: string) => invoke<unknown[]>('backup:list', establishmentId),
    restore:  (filepath: string) => invoke('backup:restore', filepath),
    delete:   (filepath: string) => invoke('backup:delete', filepath),
    auto:     (establishmentId: string) => invoke('backup:auto', establishmentId),
  },

  // ── Documents ───────────────────────────────────────────────────────────
  document: {
    generateBulletinPdf: (data: Record<string, unknown>) =>
      invoke('document:generate-bulletin-pdf', data),
  },

  // ── Subjects ────────────────────────────────────────────────────────────
  subject: {
    create:      (data: Record<string, unknown>) => invoke('subject:create', data),
    getAll:      () => invoke('subject:get-all'),
    getByClass:  (classId: string) => invoke('subject:get-by-class', classId),
    update:      (data: Record<string, unknown>) => invoke('subject:update', data),
    delete:      (id: string) => invoke('subject:delete', id),
    batchCreate: (subjects: Array<Record<string, unknown>>) => invoke('subject:batch-create', subjects),
  },

  // ── Timetable ───────────────────────────────────────────────────────────
  timetable: {
    create:         (data: Record<string, unknown>) => invoke('timetable:create', data),
    getByClass:     (classId: string) => invoke('timetable:get-by-class', classId),
    getByTeacher:   (teacherId: string) => invoke('timetable:get-by-teacher', teacherId),
    checkConflicts: (data: Record<string, unknown>) => invoke<{ success: boolean; hasConflicts: boolean; conflicts: string[] }>('timetable:check-conflicts', data),
    update:         (data: Record<string, unknown>) => invoke('timetable:update', data),
    delete:         (id: string) => invoke('timetable:delete', id),
  },

  // ── Teacher ─────────────────────────────────────────────────────────────
  teacher: {
    getAll:     () => invoke('teacher:get-all'),
    getDetails: (id: string) => invoke('teacher:get-details', id),
  },

  // ── Notifications ───────────────────────────────────────────────────────
  notification: {
    getAll: () => invoke('notification:get-all'),
    save:   (data: Record<string, unknown>) => invoke('notification:save', data),
  },

  // ── Stats & Analytics ───────────────────────────────────────────────────
  stats: {
    getComprehensive: () => invoke('stats:get-comprehensive'),
  },

  // ── App ─────────────────────────────────────────────────────────────────
  app: {
    getStats: () => invoke('app:get-stats'),
  },
};

export type CampusAPI = typeof campusAPI;

contextBridge.exposeInMainWorld('campusAPI', campusAPI);
