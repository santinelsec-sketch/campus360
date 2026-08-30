import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Button,
  Input,
  Select,
  Card,
  Modal,
  Badge,
  Dialog,
  SearchInput,
  useToast,
} from '../../components/ui';

interface ClassesPageProps {
  onNavigate?: (page: string) => void;
}

interface ClassRecord {
  id: string;
  name: string;
  level: string | null;
  division: string | null;
  capacity: number | null;
  student_count: number;
  established_at: string | null;
}

interface StudentInClass {
  id: string;
  matricule: string;
  first_name: string;
  last_name: string;
  status: string;
}

const COLLEGE_LEVELS = [
  { value: '6e', label: '6e' },
  { value: '5e', label: '5e' },
  { value: '4e', label: '4e' },
  { value: '3e', label: '3e' },
];

const LYCEE_LEVELS = [
  { value: 'Seconde', label: 'Seconde' },
  { value: 'Premiere', label: 'Première' },
  { value: 'Terminale', label: 'Terminale' },
];

const EMPTY_FORM = {
  level: '',
  division: '',
  capacity: '',
};

export const ClassesPage: React.FC<ClassesPageProps> = () => {
  const { showToast } = useToast();

  // ── Data state ──────────────────────────────────────────────────────────
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [establishmentType, setEstablishmentType] = useState<string>('COLLEGE');
  const [loading, setLoading] = useState(true);

  // ── Filters ─────────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [filterLevel, setFilterLevel] = useState('');

  // ── Modals ──────────────────────────────────────────────────────────────
  const [showFormModal, setShowFormModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRecord | null>(null);
  const [viewingClass, setViewingClass] = useState<ClassRecord | null>(null);
  const [deletingClass, setDeletingClass] = useState<ClassRecord | null>(null);

  // ── Detail state ────────────────────────────────────────────────────────
  const [classStudents, setClassStudents] = useState<StudentInClass[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // ── Form state ──────────────────────────────────────────────────────────
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // ── Level options based on establishment type ────────────────────────────
  const levelOptions = establishmentType === 'LYCEE' ? LYCEE_LEVELS : COLLEGE_LEVELS;

  // ── Auto-generated class name ───────────────────────────────────────────
  const generatedName = useMemo(() => {
    if (form.level && form.division) {
      return `${form.level} ${form.division}`;
    }
    return '';
  }, [form.level, form.division]);

  // ── Load data ───────────────────────────────────────────────────────────
  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const school = (await window.campusAPI?.db?.get(
        `SELECT type FROM schools LIMIT 1`
      )) as { type: string } | null;
      if (school?.type) setEstablishmentType(school.type);

      const rows = (await window.campusAPI?.db?.all(
        `SELECT c.*,
          (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.status = 'active') AS student_count
         FROM classes c
         ORDER BY c.name`
      )) as ClassRecord[] ?? [];

      setClasses(rows);
    } catch (err) {
      console.error('Failed to load classes:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  // ── Load students for class detail ───────────────────────────────────────
  const loadClassStudents = useCallback(async (classId: string) => {
    setLoadingStudents(true);
    try {
      const rows = (await window.campusAPI?.db?.all(
        `SELECT id, matricule, first_name, last_name, status
         FROM students
         WHERE class_id = ? AND status = 'active'
         ORDER BY last_name, first_name`,
        [classId]
      )) as StudentInClass[] ?? [];
      setClassStudents(rows);
    } catch (err) {
      console.error('Failed to load class students:', err);
      setClassStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  // ── Filtered data ───────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let result = classes;
    if (filterLevel) {
      result = result.filter((c) => c.level === filterLevel);
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.level ?? '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [classes, filterLevel, search]);

  // ── Form helpers ────────────────────────────────────────────────────────
  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const openAddModal = () => {
    setEditingClass(null);
    setForm(EMPTY_FORM);
    setShowFormModal(true);
  };

  const openEditModal = (cls: ClassRecord) => {
    setEditingClass(cls);
    setForm({
      level: cls.level ?? '',
      division: cls.division ?? '',
      capacity: cls.capacity != null ? String(cls.capacity) : '',
    });
    setShowFormModal(true);
  };

  const openDetail = async (cls: ClassRecord) => {
    setViewingClass(cls);
    setShowDetailModal(true);
    await loadClassStudents(cls.id);
  };

  const openDeleteDialog = (cls: ClassRecord) => {
    setDeletingClass(cls);
    setShowDeleteDialog(true);
  };

  // ── Save class ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!generatedName) {
      showToast('Veuillez remplir le niveau et la division.', 'error');
      return;
    }
    setSaving(true);
    try {
      const data = {
        name: generatedName,
        level: form.level,
        division: form.division,
        capacity: form.capacity ? Number(form.capacity) : null,
      };

      if (editingClass) {
        await window.campusAPI?.class?.update({ id: editingClass.id, ...data });
        showToast('Classe modifiée avec succès.', 'success');
      } else {
        await window.campusAPI?.class?.create(data);
        showToast('Classe créée avec succès.', 'success');
      }
      setShowFormModal(false);
      loadClasses();
    } catch (err) {
      console.error('Failed to save class:', err);
      showToast('Erreur lors de l\'enregistrement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Delete class ────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deletingClass) return;
    try {
      await window.campusAPI?.class?.delete(deletingClass.id);
      showToast('Classe supprimée avec succès.', 'success');
      setShowDeleteDialog(false);
      setDeletingClass(null);
      loadClasses();
    } catch (err) {
      console.error('Failed to delete class:', err);
      showToast('Erreur lors de la suppression.', 'error');
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Classes</h1>
        <Button onClick={openAddModal}>Créer une classe</Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Rechercher une classe..."
          className="max-w-xs"
        />
        <Select
          value={filterLevel}
          onChange={(e) => setFilterLevel(e.target.value)}
          options={[
            { value: '', label: 'Tous les niveaux' },
            ...levelOptions,
          ]}
          className="w-48"
        />
      </div>

      {/* Class Cards Grid */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">
          <p>Chargement...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p>Aucune classe trouvée.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((cls) => {
            const fillRate = cls.capacity
              ? Math.round((cls.student_count / cls.capacity) * 100)
              : 0;
            const isFull = cls.capacity ? cls.student_count >= cls.capacity : false;

            return (
              <Card
                key={cls.id}
                hover
                onClick={() => openDetail(cls)}
                className="relative group"
              >
                {/* Actions overlay */}
                <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(cls);
                    }}
                    className="p-1.5 rounded-md bg-white border border-gray-200 text-gray-500 hover:text-campus-blue hover:border-campus-blue/30 transition-colors"
                    title="Modifier"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openDeleteDialog(cls);
                    }}
                    className="p-1.5 rounded-md bg-white border border-gray-200 text-gray-500 hover:text-red-600 hover:border-red-300 transition-colors"
                    title="Supprimer"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3,6 5,6 21,6" />
                      <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                      <path d="M10 11v6M14 11v6" />
                    </svg>
                  </button>
                </div>

                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">{cls.name}</h3>
                    <p className="text-sm text-gray-500">{cls.level ?? '—'}</p>
                  </div>
                  <Badge variant={isFull ? 'error' : fillRate > 80 ? 'warning' : 'success'}>
                    {isFull ? 'Complet' : 'Ouvert'}
                  </Badge>
                </div>

                <div className="space-y-2 text-sm text-gray-600">
                  <div className="flex items-center justify-between">
                    <span>Élèves</span>
                    <span className="font-medium text-gray-900">{cls.student_count}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Capacité</span>
                    <span className="font-medium text-gray-900">{cls.capacity ?? '—'}</span>
                  </div>
                </div>

                {cls.capacity && (
                  <div className="mt-3">
                    <div className="w-full bg-gray-100 rounded-full h-1.5">
                      <div
                        className={["h-1.5 rounded-full transition-all duration-300", isFull ? 'bg-red-500' : fillRate > 80 ? 'bg-amber-500' : 'bg-campus-blue'].join(' ')}
                        style={{ width: `${Math.min(fillRate, 100)}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-400 mt-1">{fillRate}% rempli</p>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Add/Edit Class Modal */}
      <Modal
        isOpen={showFormModal}
        onClose={() => setShowFormModal(false)}
        title={editingClass ? 'Modifier la classe' : 'Créer une classe'}
        footer={
          <>
            <Button variant="outline" onClick={() => setShowFormModal(false)}>
              Annuler
            </Button>
            <Button onClick={handleSave} disabled={saving || !generatedName}>
              {saving ? 'Enregistrement...' : editingClass ? 'Modifier' : 'Créer'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Niveau"
            value={form.level}
            onChange={(e) => updateField('level', e.target.value)}
            options={levelOptions}
            placeholder="Sélectionner un niveau"
            required
          />
          <Input
            label="Division"
            value={form.division}
            onChange={(e) => updateField('division', e.target.value.toUpperCase())}
            placeholder="Ex: A, B, C"
            required
          />
          <Input
            label="Capacité"
            type="number"
            value={form.capacity}
            onChange={(e) => updateField('capacity', e.target.value)}
            placeholder="Nombre de places"
            min="1"
          />
          {generatedName && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
              <p className="text-sm text-gray-500">Nom de la classe</p>
              <p className="text-base font-semibold text-gray-900">{generatedName}</p>
            </div>
          )}
        </div>
      </Modal>

      {/* Class Detail Modal (students list) */}
      <Modal
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        title={viewingClass ? `Élèves — ${viewingClass.name}` : 'Élèves'}
        size="lg"
      >
        {loadingStudents ? (
          <div className="text-center py-8 text-gray-400">
            <p>Chargement...</p>
          </div>
        ) : classStudents.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <p>Aucun élève inscrit dans cette classe.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Matricule</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Nom</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Prénom</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {classStudents.map((s, i) => (
                  <tr
                    key={s.id}
                    className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}
                  >
                    <td className="px-4 py-2.5 text-gray-500 font-mono text-xs">{s.matricule}</td>
                    <td className="px-4 py-2.5 text-gray-900 font-medium">{s.last_name}</td>
                    <td className="px-4 py-2.5 text-gray-700">{s.first_name}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={s.status === 'active' ? 'success' : 'neutral'}>
                        {s.status === 'active' ? 'Actif' : s.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {viewingClass && (
          <div className="mt-4 pt-3 border-t border-gray-200 flex justify-between text-sm text-gray-500">
            <span>Effectif : {classStudents.length}</span>
            <span>Capacité : {viewingClass.capacity ?? 'Non définie'}</span>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Dialog */}
      <Dialog
        isOpen={showDeleteDialog}
        title="Supprimer la classe"
        message={
          deletingClass
            ? `Êtes-vous sûr de vouloir supprimer la classe « ${deletingClass.name} » ? Cette action est irréversible.`
            : ''
        }
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
        onCancel={() => {
          setShowDeleteDialog(false);
          setDeletingClass(null);
        }}
        variant="danger"
      />
    </div>
  );
};
