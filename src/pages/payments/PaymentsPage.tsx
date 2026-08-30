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

interface PaymentsPageProps {
  onNavigate?: (page: string) => void;
}

interface PaymentRecord {
  id: string;
  student_id: string;
  student_name: string;
  amount: number;
  paid_amount: number;
  fee_type: string;
  reference: string;
  date: string;
  status: string;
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

const FEE_TYPE_OPTIONS = [
  { value: '', label: 'Tous les types' },
  { value: 'inscription', label: 'Inscription' },
  { value: 'scolarite', label: 'Scolarité' },
  { value: 'transport', label: 'Transport' },
  { value: 'cantine', label: 'Cantine' },
  { value: 'autre', label: 'Autre' },
];

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Tous les statuts' },
  { value: 'paye', label: 'Payé' },
  { value: 'partiel', label: 'Partiellement payé' },
  { value: 'impaye', label: 'Impayé' },
];

const FEE_TYPE_SELECT = [
  { value: 'inscription', label: 'Inscription' },
  { value: 'scolarite', label: 'Scolarité' },
  { value: 'transport', label: 'Transport' },
  { value: 'cantine', label: 'Cantine' },
  { value: 'autre', label: 'Autre' },
];

const EMPTY_FORM = {
  student_id: '',
  amount: '',
  paid_amount: '',
  fee_type: 'scolarite',
  reference: '',
  date: new Date().toISOString().split('T')[0],
};

