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

interface StudentsPageProps {
  onNavigate?: (page: string) => void;
}

interface StudentRecord {
  id: string;
  matricule: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  gender: string | null;
  class_id: string | null;
  class_name: string | null;
  guardian_id: string | null;
  phone: string | null;
  address: string | null;
  photo_path: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  // guardian join fields (populated on view)
  guardian_full_name?: string;
  guardian_phone?: string;
  guardian_email?: string;
  guardian_occupation?: string;
  guardian_relationship?: string;
}

interface ClassOption {
  id: string;
  name: string;
}

const ITEMS_PER_PAGE = 20;

const EMPTY_FORM = {
  first_name: '',
  last_name: '',
  date_of_birth: '',
  gender: '',
  class_id: '',
  phone: '',
  address: '',
  guardian_full_name: '',
  guardian_phone: '',
  guardian_email: '',
  guardian_occupation: '',
  guardian_relationship: '',
};

export const StudentsPage: React.FC<StudentsPageProps> = () => {
  const { showToast } = useToast();

  // ── Data state ──────────────────────────────────────────────────────────
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);

  // ── Filters ─────────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'archived'>('active');
  const [page, setPage] = useState(1);

  // ── Modals ──────────────────────────────────────────────────────────────
  const [showFormModal, setShowFormModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showArchiveDialog, setShowArchiveDialog] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [viewingStudent, setViewingStudent] = useState<StudentRecord | null>(null);
  const [archivingStudent, setArchivingStudent] = useState<StudentRecord | null>(null);

  // ── Form state ──────────────────────────────────────────────────────────
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // ── Load data ───────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Load all students (including archived for filtering)
      const allRows = (await window.campusAPI?.db?.all(
        `SELECT s.*, c.name AS class_name
         FROM students s
         LEFT JOIN classes c ON c.id = s.class_id
         ORDER BY s.last_name, s.first_name`
      )) as StudentRecord[] ?? [];

      // Load classes for select options
      const classRows = (await window.campusAPI?.db?.all(
        `SELECT id, name FROM classes ORDER BY name`
      )) as ClassOption[] ?? [];

      setStudents(allRows);
      setClasses(classRows);
    } catch (err) {
      console.error('Failed to load students:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Filtered + paginated data ────────────────────────────────────────────
  const filtered = useMemo(() => {
    let result = students;

    if (filterStatus !== 'all') {
      result = result.filter((s) => s.status === filterStatus);
    }
    if (filterClass) {
      result = result.filter((s) => s.class_id === filterClass);
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (s) =>
          s.matricule.toLowerCase().includes(q) ||
          s.first_name.toLowerCase().includes(q) ||
          s.last_name.toLowerCase().includes(q) ||
          (s.class_name ?? '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [students, filterStatus, filterClass, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE),
    [filtered, page]
  );

  // Reset page on filter change
  useEffect(() => { setPage(1); }, [search, filterClass, filterStatus]);

  // ── Form helpers ────────────────────────────────────────────────────────
  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const openAddModal = () => {
    setEditingStudent(null);
    setForm(EMPTY_FORM);
    setShowFormModal(true);
  };

  const openEditModal = (student: StudentRecord) => {
    setEditingStudent(student);
    // Load guardian info if available
    let guardianData: Partial<typeof EMPTY_FORM> = {};
    if (student.guardian_id) {
      try {
        // We'll load guardian data async below; start with existing joined fields
        guardianData = {
          guardian_full_name: student.guardian_full_name ?? '',
          guardian_phone: student.guardian_phone ?? '',
          guardian_email: student.guardian_email ?? '',
          guardian_occupation: student.guardian_occupation ?? '',
          guardian_relationship: student.guardian_relationship ?? '',
        };
      } catch {
        /* ignore */
      }
    }
    setForm({
      first_name: student.first_name,
      last_name: student.last_name,
      date_of_birth: student.date_of_birth ?? '',
      gender: student.gender ?? '',
      class_id: student.class_id ?? '',
      phone: student.phone ?? '',
      address: student.address ?? '',
      guardian_full_name: guardianData.guardian_full_name ?? '',
      guardian_phone: guardianData.guardian_phone ?? '',
      guardian_email: guardianData.guardian_email ?? '',
      guardian_occupation: guardianData.guardian_occupation ?? '',
      guardian_relationship: guardianData.guardian_relationship ?? '',
    });
    setShowFormModal(true);
  };

  const openViewModal = async (student: StudentRecord) => {
    let enriched = { ...student };
    if (student.guardian_id) {
      try {
        const guardian = (await window.campusAPI?.db?.get(
          `SELECT * FROM guardians WHERE id = ?`,
          student.guardian_id
        )) as Record<string, string> | undefined;
        if (guardian) {
          enriched = {
            ...enriched,
            guardian_full_name: guardian.full_name,
            guardian_phone: guardian.phone,
            guardian_email: guardian.email,
            guardian_occupation: guardian.occupation,
            guardian_relationship: guardian.relationship,
          };
        }
      } catch {
        /* ignore */
      }
    }
    setViewingStudent(enriched);
    setShowViewModal(true);
  };

  const confirmArchive = (student: StudentRecord) => {
    setArchivingStudent(student);
    setShowArchiveDialog(true);
  };

  // ── Save student ────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!form.first_name.trim() || !form.last_name.trim()) {
      showToast('Le nom et le prénom sont obligatoires.', 'error');
      return;
    }

    setSaving(true);
    try {
      // Handle guardian
      let guardianId = editingStudent?.guardian_id ?? null;
      if (form.guardian_full_name.trim()) {
        if (!guardianId) {
          // Create guardian
          const guardianResult = await window.campusAPI?.db?.run(
            `INSERT INTO guardians (id, full_name, phone, email, address, occupation, relationship, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
            crypto.randomUUID(),
            form.guardian_full_name.trim(),
            form.guardian_phone.trim() || null,
            form.guardian_email.trim() || null,
            null,
            form.guardian_occupation.trim() || null,
            form.guardian_relationship.trim() || null,
          );
          // Get the created guardian's id
          const guardianRow = (await window.campusAPI?.db?.get(
            `SELECT id FROM guardians WHERE full_name = ? ORDER BY created_at DESC LIMIT 1`,
            form.guardian_full_name.trim(),
          )) as { id: string } | undefined;
          guardianId = guardianRow?.id ?? null;
        } else {
          // Update existing guardian
          await window.campusAPI?.db?.run(
            `UPDATE guardians SET full_name = ?, phone = ?, email = ?, occupation = ?, relationship = ? WHERE id = ?`,
            form.guardian_full_name.trim(),
            form.guardian_phone.trim() || null,
            form.guardian_email.trim() || null,
            form.guardian_occupation.trim() || null,
            form.guardian_relationship.trim() || null,
            guardianId,
          );
        }
      }

      if (editingStudent) {
        // Update
        await window.campusAPI?.student?.update({
          id: editingStudent.id,
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          date_of_birth: form.date_of_birth || null,
          gender: form.gender || null,
          class_id: form.class_id || null,
          guardian_id: guardianId,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
        });
        showToast('Élève modifié avec succès.', 'success');
      } else {
        // Create
        await window.campusAPI?.student?.create({
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          date_of_birth: form.date_of_birth || null,
          gender: form.gender || null,
          class_id: form.class_id || null,
          guardian_id: guardianId,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
        });
        showToast('Élève ajouté avec succès.', 'success');
      }

      setShowFormModal(false);
      loadData();
    } catch (err) {
      console.error('Failed to save student:', err);
      showToast("Une erreur est survenue lors de l'enregistrement.", 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Archive student ─────────────────────────────────────────────────────
  const handleArchive = async () => {
    if (!archivingStudent) return;
    try {
      await window.campusAPI?.student?.archive(archivingStudent.id);
      showToast('Élève archivé avec succès.', 'success');
      setShowArchiveDialog(false);
      setArchivingStudent(null);
      loadData();
    } catch (err) {
      console.error('Failed to archive student:', err);
      showToast("Une erreur est survenue lors de l'archivage.", 'error');
    }
  };

  // ── Table columns ───────────────────────────────────────────────────────
  const columns = [
    {
      key: 'matricule',
      header: 'Matricule',
      render: (s: StudentRecord) => (
        <span className="font-mono text-xs text-gray-500">{s.matricule}</span>
      ),
    },
    { key: 'last_name', header: 'Nom' },
    { key: 'first_name', header: 'Prénom' },
    {
      key: 'class_name',
      header: 'Classe',
      render: (s: StudentRecord) => s.class_name ?? '—',
    },
    {
      key: 'phone',
      header: 'Téléphone',
      render: (s: StudentRecord) => s.phone ?? '—',
    },
    {
      key: 'status',
      header: 'Statut',
      render: (s: StudentRecord) => (
        <Badge variant={s.status === 'active' ? 'success' : 'neutral'}>
          {s.status === 'active' ? 'Actif' : 'Archivé'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (s: StudentRecord) => (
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

  // ── Class & status select options ───────────────────────────────────────
  const classOptions = classes.map((c) => ({ value: c.id, label: c.name }));
  const statusOptions = [
    { value: 'active', label: 'Actif' },
    { value: 'archived', label: 'Archivé' },
    { value: 'all', label: 'Tous' },
  ];

  return (
    <div className="space-y-6">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Élèves</h1>
        <Button onClick={openAddModal}>Ajouter un élève</Button>
      </div>

      {/* ── Filters ───────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Rechercher par nom, prénom, matricule..."
          />
        </div>
        <Select
          value={filterClass}
          onChange={(e) => setFilterClass(e.target.value)}
          options={[{ value: '', label: 'Toutes les classes' }, ...classOptions]}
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
        {filtered.length} élève{filtered.length !== 1 ? 's' : ''}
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
            emptyMessage="Aucun élève trouvé."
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
        title={editingStudent ? "Modifier l'élève" : "Ajouter un élève"}
        size="lg"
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
        <div className="space-y-5">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Informations de l'élève</h3>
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
            <Input
              label="Date de naissance"
              type="date"
              value={form.date_of_birth}
              onChange={(e) => updateField('date_of_birth', e.target.value)}
            />
            <Select
              label="Genre"
              value={form.gender}
              onChange={(e) => updateField('gender', e.target.value)}
              options={[
                { value: '', label: 'Sélectionner' },
                { value: 'M', label: 'Masculin' },
                { value: 'F', label: 'Féminin' },
              ]}
            />
            <Select
              label="Classe"
              value={form.class_id}
              onChange={(e) => updateField('class_id', e.target.value)}
              options={[{ value: '', label: 'Sélectionner' }, ...classOptions]}
            />
            <Input
              label="Téléphone"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="Numéro de téléphone"
            />
          </div>
          <Input
            label="Adresse"
            value={form.address}
            onChange={(e) => updateField('address', e.target.value)}
            placeholder="Adresse"
          />

          <hr className="border-gray-200" />
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Informations du tuteur</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nom du tuteur"
              value={form.guardian_full_name}
              onChange={(e) => updateField('guardian_full_name', e.target.value)}
              placeholder="Nom complet"
            />
            <Input
              label="Téléphone tuteur"
              value={form.guardian_phone}
              onChange={(e) => updateField('guardian_phone', e.target.value)}
              placeholder="Numéro de téléphone"
            />
            <Input
              label="Email tuteur"
              type="email"
              value={form.guardian_email}
              onChange={(e) => updateField('guardian_email', e.target.value)}
              placeholder="Adresse email"
            />
            <Input
              label="Profession"
              value={form.guardian_occupation}
              onChange={(e) => updateField('guardian_occupation', e.target.value)}
              placeholder="Profession"
            />
          </div>
          <Select
            label="Lien de parenté"
            value={form.guardian_relationship}
            onChange={(e) => updateField('guardian_relationship', e.target.value)}
            options={[
              { value: '', label: 'Sélectionner' },
              { value: 'Père', label: 'Père' },
              { value: 'Mère', label: 'Mère' },
              { value: 'Tuteur', label: 'Tuteur' },
              { value: 'Oncle', label: 'Oncle' },
              { value: 'Tante', label: 'Tante' },
              { value: 'Frère', label: 'Frère' },
              { value: 'Soeur', label: 'Soeur' },
              { value: 'Autre', label: 'Autre' },
            ]}
          />
        </div>
      </Modal>

      {/* ── View Modal ─────────────────────────────────────────────────────── */}
      <Modal
        isOpen={showViewModal}
        onClose={() => setShowViewModal(false)}
        title="Détails de l'élève"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowViewModal(false)}>
              Fermer
            </Button>
            {viewingStudent && (
              <Button
                onClick={() => {
                  setShowViewModal(false);
                  openEditModal(viewingStudent);
                }}
              >
                Modifier
              </Button>
            )}
          </>
        }
      >
        {viewingStudent && (
          <div className="space-y-6">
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
                  {viewingStudent.last_name} {viewingStudent.first_name}
                </h3>
                <p className="text-sm text-gray-500 font-mono">{viewingStudent.matricule}</p>
                <Badge variant={viewingStudent.status === 'active' ? 'success' : 'neutral'} className="mt-1">
                  {viewingStudent.status === 'active' ? 'Actif' : 'Archivé'}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <p className="text-gray-400">Classe</p>
                <p className="text-gray-800 font-medium">{viewingStudent.class_name ?? '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Genre</p>
                <p className="text-gray-800 font-medium">
                  {viewingStudent.gender === 'M' ? 'Masculin' : viewingStudent.gender === 'F' ? 'Féminin' : '—'}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Date de naissance</p>
                <p className="text-gray-800 font-medium">{viewingStudent.date_of_birth ?? '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Téléphone</p>
                <p className="text-gray-800 font-medium">{viewingStudent.phone ?? '—'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-gray-400">Adresse</p>
                <p className="text-gray-800 font-medium">{viewingStudent.address ?? '—'}</p>
              </div>
            </div>

            <hr className="border-gray-200" />
            <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Tuteur</h4>
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <p className="text-gray-400">Nom</p>
                <p className="text-gray-800 font-medium">{viewingStudent.guardian_full_name || '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Téléphone</p>
                <p className="text-gray-800 font-medium">{viewingStudent.guardian_phone || '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Email</p>
                <p className="text-gray-800 font-medium">{viewingStudent.guardian_email || '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Profession</p>
                <p className="text-gray-800 font-medium">{viewingStudent.guardian_occupation || '—'}</p>
              </div>
              <div>
                <p className="text-gray-400">Lien de parenté</p>
                <p className="text-gray-800 font-medium">{viewingStudent.guardian_relationship || '—'}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Archive Dialog ────────────────────────────────────────────────── */}
      <Dialog
        isOpen={showArchiveDialog}
        title="Archiver l'élève"
        message="Voulez-vous vraiment archiver cet élève ?"
        confirmLabel="Archiver"
        cancelLabel="Annuler"
        variant="danger"
        onConfirm={handleArchive}
        onCancel={() => {
          setShowArchiveDialog(false);
          setArchivingStudent(null);
        }}
      />
    </div>
  );
};
