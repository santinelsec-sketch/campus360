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
 * Typed API exposed to the renderer via contextBridge.
 * Every method maps to a single ipcRenderer.invoke channel and resolves
 * with the unwrapped data (throws an Error on failure).
 */
const campusAPI = {
  // ── Auth ────────────────────────────────────────────────────────────────
  auth: {
    login:              (credentials: { email: string; password: string }) =>
                          invoke<{ user: any; token: string; expires_at: string }>('auth:login', credentials),
    hashPassword:       (password: string) => invoke<string>('auth:hash-password', password),
    verifyPassword:     (hash: string, password: string) => invoke<boolean>('auth:verify-password', hash, password),
    createSession:      (userId: string) => invoke('auth:create-session', userId),
    verifySession:      (token: string) => invoke('auth:verify-session', token),
    invalidateSession:  (token: string) => invoke('auth:invalidate-session', token),
    localUser: (email: string) => invoke('ipc:auth:local-user', { email }),
    createLocalUser: (data: { id: string; fullName: string; email: string; passwordHash: string }) => invoke('ipc:auth:create-local-user', data),
    verifyLocalUser: (id: string) => invoke('ipc:auth:verify-local-user', { id }),
  },
  serverAuth: {
    login: (credentials: { email: string; password: string }) => invoke('server:auth:login', credentials),
    register: (payload: { schoolType: string; schoolName: string; contactName: string; email: string; password: string }) =>
      invoke('server:auth:register', payload),
    activate: (payload: { token: string }) => invoke('server:auth:activate', payload),
    session: () => invoke('server:auth:session'),
    status: () => invoke('server:auth:status'),
    logout: () => invoke('server:auth:logout'),
  },
  supabaseAuth: {
    login: (credentials: { email: string; password: string }) =>
      invoke<{ user_id: string; email: string; expires_at: string }>('supabase:auth:login', credentials),
    profile: () =>
      invoke<{ user_id: string; establishment_id: string; status: string; email: string }>('supabase:auth:profile'),
    session: () =>
      invoke<{ user_id: string; email: string; expires_at: string } | null>('supabase:auth:session'),
    logout: () => invoke('supabase:auth:logout'),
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
    uploadPhoto: (data: { buffer: ArrayBuffer; originalName: string }) =>
              invoke('student:upload-photo', data),
  },
  students: {
    list: (payload: { includeArchived?: boolean }) => invoke('ipc:students:list', { includeArchived: payload.includeArchived ?? true }),
    dossier: (studentId: string) => invoke('ipc:students:dossier', { studentId }),
    create: (data: Record<string, unknown>) => invoke('ipc:students:create', data),
    update: (data: Record<string, unknown>) => invoke('ipc:students:update', data),
    archive: (id: string) => invoke('ipc:students:archive', { id }),
  },
  classes: {
    options: () => invoke('ipc:classes:options', {}),
    students: (id: string) => invoke('ipc:classes:students', { id }),
  },
  guardians: {
    get: (id: string) => invoke('ipc:guardians:get', { id }),
    save: (data: Record<string, unknown>) => invoke('ipc:guardians:save', data),
  },
  settings: {
    academicYears: {
      list: () => invoke('ipc:settings:academic-years:list', {}),
      create: (data: { schoolId: string; year: string; startDate: string; endDate: string }) => invoke('ipc:settings:academic-years:create', data),
    },
    periods: {
      list: (academicYearId: string) => invoke('ipc:settings:periods:list', { academicYearId }),
      create: (data: { academicYearId: string; name: string; startDate?: string | null; endDate?: string | null }) => invoke('ipc:settings:periods:create', data),
      delete: (id: string) => invoke('ipc:settings:periods:delete', { id }),
    },
    users: {
      list: () => invoke('ipc:settings:users:list', {}),
      create: (data: { fullName: string; email: string; password: string; role: string }) => invoke('ipc:settings:users:create', data),
      setStatus: (id: string, active: boolean) => invoke('ipc:settings:users:set-status', { id, active }),
      setRole: (id: string, role: string) => invoke('ipc:settings:users:set-role', { id, role }),
    },
    sessions: {
      list: () => invoke('ipc:settings:sessions:list', {}),
      logoutAll: () => invoke('ipc:settings:sessions:logout-all', {}),
    },
    backups: { list: () => invoke('ipc:settings:backups:list', {}) },
    documentCustomization: {
      get: () => invoke<Record<string, unknown>>('ipc:settings:document-customization:get', {}),
      set: (data: Record<string, unknown>) => invoke('ipc:settings:document-customization:set', data),
    },
  },
  bulletins: {
    bootstrap: () => invoke('ipc:bulletins:bootstrap', {}),
    studentsByClass: (classId: string) => invoke('ipc:bulletins:students-by-class', { classId }),
    student: (studentId: string) => invoke('ipc:bulletins:student', { studentId }),
    grades: (studentId: string, periodId: string) => invoke('ipc:bulletins:grades', { studentId, periodId }),
    subjectAverage: (subjectName: string, classId: string, periodId: string) => invoke('ipc:bulletins:subject-average', { subjectName, classId, periodId }),
    ranking: (classId: string, periodId: string) => invoke('ipc:bulletins:ranking', { classId, periodId }),
  },

  // ── Staff ───────────────────────────────────────────────────────────────
  staff: {
    create:   (data: Record<string, unknown>) => invoke('staff:create', data),
    getAll:   () => invoke('staff:get-all'),
    get:      (id: string) => invoke('staff:get', id),
    update:   (data: Record<string, unknown>) => invoke('staff:update', data),
    archive:  (id: string) => invoke('staff:archive', id),
  },
  staffDirectory: {
    list: () => invoke('ipc:staff:list', {}),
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
    bootstrap:       () => invoke('ipc:enrollments:bootstrap', {}),
    history:         (studentId: string) => invoke('ipc:enrollments:history', { studentId }),
    add:             (data: Record<string, unknown>) => invoke('ipc:enrollments:create', data),
    withdraw:        (id: string) => invoke('ipc:enrollments:withdraw', { id }),
  },

  // ── Grade ───────────────────────────────────────────────────────────────
  grade: {
    create: (data: Record<string, unknown>) => invoke('grade:create', data),
    getByClassSubjectPeriod: (classId: string, subjectId: string, periodId: string) =>
              invoke('grade:get-by-class-subject-period', classId, subjectId, periodId),
    update: (data: Record<string, unknown>) => invoke('grade:update', data),
    bootstrap: () => invoke('ipc:grades:bootstrap', {}),
    subjectsByClass: (classId: string) => invoke('ipc:grades:subjects-by-class', { classId }),
    studentsByClass: (classId: string) => invoke('ipc:grades:students-by-class', { classId }),
    list: (classId: string, subjectId: string, periodId: string) => invoke('ipc:grades:list', { classId, subjectId, periodId }),
    add: (data: Record<string, unknown>) => invoke('ipc:grades:create', data),
    edit: (data: Record<string, unknown>) => invoke('ipc:grades:update', data),
  },

  // ── Attendance ──────────────────────────────────────────────────────────
  attendance: {
    create:    (data: Record<string, unknown>) => invoke('attendance:create', data),
    getByDate: (date: string, classId?: string) => invoke('attendance:get-by-date', date, classId),
    delete:    (id: string) => invoke('ipc:attendance:delete', { id }),
    quickList: (classId: string, date: string) => invoke('ipc:attendance:quick-list', { classId, date }),
  },

  // ── Payment ─────────────────────────────────────────────────────────────
  payment: {
    create:  (data: Record<string, unknown>) => invoke('payment:create', data),
    getAll:  () => invoke('payment:get-all'),
    update:  (data: Record<string, unknown>) => invoke('payment:update', data),
    delete:  (id: string) => invoke('ipc:payments:delete', { id }),
  },

  // ── Subscription ────────────────────────────────────────────────────────
  subscription: {
    create:     (data: Record<string, unknown>) => invoke('subscription:create', data),
    getCurrent: (schoolId: string) => invoke('subscription:get-current', schoolId),
  },

  // ── Payment Requests (Airtel Money / Moov Money) ─────────────────────────
  paymentRequests: {
    create: (payload: {
      plan: string;
      provider: string;
      payerPhone: string;
      transactionReference?: string;
    }) => invoke('server:payment:create', payload),

    list: () => invoke('server:payment:list'),

    get: (id: string) => invoke('server:payment:get', { id }),

    proof: (payload: {
      id: string;
      transactionReference: string;
      payerPhone: string;
      proofBase64?: string;
      proofMimeType?: string;
    }) => invoke('server:payment:proof', payload),

    cancel: (id: string) => invoke('server:payment:cancel', { id }),

    // Admin uniquement — le serveur impose la restriction
    approve: (id: string) => invoke('server:payment:approve', { id }),
    reject: (id: string, reason: string) => invoke('server:payment:reject', { id, reason }),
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
    getStats:   () => invoke('app:get-stats'),
    getVersion: () => invoke<string>('app:get-version'),
  },
};

export type CampusAPI = typeof campusAPI;

contextBridge.exposeInMainWorld('campusAPI', campusAPI);
