import React, { useState, useEffect } from 'react';
import type { Subject, Class, Staff } from '../../types';

const DEFAULT_SUBJECT_TEMPLATES = [
  { name: 'Mathématiques', coefficient: 4 },
  { name: 'Français', coefficient: 4 },
  { name: 'Physique-Chimie', coefficient: 3 },
  { name: 'Sciences de la Vie et de la Terre (SVT)', coefficient: 3 },
  { name: 'Histoire-Géographie', coefficient: 2 },
  { name: 'Anglais', coefficient: 2 },
  { name: 'Éducation Civique et Morale (ECM)', coefficient: 1 },
  { name: 'Éducation Physique et Sportive (EPS)', coefficient: 2 },
  { name: 'Philosophie', coefficient: 3 },
  { name: 'Informatique', coefficient: 2 },
];

export const SubjectsPage: React.FC = () => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [teachers, setTeachers] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClassFilter, setSelectedClassFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchClassId, setBatchClassId] = useState('');
  const [batchSelected, setBatchSelected] = useState<Record<string, boolean>>({});

  // Single Subject Form
  const [formData, setFormData] = useState<{
    id?: string;
    name: string;
    coefficient: number;
    class_id: string;
    teacher_id: string;
  }>({
    name: '',
    coefficient: 2,
    class_id: '',
    teacher_id: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      if (window.campusAPI?.subject) {
        const res = await window.campusAPI.subject.getAll();
        const data = Array.isArray(res) ? res : (res as any)?.data;
        if (data) setSubjects(data);
      }

      if (window.campusAPI?.class) {
        const resCls = await window.campusAPI.class.getAll();
        const data = Array.isArray(resCls) ? resCls : (resCls as any)?.data;
        if (data) {
          setClasses(data);
          if (!batchClassId && data.length > 0) {
            setBatchClassId(data[0].id);
          }
        }
      }

      if (window.campusAPI?.teacher) {
        const resT = await window.campusAPI.teacher.getAll();
        const data = Array.isArray(resT) ? resT : (resT as any)?.data;
        if (data) setTeachers(data);
      } else if (window.campusAPI?.staff) {
        const resS = await window.campusAPI.staff.getAll();
        const data = Array.isArray(resS) ? resS : (resS as any)?.data;
        if (data) setTeachers(data.filter((s: Staff) => s.function === 'Enseignant'));
      }
    } catch (err) {
      console.error('Error loading subjects:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenAdd = (sub?: Subject) => {
    if (sub) {
      setFormData({
        id: sub.id,
        name: sub.name,
        coefficient: sub.coefficient,
        class_id: sub.class_id,
        teacher_id: sub.teacher_id || '',
      });
    } else {
      setFormData({
        name: '',
        coefficient: 2,
        class_id: selectedClassFilter || (classes[0]?.id || ''),
        teacher_id: '',
      });
    }
    setShowAddModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.class_id) return;

    try {
      if (formData.id) {
        await window.campusAPI?.subject.update({
          id: formData.id,
          name: formData.name,
          coefficient: Number(formData.coefficient) || 1,
          class_id: formData.class_id,
          teacher_id: formData.teacher_id || null,
        });
      } else {
        await window.campusAPI?.subject.create({
          name: formData.name,
          coefficient: Number(formData.coefficient) || 1,
          class_id: formData.class_id,
          teacher_id: formData.teacher_id || null,
        });
      }
      setShowAddModal(false);
      loadData();
    } catch (err) {
      console.error('Error saving subject:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette matière ? Les notes associées seront supprimées.')) return;
    try {
      await window.campusAPI?.subject.delete(id);
      loadData();
    } catch (err) {
      console.error('Error deleting subject:', err);
    }
  };

  const handleOpenBatch = () => {
    const initSelected: Record<string, boolean> = {};
    DEFAULT_SUBJECT_TEMPLATES.forEach(t => {
      initSelected[t.name] = true;
    });
    setBatchSelected(initSelected);
    setShowBatchModal(true);
  };

  const handleExecuteBatch = async () => {
    if (!batchClassId) return;

    const subjectsToCreate = DEFAULT_SUBJECT_TEMPLATES
      .filter(t => batchSelected[t.name])
      .map(t => ({
        name: t.name,
        coefficient: t.coefficient,
        class_id: batchClassId,
        teacher_id: null,
      }));

    try {
      if (window.campusAPI?.subject) {
        await window.campusAPI.subject.batchCreate(subjectsToCreate);
      }
      setShowBatchModal(false);
      loadData();
    } catch (err) {
      console.error('Error batch creating subjects:', err);
    }
  };

  const filteredSubjects = subjects.filter(s => {
    const matchClass = selectedClassFilter ? s.class_id === selectedClassFilter : true;
    const matchSearch = `${s.name} ${s.class_name || ''} ${s.teacher_name || ''}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    return matchClass && matchSearch;
  });

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Gestion des Matières</h1>
          <p className="text-sm text-slate-500 mt-1">
            Configuration des matières par classe, coefficients et affectation des enseignants
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenBatch}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors text-sm font-medium cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
            Modèle de matières par défaut
          </button>

          <button
            onClick={() => handleOpenAdd()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-campus-blue text-white rounded-lg hover:bg-slate-800 transition-colors shadow-sm text-sm font-medium cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Nouvelle matière
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <svg className="w-6 h-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Matières</p>
            <p className="text-2xl font-bold text-slate-800">{subjects.length}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <svg className="w-6 h-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Matières avec Enseignant</p>
            <p className="text-2xl font-bold text-slate-800">
              {subjects.filter(s => s.teacher_id).length} / {subjects.length}
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
            <svg className="w-6 h-6 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Coeff Moyen</p>
            <p className="text-2xl font-bold text-slate-800">
              {subjects.length > 0
                ? (subjects.reduce((sum, s) => sum + s.coefficient, 0) / subjects.length).toFixed(1)
                : '0'}
            </p>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            placeholder="Rechercher une matière, enseignant..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <svg className="w-4 h-4 text-slate-400 absolute left-3 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={selectedClassFilter}
            onChange={(e) => setSelectedClassFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Toutes les classes</option>
            {classes.map(cls => (
              <option key={cls.id} value={cls.id}>{cls.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">Chargement des matières...</div>
        ) : filteredSubjects.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-semibold text-slate-700">Aucune matière trouvée</p>
            <p className="text-sm text-slate-400 mt-1">Créez votre première matière ou utilisez le modèle par défaut</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Matière</th>
                  <th className="px-6 py-3.5">Classe</th>
                  <th className="px-6 py-3.5 text-center">Coefficient</th>
                  <th className="px-6 py-3.5">Enseignant Responsable</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubjects.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4 font-semibold text-slate-800 flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold">
                        {s.name.slice(0, 2).toUpperCase()}
                      </span>
                      {s.name}
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 text-xs font-semibold bg-slate-100 text-slate-700 rounded-md">
                        {s.class_name || 'Non spécifiée'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        Coeff. {s.coefficient}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {s.teacher_name ? (
                        <span className="font-medium text-slate-800 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                          {s.teacher_name}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Non assigné</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenAdd(s)}
                          className="px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                        >
                          Modifier
                        </button>
                        <button
                          onClick={() => handleDelete(s.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          Supprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-bold text-slate-800">
                {formData.id ? 'Modifier la matière' : 'Nouvelle matière'}
              </h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nom de la matière *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Mathématiques"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Classe *</label>
                  <select
                    required
                    value={formData.class_id}
                    onChange={(e) => setFormData({ ...formData, class_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="">Sélectionner une classe</option>
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Coefficient *</label>
                  <input
                    type="number"
                    min="1"
                    max="15"
                    step="1"
                    required
                    value={formData.coefficient}
                    onChange={(e) => setFormData({ ...formData, coefficient: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Enseignant assigné</label>
                <select
                  value={formData.teacher_id}
                  onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="">-- Aucun enseignant assigné --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.first_name} {t.last_name} {t.specialty ? `(${t.specialty})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-campus-blue text-white rounded-lg hover:bg-slate-800 cursor-pointer font-medium"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Generation Modal */}
      {showBatchModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-bold text-slate-800">
                Générer les matières par défaut
              </h2>
              <button
                onClick={() => setShowBatchModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Classe cible *</label>
                <select
                  value={batchClassId}
                  onChange={(e) => setBatchClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">Sélectionnez les matières à insérer :</label>
                <div className="max-h-56 overflow-y-auto space-y-1.5 border border-slate-200 rounded-lg p-2">
                  {DEFAULT_SUBJECT_TEMPLATES.map(item => (
                    <label key={item.name} className="flex items-center justify-between p-2 hover:bg-slate-50 rounded cursor-pointer text-xs">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={batchSelected[item.name] || false}
                          onChange={(e) => setBatchSelected({ ...batchSelected, [item.name]: e.target.checked })}
                          className="rounded text-blue-600"
                        />
                        <span className="font-semibold text-slate-800">{item.name}</span>
                      </div>
                      <span className="text-slate-500 font-mono">Coeff: {item.coefficient}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t">
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleExecuteBatch}
                className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer font-medium"
              >
                Générer pour cette classe
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
