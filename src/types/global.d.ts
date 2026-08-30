import type { SubscriptionPack } from './index';

interface CampusAPI {
  db: {
    query: (sql: string, ...params: unknown[]) => Promise<unknown[]>;
    run: (sql: string, ...params: unknown[]) => Promise<unknown>;
    all: (sql: string, ...params: unknown[]) => Promise<unknown[]>;
    get: (sql: string, ...params: unknown[]) => Promise<unknown>;
  };
  auth: {
    hashPassword: (password: string) => Promise<string>;
    verifyPassword: (hash: string, password: string) => Promise<boolean>;
    createSession: (userId: string) => Promise<unknown>;
    verifySession: (token: string) => Promise<unknown>;
    invalidateSession: (token: string) => Promise<unknown>;
  };
  school: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    get: () => Promise<unknown>;
    update: (data: Record<string, unknown>) => Promise<unknown>;
    uploadLogo: (data: { buffer: ArrayBuffer; originalName: string }) => Promise<unknown>;
    uploadStamp: (data: { buffer: ArrayBuffer; originalName: string }) => Promise<unknown>;
  };
  student: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getAll: () => Promise<unknown[]>;
    get: (id: string) => Promise<unknown>;
    update: (data: Record<string, unknown>) => Promise<unknown>;
    archive: (id: string) => Promise<unknown>;
  };
  staff: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getAll: () => Promise<unknown[]>;
    get: (id: string) => Promise<unknown>;
    update: (data: Record<string, unknown>) => Promise<unknown>;
    archive: (id: string) => Promise<unknown>;
  };
  class: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getAll: () => Promise<unknown[]>;
    get: (id: string) => Promise<unknown>;
    update: (data: Record<string, unknown>) => Promise<unknown>;
    delete: (id: string) => Promise<unknown>;
  };
  enrollment: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getByStudent: (studentId: string) => Promise<unknown[]>;
  };
  grade: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getByClassSubjectPeriod: (classId: string, subjectId: string, periodId: string) => Promise<unknown[]>;
    update: (data: Record<string, unknown>) => Promise<unknown>;
  };
  attendance: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getByDate: (date: string, classId?: string) => Promise<unknown[]>;
  };
  payment: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getAll: () => Promise<unknown[]>;
    update: (data: Record<string, unknown>) => Promise<unknown>;
  };
  subscription: {
    create: (data: Record<string, unknown>) => Promise<unknown>;
    getCurrent: (schoolId: string) => Promise<unknown>;
  };
  emailVerification: {
    create: (userId: string) => Promise<unknown>;
    verify: (userId: string, code: string) => Promise<{ success: boolean }>;
  };
  audit: {
    log: (data: Record<string, unknown>) => Promise<unknown>;
    getLogs: (limit?: number) => Promise<unknown[]>;
  };
  backup: {
    create: () => Promise<unknown>;
    restore: (backupId: string) => Promise<unknown>;
  };
  document: {
    generateBulletinPdf: (data: Record<string, unknown>) => Promise<unknown>;
  };
  file: {
    save: (filePath: string, data: ArrayBuffer) => Promise<unknown>;
    read: (filePath: string) => Promise<ArrayBuffer>;
  };
  app: {
    getStats: () => Promise<unknown>;
  };
}

declare global {
  interface Window {
    campusAPI?: CampusAPI;
  }
}

export {};
