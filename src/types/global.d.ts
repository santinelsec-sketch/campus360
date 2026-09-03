import type { SubscriptionPack } from './index';

export interface CampusAPI {
  db: {
    query: (sql: string, ...params: unknown[]) => Promise<any>;
    run: (sql: string, ...params: unknown[]) => Promise<any>;
    all: (sql: string, ...params: unknown[]) => Promise<any>;
    get: (sql: string, ...params: unknown[]) => Promise<any>;
  };
  auth: {
    login: (credentials: { email: string; password: string }) => Promise<any>;
    hashPassword: (password: string) => Promise<string>;
    verifyPassword: (hash: string, password: string) => Promise<boolean>;
    createSession: (userId: string) => Promise<any>;
    verifySession: (token: string) => Promise<any>;
    invalidateSession: (token: string) => Promise<any>;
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
  };
  staff: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getAll: () => Promise<any>;
    get: (id: string) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
    archive: (id: string) => Promise<any>;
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
  };
  grade: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getByClassSubjectPeriod: (classId: string, subjectId: string, periodId: string) => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
  };
  attendance: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getByDate: (date: string, classId?: string) => Promise<any>;
  };
  payment: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getAll: () => Promise<any>;
    update: (data: Record<string, unknown>) => Promise<any>;
  };
  subscription: {
    create: (data: Record<string, unknown>) => Promise<any>;
    getCurrent: (schoolId: string) => Promise<any>;
  };
  emailVerification: {
    create: (userId: string) => Promise<{
      id: string;
      emailSent: boolean;
      emailError?: string;
      expires_at: string;
      devOtpCode?: string;
    }>;
    resend: (userId: string) => Promise<{
      id: string;
      emailSent: boolean;
      emailError?: string;
      expires_at: string;
      devOtpCode?: string;
    }>;
    verify: (userId: string, code: string) => Promise<{ success: boolean }>;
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
  };
}

declare global {
  interface Window {
    campusAPI?: CampusAPI;
  }
}

export {};
