import React, { useState, useEffect } from 'react';
import type { Staff, Subject, Class, TimetableEntry } from '../../types';

export const TeachersPage: React.FC = () => {
  const [teachers, setTeachers] = useState<Staff[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState<Staff | null>(null);
  const [teacherDetails, setTeacherDetails] = useState<{
    teacher: Staff;
    subjects: Subject[];
    classes: Class[];
    schedule: TimetableEntry[];
  } | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    id: '',
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    specialty: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      if (window.campusAPI?.teacher) {
        const res = await window.campusAPI.teacher.getAll();
        const data = Array.isArray(res) ? res : (res as any)?.data;
        if (data) {
          setTeachers(data);
        }
      } else if (window.campusAPI?.staff) {
        const res = await window.campusAPI.staff.getAll();
        const data = Array.isArray(res) ? res : (res as any)?.data;
        if (data) {
          setTeachers(data.filter((s: Staff) => s.function === 'Enseignant'));
        }
      }

      if (window.campusAPI?.class) {
        const resCls = await window.campusAPI.class.getAll();
        const data = Array.isArray(resCls) ? resCls : (resCls as any)?.data;
        if (data) setClasses(data);
      }

      if (window.campusAPI?.subject) {
        const resSub = await window.campusAPI.subject.getAll();
        const data = Array.isArray(resSub) ? resSub : (resSub as any)?.data;
        if (data) setSubjects(data);
      }
    } catch (err) {
      console.error('Error loading teachers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenAdd = (teacher?: Staff) => {
    if (teacher) {
      setFormData({
        id: teacher.id,
        first_name: teacher.first_name,
        last_name: teacher.last_name,
        phone: teacher.phone || '',
        email: teacher.email || '',
        specialty: teacher.specialty || '',
      });
    } else {
      setFormData({
        id: '',
        first_name: '',
        last_name: '',
        phone: '',
        email: '',
        specialty: '',
      });
    }
    setShowAddModal(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.first_name || !formData.last_name) return;

    try {
      if (formData.id) {
        await window.campusAPI?.staff.update({
          id: formData.id,
          first_name: formData.first_name,
          last_name: formData.last_name,
          function: 'Enseignant',
          phone: formData.phone,
          email: formData.email,
          specialty: formData.specialty,
        });
      } else {
        await window.campusAPI?.staff.create({
          first_name: formData.first_name,
          last_name: formData.last_name,
          function: 'Enseignant',
          phone: formData.phone,
          email: formData.email,
          specialty: formData.specialty,
        });
      }
      setShowAddModal(false);
      loadData();
    } catch (err) {
      console.error('Failed to save teacher:', err);
    }
  };

  const handleViewDetails = async (teacher: Staff) => {
    setSelectedTeacher(teacher);
    try {
      if (window.campusAPI?.teacher) {
        const res = await window.campusAPI.teacher.getDetails(teacher.id) as {
          success: boolean;
          data: {
            teacher: Staff;
            subjects: Subject[];
            classes: Class[];
            schedule: TimetableEntry[];
          };
        };
        if (res.success) {
          setTeacherDetails(res.data);
        }
      } else {
        const teacherSubs = subjects.filter(s => s.teacher_id === teacher.id);
        const classIds = Array.from(new Set(teacherSubs.map(s => s.class_id)));
        const teacherCls = classes.filter(c => classIds.includes(c.id) || c.main_teacher_id === teacher.id);
        setTeacherDetails({
          teacher,
          subjects: teacherSubs,
          classes: teacherCls,
          schedule: [],
        });
      }
    } catch (err) {
      console.error('Error fetching teacher details:', err);
    }
  };

  const specialties = Array.from(new Set(teachers.map(t => t.specialty).filter(Boolean))) as string[];

  const filteredTeachers = teachers.filter(t => {
    const matchesSearch = `${t.first_name} ${t.last_name} ${t.matricule} ${t.email || ''}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    const matchesSpecialty = specialtyFilter ? t.specialty === specialtyFilter : true;
    return matchesSearch && matchesSpecialty;
  });

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Corps Enseignant</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestion des professeurs, affectations aux matières, classes et emplois du temps
          </p>
        </div>

        <button
          onClick={() => handleOpenAdd()}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-campus-blue text-white rounded-lg hover:bg-slate-800 transition-colors shadow-sm text-sm font-medium cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Ajouter un enseignant
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <svg className="w-6 h-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Enseignants</p>
            <p className="text-2xl font-bold text-slate-800">{teachers.length}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <svg className="w-6 h-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Matières Enseignées</p>
            <p className="text-2xl font-bold text-slate-800">{subjects.length}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <svg className="w-6 h-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Professeurs Principaux</p>
            <p className="text-2xl font-bold text-slate-800">
              {classes.filter(c => c.main_teacher_id).length} / {classes.length}
            </p>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            placeholder="Rechercher par nom, matricule..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <svg className="w-4 h-4 text-slate-400 absolute left-3 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Toutes les spécialités</option>
            {specialties.map(spec => (
              <option key={spec} value={spec}>{spec}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">Chargement des enseignants...</div>
        ) : filteredTeachers.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-semibold text-slate-700">Aucun enseignant trouvé</p>
            <p className="text-sm text-slate-400 mt-1">Ajoutez votre premier professeur pour commencer</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Enseignant</th>
                  <th className="px-6 py-3.5">Matricule</th>
                  <th className="px-6 py-3.5">Spécialité</th>
                  <th className="px-6 py-3.5">Contact</th>
                  <th className="px-6 py-3.5 text-center">Matières</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeachers.map((t) => {
                  const teacherSubs = subjects.filter(s => s.teacher_id === t.id);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                            {t.first_name[0]}{t.last_name[0]}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800">{t.first_name} {t.last_name}</p>
                            <p className="text-xs text-slate-400">{t.email || 'Pas d\'email'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-slate-600">
                        {t.matricule}
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-md">
                          {t.specialty || 'Généraliste'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600">
                        {t.phone || '—'}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700">
                          {teacherSubs.length} matière(s)
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleViewDetails(t)}
                            className="px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          >
                            Dossier & Emploi
                          </button>
                          <button
                            onClick={() => handleOpenAdd(t)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          >
                            Modifier
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-bold text-slate-800">
                {formData.id ? 'Modifier l\'enseignant' : 'Ajouter un nouvel enseignant'}
              </h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Prénom *</label>
                  <input
                    type="text"
                    required
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nom *</label>
                  <input
                    type="text"
                    required
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Spécialité / Matière principale</label>
                <input
                  type="text"
                  placeholder="Ex: Mathématiques, Français, SVT, Anglais..."
                  value={formData.specialty}
                  onChange={(e) => setFormData({ ...formData, specialty: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Téléphone</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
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

      {/* Teacher Profile & Schedule Drawer */}
      {selectedTeacher && teacherDetails && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full p-6 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-base">
                  {selectedTeacher.first_name[0]}{selectedTeacher.last_name[0]}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    {selectedTeacher.first_name} {selectedTeacher.last_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Matricule : {selectedTeacher.matricule} · Spécialité : {selectedTeacher.specialty || 'Général'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedTeacher(null)}
                className="text-slate-400 hover:text-slate-600 text-2xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Matières & Classes */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                Matières attribuées & Classes
              </h3>
              {teacherDetails.subjects.length === 0 ? (
                <p className="text-xs text-slate-400 italic">Aucune matière n'est actuellement assignée à cet enseignant.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {teacherDetails.subjects.map(s => (
                    <div key={s.id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                      <p className="font-bold text-slate-800">{s.name}</p>
                      <p className="text-slate-500 mt-0.5">Classe : {s.class_name || 'Non spécifiée'} · Coeff : {s.coefficient}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Emploi du temps */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                Horaires de cours hebdomadaires
              </h3>
              {teacherDetails.schedule.length === 0 ? (
                <p className="text-xs text-slate-400 italic">Aucun cours planifié dans l'emploi du temps.</p>
              ) : (
                <div className="space-y-2">
                  {teacherDetails.schedule.map(t => (
                    <div key={t.id} className="flex items-center justify-between p-2.5 bg-blue-50/60 border border-blue-100 rounded-lg text-xs">
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-blue-800 w-20">{t.day_of_week}</span>
                        <span className="text-slate-700 font-medium">{t.start_time} - {t.end_time}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-slate-800">{t.subject_name} ({t.class_name})</span>
                        {t.room && <span className="text-slate-400 ml-2">Salle: {t.room}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t">
              <button
                onClick={() => setSelectedTeacher(null)}
                className="px-4 py-2 text-sm bg-slate-800 text-white rounded-lg hover:bg-slate-700 cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
