import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Button,
  Input,
  Select,
  Card,
  Modal,
  Table,
  Badge,
  Dialog,
  SearchInput,
  useToast,
} from '../../components/ui';

interface StaffPageProps {
  onNavigate?: (page: string) => void;
}

interface StaffRecord {
  id: string;
  matricule: string;
  first_name: string;
  last_name: string;
  function: string | null;
  phone: string | null;
  email: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

const ITEMS_PER_PAGE = 20;

const STAFF_FUNCTIONS = [
  'Directeur',
  'Censeur',
  'Surveillant',
  'Enseignant',
  'Secrétaire',
  'Agent',
];

const EMPTY_FORM = {
  first_name: '',
  last_name: '',
  function: '',
  phone: '',
  email: '',
};

export const StaffPage: React.FC<StaffPageProps> = () => {
  const { showToast } = useToast();

  // ── Data state ──────────────────────────────────────────────────────────
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // ── Filters ─────────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [filterFunction, setFilterFunction] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'archived'>('active');
  const [page, setPage] = useState(1);

  // ── Modals ──────────────────────────────────────────────────────────────
  const [showFormModal, setShowFormModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showArchiveDialog, setShowArchiveDialog] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffRecord | null>(null);
  const [viewingStaff, setViewingStaff] = useState<StaffRecord | null>(null);
  const [archivingStaff, setArchivingStaff] = useState<StaffRecord | null>(null);

  // ── Form state ──────────────────────────────────────────────────────────
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // ── Load data ───────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const allRows = (await window.campusAPI?.db?.all(
        `SELECT * FROM staff ORDER BY last_name, first_name`
      )) as StaffRecord[] ?? [];

      setStaff(allRows);
    } catch (err) {
      console.error('Failed to load staff:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Filtered + paginated data ────────────────────────────────────────────
  const filtered = useMemo(() => {
    let result = staff;

    if (filterStatus !== 'all') {
      result = result.filter((s) => s.status === filterStatus);
    }
    if (filterFunction) {
      result = result.filter((s) => s.function === filterFunction);
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (s) =>
          s.matricule.toLowerCase().includes(q) ||
          s.first_name.toLowerCase().includes(q) ||
          s.last_name.toLowerCase().includes(q) ||
          (s.function ?? '').toLowerCase().includes(q) ||
          (s.email ?? '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [staff, filterStatus, filterFunction, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE),
    [filtered, page]
  );

  // Reset page on filter change
  useEffect(() => { setPage(1); }, [search, filterFunction, filterStatus]);

  // ── Form helpers ────────────────────────────────────────────────────────
  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const openAddModal = () => {
    setEditingStaff(null);
    setForm(EMPTY_FORM);
    setShowFormModal(true);
  };

  const openEditModal = (member: StaffRecord) => {
    setEditingStaff(member);
    setForm({
      first_name: member.first_name,
      last_name: member.last_name,
      function: member.function ?? '',
      phone: member.phone ?? '',
      email: member.email ?? '',
    });
    setShowFormModal(true);
  };

  const openViewModal = (member: StaffRecord) => {
    setViewingStaff(member);
    setShowViewModal(true);
  };

  const confirmArchive = (member: StaffRecord) => {
    setArchivingStaff(member);
    setShowArchiveDialog(true);
  };

  // ── Save staff member ────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!form.first_name.trim() || !form.last_name.trim()) {
      showToast('Le nom et le prénom sont obligatoires.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingStaff) {
        await window.campusAPI?.staff?.update({
          id: editingStaff.id,
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          function: form.function || null,
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
        });
        showToast('Membre du personnel modifié avec succès.', 'success');
      } else {
        await window.campusAPI?.staff?.create({
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          function: form.function || null,
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
        });
        showToast('Membre du personnel ajouté avec succès.', 'success');
      }

      setShowFormModal(false);
      loadData();
    } catch (err) {
      console.error('Failed to save staff:', err);
      showToast("Une erreur est survenue lors de l'enregistrement.", 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Archive staff member ────────────────────────────────────────────────
  const handleArchive = async () => {
    if (!archivingStaff) return;
    try {
      await window.campusAPI?.staff?.archive(archivingStaff.id);
      showToast('Membre du personnel archivé avec succès.', 'success');
      setShowArchiveDialog(false);
      setArchivingStaff(null);
      loadData();
    } catch (err) {
      console.error('Failed to archive staff:', err);
      showToast("Une erreur est survenue lors de l'archivage.", 'error');
    }
  };

  // ── Table columns ───────────────────────────────────────────────────────
  const columns = [
    {
      key: 'matricule',
      header: 'Matricule',
      render: (s: StaffRecord) => (
        <span className="font-mono text-xs text-gray-500">{s.matricule}</span>
      ),
    },
    { key: 'last_name', header: 'Nom' },
    { key: 'first_name', header: 'Prénom' },
    {
      key: 'function',
      header: 'Fonction',
      render: (s: StaffRecord) => s.function ?? '—',
    },
    {
      key: 'phone',
      header: 'Téléphone',
      render: (s: StaffRecord) => s.phone ?? '—',
    },
    {
      key: 'email',
      header: 'Email',
      render: (s: StaffRecord) => (
        <span className="text-xs">{s.email ?? '—'}</span>
      ),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (s: StaffRecord) => (
        <Badge variant={s.status === 'active' ? 'success' : 'neutral'}>
          {s.status === 'active' ? 'Actif' : 'Archivé'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (s: StaffRecord) => (
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); openViewModal(s); }}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-campus-blue transition-colors"
            title="Voir"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); openEditModal(s); }}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-campus-blue transition-colors"
            title="Modifier"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
            </svg>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); confirmArchive(s); }}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-amber-600 transition-colors"
            title="Archiver"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
              <line x1="10" y1="12" x2="14" y2="12" />
            </svg>
          </button>
        </div>
      ),
    },
  ];

  // ── Select options ──────────────────────────────────────────────────────
  const functionOptions = [
    { value: '', label: 'Toutes les fonctions' },
    ...STAFF_FUNCTIONS.map((f) => ({ value: f, label: f })),
  ];

  const formFunctionOptions = [
    { value: '', label: 'Sélectionner' },
    ...STAFF_FUNCTIONS.map((f) => ({ value: f, label: f })),
  ];

  const statusOptions = [
    { value: 'active', label: 'Actif' },
    { value: 'archived', label: 'Archivé' },
    { value: 'all', label: 'Tous' },
  ];

  return (
    <div className="space-y-6">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Personnel</h1>
        <Button onClick={openAddModal}>Ajouter un membre</Button>
      </div>

      {/* ── Filters ───────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Rechercher par nom, prénom, fonction..."
          />
        </div>
        <Select
          value={filterFunction}
          onChange={(e) => setFilterFunction(e.target.value)}
          options={functionOptions}
          className="w-full sm:w-48"
        />
        <Select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | 'active' | 'archived')}
          options={statusOptions}
          className="w-full sm:w-36"
        />
      </div>

      {/* ── Stats bar ─────────────────────────────────────────────────────── */}
      <p className="text-sm text-gray-500">
        {filtered.length} membre{filtered.length !== 1 ? 's' : ''} du personnel
      </p>

      {/* ── Table ─────────────────────────────────────────────────────────── */}
      <Card padding="none">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-campus-blue border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <Table
            columns={columns}
            data={paged}
            emptyMessage="Aucun membre du personnel trouvé."
          />
        )}
      </Card>

      {/* ── Pagination ────────────────────────────────────────────────────── */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Page {page} sur {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Précédent
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Suivant
            </Button>
          </div>
        </div>
      )}

      {/* ── Add/Edit Modal ────────────────────────────────────────────────── */}
      <Modal
        isOpen={showFormModal}
        onClose={() => setShowFormModal(false)}
        title={editingStaff ? 'Modifier le membre' : 'Ajouter un membre'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowFormModal(false)}>
              Annuler
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nom"
              required
              value={form.last_name}
              onChange={(e) => updateField('last_name', e.target.value)}
              placeholder="Nom de famille"
            />
            <Input
              label="Prénom"
              required
              value={form.first_name}
              onChange={(e) => updateField('first_name', e.target.value)}
              placeholder="Prénom"
            />
          </div>
          <Select
            label="Fonction"
            value={form.function}
            onChange={(e) => updateField('function', e.target.value)}
            options={formFunctionOptions}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Téléphone"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="Numéro de téléphone"
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="Adresse email"
            />
          </div>
        </div>
      </Modal>

      {/* ── View Modal ─────────────────────────────────────────────────────── */}
      <Modal
        isOpen={showViewModal}
        onClose={() => setShowViewModal(false)}
        title="Détails du membre"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowViewModal(false)}>
              Fermer
            </Button>
            {viewingStaff && (
              <Button
                onClick={() => {
                  setShowViewModal(false);
                  openEditModal(viewingStaff);
                }}
              >
                Modifier
              </Button>
            )}
          </>
        }
      >
        {viewingStaff && (
          <div className="space-y-5">
            {/* Photo placeholder + basic info */}
            <div className="flex items-start gap-5">
              <div className="w-20 h-20 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  {viewingStaff.last_name} {viewingStaff.first_name}
                </h3>
                <p className="text-sm text-gray-500 font-mono">{viewingStaff.matricule}</p>
                <Badge variant={viewingStaff.status === 'active' ? 'success' : 'neutral'} className="mt-1">
                  {viewingStaff.status === 'active' ? 'Actif' : 'Archivé'}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <p className="text-gray-400">Fonction</p>
                <p className="text-gray-800 font-medium">{viewingStaff.function ?? '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Téléphone</p>
                <p className="text-gray-800 font-medium">{viewingStaff.phone ?? '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Email</p>
                <p className="text-gray-800 font-medium">{viewingStaff.email ?? '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Ajouté le</p>
                <p className="text-gray-800 font-medium">
                  {new Date(viewingStaff.created_at).toLocaleDateString('fr-FR')}
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Archive Dialog ────────────────────────────────────────────────── */}
      <Dialog
        isOpen={showArchiveDialog}
        title="Archiver le membre"
        message="Voulez-vous vraiment archiver ce membre du personnel ?"
        confirmLabel="Archiver"
        cancelLabel="Annuler"
        variant="danger"
        onConfirm={handleArchive}
        onCancel={() => {
          setShowArchiveDialog(false);
          setArchivingStaff(null);
        }}
      />
    </div>
  );
};
