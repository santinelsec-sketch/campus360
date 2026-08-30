import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Button,
  Input,
  Select,
  Modal,
  Badge,
  Dialog,
  SearchInput,
  Table,
  useToast,
} from '../../components/ui';

interface EnrollmentsPageProps {
  onNavigate?: (page: string) => void;
}

interface EnrollmentRecord {
  id: string;
  student_id: string;
  class_id: string;
  academic_year_id: string;
  enrollment_date: string | null;
  type: string | null;
  status: string | null;
  created_at: string;
  student_name: string;
  class_name: string;
  academic_year: string;
}

interface ClassOption {
  id: string;
  name: string;
}

interface StudentOption {
  id: string;
  label: string;
}

interface AcademicYearOption {
  id: string;
  year: string;
}

interface EnrollmentHistory {
  id: string;
  enrollment_date: string | null;
  type: string | null;
  status: string | null;
  class_name: string;
  academic_year: string;
}

const EMPTY_FORM = {
  student_id: '',
  class_id: '',
  type: 'Nouvelle inscription',
  enrollment_date: new Date().toISOString().slice(0, 10),
};

export const EnrollmentsPage: React.FC<EnrollmentsPageProps> = () => {
  const { showToast } = useToast();

  // ── Data state ──────────────────────────────────────────────────────────
  const [enrollments, setEnrollments] = useState<EnrollmentRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([]);
  const [currentYearId, setCurrentYearId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // ── Filters ─────────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // ── Modals ──────────────────────────────────────────────────────────────
  const [showFormModal, setShowFormModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showWithdrawDialog, setShowWithdrawDialog] = useState(false);
  const [historyStudentName, setHistoryStudentName] = useState('');
  const [historyData, setHistoryData] = useState<EnrollmentHistory[]>([]);
  const [withdrawingEnrollment, setWithdrawingEnrollment] = useState<EnrollmentRecord | null>(null);

  // ── Form state ──────────────────────────────────────────────────────────
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // ── Load data ───────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [enrollRows, classRows, studentRows, yearRows] = await Promise.all([
        window.campusAPI?.db?.all(
          `SELECT e.*, s.last_name || ' ' || s.first_name AS student_name,
           c.name AS class_name, ay.year AS academic_year
           FROM enrollments e
           JOIN students s ON s.id = e.student_id
           JOIN classes c ON c.id = e.class_id
           JOIN academic_years ay ON ay.id = e.academic_year_id
           ORDER BY e.created_at DESC`
        ) as Promise<EnrollmentRecord[]> | undefined,
        window.campusAPI?.db?.all(
          `SELECT id, name FROM classes ORDER BY name`
        ) as Promise<ClassOption[]> | undefined,
        window.campusAPI?.db?.all(
          `SELECT id, last_name || ' ' || first_name AS label
           FROM students WHERE status = 'active'
           ORDER BY last_name, first_name`
        ) as Promise<StudentOption[]> | undefined,
        window.campusAPI?.db?.all(
          `SELECT id, year FROM academic_years ORDER BY year DESC`
        ) as Promise<AcademicYearOption[]> | undefined,
      ]);

      setEnrollments(enrollRows ?? []);
      setClasses(classRows ?? []);
      setStudents(studentRows ?? []);
      setAcademicYears(yearRows ?? []);

      // Find current academic year
      const current = (yearRows ?? []).find((y) => y.year === '2024-2025');
      if (current) {
        setCurrentYearId(current.id);
      }
    } catch (err) {
      console.error('Failed to load enrollments:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Filtered data ───────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let result = enrollments;
    if (filterYear) result = result.filter((e) => e.academic_year_id === filterYear);
    if (filterClass) result = result.filter((e) => e.class_id === filterClass);
    if (filterStatus) result = result.filter((e) => e.status === filterStatus);
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (e) =>
          e.student_name.toLowerCase().includes(q) ||
          e.class_name.toLowerCase().includes(q)
      );
    }
    return result;
  }, [enrollments, filterYear, filterClass, filterStatus, search]);

  // ── Form helpers ────────────────────────────────────────────────────────
  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const openAddModal = () => {
    setForm({
      ...EMPTY_FORM,
      enrollment_date: new Date().toISOString().slice(0, 10),
    });
    setShowFormModal(true);
  };

  // ── Save enrollment ─────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!form.student_id || !form.class_id || !currentYearId) {
      showToast('Veuillez remplir tous les champs requis.', 'error');
      return;
    }
    setSaving(true);
    try {
      await window.campusAPI?.enrollment?.create({
        student_id: form.student_id,
        class_id: form.class_id,
        academic_year_id: currentYearId,
        enrollment_date: form.enrollment_date,
        type: form.type,
        status: 'active',
      });

      // Also update student's class_id
      await window.campusAPI?.student?.update({
        id: form.student_id,
        class_id: form.class_id,
      });

      showToast('Inscription enregistrée avec succès.', 'success');
      setShowFormModal(false);
      loadData();
    } catch (err) {
      console.error('Failed to save enrollment:', err);
      showToast('Erreur lors de l\'enregistrement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── View enrollment history ─────────────────────────────────────────────
  const openHistory = async (enrollment: EnrollmentRecord) => {
    setHistoryStudentName(enrollment.student_name);
    try {
      const rows = (await window.campusAPI?.db?.all(
        `SELECT e.*, c.name AS class_name, ay.year AS academic_year
         FROM enrollments e
         JOIN classes c ON c.id = e.class_id
         JOIN academic_years ay ON ay.id = e.academic_year_id
         WHERE e.student_id = ?
         ORDER BY e.created_at DESC`,
        [enrollment.student_id]
      )) as EnrollmentHistory[] ?? [];
      setHistoryData(rows);
    } catch {
      setHistoryData([]);
    }
    setShowHistoryModal(true);
  };

  // ── Withdraw enrollment ─────────────────────────────────────────────────
  const openWithdrawDialog = (enrollment: EnrollmentRecord) => {
    setWithdrawingEnrollment(enrollment);
    setShowWithdrawDialog(true);
  };

  const handleWithdraw = async () => {
    if (!withdrawingEnrollment) return;
    try {
      await window.campusAPI?.db?.run(
        `UPDATE enrollments SET status = 'withdrawn' WHERE id = ?`,
        [withdrawingEnrollment.id]
      );
      showToast('Inscription retirée avec succès.', 'success');
      setShowWithdrawDialog(false);
      setWithdrawingEnrollment(null);
      loadData();
    } catch (err) {
      console.error('Failed to withdraw enrollment:', err);
      showToast('Erreur lors du retrait.', 'error');
    }
  };

  // ── Status badge helper ─────────────────────────────────────────────────
  const statusBadge = (status: string | null) => {
    switch (status) {
      case 'active':
        return <Badge variant="success">Actif</Badge>;
      case 'withdrawn':
        return <Badge variant="error">Retiré</Badge>;
      case 'transferred':
        return <Badge variant="warning">Transféré</Badge>;
      default:
        return <Badge variant="neutral">{status ?? '—'}</Badge>;
    }
  };

  // ── Table columns ───────────────────────────────────────────────────────
  const columns = [
    {
      key: 'student_name',
      header: 'Élève',
      render: (item: EnrollmentRecord) => (
        <span className="font-medium text-gray-900">{item.student_name}</span>
      ),
    },
    {
      key: 'class_name',
      header: 'Classe',
    },
    {
      key: 'type',
      header: 'Type',
      render: (item: EnrollmentRecord) => (
        <Badge variant={item.type === 'Nouvelle inscription' ? 'info' : 'neutral'}>
          {item.type ?? '—'}
        </Badge>
      ),
    },
    {
      key: 'enrollment_date',
      header: 'Date',
      render: (item: EnrollmentRecord) => {
        if (!item.enrollment_date) return '—';
        const d = new Date(item.enrollment_date);
        return d.toLocaleDateString('fr-FR');
      },
    },
    {
      key: 'status',
      header: 'Statut',
      render: (item: EnrollmentRecord) => statusBadge(item.status),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (item: EnrollmentRecord) => (
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              openHistory(item);
            }}
            className="text-gray-400 hover:text-campus-blue transition-colors"
            title="Historique"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12,6 12,12 16,14" />
            </svg>
          </button>
          {item.status === 'active' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                openWithdrawDialog(item);
              }}
              className="text-gray-400 hover:text-red-600 transition-colors"
              title="Retirer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
                <polyline points="16,17 21,12 16,7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          )}
        </div>
      ),
    },
  ];

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Inscriptions</h1>
        <Button onClick={openAddModal}>Nouvelle inscription</Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Rechercher un élève..."
          className="max-w-xs"
        />
        <Select
          value={filterYear}
          onChange={(e) => setFilterYear(e.target.value)}
          options={[
            { value: '', label: 'Toutes les années' },
            ...academicYears.map((y) => ({ value: y.id, label: y.year })),
          ]}
          className="w-44"
        />
        <Select
          value={filterClass}
          onChange={(e) => setFilterClass(e.target.value)}
          options={[
            { value: '', label: 'Toutes les classes' },
            ...classes.map((c) => ({ value: c.id, label: c.name })),
          ]}
          className="w-44"
        />
        <Select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          options={[
            { value: '', label: 'Tous les statuts' },
            { value: 'active', label: 'Actif' },
            { value: 'withdrawn', label: 'Retiré' },
            { value: 'transferred', label: 'Transféré' },
          ]}
          className="w-40"
        />
      </div>

      {/* Table */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">
          <p>Chargement...</p>
        </div>
      ) : (
        <Table
          columns={columns}
          data={filtered}
          emptyMessage="Aucune inscription trouvée."
        />
      )}

      {/* New Enrollment Modal */}
      <Modal
        isOpen={showFormModal}
        onClose={() => setShowFormModal(false)}
        title="Nouvelle inscription"
        footer={
          <>
            <Button variant="outline" onClick={() => setShowFormModal(false)}>
              Annuler
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Élève"
            value={form.student_id}
            onChange={(e) => updateField('student_id', e.target.value)}
            options={[
              { value: '', label: 'Sélectionner un élève' },
              ...students.map((s) => ({ value: s.id, label: s.label })),
            ]}
            required
          />
          <Select
            label="Classe"
            value={form.class_id}
            onChange={(e) => updateField('class_id', e.target.value)}
            options={[
              { value: '', label: 'Sélectionner une classe' },
              ...classes.map((c) => ({ value: c.id, label: c.name })),
            ]}
            required
          />
          <Select
            label="Type"
            value={form.type}
            onChange={(e) => updateField('type', e.target.value)}
            options={[
              { value: 'Nouvelle inscription', label: 'Nouvelle inscription' },
              { value: 'Réinscription', label: 'Réinscription' },
            ]}
            required
          />
          <Input
            label="Date"
            type="date"
            value={form.enrollment_date}
            onChange={(e) => updateField('enrollment_date', e.target.value)}
            required
          />
        </div>
      </Modal>

      {/* Enrollment History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        title={`Historique — ${historyStudentName}`}
        size="lg"
      >
        {historyData.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <p>Aucun historique disponible.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Année</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Classe</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Type</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Date</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historyData.map((h, i) => (
                  <tr key={h.id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                    <td className="px-4 py-2.5 text-gray-700">{h.academic_year}</td>
                    <td className="px-4 py-2.5 text-gray-900 font-medium">{h.class_name}</td>
                    <td className="px-4 py-2.5">{h.type ?? '—'}</td>
                    <td className="px-4 py-2.5 text-gray-500">
                      {h.enrollment_date
                        ? new Date(h.enrollment_date).toLocaleDateString('fr-FR')
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5">{statusBadge(h.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Withdraw Dialog */}
      <Dialog
        isOpen={showWithdrawDialog}
        title="Retirer l'inscription"
        message={
          withdrawingEnrollment
            ? `Êtes-vous sûr de vouloir retirer l'inscription de ${withdrawingEnrollment.student_name} en ${withdrawingEnrollment.class_name} ?`
            : ''
        }
        confirmLabel="Retirer"
        onConfirm={handleWithdraw}
        onCancel={() => {
          setShowWithdrawDialog(false);
          setWithdrawingEnrollment(null);
        }}
        variant="danger"
      />
    </div>
  );
};
