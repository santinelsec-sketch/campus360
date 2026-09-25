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
  photo_path: '',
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

  // Student Dossier Sub-tabs
  const [studentModalTab, setStudentModalTab] = useState<'profil' | 'notes' | 'absences' | 'paiements'>('profil');
  const [studentGrades, setStudentGrades] = useState<any[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<any[]>([]);
  const [studentPayments, setStudentPayments] = useState<any[]>([]);

  // ── Form state ──────────────────────────────────────────────────────────
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // ── Load data ───────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Load all students (including archived for filtering)
      const allRows = await window.campusAPI?.students?.list({ includeArchived: true }) as StudentRecord[] ?? [];

      // Load classes for select options
      const classRows = await window.campusAPI?.classes?.options() as ClassOption[] ?? [];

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
    let guardianData: Partial<typeof EMPTY_FORM> = {};
    if (student.guardian_id) {
      try {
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
      photo_path: student.photo_path ?? '',
      guardian_full_name: guardianData.guardian_full_name ?? '',
      guardian_phone: guardianData.guardian_phone ?? '',
      guardian_email: guardianData.guardian_email ?? '',
      guardian_occupation: guardianData.guardian_occupation ?? '',
      guardian_relationship: guardianData.guardian_relationship ?? '',
    });
    setShowFormModal(true);
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      if (window.campusAPI?.student?.uploadPhoto) {
        const res = await window.campusAPI.student.uploadPhoto({
          buffer,
          originalName: file.name,
        });
        if (res) {
          updateField('photo_path', res);
          showToast('Photo d\'élève téléversée avec succès.', 'success');
        }
      }
    } catch (err) {
      console.error('Error uploading student photo:', err);
      showToast('Erreur lors du téléversement de la photo.', 'error');
    }
  };

  const openViewModal = async (student: StudentRecord) => {
    let enriched = { ...student };
    setStudentModalTab('profil');
    try {
      if (student.guardian_id) {
        const guardian = await window.campusAPI?.guardians?.get(student.guardian_id) as Record<string, string> | undefined;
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
      }

      const dossier = await window.campusAPI?.students?.dossier(student.id) as {
        grades: any[];
        attendance: any[];
        payments: any[];
      } | undefined;
      setStudentGrades(dossier?.grades ?? []);
      setStudentAttendance(dossier?.attendance ?? []);
      setStudentPayments(dossier?.payments ?? []);
    } catch (err) {
      console.error('Error fetching student dossier sub-data:', err);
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
          const guardian = await window.campusAPI?.guardians?.save({
            full_name: form.guardian_full_name.trim(),
            phone: form.guardian_phone.trim() || null,
            email: form.guardian_email.trim() || null,
            occupation: form.guardian_occupation.trim() || null,
            relationship: form.guardian_relationship.trim() || null,
          }) as { id: string } | undefined;
          guardianId = guardian?.id ?? null;
        } else {
          await window.campusAPI?.guardians?.save({
            id: guardianId,
            full_name: form.guardian_full_name.trim(),
            phone: form.guardian_phone.trim() || null,
            email: form.guardian_email.trim() || null,
            occupation: form.guardian_occupation.trim() || null,
            relationship: form.guardian_relationship.trim() || null,
          });
        }
      }

      if (editingStudent) {
        // Update
        await window.campusAPI?.students?.update({
          id: editingStudent.id,
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          date_of_birth: form.date_of_birth || null,
          gender: form.gender || null,
          class_id: form.class_id || null,
          guardian_id: guardianId,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
          photo_path: form.photo_path || null,
        });
        showToast('Élève modifié avec succès.', 'success');
      } else {
        // Create
        await window.campusAPI?.students?.create({
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          date_of_birth: form.date_of_birth || null,
          gender: form.gender || null,
          class_id: form.class_id || null,
          guardian_id: guardianId,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
          photo_path: form.photo_path || null,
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
      await window.campusAPI?.students?.archive(archivingStudent.id);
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

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Photo d'identité</label>
            <div className="flex items-center gap-3">
              {form.photo_path ? (
                <div className="relative w-14 h-14 rounded-lg overflow-hidden border border-gray-300">
                  <img
                    src={form.photo_path.startsWith('data:') || form.photo_path.startsWith('file:') ? form.photo_path : `file://${form.photo_path}`}
                    alt="Aperçu"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => updateField('photo_path', '')}
                    className="absolute top-0 right-0 bg-red-600 text-white rounded-bl p-0.5 text-[10px]"
                    title="Supprimer la photo"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <div className="w-14 h-14 rounded-lg bg-gray-100 border border-dashed border-gray-300 flex items-center justify-center text-gray-400">
                  <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoFileChange}
                className="text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-campus-blue file:text-white hover:file:bg-slate-800 cursor-pointer"
              />
            </div>
          </div>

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
          <div className="space-y-4">
            {/* Student Dossier Modal */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-semibold">
              {[
                { id: 'profil', label: 'Profil & Tuteur' },
                { id: 'notes', label: 'Notes' },
                { id: 'absences', label: 'Absences' },
                { id: 'paiements', label: 'Paiements' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setStudentModalTab(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    studentModalTab === tab.id
                      ? 'bg-campus-blue text-white font-bold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Sub-tab 1: Profil */}
            {studentModalTab === 'profil' && (
              <div className="space-y-4">
                <div className="flex items-start gap-5">
                  <div className="w-20 h-20 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                    {viewingStudent.photo_path ? (
                      <img
                        src={viewingStudent.photo_path.startsWith('data:') || viewingStudent.photo_path.startsWith('file:') ? viewingStudent.photo_path : `file://${viewingStudent.photo_path}`}
                        alt="Photo de l'élève"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <svg className="w-10 h-10 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                    )}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">
                      {viewingStudent.last_name.toUpperCase()} {viewingStudent.first_name}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">Matricule : {viewingStudent.matricule}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant={viewingStudent.status === 'active' ? 'success' : 'neutral'}>
                        {viewingStudent.status === 'active' ? 'Actif' : 'Archivé'}
                      </Badge>
                      <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                        {viewingStudent.class_name || 'Sans classe'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
                  <div>
                    <p className="text-slate-400 font-semibold">Genre</p>
                    <p className="text-slate-800 font-medium">{viewingStudent.gender === 'M' ? 'Masculin' : 'Féminin'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Date de naissance</p>
                    <p className="text-slate-800 font-medium">{viewingStudent.date_of_birth || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Téléphone élève</p>
                    <p className="text-slate-800 font-medium">{viewingStudent.phone || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Adresse de résidence</p>
                    <p className="text-slate-800 font-medium">{viewingStudent.address || '—'}</p>
                  </div>
                </div>

                <hr className="border-slate-100" />
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Responsable / Tuteur Légal</h4>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <div>
                    <p className="text-slate-400 font-semibold">Nom complet</p>
                    <p className="text-slate-800 font-bold">{viewingStudent.guardian_full_name || 'Non renseigné'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Lien de parenté</p>
                    <p className="text-slate-800 font-medium">{viewingStudent.guardian_relationship || 'Tuteur'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Contact téléphonique</p>
                    <p className="text-slate-800 font-mono">{viewingStudent.guardian_phone || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Profession</p>
                    <p className="text-slate-800 font-medium">{viewingStudent.guardian_occupation || '—'}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Sub-tab 2: Notes */}
            {studentModalTab === 'notes' && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase">Historique des Évaluations</h4>
                {studentGrades.length === 0 ? (
                  <p className="text-xs text-slate-400 italic p-4 text-center">Aucune note enregistrée pour cet élève.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b text-slate-500 font-semibold">
                        <tr>
                          <th className="p-2.5">Matière</th>
                          <th className="p-2.5">Type</th>
                          <th className="p-2.5 text-center">Coeff</th>
                          <th className="p-2.5 text-right">Note /20</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentGrades.map((g: any) => (
                          <tr key={g.id}>
                            <td className="p-2.5 font-semibold text-slate-800">{g.subject_name || 'Matière'}</td>
                            <td className="p-2.5 text-slate-500 capitalize">{g.evaluation_type || 'Devoir'}</td>
                            <td className="p-2.5 text-center font-mono">{g.coefficient || 1}</td>
                            <td className={`p-2.5 text-right font-bold ${g.value >= 10 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {g.value.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 3: Absences */}
            {studentModalTab === 'absences' && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase">Historique des Présences & Absences</h4>
                {studentAttendance.length === 0 ? (
                  <p className="text-xs text-slate-400 italic p-4 text-center">Aucun incident de présence enregistré.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b text-slate-500 font-semibold">
                        <tr>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Statut</th>
                          <th className="p-2.5">Créneau</th>
                          <th className="p-2.5">Motif / Justification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentAttendance.map((a: any) => (
                          <tr key={a.id}>
                            <td className="p-2.5 font-mono">{a.date}</td>
                            <td className="p-2.5">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                a.status === 'present' ? 'bg-emerald-100 text-emerald-800' :
                                a.status === 'late' ? 'bg-amber-100 text-amber-800' :
                                a.status === 'excused' ? 'bg-blue-100 text-blue-800' :
                                'bg-rose-100 text-rose-800'
                              }`}>
                                {a.status}
                              </span>
                            </td>
                            <td className="p-2.5 text-slate-500">{a.time_slot || 'Matin'}</td>
                            <td className="p-2.5 text-slate-700">{a.reason || a.justification || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 4: Paiements */}
            {studentModalTab === 'paiements' && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase">Facturation & Règlements</h4>
                {studentPayments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic p-4 text-center">Aucun paiement enregistré pour cet élève.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b text-slate-500 font-semibold">
                        <tr>
                          <th className="p-2.5">Type de Frais</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5 text-right">Payé</th>
                          <th className="p-2.5 text-right">Reste</th>
                          <th className="p-2.5 text-center">Statut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentPayments.map((p: any) => (
                          <tr key={p.id}>
                            <td className="p-2.5 font-bold text-slate-800">{p.fee_type || 'Scolarité'}</td>
                            <td className="p-2.5 font-mono text-slate-500">{p.date}</td>
                            <td className="p-2.5 text-right font-bold text-emerald-600">{(p.paid_amount || 0).toLocaleString('fr-FR')} FCFA</td>
                            <td className="p-2.5 text-right text-red-600">{Math.max(0, p.amount - (p.paid_amount || 0)).toLocaleString('fr-FR')} FCFA</td>
                            <td className="p-2.5 text-center">
                              <Badge variant={p.paid_amount >= p.amount ? 'success' : 'warning'}>
                                {p.paid_amount >= p.amount ? 'Soldé' : 'Partiel'}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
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
