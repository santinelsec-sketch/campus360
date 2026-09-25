import React, { useState, useEffect } from 'react';
import { Card } from '../../components/ui/Card';
import type { DashboardStats } from '../../types';

interface DashboardPageProps {
  onNavigate: (page: string) => void;
}

interface AuditLog {
  id: string;
  action: string;
  module: string;
  details: string | null;
  created_at: string;
  user_name: string | null;
}

type DashboardIconName = 'students' | 'classes' | 'teachers' | 'payments' | 'attendance' | 'success' | 'notes' | 'cards' | 'bulletins' | 'timetable' | 'statistics' | 'settings' | 'alert' | 'notifications';

const DashboardIcon: React.FC<{ name: DashboardIconName; className?: string }> = ({ name, className = 'w-5 h-5' }) => {
  const paths: Record<DashboardIconName, React.ReactNode> = {
    students: <><circle cx="9" cy="8" r="3" /><path d="M3 19c.5-3 2.5-5 6-5s5.5 2 6 5" /><path d="M16 5.5a3 3 0 0 1 0 5.8M18 14c1.5.8 2.5 2.5 2.8 5" /></>,
    classes: <><path d="m3 9 9-5 9 5-9 5-9-5Z" /><path d="M5 11v5c2.5 2 9.5 2 14 0v-5M21 10v6" /></>,
    teachers: <><circle cx="12" cy="7" r="3" /><path d="M5 20c.5-4 2.8-6 7-6s6.5 2 7 6M16 4.5a3 3 0 0 1 3 3" /></>,
    payments: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    attendance: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
    success: <><path d="m12 3 2.2 2.1 3-.2.9 2.9 2.5 1.6-1.2 2.8.9 2.8-2.5 1.6-.9 2.9-3-.2L12 21l-2.2-2.1-3 .2-.9-2.9-2.5-1.6 1.2-2.8-.9-2.8 2.5-1.6.9-2.9 3 .2L12 3Z" /><path d="m8.5 12 2.2 2.2 4.8-4.8" /></>,
    notes: <><path d="M4 4h16v16H4z" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    cards: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 9h4M7 13h7M16 13h1" /></>,
    bulletins: <><path d="M6 3h9l3 3v15H6z" /><path d="M15 3v4h4M9 11h6M9 15h6" /></>,
    timetable: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M8 2v4M16 2v4M3 9h18M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01" /></>,
    statistics: <><path d="M4 19V5M4 19h17" /><path d="m7 15 3-4 3 2 5-7" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-2.6V20a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1A1.7 1.7 0 0 0 8 15a1.7 1.7 0 0 0-1.6-1H6v-2.6h.4A1.7 1.7 0 0 0 8 10a1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.2H15V5a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2V14H21a1.7 1.7 0 0 0-1.6 1Z" /></>,
    alert: <><path d="m12 3 9 17H3L12 3Z" /><path d="M12 9v4M12 16h.01" /></>,
    notifications: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  };

  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
};

