import type { SubscriptionPack } from './index';

export interface CampusAPI {
  auth: {
    login: (credentials: { email: string; password: string }) => Promise<any>;
    hashPassword: (password: string) => Promise<string>;
    verifyPassword: (hash: string, password: string) => Promise<boolean>;
    createSession: (userId: string) => Promise<any>;
    verifySession: (token: string) => Promise<any>;
    invalidateSession: (token: string) => Promise<any>;
    localUser: (email: string) => Promise<any>;
    createLocalUser: (data: { id: string; fullName: string; email: string; passwordHash: string }) => Promise<any>;
    verifyLocalUser: (id: string) => Promise<any>;
  };
  serverAuth: {
    login: (credentials: { email: string; password: string }) => Promise<any>;
    register: (payload: { schoolType: string; schoolName: string; contactName: string; email: string; password: string }) => Promise<{ userId: string; email: string }>;
    activate: (payload: { token: string }) => Promise<any>;
    session: () => Promise<any>;
    status: () => Promise<any>;
    logout: () => Promise<any>;
  };
  supabaseAuth: {
    login: (credentials: { email: string; password: string }) => Promise<{ user_id: string; email: string; expires_at: string }>;
    profile: () => Promise<{ user_id: string; establishment_id: string; status: string; email: string }>;
    session: () => Promise<{ user_id: string; email: string; expires_at: string } | null>;
    logout: () => Promise<any>;
  };
  school: {
    create: (data: Record<string, unknown>) => Promise<any>;
    get: () => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    uploadLogo: (data: { buffer: ArrayBuffer; originalName: string }) => Promise<any>;
    uploadStamp: (data: { buffer: ArrayBuffer; originalName: string }) => Promise<any>;
  };
  student: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getAll: () => Promise<any>;
    get: (id: string) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    archive: (id: string) => Promise<any>;
    uploadPhoto: (data: { buffer: ArrayBuffer; originalName: string }) => Promise<any>;
  };
  students: {
    list: (payload: { includeArchived?: boolean }) => Promise<any>;
    dossier: (studentId: string) => Promise<any>;
    create: (data: Record<string, unknown>) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    archive: (id: string) => Promise<any>;
  };
  classes: {
    options: () => Promise<any>;
    students: (id: string) => Promise<any>;
  };
  guardians: {
    get: (id: string) => Promise<any>;
    save: (data: Record<string, unknown>) => Promise<any>;
  };
  settings: {
    academicYears: {
      list: () => Promise<any>;
      create: (data: { schoolId: string; year: string; startDate: string; endDate: string }) => Promise<any>;
    };
    periods: {
      list: (academicYearId: string) => Promise<any>;
      create: (data: { academicYearId: string; name: string; startDate?: string | null; endDate?: string | null }) => Promise<any>;
      delete: (id: string) => Promise<any>;
    };
    users: {
      list: () => Promise<any>;
      create: (data: { fullName: string; email: string; password: string; role: string }) => Promise<any>;
      setStatus: (id: string, active: boolean) => Promise<any>;
      setRole: (id: string, role: string) => Promise<any>;
    };
    sessions: { list: () => Promise<any>; logoutAll: () => Promise<any> };
    backups: { list: () => Promise<any> };
    documentCustomization: {
      get: () => Promise<any>;
      set: (data: Record<string, unknown>) => Promise<any>;
    };
  };
  bulletins: {
    bootstrap: () => Promise<any>;
    studentsByClass: (classId: string) => Promise<any>;
    student: (studentId: string) => Promise<any>;
    grades: (studentId: string, periodId: string) => Promise<any>;
    subjectAverage: (subjectName: string, classId: string, periodId: string) => Promise<any>;
    ranking: (classId: string, periodId: string) => Promise<any>;
  };
  staff: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getAll: () => Promise<any>;
    get: (id: string) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    archive: (id: string) => Promise<any>;
  };
  staffDirectory: {
    list: () => Promise<any>;
  };
  class: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getAll: () => Promise<any>;
    get: (id: string) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    delete: (id: string) => Promise<any>;
  };
  enrollment: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getByStudent: (studentId: string) => Promise<any>;
    bootstrap: () => Promise<any>;
    history: (studentId: string) => Promise<any>;
    add: (data: Record<string, unknown>) => Promise<any>;
    withdraw: (id: string) => Promise<any>;
  };
  grade: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getByClassSubjectPeriod: (classId: string, subjectId: string, periodId: string) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    bootstrap: () => Promise<any>;
    subjectsByClass: (classId: string) => Promise<any>;
    studentsByClass: (classId: string) => Promise<any>;
    list: (classId: string, subjectId: string, periodId: string) => Promise<any>;
    add: (data: Record<string, unknown>) => Promise<any>;
    edit: (data: Record<string, unknown>) => Promise<any>;
  };
  attendance: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getByDate: (date: string, classId?: string) => Promise<any>;
    delete: (id: string) => Promise<any>;
    quickList: (classId: string, date: string) => Promise<any>;
  };
  payment: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getAll: () => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    delete: (id: string) => Promise<any>;
  };
  subscription: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getCurrent: (schoolId: string) => Promise<any>;
  };
  audit: {
    log: (data: Record<string, unknown>) => Promise<any>;
    getLogs: (limit?: number) => Promise<any>;
  };
  license: {
    check: () => Promise<{ valid: boolean }>;
    info: () => Promise<Record<string, unknown>>;
    activate: (licenseFile: Record<string, unknown>) => Promise<any>;
  };
  paymentRequests: {
    create: (payload: {
      plan: string;
      provider: string;
      payerPhone: string;
      transactionReference?: string;
    }) => Promise<any>;
    list: () => Promise<any>;
    get: (id: string) => Promise<any>;
    proof: (payload: {
      id: string;
      transactionReference: string;
      payerPhone: string;
      proofBase64?: string;
      proofMimeType?: string;
    }) => Promise<any>;
    cancel: (id: string) => Promise<any>;
    approve: (id: string) => Promise<any>;
    reject: (id: string, reason: string) => Promise<any>;
  };

  backup: {
    create: (establishmentId?: string) => Promise<any>;
    list: (establishmentId?: string) => Promise<any>;
    restore: (filepath: string) => Promise<any>;
    delete: (filepath: string) => Promise<any>;
    auto: (establishmentId: string) => Promise<any>;
  };
  document: {
    generateBulletinPdf: (data: Record<string, unknown>) => Promise<any>;
  };
  file: {
    save: (filePath: string, data: ArrayBuffer) => Promise<any>;
    read: (filePath: string) => Promise<ArrayBuffer>;
  };
  subject: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getAll: () => Promise<any>;
    getByClass: (classId: string) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    delete: (id: string) => Promise<any>;
    batchCreate: (subjects: Array<Record<string, unknown>>) => Promise<any>;
  };
  timetable: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getByClass: (classId: string) => Promise<any>;
    getByTeacher: (teacherId: string) => Promise<any>;
    checkConflicts: (data: Record<string, unknown>) => Promise<{ success: boolean; hasConflicts: boolean; conflicts: string[] }>;
    update: (data: Record<string, unknown>) => Promise<any>;
    delete: (id: string) => Promise<any>;
  };
  teacher: {
    getAll: () => Promise<any>;
    getDetails: (id: string) => Promise<any>;
  };
  notification: {
    getAll: () => Promise<any>;
    save: (data: Record<string, unknown>) => Promise<any>;
  };
  stats: {
    getComprehensive: () => Promise<any>;
  };
  app: {
    getStats: () => Promise<any>;
    getVersion: () => Promise<string>;
  };
}

declare global {
  interface Window {
    campusAPI?: CampusAPI;
  }
}

export {};