function paymentStatusBadge(status: string) {
  switch (status) {
    case 'paye':
      return <Badge variant="success">Payé</Badge>;
    case 'partiel':
      return <Badge variant="warning">Partiel</Badge>;
    case 'impaye':
      return <Badge variant="error">Impayé</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

function computeStatus(paid: number, total: number): string {
  if (total <= 0) return 'impaye';
  if (paid >= total) return 'paye';
  if (paid > 0) return 'partiel';
  return 'impaye';
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', minimumFractionDigits: 0 }).format(amount);
}

export const PaymentsPage: React.FC<PaymentsPageProps> = () => {
  const { showToast } = useToast();

  // ── Data state ──────────────────────────────────────────────────────────
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);

  // ── Filter state ────────────────────────────────────────────────────────
  const [filterClass, setFilterClass] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterFeeType, setFilterFeeType] = useState('');

  // ── Modal state ─────────────────────────────────────────────────────────
  const [showAddModal, setShowAddModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [studentSearch, setStudentSearch] = useState('');
  const [historyStudent, setHistoryStudent] = useState<PaymentRecord[]>([]);
  const [historyStudentName, setHistoryStudentName] = useState('');

  // ── Loading ─────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);

  // ── Fetch data ──────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const api = window.campusAPI;

      const classResult = (await api?.class?.getAll()) as Array<{ id: string; name: string }> ?? [];
      setClasses(
        classResult.map((c) => ({
          id: String(c.id),
          name: String(c.name ?? ''),
        }))
      );

      const allStudents = (await api?.student?.getAll()) as Array<{ id: string; first_name?: string; last_name?: string; class_name?: string }> ?? [];
      setStudents(
        allStudents.map((s) => ({
          id: String(s.id),
          name: `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim(),
          class_name: String(s.class_name ?? ''),
        }))
      );

      const paymentData: PaymentRecord[] = (await api?.payment?.getAll()) as PaymentRecord[] ?? [];
      setPayments(paymentData as PaymentRecord[]);
    } catch {
      // Dev mode
      setPayments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ── Stats ───────────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const total = payments.reduce((s, p) => s + p.amount, 0);
    const paid = payments.reduce((s, p) => s + p.paid_amount, 0);
    const remaining = total - paid;
    const paidCount = payments.filter((p) => p.status === 'paye').length;
    const partialCount = payments.filter((p) => p.status === 'partiel').length;
    const unpaidCount = payments.filter((p) => p.status === 'impaye').length;
    return { total, paid, remaining, paidCount, partialCount, unpaidCount };
  }, [payments]);

  // ── Filtered payments ───────────────────────────────────────────────────
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (filterClass) {
        const student = students.find((s) => s.id === p.student_id);
        if (!student || student.class_name !== filterClass) return false;
      }
      if (filterStatus && p.status !== filterStatus) return false;
      if (filterFeeType && p.fee_type !== filterFeeType) return false;
      return true;
    });
  }, [payments, filterClass, filterStatus, filterFeeType, students]);

  // ── Searchable student options ──────────────────────────────────────────
  const filteredStudents = useMemo(() => {
    if (!studentSearch) return students;
    const q = studentSearch.toLowerCase();
    return students.filter(
      (s) => s.name.toLowerCase().includes(q) || s.class_name.toLowerCase().includes(q)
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

  // ── Auto-generate reference ─────────────────────────────────────────────
  const autoReference = useCallback(() => {
    const now = new Date();
    const prefix = 'PAY';
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `${prefix}-${datePart}-${rand}`;
  }, []);

  // ── Submit payment ──────────────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (!form.student_id) {
      showToast('Veuillez sélectionner un élève', 'error');
      return;
    }
    const amount = parseFloat(form.amount);
    if (isNaN(amount) || amount <= 0) {
      showToast('Veuillez entrer un montant valide', 'error');
      return;
    }
    const paidAmount = parseFloat(form.paid_amount) || 0;
    const status = computeStatus(paidAmount, amount);
    const reference = form.reference.trim() || autoReference();

    try {
      await window.campusAPI?.payment?.create({
        student_id: form.student_id,
        amount,
        paid_amount: paidAmount,
        fee_type: form.fee_type,
        reference,
        date: form.date,
        status,
      });
      showToast('Paiement enregistré avec succès', 'success');
      setShowAddModal(false);
      resetForm();
      fetchData();
    } catch {
      showToast("Erreur lors de l'enregistrement", 'error');
    }
  }, [form, showToast, resetForm, fetchData, autoReference]);

  // ── Delete payment ──────────────────────────────────────────────────────
  const handleDelete = useCallback(
    async (record: PaymentRecord) => {
      try {
        await window.campusAPI?.db?.run('DELETE FROM payments WHERE id = ?', record.id);
        showToast('Paiement supprimé', 'success');
        fetchData();
      } catch {
        showToast('Erreur lors de la suppression', 'error');
      }
    },
    [fetchData, showToast]
  );

  // ── View payment history ────────────────────────────────────────────────
  const viewHistory = useCallback(
    (record: PaymentRecord) => {
      const history = payments.filter((p) => p.student_id === record.student_id);
      setHistoryStudent(history);
      setHistoryStudentName(record.student_name);
      setShowHistoryModal(true);
    },
    [payments]
  );

  // ── Table columns ───────────────────────────────────────────────────────
  const columns = useMemo(
    () => [
      { key: 'student_name', header: 'Élève' },
      {
        key: 'amount',
        header: 'Montant',
        render: (r: PaymentRecord) => formatCurrency(r.amount),
      },
      {
        key: 'paid_amount',
        header: 'Payé',
        render: (r: PaymentRecord) => formatCurrency(r.paid_amount),
      },
      {
        key: 'remaining',
        header: 'Reste',
        render: (r: PaymentRecord) => formatCurrency(r.amount - r.paid_amount),
      },
      {
        key: 'fee_type',
        header: 'Type frais',
        render: (r: PaymentRecord) => {
          const map: Record<string, string> = {
            inscription: 'Inscription',
            scolarite: 'Scolarité',
            transport: 'Transport',
            cantine: 'Cantine',
            autre: 'Autre',
          };
          return map[r.fee_type] || r.fee_type;
        },
      },
      {
        key: 'reference',
        header: 'Référence',
        render: (r: PaymentRecord) => (
          <span className="font-mono text-xs">{r.reference}</span>
        ),
      },
      { key: 'date', header: 'Date' },
      {
        key: 'status',
        header: 'Statut',
        render: (r: PaymentRecord) => paymentStatusBadge(r.status),
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (r: PaymentRecord) => (
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                viewHistory(r);
              }}
              className="text-campus-blue hover:text-navy-800 text-xs font-medium transition-colors"
            >
              Historique
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(r);
              }}
              className="text-red-500 hover:text-red-700 text-xs font-medium transition-colors"
            >
              Supprimer
            </button>
          </div>
        ),
      },
    ],
    [handleDelete, viewHistory]
  );

  // ── History table columns ───────────────────────────────────────────────
  const historyColumns = useMemo(
    () => [
      { key: 'date', header: 'Date' },
      {
        key: 'fee_type',
        header: 'Type frais',
        render: (r: PaymentRecord) => {
          const map: Record<string, string> = {
            inscription: 'Inscription',
            scolarite: 'Scolarité',
            transport: 'Transport',
            cantine: 'Cantine',
            autre: 'Autre',
          };
          return map[r.fee_type] || r.fee_type;
        },
      },
      {
        key: 'amount',
        header: 'Montant',
        render: (r: PaymentRecord) => formatCurrency(r.amount),
      },
      {
        key: 'paid_amount',
        header: 'Payé',
        render: (r: PaymentRecord) => formatCurrency(r.paid_amount),
      },
      {
        key: 'status',
        header: 'Statut',
        render: (r: PaymentRecord) => paymentStatusBadge(r.status),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Paiements</h1>
        <Button onClick={() => setShowAddModal(true)}>Enregistrer un paiement</Button>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-l-4 border-l-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total payé</p>
              <p className="text-xl font-bold text-green-700">{formatCurrency(stats.paid)}</p>
              <p className="text-xs text-gray-400 mt-1">{stats.paidCount} paiement{stats.paidCount > 1 ? 's' : ''}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M10 2l2.5 5 5.5.8-4 3.9.9 5.3L10 14.5 5.1 17l.9-5.3-4-3.9L7.5 7 10 2z" fill="#22c55e" />
              </svg>
            </div>
          </div>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Partiellement payé</p>
              <p className="text-xl font-bold text-amber-700">{formatCurrency(stats.remaining)}</p>
              <p className="text-xs text-gray-400 mt-1">{stats.partialCount} paiement{stats.partialCount > 1 ? 's' : ''}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <circle cx="10" cy="10" r="7" stroke="#f59e0b" strokeWidth="2" />
                <path d="M10 6v4l3 2" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </Card>
        <Card className="border-l-4 border-l-red-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Impayé</p>
              <p className="text-xl font-bold text-red-700">{formatCurrency(stats.total - stats.paid)}</p>
              <p className="text-xs text-gray-400 mt-1">{stats.unpaidCount} paiement{stats.unpaidCount > 1 ? 's' : ''}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <circle cx="10" cy="10" r="7" stroke="#ef4444" strokeWidth="2" />
                <path d="M10 7v3M10 12.5v.5" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
            options={STATUS_FILTER_OPTIONS}
          />
          <Select
            label="Type de frais"
            value={filterFeeType}
            onChange={(e) => setFilterFeeType(e.target.value)}
            options={FEE_TYPE_OPTIONS}
          />
        </div>
      </Card>

      {/* Table */}
      <Card padding="none">
        {loading ? (
          <div className="py-12 text-center text-gray-400">Chargement...</div>
        ) : (
          <Table columns={columns} data={filteredPayments} emptyMessage="Aucun paiement enregistré" />
        )}
      </Card>

      {/* Add Payment Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => { setShowAddModal(false); resetForm(); }}
        title="Enregistrer un paiement"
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
              label="Montant total"
              type="number"
              value={form.amount}
              onChange={(e) => updateForm('amount', e.target.value)}
              placeholder="0"
              required
            />
            <Input
              label="Montant payé"
              type="number"
              value={form.paid_amount}
              onChange={(e) => updateForm('paid_amount', e.target.value)}
              placeholder="0"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Type de frais"
              value={form.fee_type}
              onChange={(e) => updateForm('fee_type', e.target.value)}
              options={FEE_TYPE_SELECT}
              required
            />
            <Input
              label="Date"
              type="date"
              value={form.date}
              onChange={(e) => updateForm('date', e.target.value)}
            />
          </div>

          <Input
            label="Référence"
            value={form.reference}
            onChange={(e) => updateForm('reference', e.target.value)}
            placeholder="Auto-généré si vide"
          />
        </div>
      </Modal>

      {/* Payment History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        title={`Historique des paiements — ${historyStudentName}`}
        size="lg"
      >
        <Table columns={historyColumns} data={historyStudent} emptyMessage="Aucun paiement trouvé" />
      </Modal>
    </div>
  );
};
