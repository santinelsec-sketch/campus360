import React, { useState, useEffect } from 'react';
import { Card } from '../../components/ui/Card';

interface DashboardPageProps {
  onNavigate: (page: string) => void;
}

interface Stats {
  totalStudents: number;
  totalStaff: number;
  totalClasses: number;
  absencesToday: number;
}

interface AuditLog {
  id: string;
  action: string;
  module: string;
  details: string | null;
  created_at: string;
  user_name: string | null;
}

// ── Relative time helper ──────────────────────────────────────────────────
function relativeTime(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  const diffH = Math.floor(diffMs / 3600000);
  const diffD = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return "A l'instant";
  if (diffMin < 60) return `il y a ${diffMin} min`;
  if (diffH < 24) return `il y a ${diffH}h`;
  if (diffD < 30) return `il y a ${diffD}j`;
  return new Date(dateStr).toLocaleDateString('fr-FR');
}

// ── Action type to icon/description mapping ────────────────────────────────
const ACTION_META: Record<string, { icon: React.ReactNode; label: string }> = {
  student_create: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
    label: 'Nouvel élève inscrit',
  },
  enrollment_create: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
      </svg>
    ),
    label: 'Nouvelle inscription',
  },
  grade_create: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
      </svg>
    ),
    label: 'Notes saisies',
  },
  bulletin_generated: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    ),
    label: 'Bulletin généré',
  },
  payment_create: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
        <line x1="1" y1="10" x2="23" y2="10" />
      </svg>
    ),
    label: 'Paiement enregistré',
  },
  class_create: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 2 7 12 12 22 7 12 2" />
        <polyline points="2 17 12 22 22 17" />
        <polyline points="2 12 12 17 22 12" />
      </svg>
    ),
    label: 'Classe créée',
  },
};

function getActivityMeta(action: string): { icon: React.ReactNode; label: string } {
  return ACTION_META[action] ?? {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    ),
    label: action,
  };
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [schoolName, setSchoolName] = useState<string>('');
  const [academicYear, setAcademicYear] = useState<string>('');
  const [adminName, setAdminName] = useState<string>('Administrateur');
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        // Admin name from localStorage
        const storedName = localStorage.getItem('admin_name');
        if (storedName) setAdminName(storedName);

        // Stats (data is unwrapped by the preload)
        const stats = await window.campusAPI?.app?.getStats();
        if (stats) {
          setStats(stats as Stats);
        }

        // School info
        const schoolData = (await window.campusAPI?.school?.get()) as
          | (Record<string, unknown> & { academic_year?: Record<string, string> })
          | null
          | undefined;
        if (schoolData) {
          setSchoolName(schoolData.name as string);
          setAcademicYear(schoolData.academic_year?.year ?? '');
        }

        // Audit logs
        const logs = (await window.campusAPI?.audit?.getLogs(10)) as unknown;
        setLogs(Array.isArray(logs) ? (logs as AuditLog[]) : []);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // ── Stat card data ───────────────────────────────────────────────────────
  const statCards = [
    {
      label: 'Élèves',
      value: stats?.totalStudents ?? 0,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      label: 'Personnel',
      value: stats?.totalStaff ?? 0,
      color: 'text-green-600',
      bg: 'bg-green-50',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
    },
    {
      label: 'Classes',
      value: stats?.totalClasses ?? 0,
      color: 'text-navy-700',
      bg: 'bg-navy-50',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
      ),
    },
    {
      label: "Absences aujourd'hui",
      value: stats?.absencesToday ?? 0,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      ),
    },
  ];

  // ── Quick actions ───────────────────────────────────────────────────────
  const quickActions = [
    {
      label: 'Ajouter un élève',
      page: 'students',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="8.5" cy="7" r="4" />
          <line x1="20" y1="8" x2="20" y2="14" />
          <line x1="23" y1="11" x2="17" y2="11" />
        </svg>
      ),
    },
    {
      label: 'Créer une classe',
      page: 'classes',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </svg>
      ),
    },
    {
      label: 'Saisir les notes',
      page: 'grades',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
        </svg>
      ),
    },
    {
      label: 'Générer un bulletin',
      page: 'bulletins',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* ── Title section ─────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Tableau de bord</h1>
        <p className="mt-1 text-sm text-gray-500">
          Bienvenue, {adminName}
        </p>
        {(schoolName || academicYear) && (
          <p className="mt-0.5 text-xs text-campus-gray-dark">
            {schoolName}{schoolName && academicYear ? ' · ' : ''}{academicYear}
          </p>
        )}
      </div>

      {/* ── Stats grid ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {statCards.map((stat) => (
          <Card key={stat.label} className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-lg ${stat.bg} ${stat.color} flex items-center justify-center shrink-0`}>
              {stat.icon}
            </div>
            <div>
              <p className="text-3xl font-bold text-gray-900">
                {loading ? '—' : stat.value}
              </p>
              <p className="text-sm text-gray-500">{stat.label}</p>
            </div>
          </Card>
        ))}
      </div>

      {/* ── Quick actions ─────────────────────────────────────────────────── */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Actions rapides</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {quickActions.map((action) => (
            <Card
              key={action.label}
              hover
              onClick={() => onNavigate(action.page)}
              className="flex flex-col items-center gap-2 py-5 text-center"
            >
              <div className="w-10 h-10 rounded-lg bg-campus-blue/10 text-campus-blue flex items-center justify-center">
                {action.icon}
              </div>
              <span className="text-sm font-medium text-gray-700">{action.label}</span>
            </Card>
          ))}
        </div>
      </div>

      {/* ── Recent activities ─────────────────────────────────────────────── */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Activités récentes</h2>
        <Card padding="none">
          {logs.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-gray-400">
              Aucune activité récente.
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {logs.map((log) => {
                const meta = getActivityMeta(log.action);
                return (
                  <li key={log.id} className="flex items-center gap-3 px-6 py-3.5">
                    <div className="w-9 h-9 rounded-lg bg-gray-50 text-gray-500 flex items-center justify-center shrink-0">
                      {meta.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-800">{meta.label}</p>
                      {log.details && (
                        <p className="text-xs text-gray-400 truncate">{log.details}</p>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 whitespace-nowrap shrink-0">
                      {relativeTime(log.created_at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
};
