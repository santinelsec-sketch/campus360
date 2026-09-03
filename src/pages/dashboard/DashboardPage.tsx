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
      icon: '👨‍🎓',
      page: 'students',
    },
    {
      label: 'Classes actives',
      value: stats?.totalClasses ?? 0,
      color: 'text-navy-700',
      bg: 'bg-navy-50',
      icon: '🏫',
      page: 'classes',
    },
    {
      label: 'Enseignants',
      value: stats?.totalTeachers ?? stats?.totalStaff ?? 0,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
      icon: '👨‍🏫',
      page: 'teachers',
    },
    {
      label: 'Total Encaissé (FCFA)',
      value: (stats?.totalPayments ?? 0).toLocaleString('fr-FR'),
      color: 'text-emerald-600',
      bg: 'bg-emerald-50',
      icon: '💰',
      page: 'payments',
    },
    {
      label: "Absences du jour",
      value: stats?.absencesToday ?? 0,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
      icon: '⏱',
      page: 'attendance',
    },
    {
      label: 'Taux de réussite global',
      value: `${stats?.passRate ?? 0} %`,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50',
      icon: '🏆',
      page: 'statistics',
    },
  ];

  const quickActions = [
    { label: 'Inscrire un élève', page: 'students', icon: '👨‍🎓' },
    { label: 'Créer une classe', page: 'classes', icon: '🏫' },
    { label: 'Saisir les notes', page: 'grades', icon: '📝' },
    { label: 'Appel / Absences', page: 'attendance', icon: '🚫' },
    { label: 'Encaisser paiement', page: 'payments', icon: '💰' },
    { label: 'Cartes scolaires', page: 'cards', icon: '🪪' },
    { label: 'Générer bulletins', page: 'bulletins', icon: '📄' },
    { label: 'Emploi du temps', page: 'timetable', icon: '📅' },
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
            📊 Voir les statistiques
          </button>
          <button
            onClick={() => onNavigate('settings')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm cursor-pointer"
          >
            ⚙️ Paramètres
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
                {alert.type === 'error' ? '⚠️' : '🔔'}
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
              {stat.icon}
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
              <span className="text-2xl group-hover:scale-110 transition-transform">{action.icon}</span>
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

