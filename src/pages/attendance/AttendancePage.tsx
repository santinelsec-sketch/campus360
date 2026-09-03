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
  status: 'present' | 'absent' | 'late' | 'excused';
  time_slot?: string;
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
  status: 'present' | 'absent' | 'late' | 'excused';
  time_slot: string;
}

const STATUS_OPTIONS = [
  { value: '', label: 'Tous les statuts' },
  { value: 'present', label: '☑ Présent' },
  { value: 'absent', label: '☐ Absent' },
  { value: 'late', label: '⏱ Retard' },
  { value: 'excused', label: '📝 Justifié' },
];

const TIME_SLOT_OPTIONS = [
  { value: 'Matin (07h-12h)', label: 'Matin (07h-12h)' },
  { value: 'Après-midi (14h-18h)', label: 'Après-midi (14h-18h)' },
  { value: 'Journée entière', label: 'Journée entière' },
];

const EMPTY_FORM = {
  student_id: '',
  date: new Date().toISOString().split('T')[0],
  status: 'absent' as const,
  time_slot: 'Matin (07h-12h)',
  motif: '',
  duration: '',
  justification: '',
};

function statusBadge(status: string) {
  switch (status) {
    case 'present':
      return <Badge variant="success">☑ Présent</Badge>;
    case 'absent':
      return <Badge variant="error">☐ Absent</Badge>;
    case 'late':
      return <Badge variant="warning">⏱ Retard</Badge>;
    case 'excused':
      return <Badge variant="info">📝 Justifié</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

export const AttendancePage: React.FC<AttendancePageProps> = () => {
  const { showToast } = useToast();

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);

  const [filterDate, setFilterDate] = useState(new Date().toISOString().split('T')[0]);
  const [filterClass, setFilterClass] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [showQuickView, setShowQuickView] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [studentSearch, setStudentSearch] = useState('');

  const [quickClass, setQuickClass] = useState('');
  const [quickDate, setQuickDate] = useState(new Date().toISOString().split('T')[0]);
  const [quickTimeSlot, setQuickTimeSlot] = useState('Matin (07h-12h)');
  const [quickStudents, setQuickStudents] = useState<QuickStudent[]>([]);

  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const api = window.campusAPI;
      const classResult = (await api?.class?.getAll()) as any;
      if (classResult?.data) {
        setClasses(classResult.data.map((c: any) => ({
          id: String(c.id),
          name: String(c.name ?? ''),
        })));
      }

      const allStudents = (await api?.student?.getAll()) as any;
      if (allStudents?.data) {
        setStudents(
          allStudents.data.map((s: any) => ({
            id: String(s.id),
            name: `${s.last_name ?? ''} ${s.first_name ?? ''}`.trim(),
            class_name: String(s.class_name ?? ''),
          }))
        );
      }

      const attendanceData = (await api?.attendance?.getByDate(filterDate)) as any;
      if (attendanceData?.data && Array.isArray(attendanceData.data)) {
        setRecords(attendanceData.data);
      } else if (Array.isArray(attendanceData)) {
        setRecords(attendanceData);
      } else {
        setRecords([]);
      }
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [filterDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterClass && r.class_name !== filterClass) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      return true;
    });
  }, [records, filterClass, filterStatus]);

  const filteredStudents = useMemo(() => {
    if (!studentSearch) return students;
    const q = studentSearch.toLowerCase();
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.class_name.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  const updateForm = useCallback(
    (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value })),
    []
  );

  const resetForm = useCallback(() => {
    setForm(EMPTY_FORM);
    setStudentSearch('');
  }, []);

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
        time_slot: form.time_slot,
        motif: form.motif || null,
        duration: form.duration || null,
        justification: form.justification || null,
      });
      showToast('Absence/présence enregistrée avec succès', 'success');
      setShowAddModal(false);
      resetForm();
      fetchData();
    } catch {
      showToast('Erreur lors de l\'enregistrement', 'error');
    }
  }, [form, showToast, resetForm, fetchData]);

  const handleDelete = useCallback(
    async (record: AttendanceRecord) => {
      try {
        await window.campusAPI?.db?.run(
          'DELETE FROM attendance WHERE id = ?',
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

  const loadQuickStudents = useCallback(async (clsId?: string) => {
    const targetClass = clsId || quickClass;
    if (!targetClass || !quickDate) return;
    try {
      const api = window.campusAPI;
      const result = (await api?.db?.all(
        `SELECT s.id, s.last_name || ' ' || s.first_name as name,
         COALESCE(a.status, 'present') as status,
         COALESCE(a.time_slot, 'Matin (07h-12h)') as time_slot
         FROM students s
         LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
         WHERE s.class_id = ? AND s.status = 'active'
         ORDER BY s.last_name, s.first_name`,
        quickDate,
        targetClass
      )) as QuickStudent[] ?? [];
      setQuickStudents(result);
      setShowQuickView(true);
    } catch {
      showToast('Erreur lors du chargement des élèves', 'error');
    }
  }, [quickClass, quickDate, showToast]);

  const setStudentStatus = (studentId: string, newStatus: 'present' | 'absent' | 'late' | 'excused') => {
    setQuickStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, status: newStatus } : s))
    );
  };

  const markAllStatus = (newStatus: 'present' | 'absent' | 'late' | 'excused') => {
    setQuickStudents((prev) =>
      prev.map((s) => ({ ...s, status: newStatus }))
    );
  };

  const saveQuickAttendance = useCallback(async () => {
    try {
      const api = window.campusAPI;
      for (const s of quickStudents) {
        await api?.attendance?.create({
          student_id: s.id,
          date: quickDate,
          status: s.status,
          time_slot: quickTimeSlot,
          motif: null,
          duration: null,
          justification: null,
        });
      }
      showToast('Feuille d\'appel enregistrée avec succès', 'success');
      setShowQuickView(false);
      fetchData();
    } catch {
      showToast('Erreur lors de l\'enregistrement de l\'appel', 'error');
    }
  }, [quickStudents, quickDate, quickTimeSlot, showToast, fetchData]);

  const columns = useMemo(
    () => [
      { key: 'student_name', header: 'Élève' },
      { key: 'class_name', header: 'Classe' },
      { key: 'date', header: 'Date' },
      {
        key: 'time_slot',
        header: 'Créneau',
        render: (r: AttendanceRecord) => r.time_slot || 'Matin (07h-12h)',
      },
      {
        key: 'status',
        header: 'Statut',
        render: (r: AttendanceRecord) => statusBadge(r.status),
      },
      {
        key: 'motif',
        header: 'Motif / Justification',
        render: (r: AttendanceRecord) => r.motif || r.justification || '—',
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
            className="text-red-500 hover:text-red-700 text-xs font-semibold cursor-pointer"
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
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Assiduité & Absences</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Appel en classe, gestion stricte des statuts (Présent, Absent, Retard, Justifié)
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => {
              if (classes.length > 0 && !quickClass) {
                setQuickClass(classes[0].id);
                loadQuickStudents(classes[0].id);
              } else {
                setShowQuickView(true);
              }
            }}
          >
            📋 Faire l'appel rapide
          </Button>
          <Button onClick={() => setShowAddModal(true)}>+ Enregistrer une absence</Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Date de la session"
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          />
          <Select
            label="Filtrer par classe"
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            options={[
              { value: '', label: 'Toutes les classes' },
              ...classes.map((c) => ({ value: c.name, label: c.name })),
            ]}
          />
          <Select
            label="Filtrer par statut"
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
          <Table columns={columns} data={filteredRecords} emptyMessage="Aucun incident d'assiduité enregistré pour cette date." />
        )}
      </Card>

      {/* Add Absence Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => { setShowAddModal(false); resetForm(); }}
        title="Enregistrer un incident de présence"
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
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Élève <span className="text-red-500">*</span>
            </label>
            <SearchInput
              value={studentSearch}
              onChange={setStudentSearch}
              placeholder="Rechercher un élève par nom..."
            />
            <select
              value={form.student_id}
              onChange={(e) => updateForm('student_id', e.target.value)}
              size={4}
              className="w-full border border-gray-300 rounded-lg mt-2 text-xs focus:outline-none focus:border-campus-blue p-2 bg-white"
            >
              <option value="" disabled>
                {filteredStudents.length === 0 ? 'Aucun élève trouvé' : 'Sélectionner un élève'}
              </option>
              {filteredStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.class_name || 'Sans classe'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Date"
              type="date"
              value={form.date}
              onChange={(e) => updateForm('date', e.target.value)}
            />
            <Select
              label="Créneau horaire"
              value={form.time_slot}
              onChange={(e) => updateForm('time_slot', e.target.value)}
              options={TIME_SLOT_OPTIONS}
            />
            <Select
              label="Statut"
              value={form.status}
              onChange={(e) => updateForm('status', e.target.value)}
              options={[
                { value: 'present', label: '☑ Présent' },
                { value: 'absent', label: '☐ Absent' },
                { value: 'late', label: '⏱ Retard' },
                { value: 'excused', label: '📝 Justifié' },
              ]}
              required
            />
          </div>

          <Input
            label="Motif"
            value={form.motif}
            onChange={(e) => updateForm('motif', e.target.value)}
            placeholder="Ex: Maladie, problème de transport..."
          />

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Justification / Remarques
            </label>
            <textarea
              value={form.justification}
              onChange={(e) => updateForm('justification', e.target.value)}
              rows={2}
              placeholder="Certificat médical, mot des parents..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs text-gray-900 focus:outline-none focus:border-campus-blue"
            />
          </div>
        </div>
      </Modal>

      {/* Quick Attendance Modal */}
      <Modal
        isOpen={showQuickView}
        onClose={() => setShowQuickView(false)}
        title="Feuille d'Appel Rapide par Classe"
        size="lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => markAllStatus('present')}
                className="px-2.5 py-1 text-xs font-bold rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200 cursor-pointer"
              >
                Tous Présents
              </button>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setShowQuickView(false)}>
                Annuler
              </Button>
              <Button onClick={saveQuickAttendance}>Valider la feuille d'appel</Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Select
              label="Classe"
              value={quickClass}
              onChange={(e) => {
                setQuickClass(e.target.value);
                loadQuickStudents(e.target.value);
              }}
              options={[
                { value: '', label: 'Sélectionner une classe' },
                ...classes.map((c) => ({ value: c.id, label: c.name })),
              ]}
              required
            />
            <Input
              label="Date de l'appel"
              type="date"
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value)}
            />
            <Select
              label="Créneau"
              value={quickTimeSlot}
              onChange={(e) => setQuickTimeSlot(e.target.value)}
              options={TIME_SLOT_OPTIONS}
            />
          </div>

          {quickStudents.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-xs">
              Veuillez sélectionner une classe pour charger la liste des élèves.
            </div>
          ) : (
            <div className="max-h-[350px] overflow-y-auto space-y-1.5 border border-slate-200 rounded-lg p-2">
              {quickStudents.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors text-xs"
                >
                  <span className="font-bold text-slate-800">{s.name}</span>
                  <div className="flex gap-1.5">
                    {[
                      { id: 'present', label: 'Présent', color: 'bg-emerald-600 text-white' },
                      { id: 'absent', label: 'Absent', color: 'bg-red-600 text-white' },
                      { id: 'late', label: 'Retard', color: 'bg-amber-500 text-white' },
                      { id: 'excused', label: 'Justifié', color: 'bg-blue-600 text-white' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStudentStatus(s.id, st.id as any)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-all ${
                          s.status === st.id
                            ? `${st.color} border-transparent shadow-xs`
                            : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

