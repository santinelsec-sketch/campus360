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
import { generatePaymentReceiptPdf } from '../../services/pdf-generator';
import type { School } from '../../types';

interface PaymentsPageProps {
  onNavigate?: (page: string) => void;
}

interface PaymentRecord {
  id: string;
  student_id: string;
  student_name: string;
  class_name?: string;
  amount: number;
  paid_amount: number;
  fee_type: string;
  reference: string;
  date: string;
  status: string;
  payment_method?: string;
  created_at: string;
}

interface ClassOption {
  id: string;
  name: string;
}

interface StudentOption {
  id: string;
  name: string;
  matricule?: string;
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
  { value: 'paye', label: 'Soldé (Payé)' },
  { value: 'partiel', label: 'Partiellement payé' },
  { value: 'impaye', label: 'Impayé' },
];

const FEE_TYPE_SELECT = [
  { value: 'scolarite', label: 'Scolarité (Écolage)' },
  { value: 'inscription', label: 'Frais d\'inscription' },
  { value: 'transport', label: 'Transport scolaire' },
  { value: 'cantine', label: 'Restauration / Cantine' },
  { value: 'autre', label: 'Autre prestation' },
];

const PAYMENT_METHODS = [
  { value: 'especes', label: 'Espèces (Caisse)' },
  { value: 'orange_money', label: 'Orange Money' },
  { value: 'mtn_money', label: 'MTN Mobile Money' },
  { value: 'moov_money', label: 'Moov Money' },
  { value: 'wave', label: 'Wave' },
  { value: 'virement', label: 'Virement / Chèque bancaire' },
];

const EMPTY_FORM = {
  student_id: '',
  amount: '',
  paid_amount: '',
  fee_type: 'scolarite',
  payment_method: 'especes',
  reference: '',
  date: new Date().toISOString().split('T')[0],
};

