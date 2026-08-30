import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Button,
  Select,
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

export const GradesPage: React.FC<GradesPageProps> = () => {
  const { showToast } = useToast();

  // ── Reference data ──────────────────────────────────────────────────────
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [existingGrades, setExistingGrades] = useState<ExistingGrade[]>([]);
  const [loading, setLoading] = useState(false);

  // ── Filters ─────────────────────────────────────────────────────────────
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState('');

  // ── Grades form ─────────────────────────────────────────────────────────
  const [grades, setGrades] = useState<GradeEntry[]>([]);
  const [saving, setSaving] = useState(false);

  // ── Load classes and periods ────────────────────────────────────────────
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
        setPeriods(periodRows ?? []);
      } catch (err) {
        console.error('Failed to load reference data:', err);
      }
    })();
  }, []);

  // ── Load subjects when class changes ────────────────────────────────────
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
        setSelectedSubject('');
      } catch (err) {
        console.error('Failed to load subjects:', err);
      }
    })();
  }, [selectedClass]);

  // ── Load students + existing grades when all 3 filters are set ──────────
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

        // Build grade entries: pre-fill from existing data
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
  }, [allFiltersSet, selectedClass, selectedSubject, selectedPeriod, subjects]);

  // ── Update a grade entry ────────────────────────────────────────────────
  const updateGrade = (studentId: string, field: keyof GradeEntry, value: string) => {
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

  // ── Validate & Save ─────────────────────────────────────────────────────
  const handleSave = async () => {
    // Validate: all notes must be 0-20
    const errors: string[] = [];
    for (const g of grades) {
      if (g.value === '') continue; // empty = not graded yet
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
      showToast('Notes enregistrées avec succès.', 'success');
    } catch (err) {
      console.error('Failed to save grades:', err);
      showToast('Erreur lors de l\'enregistrement des notes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Default coefficient for new entries ─────────────────────────────────
  const defaultCoefficient = useMemo(
    () => subjects.find((s) => s.id === selectedSubject)?.coefficient ?? 1,
    [subjects, selectedSubject]
  );

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Notes</h1>
        {allFiltersSet && students.length > 0 && (
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Enregistrement...' : 'Enregistrer les notes'}
          </Button>
        )}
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
            label="Matière"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            options={[
              { value: '', label: 'Sélectionner une matière' },
              ...subjects.map((s) => ({ value: s.id, label: s.name })),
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
            disabled={!selectedClass}
          />
        </div>
      </div>

      {/* Hint when filters incomplete */}
      {!allFiltersSet && (
        <div className="text-center py-16 text-gray-400">
          <svg className="mx-auto mb-3 text-gray-300" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="9" y="3" width="6" height="4" rx="1" />
            <path d="M9 14l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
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
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="text-left px-4 py-3 font-medium text-gray-600 w-8">N°</th>
                      <th className="text-left px-4 py-3 font-medium text-gray-600">Élève (Nom Prénom)</th>
                      <th className="text-center px-4 py-3 font-medium text-gray-600 w-28">Note /20</th>
                      <th className="text-center px-4 py-3 font-medium text-gray-600 w-24">Coeff.</th>
                      <th className="text-left px-4 py-3 font-medium text-gray-600">Observation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {grades.map((g, i) => {
                      const student = students.find((s) => s.student_id === g.student_id);
                      const noteError = g.value !== '' && (Number(g.value) < 0 || Number(g.value) > 20);
                      return (
                        <tr key={g.student_id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                          <td className="px-4 py-2.5 text-gray-400 text-xs">{i + 1}</td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-gray-900">{student?.name ?? '—'}</div>
                            <div className="text-xs text-gray-400 font-mono">{student?.matricule ?? ''}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="0.25"
                              value={g.value}
                              onChange={(e) => updateGrade(g.student_id, 'value', e.target.value)}
                              placeholder="—"
                              className={[
                                'w-24 text-center border rounded-lg px-2 py-1.5 text-sm',
                                'focus:outline-none focus:ring-2 focus:ring-campus-blue/20 transition-colors',
                                noteError ? 'border-red-400 bg-red-50' : 'border-gray-300',
                              ].join(' ')}
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={g.coefficient}
                              onChange={(e) => updateGrade(g.student_id, 'coefficient', e.target.value)}
                              className="w-20 text-center border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-campus-blue/20 transition-colors"
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="text"
                              value={g.observation}
                              onChange={(e) => updateGrade(g.student_id, 'observation', e.target.value)}
                              placeholder="—"
                              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-campus-blue/20 transition-colors"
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
                <span className="text-sm text-gray-500">
                  {grades.filter((g) => g.value !== '').length} / {grades.length} notes saisies
                </span>
                <Button onClick={handleSave} disabled={saving}>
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
