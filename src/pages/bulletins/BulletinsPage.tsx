import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Button,
  Select,
  Modal,
  DocumentPreview,
  useToast,
} from '../../components/ui';

interface BulletinsPageProps {
  onNavigate?: (page: string) => void;
}

interface ClassOption {
  id: string;
  name: string;
}

interface StudentOption {
  id: string;
  label: string;
  matricule: string;
}

interface PeriodOption {
  id: string;
  name: string;
}

interface SchoolInfo {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  logo_path: string | null;
  stamp_path: string | null;
}

interface BulletinGrade {
  subject_name: string;
  coefficient: number;
  value: number;
  appreciation: string | null;
  class_avg: number;
  rank: number;
}

interface GeneratedBulletin {
  student: { name: string; matricule: string };
  class_name: string;
  period_name: string;
  grades: BulletinGrade[];
  general_avg: number;
  class_avg: number;
  rank: number;
  total_students: number;
  academic_year: string;
}

export const BulletinsPage: React.FC<BulletinsPageProps> = () => {
  const { showToast } = useToast();

  // ── Reference data ──────────────────────────────────────────────────────
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [school, setSchool] = useState<SchoolInfo | null>(null);
  const [academicYear, setAcademicYear] = useState('2024-2025');

  // ── Filters ─────────────────────────────────────────────────────────────
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState('');

  // ── Preview state ───────────────────────────────────────────────────────
  const [showPreview, setShowPreview] = useState(false);
  const [bulletin, setBulletin] = useState<GeneratedBulletin | null>(null);
  const [generating, setGenerating] = useState(false);

  // ── Logo & stamp data URLs ──────────────────────────────────────────────
  const logoUrl = useRef<string | null>(null);
  const stampUrl = useRef<string | null>(null);

  // ── Load initial data ───────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const [classRows, periodRows, schoolRow, yearRow] = await Promise.all([
          window.campusAPI?.db?.all(
            `SELECT id, name FROM classes ORDER BY name`
          ) as Promise<ClassOption[]> | undefined,
          window.campusAPI?.db?.all(
            `SELECT gp.id, gp.name
             FROM grade_periods gp
             JOIN academic_years ay ON ay.id = gp.academic_year_id
             WHERE ay.is_current = 1
             ORDER BY gp.order_num`
          ) as Promise<PeriodOption[]> | undefined,
          window.campusAPI?.db?.get(`SELECT * FROM schools LIMIT 1`) as Promise<SchoolInfo> | undefined,
          window.campusAPI?.db?.get(
            `SELECT year FROM academic_years WHERE is_current = 1 LIMIT 1`
          ) as Promise<{ year: string }> | undefined,
        ]);

        setClasses(classRows ?? []);
        setPeriods(periodRows ?? []);
        if (schoolRow) setSchool(schoolRow);
        if (yearRow?.year) setAcademicYear(yearRow.year);

        // Load logo & stamp as data URLs
        if (schoolRow?.logo_path) {
          try {
            const buf = await window.campusAPI?.file?.read(schoolRow.logo_path);
            if (buf) logoUrl.current = URL.createObjectURL(new Blob([buf]));
          } catch { /* ignore */ }
        }
        if (schoolRow?.stamp_path) {
          try {
            const buf = await window.campusAPI?.file?.read(schoolRow.stamp_path);
            if (buf) stampUrl.current = URL.createObjectURL(new Blob([buf]));
          } catch { /* ignore */ }
        }
      } catch (err) {
        console.error('Failed to load bulletins data:', err);
      }
    })();
  }, []);

  // ── Load students when class changes ────────────────────────────────────
  useEffect(() => {
    if (!selectedClass) {
      setStudents([]);
      setSelectedStudent('');
      return;
    }
    (async () => {
      try {
        const rows = (await window.campusAPI?.db?.all(
          `SELECT id, last_name || ' ' || first_name AS label, matricule
           FROM students
           WHERE class_id = ? AND status = 'active'
           ORDER BY last_name, first_name`,
          [selectedClass]
        )) as StudentOption[] ?? [];
        setStudents(rows);
        setSelectedStudent('');
      } catch (err) {
        console.error('Failed to load students:', err);
      }
    })();
  }, [selectedClass]);

  // ── Generate bulletin ───────────────────────────────────────────────────
  const handleGenerate = async () => {
    if (!selectedClass || !selectedStudent || !selectedPeriod) {
      showToast('Veuillez remplir tous les filtres.', 'error');
      return;
    }

    setGenerating(true);
    try {
      // Get student info
      const student = (await window.campusAPI?.db?.get(
        `SELECT last_name || ' ' || first_name AS name, matricule
         FROM students WHERE id = ?`,
        [selectedStudent]
      )) as { name: string; matricule: string } | null;

      if (!student) {
        showToast('Élève introuvable.', 'error');
        setGenerating(false);
        return;
      }

      const classInfo = classes.find((c) => c.id === selectedClass);
      const periodInfo = periods.find((p) => p.id === selectedPeriod);

      // Get all grades for this student in the period
      const gradeRows = (await window.campusAPI?.db?.all(
        `SELECT g.value, g.coefficient, g.observation,
         s.name AS subject_name
         FROM grades g
         JOIN subjects s ON s.id = g.subject_id
         WHERE g.student_id = ? AND g.period_id = ?
         ORDER BY s.name`,
        [selectedStudent, selectedPeriod]
      )) as Array<{ value: number; coefficient: number; observation: string | null; subject_name: string }> ?? [];

      // Calculate class average and rank per subject
      const gradesWithStats: BulletinGrade[] = [];
      let totalWeightedSum = 0;
      let totalCoeff = 0;

      for (const row of gradeRows) {
        // Class average for this subject/period
        const classAvgRow = (await window.campusAPI?.db?.get(
          `SELECT AVG(g.value) AS avg FROM grades g
           WHERE g.subject_id = (SELECT id FROM subjects WHERE name = ? AND class_id = ?)
           AND g.period_id = ?`,
          [row.subject_name, selectedClass, selectedPeriod]
        )) as { avg: number } | null;

        const classAvg = classAvgRow?.avg ?? 0;
        gradesWithStats.push({
          subject_name: row.subject_name,
          coefficient: row.coefficient,
          value: row.value,
          appreciation: row.observation,
          class_avg: Math.round(classAvg * 100) / 100,
          rank: 0, // will be calculated below
        });

        totalWeightedSum += row.value * row.coefficient;
        totalCoeff += row.coefficient;
      }

      // General average
      const generalAvg = totalCoeff > 0 ? Math.round((totalWeightedSum / totalCoeff) * 100) / 100 : 0;

      // Class general average
      const allStudentAvgs = (await window.campusAPI?.db?.all(
        `SELECT g.student_id,
         ROUND(SUM(g.value * g.coefficient) / SUM(g.coefficient), 2) AS avg
         FROM grades g
         JOIN students s ON s.id = g.student_id
         WHERE g.period_id = ? AND s.class_id = ? AND s.status = 'active'
         GROUP BY g.student_id
         ORDER BY avg DESC`,
        [selectedPeriod, selectedClass]
      )) as Array<{ student_id: string; avg: number }> ?? [];

      const classGeneralAvg = allStudentAvgs.length > 0
        ? Math.round((allStudentAvgs.reduce((s, a) => s + a.avg, 0) / allStudentAvgs.length) * 100) / 100
        : 0;

      // Rank
      const rank = allStudentAvgs.findIndex((a) => a.student_id === selectedStudent) + 1;

      // Per-subject rank
      for (const g of gradesWithStats) {
        const subjectRanks = (await window.campusAPI?.db?.all(
          `SELECT g.student_id, g.value
           FROM grades g
           JOIN subjects s ON s.id = g.subject_id
           JOIN students st ON st.id = g.student_id
           WHERE s.name = ? AND s.class_id = ? AND g.period_id = ? AND st.status = 'active'
           ORDER BY g.value DESC`,
          [g.subject_name, selectedClass, selectedPeriod]
        )) as Array<{ student_id: string }> ?? [];
        g.rank = subjectRanks.findIndex((r) => r.student_id === selectedStudent) + 1;
      }

      const bulletinData: GeneratedBulletin = {
        student: { name: student.name, matricule: student.matricule },
        class_name: classInfo?.name ?? '',
        period_name: periodInfo?.name ?? '',
        grades: gradesWithStats,
        general_avg: generalAvg,
        class_avg: classGeneralAvg,
        rank,
        total_students: allStudentAvgs.length,
        academic_year: academicYear,
      };

      setBulletin(bulletinData);
      setShowPreview(true);
    } catch (err) {
      console.error('Failed to generate bulletin:', err);
      showToast('Erreur lors de la génération du bulletin.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  // ── Print ───────────────────────────────────────────────────────────────
  const handlePrint = () => {
    window.print();
  };

  // ── Export PDF (simplified — delegates to IPC) ──────────────────────────
  const handleExportPdf = async () => {
    if (!bulletin || !school) return;
    try {
      await window.campusAPI?.document?.generateBulletinPdf({
        school,
        bulletin,
        academic_year: academicYear,
      });
      showToast('PDF généré avec succès.', 'success');
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      showToast('Erreur lors de l\'export PDF.', 'error');
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Bulletins</h1>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-4 p-5 bg-white rounded-xl border border-gray-200">
        <div className="flex-1 min-w-[180px]">
          <Select
            label="Classe"
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            options={[
              { value: '', label: 'Sélectionner une classe' },
              ...classes.map((c) => ({ value: c.id, label: c.name })),
            ]}
            required
          />
        </div>
        <div className="flex-1 min-w-[180px]">
          <Select
            label="Élève"
            value={selectedStudent}
            onChange={(e) => setSelectedStudent(e.target.value)}
            options={[
              { value: '', label: 'Sélectionner un élève' },
              ...students.map((s) => ({ value: s.id, label: `${s.label} (${s.matricule})` })),
            ]}
            required
            disabled={!selectedClass}
          />
        </div>
        <div className="flex-1 min-w-[180px]">
          <Select
            label="Période"
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            options={[
              { value: '', label: 'Sélectionner une période' },
              ...periods.map((p) => ({ value: p.id, label: p.name })),
            ]}
            required
          />
        </div>
        <Button onClick={handleGenerate} disabled={generating || !selectedClass || !selectedStudent || !selectedPeriod}>
          {generating ? 'Génération...' : 'Générer le bulletin'}
        </Button>
      </div>

      {/* Preview hint */}
      {!showPreview && (
        <div className="text-center py-16 text-gray-400">
          <svg className="mx-auto mb-3 text-gray-300" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="14,2 14,8 20,8" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <p className="text-sm">Sélectionnez une classe, un élève et une période, puis cliquez sur « Générer le bulletin ».</p>
        </div>
      )}

      {/* Preview Modal */}
      <Modal
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        title="Aperçu du bulletin"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={handlePrint}>
              <span className="flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6,9 6,2 18,2 18,9" />
                  <path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" />
                  <rect x="6" y="14" width="12" height="8" />
                </svg>
                Imprimer
              </span>
            </Button>
            <Button onClick={handleExportPdf}>
              <span className="flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                  <polyline points="7,10 12,15 17,10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Exporter PDF
              </span>
            </Button>
          </>
        }
      >
        {bulletin && school ? (
          <BulletinPreviewContent
            school={school}
            bulletin={bulletin}
            logoUrl={logoUrl.current}
            stampUrl={stampUrl.current}
          />
        ) : (
          <div className="text-center py-8 text-gray-400">Aucune donnée.</div>
        )}
      </Modal>
    </div>
  );
};

// ── Internal: Rich bulletin preview with real data ─────────────────────────

interface BulletinPreviewContentProps {
  school: SchoolInfo;
  bulletin: GeneratedBulletin;
  logoUrl: string | null;
  stampUrl: string | null;
}

const BulletinPreviewContent: React.FC<BulletinPreviewContentProps> = ({
  school,
  bulletin,
  logoUrl,
  stampUrl,
}) => (
  <div className="bg-gray-100 p-4 flex justify-center -mx-6 -mb-4 mt-2">
    <div className="bg-white border border-gray-200 shadow-card w-full max-w-[210mm]">
      <div className="p-8 h-full flex flex-col">
        {/* Header */}
        <div className="flex items-start gap-4 pb-4 border-b border-gray-300">
          <div className="w-16 h-16 bg-gray-100 border border-gray-200 rounded flex items-center justify-center shrink-0">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="w-14 h-14 object-contain" />
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="18" height="18" rx="2" stroke="#9CA3AF" strokeWidth="1.5" />
                <circle cx="12" cy="10" r="3" stroke="#9CA3AF" strokeWidth="1.5" />
              </svg>
            )}
          </div>
          <div className="flex-1 text-center">
            <p className="text-[10px] text-gray-500 uppercase tracking-wider">République du Cameroun</p>
            <h2 className="text-sm font-bold text-gray-900 mt-0.5">{school.name}</h2>
            <p className="text-[10px] text-gray-500 mt-0.5">{school.address ?? ''}</p>
            <p className="text-[10px] text-gray-500">
              {school.phone ?? ''}{school.email ? ` / ${school.email}` : ''}
            </p>
          </div>
          <div className="w-16 shrink-0" />
        </div>

        {/* Title */}
        <div className="text-center mt-6 mb-4">
          <h3 className="text-base font-bold text-campus-blue uppercase">Bulletin de notes</h3>
          <p className="text-[10px] text-gray-500 mt-1">Année scolaire : {bulletin.academic_year}</p>
        </div>

        {/* Student info */}
        <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-[11px] mb-4 px-2">
          <div className="flex gap-1">
            <span className="font-medium text-gray-700">Élève :</span>
            <span className="text-gray-900">{bulletin.student.name}</span>
          </div>
          <div className="flex gap-1">
            <span className="font-medium text-gray-700">Classe :</span>
            <span className="text-gray-900">{bulletin.class_name}</span>
          </div>
          <div className="flex gap-1">
            <span className="font-medium text-gray-700">Matricule :</span>
            <span className="text-gray-500">{bulletin.student.matricule}</span>
          </div>
          <div className="flex gap-1">
            <span className="font-medium text-gray-700">Effectif :</span>
            <span className="text-gray-500">{bulletin.total_students} élèves</span>
          </div>
          <div className="flex gap-1">
            <span className="font-medium text-gray-700">Séquence :</span>
            <span className="text-gray-500">{bulletin.period_name}</span>
          </div>
        </div>

        {/* Grades table */}
        <table className="w-full text-[10px] border border-gray-300 mb-auto">
          <thead>
            <tr className="bg-gray-50">
              <th className="border border-gray-300 px-2 py-1.5 text-left font-medium text-gray-700">N°</th>
              <th className="border border-gray-300 px-2 py-1.5 text-left font-medium text-gray-700">Matière</th>
              <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Note /20</th>
              <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Coeff.</th>
              <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Moy. classe</th>
              <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Rang</th>
              <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Appr.</th>
            </tr>
          </thead>
          <tbody>
            {bulletin.grades.length === 0 ? (
              <tr>
                <td colSpan={7} className="border border-gray-300 px-2 py-4 text-center text-gray-400">
                  Aucune note disponible
                </td>
              </tr>
            ) : (
              bulletin.grades.map((g, i) => (
                <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                  <td className="border border-gray-300 px-2 py-1.5 text-gray-600">{i + 1}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-gray-800 font-medium">{g.subject_name}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-900 font-medium">{g.value}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">{g.coefficient}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">{g.class_avg}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">{g.rank}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">{g.appreciation ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-gray-50 font-medium">
              <td colSpan={2} className="border border-gray-300 px-2 py-1.5 text-gray-700">Moyenne générale</td>
              <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-900">{bulletin.general_avg} /20</td>
              <td colSpan={2} className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">
                Moy. classe : {bulletin.class_avg}
              </td>
              <td colSpan={2} className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">
                Rang : {bulletin.rank} / {bulletin.total_students}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Footer with signatures */}
        <div className="flex justify-between items-end mt-6 pt-4 border-t border-gray-300">
          <div className="text-center">
            <p className="text-[10px] text-gray-400 mb-8">Le ___/___/______</p>
            <p className="text-[10px] font-medium text-gray-700 border-t border-gray-300 pt-1 px-6">
              Le Chef d'établissement
            </p>
          </div>
          {stampUrl && (
            <div className="w-20 h-20 opacity-60">
              <img src={stampUrl} alt="Cachet" className="w-full h-full object-contain" />
            </div>
          )}
          <div className="text-center">
            <p className="text-[10px] text-gray-400 mb-8">Le ___/___/______</p>
            <p className="text-[10px] font-medium text-gray-700 border-t border-gray-300 pt-1 px-6">
              Le Professeur principal
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
);
