import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Button,
  Select,
  Modal,
  useToast,
} from '../../components/ui';
import { generateBulletinPdf, generateBatchBulletinsPdf, type BulletinModel, type BulletinData } from '../../services/pdf-generator';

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

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [school, setSchool] = useState<SchoolInfo | null>(null);
  const [academicYear, setAcademicYear] = useState('2024-2025');

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [selectedModel, setSelectedModel] = useState<BulletinModel>('officiel');

  const [showPreview, setShowPreview] = useState(false);
  const [bulletin, setBulletin] = useState<GeneratedBulletin | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generatingBatch, setGeneratingBatch] = useState(false);

  const logoUrl = useRef<string | null>(null);
  const stampUrl = useRef<string | null>(null);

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
        const pList = periodRows && periodRows.length > 0 ? periodRows : [
          { id: 'trimestre_1', name: '1er Trimestre' },
          { id: 'trimestre_2', name: '2ème Trimestre' },
          { id: 'trimestre_3', name: '3ème Trimestre' },
        ];
        setPeriods(pList);
        if (pList.length > 0) setSelectedPeriod(pList[0].id);

        if (schoolRow) setSchool(schoolRow);
        if (yearRow?.year) setAcademicYear(yearRow.year);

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
        if (rows.length > 0) setSelectedStudent(rows[0].id);
      } catch (err) {
        console.error('Failed to load students:', err);
      }
    })();
  }, [selectedClass]);

  const computeStudentBulletin = async (studentId: string, classId: string, periodId: string): Promise<GeneratedBulletin | null> => {
    const student = (await window.campusAPI?.db?.get(
      `SELECT last_name || ' ' || first_name AS name, matricule
       FROM students WHERE id = ?`,
      studentId
    )) as { name: string; matricule: string } | null;

    if (!student) return null;

    const classInfo = classes.find((c) => c.id === classId);
    const periodInfo = periods.find((p) => p.id === periodId);

    const gradeRows = (await window.campusAPI?.db?.all(
      `SELECT g.value, g.coefficient, g.observation,
       s.name AS subject_name
       FROM grades g
       JOIN subjects s ON s.id = g.subject_id
       WHERE g.student_id = ?
       ORDER BY s.name`,
      studentId
    )) as Array<{ value: number; coefficient: number; observation: string | null; subject_name: string }> ?? [];

    const gradesWithStats: BulletinGrade[] = [];
    let totalWeightedSum = 0;
    let totalCoeff = 0;

    for (const row of gradeRows) {
      const classAvgRow = (await window.campusAPI?.db?.get(
        `SELECT AVG(g.value) AS avg FROM grades g
         JOIN subjects s ON s.id = g.subject_id
         WHERE s.name = ? AND s.class_id = ?`,
        row.subject_name,
        classId
      )) as { avg: number } | null;

      const classAvg = classAvgRow?.avg ?? row.value;
      gradesWithStats.push({
        subject_name: row.subject_name,
        coefficient: row.coefficient || 1,
        value: row.value,
        appreciation: row.observation || (row.value >= 14 ? 'Très Bien' : row.value >= 10 ? 'Satisfaisant' : 'Insuffisant'),
        class_avg: Math.round(classAvg * 100) / 100,
        rank: 1,
      });

      totalWeightedSum += row.value * (row.coefficient || 1);
      totalCoeff += (row.coefficient || 1);
    }

    const generalAvg = totalCoeff > 0 ? Math.round((totalWeightedSum / totalCoeff) * 100) / 100 : 0;

    const allStudentAvgs = (await window.campusAPI?.db?.all(
      `SELECT g.student_id,
       ROUND(SUM(g.value * COALESCE(g.coefficient, 1)) / SUM(COALESCE(g.coefficient, 1)), 2) AS avg
       FROM grades g
       JOIN students s ON s.id = g.student_id
       WHERE s.class_id = ? AND s.status = 'active'
       GROUP BY g.student_id
       ORDER BY avg DESC`,
      classId
    )) as Array<{ student_id: string; avg: number }> ?? [];

    const classGeneralAvg = allStudentAvgs.length > 0
      ? Math.round((allStudentAvgs.reduce((s, a) => s + (a.avg || 0), 0) / allStudentAvgs.length) * 100) / 100
      : generalAvg;

    const rank = Math.max(1, allStudentAvgs.findIndex((a) => a.student_id === studentId) + 1);

    return {
      student: { name: student.name, matricule: student.matricule },
      class_name: classInfo?.name ?? '',
      period_name: periodInfo?.name ?? '1er Trimestre',
      grades: gradesWithStats,
      general_avg: generalAvg,
      class_avg: classGeneralAvg,
      rank,
      total_students: Math.max(1, allStudentAvgs.length),
      academic_year: academicYear,
    };
  };

  const handleGenerate = async () => {
    if (!selectedClass || !selectedStudent || !selectedPeriod) {
      showToast('Veuillez remplir tous les filtres.', 'error');
      return;
    }

    setGenerating(true);
    try {
      const bulletinData = await computeStudentBulletin(selectedStudent, selectedClass, selectedPeriod);
      if (bulletinData) {
        setBulletin(bulletinData);
        setShowPreview(true);
      } else {
        showToast('Élève introuvable.', 'error');
      }
    } catch (err) {
      console.error('Failed to generate bulletin:', err);
      showToast('Erreur lors de la génération du bulletin.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const toBulletinPdfData = (b: GeneratedBulletin): BulletinData => {
    return {
      school: {
        name: school?.name || 'Établissement Campus360',
        address: school?.address || 'N\'Djamena, Tchad',
        phone: school?.phone || '+235 66 00 00 00',
        email: school?.email || '',
        logo: school?.logo_path || undefined,
        stamp: school?.stamp_path || undefined,
      },
      student: {
        lastName: b.student.name,
        firstName: '',
        class: b.class_name,
        matricule: b.student.matricule,
        photo: undefined,
      },
      period: b.period_name,
      academicYear: b.academic_year,
      grades: b.grades.map(g => ({
        subject: g.subject_name,
        value: g.value,
        coefficient: g.coefficient,
        classAvg: g.class_avg,
        observation: g.appreciation || '',
        teacherName: '',
      })),
      classAverage: b.class_avg,
      rank: b.rank,
      totalStudents: b.total_students,
      model: selectedModel,
    };
  };

  const handleExportPdf = async () => {
    if (!bulletin) return;
    try {
      const pdfData = toBulletinPdfData(bulletin);
      const buffer = await generateBulletinPdf(pdfData, selectedModel);
      if (buffer) {
        const blob = new Blob([buffer as any], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bulletin-${bulletin.student.matricule}-${selectedModel}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('PDF généré avec succès.', 'success');
      }
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      showToast('Erreur lors de l\'export PDF.', 'error');
    }
  };

  const handleBatchExportClass = async () => {
    if (!selectedClass || students.length === 0) {
      showToast('Veuillez sélectionner une classe avec des élèves.', 'error');
      return;
    }
    setGeneratingBatch(true);
    try {
      const batchList: BulletinData[] = [];
      for (const st of students) {
        const b = await computeStudentBulletin(st.id, selectedClass, selectedPeriod || 'trimestre_1');
        if (b) {
          batchList.push(toBulletinPdfData(b));
        }
      }

      const buffer = await generateBatchBulletinsPdf(batchList, selectedModel);
      if (buffer) {
        const clsName = classes.find(c => c.id === selectedClass)?.name || 'classe';
        const blob = new Blob([buffer as any], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bulletins-${clsName.replace(/\s+/g, '_')}-${selectedModel}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Tous les bulletins de la classe (${batchList.length}) ont été générés en 1 PDF.`, 'success');
      }
    } catch (err) {
      console.error('Failed to batch generate bulletins:', err);
      showToast('Erreur lors du tirage groupé de bulletins.', 'error');
    } finally {
      setGeneratingBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bulletins Scolaires</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Calcul automatique des rangs, moyennes pondérées, modèles personnalisés et tirage groupé
          </p>
        </div>

        <Button
          onClick={handleBatchExportClass}
          disabled={generatingBatch || !selectedClass || students.length === 0}
          className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
        >
          {generatingBatch ? 'Génération du lot...' : `📦 Tirage groupé classe (${students.length} élèves)`}
        </Button>
      </div>

      {/* Model Selector Cards */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
          Modèle de mise en page :
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              id: 'officiel' as BulletinModel,
              title: 'Modèle Officiel (Classique)',
              desc: 'En-tête national, sceau de la république, grille académique stricte et double signature.',
            },
            {
              id: 'moderne' as BulletinModel,
              title: 'Modèle Moderne',
              desc: 'Bandeau bleu marine épuré, typographie contemporaine et mise en valeur des coefficients.',
            },
            {
              id: 'detaille' as BulletinModel,
              title: 'Modèle Détaillé',
              desc: 'Colonnes enrichies avec moyennes de classe, rang par matière et cadre d\'assiduité complet.',
            },
          ].map(m => (
            <div
              key={m.id}
              onClick={() => setSelectedModel(m.id)}
              className={`p-3.5 rounded-lg border-2 cursor-pointer transition-all ${
                selectedModel === m.id
                  ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-800">{m.title}</span>
                {selectedModel === m.id && <span className="text-blue-600 font-bold text-xs">✓ Sélectionné</span>}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{m.desc}</p>
            </div>
          ))}
        </div>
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
          {generating ? 'Génération...' : 'Aperçu du bulletin'}
        </Button>
      </div>

      {/* Preview hint */}
      {!showPreview && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-sm">Sélectionnez une classe, un élève et une période, puis cliquez sur « Aperçu du bulletin ».</p>
        </div>
      )}

      {/* Preview Modal */}
      <Modal
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        title={`Aperçu du bulletin (${selectedModel.toUpperCase()})`}
        size="lg"
        footer={
          <div className="flex justify-between items-center w-full">
            <Button variant="outline" onClick={() => window.print()}>
              Imprimer directement
            </Button>
            <Button onClick={handleExportPdf}>
              📄 Télécharger le PDF ({selectedModel})
            </Button>
          </div>
        }
      >
        {bulletin && school ? (
          <div className="p-4 bg-slate-50 border rounded-lg space-y-4 text-xs">
            <div className="text-center border-b pb-3">
              <h2 className="text-base font-bold text-slate-800">{school.name}</h2>
              <p className="text-slate-500 font-bold uppercase mt-1">BULLETIN TRIMESTRIEL — {bulletin.period_name}</p>
              <p className="text-slate-400 font-mono text-[11px]">Année Scolaire : {bulletin.academic_year}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-white p-3 rounded border">
              <div>
                <p className="text-slate-400 font-semibold">Élève :</p>
                <p className="font-bold text-slate-800 text-sm">{bulletin.student.name}</p>
                <p className="text-slate-500 font-mono">Matricule : {bulletin.student.matricule}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-400 font-semibold">Classe :</p>
                <p className="font-bold text-slate-800 text-sm">{bulletin.class_name}</p>
                <p className="text-slate-500">Effectif : {bulletin.total_students} élèves</p>
              </div>
            </div>

            <table className="w-full text-left bg-white border border-slate-200 rounded">
              <thead className="bg-slate-100 font-bold text-slate-600 border-b">
                <tr>
                  <th className="p-2">Matière</th>
                  <th className="p-2 text-center">Coeff</th>
                  <th className="p-2 text-center">Note /20</th>
                  <th className="p-2 text-center">Moy. Classe</th>
                  <th className="p-2 text-right">Appréciation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bulletin.grades.map((g, i) => (
                  <tr key={i}>
                    <td className="p-2 font-semibold text-slate-800">{g.subject_name}</td>
                    <td className="p-2 text-center font-mono">{g.coefficient}</td>
                    <td className={`p-2 text-center font-bold ${g.value >= 10 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {g.value.toFixed(2)}
                    </td>
                    <td className="p-2 text-center text-slate-500 font-mono">{g.class_avg.toFixed(2)}</td>
                    <td className="p-2 text-right text-slate-600 italic">{g.appreciation}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between bg-blue-50 p-3 rounded-lg border border-blue-200 text-xs font-bold">
              <div>
                <span>Moyenne Générale : </span>
                <span className="text-blue-700 text-sm ml-1">{bulletin.general_avg.toFixed(2)} / 20</span>
              </div>
              <div>
                <span>Rang : </span>
                <span className="text-blue-700 text-sm ml-1">{bulletin.rank} / {bulletin.total_students}</span>
              </div>
              <div>
                <span>Moyenne de Classe : </span>
                <span className="text-slate-600 ml-1">{bulletin.class_avg.toFixed(2)} / 20</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-8 text-gray-400">Aucune donnée.</div>
        )}
      </Modal>
    </div>
  );
};

