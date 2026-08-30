import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Button,
  Input,
  Select,
  Card,
  Modal,
  Table,
  Badge,
  SearchInput,
  useToast,
} from '../../components/ui';

interface AttendancePageProps {
  onNavigate?: (page: string) => void;
}

interface AttendanceRecord {
  id: string;
  student_id: string;
  student_name: string;
  class_name: string;
  date: string;
  status: string;
  motif: string | null;
  duration: string | null;
  justification: string | null;
  created_at: string;
}

interface ClassOption {
  id: string;
  name: string;
}

interface StudentOption {
  id: string;
  name: string;
  class_name: string;
}

interface QuickStudent {
  id: string;
  name: string;
  status: string;
}

const STATUS_OPTIONS = [
  { value: '', label: 'Tous les statuts' },
  { value: 'present', label: 'Présent' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Retard' },
  { value: 'excused', label: 'Excusé' },
];

const EMPTY_FORM = {
  student_id: '',
  date: new Date().toISOString().split('T')[0],
  status: 'absent',
  motif: '',
  duration: '',
  justification: '',
};

function statusBadge(status: string) {
  switch (status) {
    case 'present':
      return <Badge variant="success">Présent</Badge>;
    case 'absent':
      return <Badge variant="error">Absent</Badge>;
    case 'late':
      return <Badge variant="warning">Retard</Badge>;
    case 'excused':
      return <Badge variant="info">Excusé</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

export const AttendancePage: React.FC<AttendancePageProps> = () => {
  const { showToast } = useToast();

  // ── Data state ──────────────────────────────────────────────────────────
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);

  // ── Filter state ────────────────────────────────────────────────────────
  const [filterDate, setFilterDate] = useState(new Date().toISOString().split('T')[0]);
  const [filterClass, setFilterClass] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // ── Modal state ─────────────────────────────────────────────────────────
  const [showAddModal, setShowAddModal] = useState(false);
  const [showQuickView, setShowQuickView] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [studentSearch, setStudentSearch] = useState('');

  // ── Quick attendance state ──────────────────────────────────────────────
  const [quickClass, setQuickClass] = useState('');
  const [quickDate, setQuickDate] = useState(new Date().toISOString().split('T')[0]);
  const [quickStudents, setQuickStudents] = useState<QuickStudent[]>([]);

  // ── Loading ─────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);

  // ── Fetch data ──────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const api = window.campusAPI;
      const classResult = (await api?.class?.getAll()) as Array<{ id: string; name: string }> ?? [];
      setClasses(classResult.map((c) => ({
        id: String(c.id),
        name: String(c.name ?? ''),
      })));

      const allStudents = (await api?.student?.getAll()) as Array<{ id: string; first_name?: string; last_name?: string; class_name?: string }> ?? [];
      setStudents(
        allStudents.map((s) => ({
          id: String(s.id),
          name: `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim(),
          class_name: String(s.class_name ?? ''),
        }))
      );

      const attendanceData: AttendanceRecord[] = (await api?.attendance?.getByDate(filterDate)) as AttendanceRecord[] ?? [];
      setRecords(attendanceData as AttendanceRecord[]);
    } catch {
      // Dev mode - no API
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [filterDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ── Filtered records ────────────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterClass && r.class_name !== filterClass) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      return true;
    });
  }, [records, filterClass, filterStatus]);

  // ── Searchable student options for modal ────────────────────────────────
  const filteredStudents = useMemo(() => {
    if (!studentSearch) return students;
    const q = studentSearch.toLowerCase();
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.class_name.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  // ── Form helpers ────────────────────────────────────────────────────────
  const updateForm = useCallback(
    (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value })),
    []
  );

  const resetForm = useCallback(() => {
    setForm(EMPTY_FORM);
    setStudentSearch('');
  }, []);

  // ── Submit absence ──────────────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (!form.student_id) {
      showToast('Veuillez sélectionner un élève', 'error');
      return;
    }
    try {
      await window.campusAPI?.attendance?.create({
        student_id: form.student_id,
        date: form.date,
        status: form.status,
        motif: form.motif || null,
        duration: form.duration || null,
        justification: form.justification || null,
      });
      showToast('Absence enregistrée avec succès', 'success');
      setShowAddModal(false);
      resetForm();
      fetchData();
    } catch {
      showToast('Erreur lors de l\'enregistrement', 'error');
    }
  }, [form, showToast, resetForm, fetchData]);

  // ── Delete record ───────────────────────────────────────────────────────
  const handleDelete = useCallback(
    async (record: AttendanceRecord) => {
      try {
        await window.campusAPI?.db?.run(
          'DELETE FROM attendances WHERE id = ?',
          record.id
        );
        showToast('Enregistrement supprimé', 'success');
        fetchData();
      } catch {
        showToast('Erreur lors de la suppression', 'error');
      }
    },
    [fetchData, showToast]
  );

  // ── Quick attendance: load students for a class ─────────────────────────
  const loadQuickStudents = useCallback(async () => {
    if (!quickClass || !quickDate) return;
    try {
      const api = window.campusAPI;
      const result = (await api?.db?.all(
        `SELECT s.id, s.first_name || ' ' || s.last_name as name,
         COALESCE(a.status, 'present') as status
         FROM students s
         JOIN enrollments e ON e.student_id = s.id AND e.class_id = ? AND e.status = 'active'
         LEFT JOIN attendances a ON a.student_id = s.id AND a.date = ?
         WHERE s.status = 'active'
         ORDER BY s.last_name, s.first_name`,
        quickClass,
        quickDate
      )) as QuickStudent[] ?? [];
      setQuickStudents(result);
      setShowQuickView(true);
    } catch {
      showToast('Erreur lors du chargement des élèves', 'error');
    }
  }, [quickClass, quickDate, showToast]);

  // ── Quick attendance: toggle student status ─────────────────────────────
  const toggleQuickStatus = useCallback((studentId: string) => {
    setQuickStudents((prev) =>
      prev.map((s) => {
        if (s.id !== studentId) return s;
        const next = s.status === 'present' ? 'absent' : s.status === 'absent' ? 'late' : 'present';
        return { ...s, status: next };
      })
    );
  }, []);

  // ── Quick attendance: save all ──────────────────────────────────────────
  const saveQuickAttendance = useCallback(async () => {
    try {
      const api = window.campusAPI;
      for (const s of quickStudents) {
        if (s.status === 'present') continue;
        await api?.attendance?.create({
          student_id: s.id,
          date: quickDate,
          status: s.status,
          motif: null,
          duration: null,
          justification: null,
        });
      }
      showToast('Appel enregistré avec succès', 'success');
      setShowQuickView(false);
      fetchData();
    } catch {
      showToast('Erreur lors de l\'enregistrement de l\'appel', 'error');
    }
  }, [quickStudents, quickDate, showToast, fetchData]);

  // ── Table columns ───────────────────────────────────────────────────────
  const columns = useMemo(
    () => [
      { key: 'student_name', header: 'Élève' },
      { key: 'class_name', header: 'Classe' },
      { key: 'date', header: 'Date' },
      {
        key: 'status',
        header: 'Statut',
        render: (r: AttendanceRecord) => statusBadge(r.status),
      },
      {
        key: 'motif',
        header: 'Motif',
        render: (r: AttendanceRecord) => r.motif || '—',
      },
      {
        key: 'duration',
        header: 'Durée',
        render: (r: AttendanceRecord) => r.duration || '—',
      },
      {
        key: 'justification',
        header: 'Justification',
        render: (r: AttendanceRecord) => (
          <span className="max-w-[200px] truncate block" title={r.justification || ''}>
            {r.justification || '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (r: AttendanceRecord) => (
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(r);
            }}
            className="text-red-500 hover:text-red-700 text-xs font-medium transition-colors"
          >
            Supprimer
          </button>
        ),
      },
    ],
    [handleDelete]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Absences</h1>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => { setShowQuickView(true); loadQuickStudents(); }}>
            Appel rapide
          </Button>
          <Button onClick={() => setShowAddModal(true)}>Enregistrer une absence</Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Date"
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          />
          <Select
            label="Classe"
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            options={[
              { value: '', label: 'Toutes les classes' },
              ...classes.map((c) => ({ value: c.name, label: c.name })),
            ]}
          />
          <Select
            label="Statut"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            options={STATUS_OPTIONS}
          />
        </div>
      </Card>

      {/* Table */}
      <Card padding="none">
        {loading ? (
          <div className="py-12 text-center text-gray-400">Chargement...</div>
        ) : (
          <Table columns={columns} data={filteredRecords} emptyMessage="Aucune absence enregistrée pour cette période" />
        )}
      </Card>

      {/* Add Absence Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => { setShowAddModal(false); resetForm(); }}
        title="Enregistrer une absence"
        footer={
          <>
            <Button variant="outline" onClick={() => { setShowAddModal(false); resetForm(); }}>
              Annuler
            </Button>
            <Button onClick={handleSubmit}>Enregistrer</Button>
          </>
        }
        size="lg"
      >
        <div className="space-y-4">
          {/* Searchable student select */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Élève <span className="text-red-500">*</span>
            </label>
            <SearchInput
              value={studentSearch}
              onChange={setStudentSearch}
              placeholder="Rechercher un élève..."
            />
            <select
              value={form.student_id}
              onChange={(e) => updateForm('student_id', e.target.value)}
              size={5}
              className="w-full border border-gray-300 rounded-lg mt-2 text-sm focus:outline-none focus:border-campus-blue"
            >
              <option value="" disabled>
                {filteredStudents.length === 0 ? 'Aucun élève trouvé' : 'Sélectionner un élève'}
              </option>
              {filteredStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.class_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Date"
              type="date"
              value={form.date}
              onChange={(e) => updateForm('date', e.target.value)}
            />
            <Select
              label="Statut"
              value={form.status}
              onChange={(e) => updateForm('status', e.target.value)}
              options={[
                { value: 'absent', label: 'Absent' },
                { value: 'late', label: 'Retard' },
                { value: 'excused', label: 'Excusé' },
              ]}
              required
            />
          </div>

          <Input
            label="Motif"
            value={form.motif}
            onChange={(e) => updateForm('motif', e.target.value)}
            placeholder="Ex: Maladie, rendez-vous médical..."
          />

          <Input
            label="Durée"
            value={form.duration}
            onChange={(e) => updateForm('duration', e.target.value)}
            placeholder="Ex: 2 heures, journée entière..."
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Justification
            </label>
            <textarea
              value={form.justification}
              onChange={(e) => updateForm('justification', e.target.value)}
              rows={3}
              placeholder="Détails de la justification..."
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-campus-blue focus:ring-2 focus:ring-campus-blue/20 transition-colors duration-150 resize-none"
            />
          </div>
        </div>
      </Modal>

      {/* Quick Attendance Modal */}
      <Modal
        isOpen={showQuickView}
        onClose={() => setShowQuickView(false)}
        title="Appel rapide"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setShowQuickView(false)}>
              Annuler
            </Button>
            <Button onClick={saveQuickAttendance}>Enregistrer l'appel</Button>
          </>
        }
      >
        <div className="space-y-4">
          {!quickStudents.length && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Classe"
                  value={quickClass}
                  onChange={(e) => setQuickClass(e.target.value)}
                  options={[
                    { value: '', label: 'Sélectionner une classe' },
                    ...classes.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  required
                />
                <Input
                  label="Date"
                  type="date"
                  value={quickDate}
                  onChange={(e) => setQuickDate(e.target.value)}
                />
              </div>
              <Button onClick={loadQuickStudents} disabled={!quickClass}>
                Charger les élèves
              </Button>
            </>
          )}

          {quickStudents.length > 0 && (
            <>
              <div className="flex items-center gap-2 text-xs text-gray-500 mb-2">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-green-100 border border-green-300" /> Présent
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-red-100 border border-red-300" /> Absent
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-amber-100 border border-amber-300" /> Retard
                </span>
              </div>
              <div className="max-h-[400px] overflow-y-auto space-y-1">
                {quickStudents.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-gray-50"
                  >
                    <span className="text-sm text-gray-800 font-medium">{s.name}</span>
                    <div className="flex gap-1">
                      {(['present', 'absent', 'late'] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => toggleQuickStatus(s.id)}
                          className={[
                            'px-3 py-1 text-xs font-medium rounded-md border transition-colors',
                            s.status === st
                              ? st === 'present'
                                ? 'bg-green-500 text-white border-green-500'
                                : st === 'absent'
                                ? 'bg-red-500 text-white border-red-500'
                                : 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white text-gray-500 border-gray-300 hover:border-gray-400',
                          ].join(' ')}
                        >
                          {st === 'present' ? 'Présent' : st === 'absent' ? 'Absent' : 'Retard'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};
