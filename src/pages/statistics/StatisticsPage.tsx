import React, { useState, useEffect } from 'react';
import type { Class } from '../../types';

interface ComprehensiveStats {
  totalStudents: number;
  boysCount: number;
  girlsCount: number;
  classDistribution: Array<{ class_name: string; level: string; count: number; capacity: number }>;
  gradeStats: Array<{ class_name: string; average: number; total_grades: number; passing_grades: number }>;
  overallAverage: number;
  passRate: number;
  attendanceStats: Array<{ status: string; count: number }>;
  absencesByClass: Array<{ class_name: string; count: number }>;
  financialSummary: {
    total_expected: number;
    total_collected: number;
    total_remaining: number;
    total_invoices: number;
    fully_paid_count: number;
    partial_paid_count: number;
    unpaid_count: number;
  };
  revenueByFeeType: Array<{ fee_type: string; collected: number; total: number }>;
}

export const StatisticsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'effectifs' | 'academique' | 'absences' | 'finances'>('effectifs');
  const [stats, setStats] = useState<ComprehensiveStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      setLoading(true);
      try {
        if (window.campusAPI?.stats) {
          const res = await window.campusAPI.stats.getComprehensive() as {
            success: boolean;
            data: ComprehensiveStats;
          };
          if (res.success && res.data) {
            setStats(res.data);
          }
        }
      } catch (err) {
        console.error('Error fetching statistics:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) {
    return <div className="p-12 text-center text-slate-400">Chargement des indicateurs statistiques...</div>;
  }

  const s = stats || {
    totalStudents: 0,
    boysCount: 0,
    girlsCount: 0,
    classDistribution: [],
    gradeStats: [],
    overallAverage: 0,
    passRate: 0,
    attendanceStats: [],
    absencesByClass: [],
    financialSummary: {
      total_expected: 0,
      total_collected: 0,
      total_remaining: 0,
      total_invoices: 0,
      fully_paid_count: 0,
      partial_paid_count: 0,
      unpaid_count: 0,
    },
    revenueByFeeType: [],
  };

  const boysPercent = s.totalStudents > 0 ? Math.round((s.boysCount / s.totalStudents) * 100) : 0;
  const girlsPercent = s.totalStudents > 0 ? Math.round((s.girlsCount / s.totalStudents) * 100) : 0;
  const financialRecoveryRate = s.financialSummary.total_expected > 0
    ? Math.round((s.financialSummary.total_collected / s.financialSummary.total_expected) * 100)
    : 0;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Statistiques & Analyse</h1>
          <p className="text-sm text-slate-500 mt-1">
            Tableau de bord décisionnel : effectifs, performance académique, assiduité et finances
          </p>
        </div>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors text-sm font-medium cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="6 9 6 2 18 2 18 9" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="8" />
          </svg>
          Exporter le rapport
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('effectifs')}
          className={`px-4 py-3 text-sm font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'effectifs'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Effectifs & Démographie
        </button>
        <button
          onClick={() => setActiveTab('academique')}
          className={`px-4 py-3 text-sm font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'academique'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Résultats & Réussite
        </button>
        <button
          onClick={() => setActiveTab('absences')}
          className={`px-4 py-3 text-sm font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'absences'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Assiduité & Absences
        </button>
        <button
          onClick={() => setActiveTab('finances')}
          className={`px-4 py-3 text-sm font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'finances'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Finances & Recouvrement
        </button>
      </div>

      {/* TAB 1: EFFECTIFS */}
      {activeTab === 'effectifs' && (
        <div className="space-y-6">
          {/* Top KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase">Total Élèves Inscrits</p>
              <p className="text-3xl font-extrabold text-slate-800 mt-2">{s.totalStudents}</p>
              <p className="text-xs text-slate-500 mt-1">Établissement actif</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase">Répartition Garçons / Filles</p>
              <div className="flex items-center gap-4 mt-2">
                <div>
                  <span className="text-xl font-bold text-blue-600">G: {s.boysCount}</span>
                  <span className="text-xs text-slate-400 ml-1">({boysPercent}%)</span>
                </div>
                <div>
                  <span className="text-xl font-bold text-rose-500">F: {s.girlsCount}</span>
                  <span className="text-xs text-slate-400 ml-1">({girlsPercent}%)</span>
                </div>
              </div>
              {/* Progress bar */}
              <div className="w-full bg-rose-200 h-2 rounded-full mt-3 overflow-hidden flex">
                <div className="bg-blue-600 h-full" style={{ width: `${boysPercent}%` }}></div>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase">Nombre de Classes Actives</p>
              <p className="text-3xl font-extrabold text-slate-800 mt-2">{s.classDistribution.length}</p>
              <p className="text-xs text-slate-500 mt-1">
                Moyenne : {s.classDistribution.length > 0 ? Math.round(s.totalStudents / s.classDistribution.length) : 0} élèves / classe
              </p>
            </div>
          </div>

          {/* Class Distribution Table & Bars */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-800">Effectifs détaillés par classe</h3>

            <div className="space-y-3">
              {s.classDistribution.map(c => {
                const maxCap = c.capacity || 50;
                const fillPercent = Math.min(100, Math.round((c.count / maxCap) * 100));

                return (
                  <div key={c.class_name} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-800">{c.class_name} ({c.level})</span>
                      <span className="text-slate-500 font-mono">{c.count} / {maxCap} élèves ({fillPercent}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          fillPercent > 95 ? 'bg-red-500' : fillPercent > 80 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${fillPercent}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACADÉMIQUE */}
      {activeTab === 'academique' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <svg className="w-7 h-7 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4m6 17v-5a2 2 0 012-2h4a2 2 0 012 2v5m-6 0h6M5 11l7-7 7 7M5 19v-8" /></svg>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">Taux de Réussite Global (Moyenne &ge; 10/20)</p>
                <p className="text-3xl font-extrabold text-emerald-600 mt-1">{s.passRate} %</p>
                <p className="text-xs text-slate-500">des élèves ont obtenu la moyenne générale</p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <svg className="w-7 h-7 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">Moyenne Générale de l'Établissement</p>
                <p className="text-3xl font-extrabold text-blue-600 mt-1">{s.overallAverage} /20</p>
                <p className="text-xs text-slate-500">sur l'ensemble des évaluations enregistrées</p>
              </div>
            </div>
          </div>

          {/* Grades by class */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">Moyennes et performances par classe</h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Classe</th>
                  <th className="px-6 py-3 text-center">Notes Saisies</th>
                  <th className="px-6 py-3 text-center">Notes &ge; 10</th>
                  <th className="px-6 py-3 text-right">Moyenne Classe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {s.gradeStats.map(g => (
                  <tr key={g.class_name} className="hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-bold text-slate-800">{g.class_name}</td>
                    <td className="px-6 py-3.5 text-center text-slate-600">{g.total_grades}</td>
                    <td className="px-6 py-3.5 text-center text-emerald-600 font-semibold">{g.passing_grades}</td>
                    <td className="px-6 py-3.5 text-right font-bold text-slate-800">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        g.average >= 10 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                      }`}>
                        {g.average} /20
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ASSIDUITÉ */}
      {activeTab === 'absences' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {s.attendanceStats.map(att => (
              <div key={att.status} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider capitalize">{att.status}</p>
                <p className="text-2xl font-bold text-slate-800 mt-2">{att.count}</p>
                <p className="text-xs text-slate-400">enregistrements</p>
              </div>
            ))}
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-800">Top des classes avec le plus d'absences</h3>
            {s.absencesByClass.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Aucune absence enregistrée.</p>
            ) : (
              <div className="space-y-3">
                {s.absencesByClass.map(item => (
                  <div key={item.class_name} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <span className="font-bold text-sm text-slate-800">{item.class_name}</span>
                    <span className="px-3 py-1 bg-rose-100 text-rose-700 font-bold text-xs rounded-full">
                      {item.count} absence(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: FINANCES */}
      {activeTab === 'finances' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase">Total Perçu</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-2">
                {s.financialSummary.total_collected.toLocaleString('fr-FR')} FCFA
              </p>
              <p className="text-xs text-slate-500 mt-1">Montant encaissé en caisse</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase">Taux de Recouvrement</p>
              <p className="text-2xl font-extrabold text-blue-600 mt-2">{financialRecoveryRate} %</p>
              <div className="w-full bg-slate-100 h-2 rounded-full mt-2 overflow-hidden">
                <div className="bg-blue-600 h-full" style={{ width: `${financialRecoveryRate}%` }}></div>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase">Reste à Recouvrer</p>
              <p className="text-2xl font-extrabold text-red-600 mt-2">
                {s.financialSummary.total_remaining.toLocaleString('fr-FR')} FCFA
              </p>
              <p className="text-xs text-slate-500 mt-1">Créances d'écolage impayées</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">Recouvrement par type de frais</h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Type de Frais</th>
                  <th className="px-6 py-3 text-right">Montant Perçu</th>
                  <th className="px-6 py-3 text-right">Montant Attendu</th>
                  <th className="px-6 py-3 text-right">Taux</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {s.revenueByFeeType.map(r => {
                  const rate = r.total > 0 ? Math.round((r.collected / r.total) * 100) : 0;
                  return (
                    <tr key={r.fee_type} className="hover:bg-slate-50">
                      <td className="px-6 py-3.5 font-bold text-slate-800 capitalize">{r.fee_type || 'Général'}</td>
                      <td className="px-6 py-3.5 text-right font-bold text-emerald-600">{r.collected.toLocaleString('fr-FR')} FCFA</td>
                      <td className="px-6 py-3.5 text-right text-slate-600">{r.total.toLocaleString('fr-FR')} FCFA</td>
                      <td className="px-6 py-3.5 text-right">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700">
                          {rate}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