function paymentStatusBadge(status: string) {
  switch (status) {
    case 'paye':
      return <Badge variant="success">Soldé</Badge>;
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
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

export const PaymentsPage: React.FC<PaymentsPageProps> = () => {
  const { showToast } = useToast();

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [school, setSchool] = useState<School | null>(null);

  const [filterClass, setFilterClass] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterFeeType, setFilterFeeType] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [studentSearch, setStudentSearch] = useState('');
  const [historyStudent, setHistoryStudent] = useState<PaymentRecord[]>([]);
  const [historyStudentName, setHistoryStudentName] = useState('');

  const [loading, setLoading] = useState(true);
  const [generatingReceiptId, setGeneratingReceiptId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const api = window.campusAPI;

      if (api?.school) {
        const resS = await api.school.get() as any;
        if (resS?.data) setSchool(resS.data);
      }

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
            matricule: s.matricule,
            class_name: String(s.class_name ?? ''),
          }))
        );
      }

      const paymentData = (await api?.payment?.getAll()) as any;
      if (paymentData?.data && Array.isArray(paymentData.data)) {
        setPayments(paymentData.data);
      } else if (Array.isArray(paymentData)) {
        setPayments(paymentData);
      } else {
        setPayments([]);
      }
    } catch {
      setPayments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const stats = useMemo(() => {
    const total = payments.reduce((s, p) => s + (p.amount || 0), 0);
    const paid = payments.reduce((s, p) => s + (p.paid_amount || 0), 0);
    const remaining = total - paid;
    const paidCount = payments.filter((p) => p.status === 'paye').length;
    const partialCount = payments.filter((p) => p.status === 'partiel').length;
    const unpaidCount = payments.filter((p) => p.status === 'impaye').length;
    return { total, paid, remaining, paidCount, partialCount, unpaidCount };
  }, [payments]);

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

  const filteredStudents = useMemo(() => {
    if (!studentSearch) return students;
    const q = studentSearch.toLowerCase();
    return students.filter(
      (s) => s.name.toLowerCase().includes(q) || s.class_name.toLowerCase().includes(q)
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

  const autoReference = useCallback(() => {
    const now = new Date();
    const prefix = 'REC';
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `${prefix}-${datePart}-${rand}`;
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!form.student_id) {
      showToast('Veuillez sélectionner un élève', 'error');
      return;
    }
    const amount = parseFloat(form.amount);
    if (isNaN(amount) || amount <= 0) {
      showToast('Veuillez entrer un montant total valide', 'error');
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
      showToast('Paiement et reçu enregistrés avec succès', 'success');
      setShowAddModal(false);
      resetForm();
      fetchData();
    } catch {
      showToast("Erreur lors de l'enregistrement", 'error');
    }
  }, [form, showToast, resetForm, fetchData, autoReference]);

  const handleDelete = useCallback(
    async (record: PaymentRecord) => {
      if (!window.confirm('Supprimer cet enregistrement de paiement ?')) return;
      try {
        await window.campusAPI?.payment?.delete(record.id);
        showToast('Paiement supprimé', 'success');
        fetchData();
      } catch {
        showToast('Erreur lors de la suppression', 'error');
      }
    },
    [fetchData, showToast]
  );

  const handlePrintReceipt = async (record: PaymentRecord) => {
    setGeneratingReceiptId(record.id);
    try {
      const student = students.find(s => s.id === record.student_id);
      const buffer = await generatePaymentReceiptPdf(
        {
          name: school?.name || 'Établissement Campus360',
          address: school?.address || 'N\'Djamena, Tchad',
          phone: school?.phone || '+235 66 00 00 00',
          academicYear: school?.academic_year || '2024-2025',
          logo: school?.logo_path || undefined,
          stamp: school?.stamp_path || undefined,
        },
        {
          reference: record.reference || `REC-${record.id.slice(0, 8)}`,
          studentName: record.student_name || student?.name || 'Élève',
          matricule: student?.matricule || 'MAT-0000',
          className: record.class_name || student?.class_name || 'Classe A',
          feeType: record.fee_type,
          amountTotal: record.amount,
          amountPaid: record.paid_amount,
          remainingAmount: Math.max(0, record.amount - record.paid_amount),
          date: record.date,
          cashierName: localStorage.getItem('admin_name') || 'Le Comptable',
        }
      );

      if (buffer) {
        const blob = new Blob([buffer as any], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `recu-${record.reference || record.id}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Reçu PDF officiel généré avec succès.', 'success');
      }
    } catch (err) {
      console.error('Error printing receipt PDF:', err);
      showToast('Erreur lors de la génération du reçu PDF.', 'error');
    } finally {
      setGeneratingReceiptId(null);
    }
  };

  const viewHistory = useCallback(
    (record: PaymentRecord) => {
      const history = payments.filter((p) => p.student_id === record.student_id);
      setHistoryStudent(history);
      setHistoryStudentName(record.student_name);
      setShowHistoryModal(true);
    },
    [payments]
  );

  const columns = useMemo(
    () => [
      { key: 'student_name', header: 'Élève' },
      {
        key: 'amount',
        header: 'Total Attendu',
        render: (r: PaymentRecord) => formatCurrency(r.amount),
      },
      {
        key: 'paid_amount',
        header: 'Montant Versé',
        render: (r: PaymentRecord) => (
          <span className="font-bold text-emerald-600">{formatCurrency(r.paid_amount)}</span>
        ),
      },
      {
        key: 'remaining',
        header: 'Reste',
        render: (r: PaymentRecord) => {
          const rem = Math.max(0, r.amount - r.paid_amount);
          return (
            <span className={rem > 0 ? 'text-red-600 font-bold' : 'text-slate-400'}>
              {formatCurrency(rem)}
            </span>
          );
        },
      },
      {
        key: 'fee_type',
        header: 'Type Frais',
        render: (r: PaymentRecord) => (
          <span className="capitalize font-semibold text-slate-700">{r.fee_type}</span>
        ),
      },
      {
        key: 'reference',
        header: 'N° Reçu',
        render: (r: PaymentRecord) => (
          <span className="font-mono text-xs text-slate-600">{r.reference}</span>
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
                handlePrintReceipt(r);
              }}
              disabled={generatingReceiptId === r.id}
              className="text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded text-xs font-bold transition-colors cursor-pointer"
              title="Télécharger le reçu officiel avec QR Code"
            >
              {generatingReceiptId === r.id ? '...' : 'Reçu PDF'}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                viewHistory(r);
              }}
              className="text-blue-600 hover:text-blue-800 text-xs font-semibold cursor-pointer"
            >
              Historique
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(r);
              }}
              className="text-red-500 hover:text-red-700 text-xs font-semibold cursor-pointer"
            >
              Suppr
            </button>
          </div>
        ),
      },
    ],
    [handleDelete, viewHistory, generatingReceiptId]
  );

  const historyColumns = useMemo(
    () => [
      { key: 'date', header: 'Date' },
      {
        key: 'fee_type',
        header: 'Type frais',
        render: (r: PaymentRecord) => <span className="capitalize">{r.fee_type}</span>,
      },
      {
        key: 'amount',
        header: 'Montant Total',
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
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Paiements & Caisse</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Recouvrement, facturation, acomptes et génération de reçus officiels avec cachet
          </p>
        </div>
        <Button onClick={() => setShowAddModal(true)}>+ Encaisser un paiement</Button>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-l-4 border-l-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase">Total Encaissé</p>
              <p className="text-2xl font-extrabold text-green-700 mt-1">{formatCurrency(stats.paid)}</p>
              <p className="text-xs text-gray-400 mt-1">{stats.paidCount} versements soldés</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-green-100 text-green-700 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
            </div>
          </div>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase">Reste sur Acomptes</p>
              <p className="text-2xl font-extrabold text-amber-700 mt-1">{formatCurrency(stats.remaining)}</p>
              <p className="text-xs text-gray-400 mt-1">{stats.partialCount} paiements partiels</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
          </div>
        </Card>

        <Card className="border-l-4 border-l-red-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase">Créances Impayées</p>
              <p className="text-2xl font-extrabold text-red-700 mt-1">{formatCurrency(Math.max(0, stats.total - stats.paid))}</p>
              <p className="text-xs text-gray-400 mt-1">{stats.unpaidCount} factures en attente</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-red-100 text-red-700 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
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
          <Table columns={columns} data={filteredPayments} emptyMessage="Aucun paiement enregistré." />
        )}
      </Card>

      {/* Add Payment Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => { setShowAddModal(false); resetForm(); }}
        title="Encaisser un paiement / Émettre un reçu"
        footer={
          <>
            <Button variant="outline" onClick={() => { setShowAddModal(false); resetForm(); }}>
              Annuler
            </Button>
            <Button onClick={handleSubmit}>Valider et Générer le reçu</Button>
          </>
        }
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Élève concerné <span className="text-red-500">*</span>
            </label>
            <SearchInput
              value={studentSearch}
              onChange={setStudentSearch}
              placeholder="Rechercher par nom ou classe..."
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

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Montant Total de la prestation (FCFA)"
              type="number"
              value={form.amount}
              onChange={(e) => {
                updateForm('amount', e.target.value);
                if (!form.paid_amount) updateForm('paid_amount', e.target.value);
              }}
              placeholder="Ex: 50000"
              required
            />
            <Input
              label="Montant Versé / Encaissé (FCFA)"
              type="number"
              value={form.paid_amount}
              onChange={(e) => updateForm('paid_amount', e.target.value)}
              placeholder="Ex: 25000"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Type de frais"
              value={form.fee_type}
              onChange={(e) => updateForm('fee_type', e.target.value)}
              options={FEE_TYPE_SELECT}
              required
            />
            <Select
              label="Mode de règlement"
              value={form.payment_method}
              onChange={(e) => updateForm('payment_method', e.target.value)}
              options={PAYMENT_METHODS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Date du paiement"
              type="date"
              value={form.date}
              onChange={(e) => updateForm('date', e.target.value)}
            />
            <Input
              label="N° Référence / Quittance"
              value={form.reference}
              onChange={(e) => updateForm('reference', e.target.value)}
              placeholder="Laisser vide pour auto-génération"
            />
          </div>
        </div>
      </Modal>

      {/* Payment History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        title={`Historique des versements — ${historyStudentName}`}
        size="lg"
      >
        <Table columns={historyColumns} data={historyStudent} emptyMessage="Aucun paiement trouvé." />
      </Modal>
    </div>
  );
};

