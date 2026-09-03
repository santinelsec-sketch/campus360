import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Button,
  Select,
  Card,
  Badge,
  useToast,
} from '../../components/ui';

interface GradesPageProps {
  onNavigate?: (page: string) => void;
}

interface ClassOption {
  id: string;
  name: string;
}

interface SubjectOption {
  id: string;
  name: string;
  coefficient: number;
}

interface PeriodOption {
  id: string;
  name: string;
}

interface StudentRow {
  student_id: string;
  name: string;
  matricule: string;
}

interface GradeEntry {
  student_id: string;
  value: string;
  coefficient: number;
  observation: string;
}

interface ExistingGrade {
  student_id: string;
  value: number;
  coefficient: number;
  observation: string | null;
}

const EVALUATION_TYPES = [
  { value: 'devoir_1', label: 'Devoir continu N°1' },
  { value: 'devoir_2', label: 'Devoir continu N°2' },
  { value: 'composition', label: 'Composition de synthèse' },
  { value: 'examen_blanc', label: 'Examen Blanc' },
  { value: 'examen_trimestriel', label: 'Examen Trimestriel' },
];

export const GradesPage: React.FC<GradesPageProps> = () => {
  const { showToast } = useToast();

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [existingGrades, setExistingGrades] = useState<ExistingGrade[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [selectedEvalType, setSelectedEvalType] = useState('composition');

  const [isLocked, setIsLocked] = useState(false);
  const [grades, setGrades] = useState<GradeEntry[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [classRows, periodRows] = await Promise.all([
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
        ]);
        setClasses(classRows ?? []);
        const pList = periodRows && periodRows.length > 0 ? periodRows : [
          { id: 'trimestre_1', name: '1er Trimestre' },
          { id: 'trimestre_2', name: '2ème Trimestre' },
          { id: 'trimestre_3', name: '3ème Trimestre' },
        ];
        setPeriods(pList);
        if (pList.length > 0) setSelectedPeriod(pList[0].id);
      } catch (err) {
        console.error('Failed to load reference data:', err);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedClass) {
      setSubjects([]);
      setSelectedSubject('');
      return;
    }
    (async () => {
      try {
        const rows = (await window.campusAPI?.db?.all(
          `SELECT id, name, coefficient FROM subjects WHERE class_id = ? ORDER BY name`,
          [selectedClass]
        )) as SubjectOption[] ?? [];
        setSubjects(rows);
        if (rows.length > 0) setSelectedSubject(rows[0].id);
      } catch (err) {
        console.error('Failed to load subjects:', err);
      }
    })();
  }, [selectedClass]);

  const allFiltersSet = selectedClass && selectedSubject && selectedPeriod;

  useEffect(() => {
    if (!allFiltersSet) {
      setStudents([]);
      setGrades([]);
      setExistingGrades([]);
      return;
    }
    (async () => {
      setLoading(true);
      try {
        const [studentRows, gradeRows] = await Promise.all([
          window.campusAPI?.db?.all(
            `SELECT id AS student_id, last_name || ' ' || first_name AS name, matricule
             FROM students
             WHERE class_id = ? AND status = 'active'
             ORDER BY last_name, first_name`,
            [selectedClass]
          ) as Promise<StudentRow[]> | undefined,
          window.campusAPI?.grade?.getByClassSubjectPeriod(
            selectedClass,
            selectedSubject,
            selectedPeriod
          ) as Promise<ExistingGrade[]> | undefined,
        ]);

        const stds = studentRows ?? [];
        const existing = gradeRows ?? [];
        setStudents(stds);
        setExistingGrades(existing);

        const subjectCoeff = subjects.find((s) => s.id === selectedSubject)?.coefficient ?? 1;
        setGrades(
          stds.map((s) => {
            const ex = existing.find((g) => g.student_id === s.student_id);
            return {
              student_id: s.student_id,
              value: ex ? String(ex.value) : '',
              coefficient: ex ? ex.coefficient : subjectCoeff,
              observation: ex?.observation ?? '',
            };
          })
        );
      } catch (err) {
        console.error('Failed to load grade data:', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [allFiltersSet, selectedClass, selectedSubject, selectedPeriod, subjects, selectedEvalType]);

  const updateGrade = (studentId: string, field: keyof GradeEntry, value: string) => {
    if (isLocked) {
      showToast('Cette session d\'évaluation est verrouillée.', 'warning');
      return;
    }
    setGrades((prev) =>
      prev.map((g) =>
        g.student_id === studentId
          ? {
              ...g,
              [field]: field === 'coefficient' ? Number(value) || 0 : value,
            }
          : g
      )
    );
  };

  const handleSave = async () => {
    if (isLocked) {
      showToast('Session verrouillée. Déverrouillez pour enregistrer les modifications.', 'error');
      return;
    }

    const errors: string[] = [];
    for (const g of grades) {
      if (g.value === '') continue;
      const v = Number(g.value);
      if (isNaN(v) || v < 0 || v > 20) {
        const student = students.find((s) => s.student_id === g.student_id);
        errors.push(`${student?.name ?? 'Élève'} : ${g.value} n'est pas une note valide (0-20).`);
      }
    }

    if (errors.length > 0) {
      errors.forEach((e) => showToast(e, 'error'));
      return;
    }

    const gradedEntries = grades.filter((g) => g.value !== '');
    if (gradedEntries.length === 0) {
      showToast('Veuillez saisir au moins une note.', 'warning');
      return;
    }

    setSaving(true);
    try {
      for (const g of gradedEntries) {
        const gradeData = {
          student_id: g.student_id,
          subject_id: selectedSubject,
          period_id: selectedPeriod,
          value: Number(g.value),
          coefficient: g.coefficient,
          observation: g.observation || null,
        };

        const existing = existingGrades.find((e) => e.student_id === g.student_id);
        if (existing) {
          await window.campusAPI?.grade?.update({
            ...gradeData,
            id: (existing as { id?: string }).id,
          });
        } else {
          await window.campusAPI?.grade?.create(gradeData);
        }
      }
      showToast('Notes enregistrées et rangs mis à jour avec succès.', 'success');
    } catch (err) {
      console.error('Failed to save grades:', err);
      showToast('Erreur lors de l\'enregistrement des notes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => {
    const valid = grades.filter(g => g.value !== '' && !isNaN(Number(g.value))).map(g => Number(g.value));
    if (valid.length === 0) return { avg: 0, min: 0, max: 0, passCount: 0, total: 0 };
    const sum = valid.reduce((a, b) => a + b, 0);
    const avg = Math.round((sum / valid.length) * 100) / 100;
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const passCount = valid.filter(v => v >= 10).length;
    return { avg, min, max, passCount, total: valid.length };
  }, [grades]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Notes & Évaluations</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Saisie des devoirs, compositions, calcul automatique des rangs et verrouillage académique
          </p>
        </div>
        <div className="flex items-center gap-3">
          {allFiltersSet && students.length > 0 && (
            <>
              <Button
                variant={isLocked ? 'danger' : 'outline'}
                onClick={() => {
                  setIsLocked(!isLocked);
                  showToast(isLocked ? 'Session déverrouillée' : 'Session verrouillée avec succès', 'info');
                }}
              >
                {isLocked ? '🔓 Déverrouiller' : '🔒 Verrouiller la session'}
              </Button>
              <Button onClick={handleSave} disabled={saving || isLocked}>
                {saving ? 'Enregistrement...' : 'Enregistrer les notes'}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
          <Select
            label="Matière"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            options={[
              { value: '', label: 'Sélectionner une matière' },
              ...subjects.map((s) => ({ value: s.id, label: `${s.name} (Coeff ${s.coefficient})` })),
            ]}
            required
            disabled={!selectedClass}
          />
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
          <Select
            label="Type d'évaluation"
            value={selectedEvalType}
            onChange={(e) => setSelectedEvalType(e.target.value)}
            options={EVALUATION_TYPES}
          />
        </div>
      </Card>

      {/* KPI Stats summary */}
      {allFiltersSet && stats.total > 0 && (
        <div className="grid grid-cols-4 gap-3">
          <div className="bg-white p-3 rounded-lg border border-slate-200 text-center">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Moyenne de Classe</p>
            <p className="text-xl font-extrabold text-blue-600 mt-0.5">{stats.avg} / 20</p>
          </div>
          <div className="bg-white p-3 rounded-lg border border-slate-200 text-center">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Taux de Réussite (≥ 10)</p>
            <p className="text-xl font-extrabold text-emerald-600 mt-0.5">
              {Math.round((stats.passCount / stats.total) * 100)}%
            </p>
          </div>
          <div className="bg-white p-3 rounded-lg border border-slate-200 text-center">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Note Maximale</p>
            <p className="text-xl font-extrabold text-slate-800 mt-0.5">{stats.max} / 20</p>
          </div>
          <div className="bg-white p-3 rounded-lg border border-slate-200 text-center">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Note Minimale</p>
            <p className="text-xl font-extrabold text-red-600 mt-0.5">{stats.min} / 20</p>
          </div>
        </div>
      )}

      {/* Hint when filters incomplete */}
      {!allFiltersSet && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-sm">Sélectionnez une classe, une matière et une période pour saisir les notes.</p>
        </div>
      )}

      {/* Grades table */}
      {allFiltersSet && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="text-center py-12 text-gray-400">
              <p>Chargement...</p>
            </div>
          ) : students.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <p>Aucun élève dans cette classe.</p>
            </div>
          ) : (
            <>
              {isLocked && (
                <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs font-bold text-amber-800 flex items-center justify-between">
                  <span>🔒 Session d'évaluation verrouillée — Lecture seule</span>
                  <Badge variant="warning">Verrouillé</Badge>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-xs">
                      <th className="text-left px-4 py-3 font-medium text-gray-600 w-8">N°</th>
                      <th className="text-left px-4 py-3 font-medium text-gray-600">Élève (Nom & Matricule)</th>
                      <th className="text-center px-4 py-3 font-medium text-gray-600 w-28">Note /20</th>
                      <th className="text-center px-4 py-3 font-medium text-gray-600 w-24">Coeff.</th>
                      <th className="text-left px-4 py-3 font-medium text-gray-600">Observation / Appréciation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {grades.map((g, i) => {
                      const student = students.find((s) => s.student_id === g.student_id);
                      const noteError = g.value !== '' && (Number(g.value) < 0 || Number(g.value) > 20);
                      const noteNum = Number(g.value);
                      return (
                        <tr key={g.student_id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                          <td className="px-4 py-2.5 text-gray-400 text-xs">{i + 1}</td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-gray-900 text-xs">{student?.name ?? '—'}</div>
                            <div className="text-[10px] text-gray-400 font-mono">{student?.matricule ?? ''}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="0.25"
                              disabled={isLocked}
                              value={g.value}
                              onChange={(e) => updateGrade(g.student_id, 'value', e.target.value)}
                              placeholder="—"
                              className={[
                                'w-24 text-center border rounded-lg px-2 py-1.5 text-xs font-bold',
                                'focus:outline-none focus:ring-2 focus:ring-campus-blue/20 transition-colors',
                                noteError ? 'border-red-400 bg-red-50 text-red-700' : 'border-gray-300',
                                !noteError && g.value !== '' && noteNum >= 10 ? 'text-emerald-700 font-extrabold' : '',
                                !noteError && g.value !== '' && noteNum < 10 ? 'text-red-600 font-bold' : '',
                                isLocked ? 'bg-gray-100 cursor-not-allowed' : '',
                              ].join(' ')}
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              disabled={isLocked}
                              value={g.coefficient}
                              onChange={(e) => updateGrade(g.student_id, 'coefficient', e.target.value)}
                              className={`w-20 text-center border border-gray-300 rounded-lg px-2 py-1.5 text-xs font-mono focus:outline-none ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={g.observation}
                              onChange={(e) => updateGrade(g.student_id, 'observation', e.target.value)}
                              placeholder="Ex: Bon travail, En progrès..."
                              className={`w-full border border-gray-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom save bar */}
              <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 bg-gray-50">
                <span className="text-xs text-gray-500 font-semibold">
                  {grades.filter((g) => g.value !== '').length} / {grades.length} notes saisies
                </span>
                <Button onClick={handleSave} disabled={saving || isLocked}>
                  {saving ? 'Enregistrement...' : 'Enregistrer les notes'}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

