export type EstablishmentType = 'COLLEGE' | 'LYCEE';

export interface School {
  id: string;
  name: string;
  type: EstablishmentType;
  address: string;
  phone: string;
  email: string;
  logo_path: string | null;
  stamp_path: string | null;
  academic_year: string;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role_id: string;
  is_email_verified: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface Permission {
  id: string;
  name: string;
  module: string;
  action: string;
  description: string;
}

export interface RolePermission {
  role_id: string;
  permission_id: string;
}

export interface AcademicYear {
  id: string;
  school_id: string;
  year: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  created_at: string;
}

export interface GradePeriod {
  id: string;
  academic_year_id: string;
  name: string;
  start_date: string;
  end_date: string;
  order: number;
}

export interface Student {
  id: string;
  matricule: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: 'M' | 'F';
  class_id: string;
  guardian_id: string | null;
  phone: string;
  address: string;
  photo_path: string | null;
  status: 'active' | 'archived' | 'graduated';
  created_at: string;
  updated_at: string;
}

export interface Guardian {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  address: string;
  occupation: string;
  relationship: string;
  created_at: string;
}

export interface Staff {
  id: string;
  matricule: string;
  first_name: string;
  last_name: string;
  function: string;
  phone: string;
  email: string;
  specialty?: string | null;
  user_id?: string | null;
  status: 'active' | 'archived';
  created_at: string;
  updated_at: string;
}

export interface Class {
  id: string;
  school_id: string;
  name: string;
  level: string;
  division: string;
  series?: string | null;
  capacity: number;
  main_teacher_id?: string | null;
  main_teacher_name?: string | null;
  student_count?: number;
  established_at: string;
}

export interface Subject {
  id: string;
  name: string;
  coefficient: number;
  class_id: string;
  class_name?: string;
  teacher_id: string | null;
  teacher_name?: string | null;
}

export interface TimetableEntry {
  id: string;
  school_id?: string;
  class_id: string;
  class_name?: string;
  subject_id: string;
  subject_name?: string;
  teacher_id: string | null;
  teacher_name?: string | null;
  day_of_week: 'Lundi' | 'Mardi' | 'Mercredi' | 'Jeudi' | 'Vendredi' | 'Samedi';
  start_time: string;
  end_time: string;
  room?: string | null;
  created_at?: string;
}

export interface Enrollment {
  id: string;
  student_id: string;
  class_id: string;
  academic_year_id: string;
  enrollment_date: string;
  type: 'new' | 're_enrollment';
  status: 'active' | 'withdrawn' | 'transferred';
  created_at: string;
}

export interface Grade {
  id: string;
  student_id: string;
  subject_id: string;
  period_id: string;
  value: number;
  coefficient: number;
  evaluation_type?: 'devoir' | 'composition' | 'examen';
  status?: 'draft' | 'validated';
  observation: string;
  created_at: string;
  updated_at: string;
}

export interface Attendance {
  id: string;
  student_id: string;
  class_id: string;
  date: string;
  time_slot?: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  reason: string;
  duration: string;
  justification: string;
  created_at: string;
}

export interface Payment {
  id: string;
  student_id: string;
  amount: number;
  paid_amount: number;
  date: string;
  fee_type: string;
  reference: string;
  status: 'paid' | 'partial' | 'unpaid';
  created_at: string;
  updated_at: string;
}

export interface NotificationSetting {
  id: string;
  school_id?: string;
  event_type: string;
  template: string;
  channel: 'SMS' | 'EMAIL' | 'APP';
  is_enabled: boolean;
  created_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  school_id: string;
  pack: '1_month' | '6_months' | '12_months';
  amount: number;
  status: 'active' | 'expired' | 'cancelled';
  activation_date: string;
  expiration_date: string;
  transaction_id: string | null;
  created_at: string;
}

export interface EmailVerification {
  id: string;
  user_id: string;
  code: string;
  expires_at: string;
  used: boolean;
  attempts: number;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id: string;
  action: string;
  module: string;
  details: string;
  ip_address: string;
  created_at: string;
}

export interface Backup {
  id: string;
  file_path: string;
  size: number;
  created_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
  created_at: string;
  is_active: boolean;
}

export interface DashboardStats {
  totalStudents: number;
  totalStaff: number;
  totalTeachers: number;
  totalClasses: number;
  totalPayments: number;
  absencesToday: number;
  passRate: number;
  alerts: Array<{ id: string; type: 'warning' | 'info' | 'error'; title: string; message: string }>;
}

export interface OnboardingData {
  establishmentType: EstablishmentType | null;
  school: Partial<School>;
  admin: {
    full_name: string;
    email: string;
    password: string;
  };
  selectedPack: SubscriptionPack | null;
}

export type SubscriptionPack = '1_month' | '6_months' | '12_months';

export interface PackInfo {
  id: SubscriptionPack;
  name: string;
  price: number;
  duration: string;
  label: string;
  badge?: string;
}

export const PACKS: PackInfo[] = [
  { id: '1_month', name: 'Pack 1 mois', price: 5000, duration: '1 mois', label: '/ mois' },
  { id: '6_months', name: 'Pack 6 mois', price: 30000, duration: '6 mois', label: '/ 6 mois' },
  { id: '12_months', name: 'Pack 12 mois', price: 60000, duration: '12 mois', label: '/ 12 mois', badge: 'Meilleur choix' },
];

export const COLLEGE_LEVELS = ['6e', '5e', '4e', '3e'];
export const LYCEE_LEVELS = ['Seconde', 'Premiere', 'Terminale'];
export const LYCEE_SERIES = ['A', 'ABI', 'C', 'D', 'E', 'TI', 'F1', 'F2', 'F3', 'F4', 'G1', 'G2', 'G3'];

export interface ActivityLog {
  id: string;
  action: string;
  description: string;
  timestamp: string;
  icon: string;
}