function relativeTime(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  const diffH = Math.floor(diffMs / 3600000);
  const diffD = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return "À l'instant";
  if (diffMin < 60) return `il y a ${diffMin} min`;
  if (diffH < 24) return `il y a ${diffH}h`;
  if (diffD < 30) return `il y a ${diffD}j`;
  return new Date(dateStr).toLocaleDateString('fr-FR');
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [schoolName, setSchoolName] = useState<string>('');
  const [academicYear, setAcademicYear] = useState<string>('');
  const [adminName, setAdminName] = useState<string>('Administrateur');
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const storedName = localStorage.getItem('admin_name');
        if (storedName) setAdminName(storedName);

        const resStats = await window.campusAPI?.app?.getStats() as { success: boolean; data: DashboardStats };
        if (resStats?.data) {
          setStats(resStats.data);
        }

        const schoolData = (await window.campusAPI?.school?.get()) as any;
        if (schoolData?.data) {
          setSchoolName(schoolData.data.name as string);
          setAcademicYear(schoolData.data.academic_year || '2024-2025');
        }

        const logsRes = await window.campusAPI?.audit?.getLogs(8) as any;
        if (logsRes?.data && Array.isArray(logsRes.data)) {
          setLogs(logsRes.data);
        }
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const statCards = [
    {
      label: 'Élèves inscrits',
      value: stats?.totalStudents ?? 0,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
      icon: 'students' as DashboardIconName,
      page: 'students',
    },
    {
      label: 'Classes actives',
      value: stats?.totalClasses ?? 0,
      color: 'text-navy-700',
      bg: 'bg-navy-50',
      icon: 'classes' as DashboardIconName,
      page: 'classes',
    },
    {
      label: 'Enseignants',
      value: stats?.totalTeachers ?? stats?.totalStaff ?? 0,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
      icon: 'teachers' as DashboardIconName,
      page: 'teachers',
    },
    {
      label: 'Total Encaissé (FCFA)',
      value: (stats?.totalPayments ?? 0).toLocaleString('fr-FR'),
      color: 'text-emerald-600',
      bg: 'bg-emerald-50',
      icon: 'payments' as DashboardIconName,
      page: 'payments',
    },
    {
      label: "Absences du jour",
      value: stats?.absencesToday ?? 0,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
      icon: 'attendance' as DashboardIconName,
      page: 'attendance',
    },
    {
      label: 'Taux de réussite global',
      value: `${stats?.passRate ?? 0} %`,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50',
      icon: 'success' as DashboardIconName,
      page: 'statistics',
    },
  ];

  const quickActions = [
    { label: 'Inscrire un élève', page: 'students', icon: 'students' as DashboardIconName },
    { label: 'Créer une classe', page: 'classes', icon: 'classes' as DashboardIconName },
    { label: 'Saisir les notes', page: 'grades', icon: 'notes' as DashboardIconName },
    { label: 'Appel / Absences', page: 'attendance', icon: 'attendance' as DashboardIconName },
    { label: 'Encaisser paiement', page: 'payments', icon: 'payments' as DashboardIconName },
    { label: 'Cartes scolaires', page: 'cards', icon: 'cards' as DashboardIconName },
    { label: 'Générer bulletins', page: 'bulletins', icon: 'bulletins' as DashboardIconName },
    { label: 'Emploi du temps', page: 'timetable', icon: 'timetable' as DashboardIconName },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-campus-blue via-slate-900 to-slate-800 rounded-2xl p-6 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-emerald-400 text-xs font-semibold">
            Mode Hors Ligne Activé · Sécurisé
          </span>
          <h1 className="text-2xl font-bold mt-2">Bonjour, {adminName}</h1>
          <p className="text-sm text-white/70 mt-0.5">
            {schoolName || 'Établissement Scolaire'} {academicYear ? `· Année ${academicYear}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('statistics')}
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
          >
            <DashboardIcon name="statistics" /> Voir les statistiques
          </button>
          <button
            onClick={() => onNavigate('settings')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm cursor-pointer"
          >
            <DashboardIcon name="settings" /> Paramètres
          </button>
        </div>
      </div>

      {/* Alerts Section */}
      {stats?.alerts && stats.alerts.length > 0 && (
        <div className="space-y-2">
          {stats.alerts.map(alert => (
            <div
              key={alert.id}
              className={`p-4 rounded-xl border flex items-start gap-3 text-xs ${
                alert.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <span className="text-base font-bold">
                <DashboardIcon name={alert.type === 'error' ? 'alert' : 'notifications'} />
              </span>
              <div className="flex-1">
                <p className="font-bold text-sm">{alert.title}</p>
                <p className="mt-0.5">{alert.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 6 Key Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((stat) => (
          <div
            key={stat.label}
            onClick={() => onNavigate(stat.page)}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition-all cursor-pointer flex items-center justify-between group"
          >
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{stat.label}</p>
              <p className="text-2xl font-extrabold text-slate-800">
                {loading ? '—' : stat.value}
              </p>
            </div>
            <div className={`w-12 h-12 rounded-xl ${stat.bg} flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform`}>
              <DashboardIcon name={stat.icon} className="w-6 h-6" />
            </div>
          </div>
        ))}
      </div>

      {/* Quick Action Shortcuts */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider">
          Accès Rapide aux Modules
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {quickActions.map((action) => (
            <button
              key={action.label}
              onClick={() => onNavigate(action.page)}
              className="bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer group"
            >
              <span className="text-slate-500 group-hover:scale-110 transition-transform"><DashboardIcon name={action.icon} className="w-5 h-5" /></span>
              <span className="text-[11px] font-semibold text-slate-700 leading-tight">{action.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Activity Log */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden space-y-0">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
            Journal des Activités Récentes (Audit Log)
          </h2>
          <span className="text-xs text-slate-400">En direct</span>
        </div>

        {logs.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs italic">
            Aucune activité enregistrée pour le moment.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((log) => (
              <div key={log.id} className="px-6 py-3.5 flex items-center justify-between text-xs hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-3">
                  <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                  <div>
                    <span className="font-bold text-slate-800 capitalize">
                      {log.action.replace('_', ' ')}
                    </span>
                    {log.details && (
                      <span className="text-slate-500 ml-2 text-[11px]">
                        ({log.details})
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-slate-400 text-[11px] whitespace-nowrap">
                  {relativeTime(log.created_at)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

