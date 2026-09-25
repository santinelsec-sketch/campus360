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
import { generateClassStudentListPdf } from '../../services/pdf-generator';
import type { Staff, School } from '../../types';

interface ClassesPageProps {
  onNavigate?: (page: string) => void;
}

interface ClassRecord {
  id: string;
  name: string;
  level: string | null;
  division: string | null;
  series: string | null;
  main_teacher_id: string | null;
  main_teacher_name: string | null;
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
  gender: string | null;
  phone: string | null;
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

const SERIES_OPTIONS = [
  { value: '', label: 'Aucune série (Tronc commun)' },
  { value: 'A', label: 'Série A (Littéraire)' },
  { value: 'C', label: 'Série C (Scientifique Math)' },
  { value: 'D', label: 'Série D (Sciences Expérimentales)' },
  { value: 'TI', label: 'Série TI (Technologies & Info)' },
  { value: 'G', label: 'Série G (Tertiaire / Économie)' },
];

const EMPTY_FORM = {
  level: '',
  division: '',
  series: '',
  main_teacher_id: '',
  capacity: '',
};

export const ClassesPage: React.FC<ClassesPageProps> = () => {
  const { showToast } = useToast();

  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [teachers, setTeachers] = useState<Staff[]>([]);
  const [school, setSchool] = useState<School | null>(null);
  const [establishmentType, setEstablishmentType] = useState<string>('COLLEGE');
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [search, setSearch] = useState('');
  const [filterLevel, setFilterLevel] = useState('');

  const [showFormModal, setShowFormModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRecord | null>(null);
  const [viewingClass, setViewingClass] = useState<ClassRecord | null>(null);
  const [deletingClass, setDeletingClass] = useState<ClassRecord | null>(null);

  const [classStudents, setClassStudents] = useState<StudentInClass[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const levelOptions = establishmentType === 'LYCEE' ? LYCEE_LEVELS : COLLEGE_LEVELS;

  const generatedName = useMemo(() => {
    if (form.level && form.division) {
      const seriesPart = form.series ? ` ${form.series}` : '';
      return `${form.level}${seriesPart} ${form.division}`.trim();
    }
    return '';
  }, [form.level, form.division, form.series]);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      if (window.campusAPI?.school) {
        const resS = await window.campusAPI.school.get() as any;
        if (resS?.data) {
          setSchool(resS.data);
          if (resS.data.type) setEstablishmentType(resS.data.type);
        }
      }

      if (window.campusAPI?.teacher) {
        const resT = await window.campusAPI.teacher.getAll();
        const data = Array.isArray(resT) ? resT : (resT as any)?.data;
        if (data && data.length > 0) {
          setTeachers(data);
        } else if (window.campusAPI?.staff) {
          const resS = await window.campusAPI.staff.getAll();
          const dataS = Array.isArray(resS) ? resS : (resS as any)?.data;
          if (dataS) {
            setTeachers(dataS.filter((s: Staff) => s.function === 'Enseignant'));
          }
        }
      } else if (window.campusAPI?.staff) {
        const resS = await window.campusAPI.staff.getAll();
        const dataS = Array.isArray(resS) ? resS : (resS as any)?.data;
        if (dataS) {
          setTeachers(dataS.filter((s: Staff) => s.function === 'Enseignant'));
        }
      }

      if (window.campusAPI?.class) {
        const resC = await window.campusAPI.class.getAll();
        const data = Array.isArray(resC) ? resC : (resC as any)?.data;
        if (data) setClasses(data);
      }
    } catch (err) {
      console.error('Failed to load classes:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const loadClassStudents = useCallback(async (classId: string) => {
    setLoadingStudents(true);
    try {
      const rows = await window.campusAPI?.classes?.students(classId) as StudentInClass[] ?? [];
      setClassStudents(rows);
    } catch (err) {
      console.error('Failed to load class students:', err);
      setClassStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  const handleExportRosterPdf = async () => {
    if (!viewingClass || classStudents.length === 0) return;
    setExportingPdf(true);
    try {
      const buffer = await generateClassStudentListPdf(
        {
          name: school?.name || 'Établissement Campus360',
          address: school?.address || 'N\'Djamena, Tchad',
          phone: school?.phone || '',
          academicYear: school?.academic_year || '2024-2025',
          logo: school?.logo_path || undefined,
        },
        viewingClass.name,
        classStudents.map(s => ({
          matricule: s.matricule,
          lastName: s.last_name,
          firstName: s.first_name,
          gender: s.gender || '—',
          phone: s.phone || '—',
        }))
      );

      if (buffer) {
        const blob = new Blob([buffer as any], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `liste-eleves-${viewingClass.name.replace(/\s+/g, '_')}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Liste d\'élèves exportée en PDF.', 'success');
      }
    } catch (err) {
      console.error('Error generating class roster PDF:', err);
      showToast('Erreur lors de l\'export PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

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
          (c.level ?? '').toLowerCase().includes(q) ||
          (c.main_teacher_name ?? '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [classes, filterLevel, search]);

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
      series: cls.series ?? '',
      main_teacher_id: cls.main_teacher_id ?? '',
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

  const handleSave = async () => {
    if (!generatedName) {
      showToast('Veuillez renseigner le niveau et la division.', 'error');
      return;
    }
    setSaving(true);
    try {
      const data = {
        name: generatedName,
        level: form.level,
        division: form.division,
        series: form.series || null,
        main_teacher_id: form.main_teacher_id || null,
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Classes</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Gestion des divisions pédagogiques, séries et professeurs principaux
          </p>
        </div>
        <Button onClick={openAddModal}>Créer une classe</Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Rechercher une classe, professeur..."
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
          <p>Chargement des classes...</p>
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
                <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(cls);
                    }}
                    className="p-1.5 rounded-md bg-white border border-gray-200 text-gray-500 hover:text-campus-blue transition-colors cursor-pointer"
                    title="Modifier"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openDeleteDialog(cls);
                    }}
                    className="p-1.5 rounded-md bg-white border border-gray-200 text-gray-500 hover:text-red-600 transition-colors cursor-pointer"
                    title="Supprimer"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="3,6 5,6 21,6" />
                      <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                    </svg>
                  </button>
                </div>

                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">{cls.name}</h3>
                    <p className="text-xs text-gray-500">{cls.level ?? '—'} {cls.series ? `· Série ${cls.series}` : ''}</p>
                  </div>
                  <Badge variant={isFull ? 'error' : fillRate > 80 ? 'warning' : 'success'}>
                    {isFull ? 'Complet' : 'Ouvert'}
                  </Badge>
                </div>

                <div className="space-y-1.5 text-xs text-gray-600">
                  <div className="flex items-center justify-between">
                    <span>Élèves inscrits :</span>
                    <span className="font-bold text-gray-900">{cls.student_count} / {cls.capacity || '∞'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Prof. Principal :</span>
                    <span className="font-medium text-slate-800 truncate max-w-[130px]" title={cls.main_teacher_name || 'Non assigné'}>
                      {cls.main_teacher_name || '—'}
                    </span>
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
                    <p className="text-[11px] text-gray-400 mt-1">{fillRate}% rempli</p>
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
            placeholder="Ex: A, B, 1, 2..."
            required
          />

          <Select
            label="Série (Lycée / Technique)"
            value={form.series}
            onChange={(e) => updateField('series', e.target.value)}
            options={SERIES_OPTIONS}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Professeur Principal</label>
            <select
              value={form.main_teacher_id}
              onChange={(e) => updateField('main_teacher_id', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Aucun professeur assigné --</option>
              {teachers.map(t => (
                <option key={t.id} value={t.id}>{t.first_name} {t.last_name} ({t.specialty || 'Général'})</option>
              ))}
            </select>
          </div>

          <Input
            label="Capacité maximale d'élèves"
            type="number"
            value={form.capacity}
            onChange={(e) => updateField('capacity', e.target.value)}
            placeholder="Ex: 50"
            min="1"
          />

          {generatedName && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
              <p className="text-xs text-slate-500">Nom officiel généré :</p>
              <p className="text-base font-bold text-slate-900">{generatedName}</p>
            </div>
          )}
        </div>
      </Modal>

      {/* Class Detail Modal (students list + PDF export) */}
      <Modal
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        title={viewingClass ? `Liste des élèves — ${viewingClass.name}` : 'Élèves'}
        size="lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              variant="outline"
              onClick={handleExportRosterPdf}
              disabled={exportingPdf || classStudents.length === 0}
            >
              {exportingPdf ? 'Génération...' : 'Imprimer la liste d\'appel (PDF)'}
            </Button>
            <Button variant="ghost" onClick={() => setShowDetailModal(false)}>
              Fermer
            </Button>
          </div>
        }
      >
        {loadingStudents ? (
          <div className="text-center py-8 text-gray-400">
            <p>Chargement des élèves...</p>
          </div>
        ) : classStudents.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <p>Aucun élève inscrit dans cette classe.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gray-50 text-slate-600 font-semibold border-b">
                  <th className="text-left px-4 py-2.5">Matricule</th>
                  <th className="text-left px-4 py-2.5">Nom</th>
                  <th className="text-left px-4 py-2.5">Prénom</th>
                  <th className="text-center px-4 py-2.5">Genre</th>
                  <th className="text-right px-4 py-2.5">Téléphone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {classStudents.map((s, i) => (
                  <tr key={s.id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                    <td className="px-4 py-2 font-mono text-slate-500">{s.matricule}</td>
                    <td className="px-4 py-2 text-slate-900 font-bold">{s.last_name}</td>
                    <td className="px-4 py-2 text-slate-700">{s.first_name}</td>
                    <td className="px-4 py-2 text-center">{s.gender || '—'}</td>
                    <td className="px-4 py-2 text-right font-mono text-slate-600">{s.phone || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {viewingClass && (
          <div className="mt-4 pt-3 border-t border-gray-200 flex justify-between text-xs text-gray-500">
            <span>Effectif total : {classStudents.length} élève(s)</span>
            <span>Professeur principal : {viewingClass.main_teacher_name || 'Non assigné'}</span>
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

