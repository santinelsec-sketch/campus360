import React, { useState, useEffect } from 'react';
import type { TimetableEntry, Class, Subject, Staff } from '../../types';

const DAYS_OF_WEEK = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const;
const TIME_SLOTS = [
  '07:30', '08:30', '09:30', '10:30', '11:30',
  '12:30', '13:30', '14:30', '15:30', '16:30', '17:30'
];

const SUBJECT_COLORS = [
  'bg-blue-100 text-blue-800 border-blue-200',
  'bg-emerald-100 text-emerald-800 border-emerald-200',
  'bg-purple-100 text-purple-800 border-purple-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-rose-100 text-rose-800 border-rose-200',
  'bg-indigo-100 text-indigo-800 border-indigo-200',
  'bg-teal-100 text-teal-800 border-teal-200',
  'bg-orange-100 text-orange-800 border-orange-200',
];

export const TimetablePage: React.FC = () => {
  const [viewMode, setViewMode] = useState<'class' | 'teacher'>('class');
  const [classes, setClasses] = useState<Class[]>([]);
  const [teachers, setTeachers] = useState<Staff[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [timetableEntries, setTimetableEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  const [formData, setFormData] = useState<{
    id?: string;
    class_id: string;
    subject_id: string;
    teacher_id: string;
    day_of_week: 'Lundi' | 'Mardi' | 'Mercredi' | 'Jeudi' | 'Vendredi' | 'Samedi';
    start_time: string;
    end_time: string;
    room: string;
  }>({
    class_id: '',
    subject_id: '',
    teacher_id: '',
    day_of_week: 'Lundi',
    start_time: '08:00',
    end_time: '10:00',
    room: 'Salle 1',
  });

  // Load initial dropdowns
  useEffect(() => {
    const init = async () => {
      try {
        if (window.campusAPI?.class) {
          const resC = await window.campusAPI.class.getAll();
          const dataC = Array.isArray(resC) ? resC : (resC as any)?.data;
          if (dataC && dataC.length > 0) {
            setClasses(dataC);
            setSelectedClassId(dataC[0].id);
            setFormData(prev => ({ ...prev, class_id: dataC[0].id }));
          }
        }

        if (window.campusAPI?.teacher) {
          const resT = await window.campusAPI.teacher.getAll();
          const dataT = Array.isArray(resT) ? resT : (resT as any)?.data;
          if (dataT && dataT.length > 0) {
            setTeachers(dataT);
            setSelectedTeacherId(dataT[0].id);
          }
        }

        if (window.campusAPI?.subject) {
          const resS = await window.campusAPI.subject.getAll();
          const dataS = Array.isArray(resS) ? resS : (resS as any)?.data;
          if (dataS) setSubjects(dataS);
        }
      } catch (err) {
        console.error('Error initializing timetable dependencies:', err);
      }
    };
    init();
  }, []);

  // Load timetable entries when selection changes
  const loadTimetable = async () => {
    setLoading(true);
    try {
      if (viewMode === 'class' && selectedClassId && window.campusAPI?.timetable) {
        const res = await window.campusAPI.timetable.getByClass(selectedClassId);
        const data = Array.isArray(res) ? res : (res as any)?.data;
        setTimetableEntries(data || []);
      } else if (viewMode === 'teacher' && selectedTeacherId && window.campusAPI?.timetable) {
        const res = await window.campusAPI.timetable.getByTeacher(selectedTeacherId);
        const data = Array.isArray(res) ? res : (res as any)?.data;
        setTimetableEntries(data || []);
      }
    } catch (err) {
      console.error('Error loading timetable:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimetable();
  }, [viewMode, selectedClassId, selectedTeacherId]);

  const handleOpenAdd = (day?: 'Lundi' | 'Mardi' | 'Mercredi' | 'Jeudi' | 'Vendredi' | 'Samedi', time?: string) => {
    const classSubs = subjects.filter(s => s.class_id === (selectedClassId || classes[0]?.id));
    setConflictWarning(null);
    setFormData({
      class_id: selectedClassId || classes[0]?.id || '',
      subject_id: classSubs[0]?.id || subjects[0]?.id || '',
      teacher_id: classSubs[0]?.teacher_id || '',
      day_of_week: day || 'Lundi',
      start_time: time || '08:00',
      end_time: time ? `${parseInt(time.split(':')[0], 10) + 2}:00`.padStart(5, '0') : '10:00',
      room: 'Salle 1',
    });
    setShowAddModal(true);
  };

  const handleSubjectChange = (subjId: string) => {
    const sub = subjects.find(s => s.id === subjId);
    setFormData(prev => ({
      ...prev,
      subject_id: subjId,
      teacher_id: sub?.teacher_id || prev.teacher_id,
    }));
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.class_id || !formData.subject_id || !formData.start_time || !formData.end_time) return;

    try {
      // Conflict check
      if (window.campusAPI?.timetable) {
        const conflictRes = await window.campusAPI.timetable.checkConflicts({
          teacher_id: formData.teacher_id || undefined,
          room: formData.room || undefined,
          day_of_week: formData.day_of_week,
          start_time: formData.start_time,
          end_time: formData.end_time,
        });

        if (conflictRes.hasConflicts) {
          setConflictWarning(conflictRes.conflicts.join(' '));
          return;
        }

        await window.campusAPI.timetable.create(formData);
        setShowAddModal(false);
        loadTimetable();
      }
    } catch (err) {
      console.error('Error creating timetable slot:', err);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (!window.confirm('Supprimer ce créneau d\'emploi du temps ?')) return;
    try {
      if (window.campusAPI?.timetable) {
        await window.campusAPI.timetable.delete(id);
        loadTimetable();
      }
    } catch (err) {
      console.error('Error deleting timetable slot:', err);
    }
  };

  const getColorForSubject = (subjectName: string) => {
    let hash = 0;
    for (let i = 0; i < subjectName.length; i++) {
      hash = subjectName.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % SUBJECT_COLORS.length;
    return SUBJECT_COLORS[index];
  };

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Emploi du Temps</h1>
          <p className="text-sm text-slate-500 mt-1">
            Planning hebdomadaire interactif par classe ou par enseignant avec détection de conflits
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-slate-300 text-slate-700 bg-white rounded-lg hover:bg-slate-50 transition-colors text-sm font-medium cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            Imprimer l'emploi du temps
          </button>

          <button
            onClick={() => handleOpenAdd()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-campus-blue text-white rounded-lg hover:bg-slate-800 transition-colors shadow-sm text-sm font-medium cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Ajouter un cours
          </button>
        </div>
      </div>

      {/* Mode Switcher & Selector */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="flex items-center bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setViewMode('class')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              viewMode === 'class' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            🏫 Vue par Classe
          </button>
          <button
            onClick={() => setViewMode('teacher')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              viewMode === 'teacher' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            👨‍🏫 Vue par Enseignant
          </button>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {viewMode === 'class' ? (
            <div className="flex items-center gap-2 w-full">
              <span className="text-xs font-semibold text-slate-600">Classe :</span>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
              >
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-2 w-full">
              <span className="text-xs font-semibold text-slate-600">Enseignant :</span>
              <select
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
              >
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>{t.first_name} {t.last_name} ({t.specialty || 'Général'})</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Weekly Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-slate-400">Chargement de l'emploi du temps...</div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[800px]">
              {/* Header Days */}
              <div className="grid grid-cols-6 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 text-center">
                {DAYS_OF_WEEK.map(day => (
                  <div key={day} className="py-3 px-2 border-r border-slate-200 last:border-r-0 flex items-center justify-between">
                    <span className="mx-auto">{day}</span>
                    <button
                      onClick={() => handleOpenAdd(day)}
                      title={`Ajouter un cours le ${day}`}
                      className="text-slate-400 hover:text-blue-600 text-sm font-bold px-1.5 py-0.5 rounded hover:bg-slate-200 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>

              {/* Day Columns */}
              <div className="grid grid-cols-6 divide-x divide-slate-200 min-h-[500px] bg-slate-50/20">
                {DAYS_OF_WEEK.map(day => {
                  const dayEntries = timetableEntries.filter(e => e.day_of_week === day);

                  return (
                    <div key={day} className="p-2 space-y-2.5">
                      {dayEntries.length === 0 ? (
                        <div
                          onClick={() => handleOpenAdd(day)}
                          className="h-32 border-2 border-dashed border-slate-200 rounded-lg flex flex-col items-center justify-center text-slate-400 hover:border-blue-400 hover:text-blue-500 hover:bg-blue-50/30 transition-all cursor-pointer p-2 text-center"
                        >
                          <span className="text-lg mb-1">+</span>
                          <span className="text-[11px]">Ajouter un cours</span>
                        </div>
                      ) : (
                        dayEntries.map(entry => (
                          <div
                            key={entry.id}
                            className={`p-3 rounded-lg border shadow-xs relative group transition-all ${getColorForSubject(entry.subject_name || 'Matière')}`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-mono font-bold mb-1 opacity-80">
                              <span>{entry.start_time} - {entry.end_time}</span>
                              <button
                                onClick={() => handleDeleteEntry(entry.id)}
                                title="Supprimer"
                                className="opacity-0 group-hover:opacity-100 text-red-600 hover:text-red-800 transition-opacity font-bold text-xs cursor-pointer ml-1"
                              >
                                &times;
                              </button>
                            </div>

                            <p className="font-bold text-xs tracking-tight">
                              {entry.subject_name || 'Cours'}
                            </p>

                            <div className="text-[11px] mt-1.5 space-y-0.5 opacity-90">
                              {viewMode === 'class' ? (
                                <p className="truncate">👨‍🏫 {entry.teacher_name || 'Non assigné'}</p>
                              ) : (
                                <p className="truncate">🏫 Classe : {entry.class_name}</p>
                              )}
                              {entry.room && <p className="truncate text-[10px]">📍 {entry.room}</p>}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add Slot Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-bold text-slate-800">
                Planifier un créneau de cours
              </h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            {conflictWarning && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs flex items-start gap-2">
                <span className="font-bold text-base leading-none">⚠️</span>
                <div>
                  <p className="font-bold">Conflit d'emploi du temps détecté !</p>
                  <p className="mt-0.5">{conflictWarning}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveEntry} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Classe *</label>
                  <select
                    required
                    value={formData.class_id}
                    onChange={(e) => setFormData({ ...formData, class_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
                  >
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Jour *</label>
                  <select
                    required
                    value={formData.day_of_week}
                    onChange={(e) => setFormData({ ...formData, day_of_week: e.target.value as any })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
                  >
                    {DAYS_OF_WEEK.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Matière *</label>
                <select
                  required
                  value={formData.subject_id}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Sélectionner une matière</option>
                  {subjects
                    .filter(s => !formData.class_id || s.class_id === formData.class_id)
                    .map(s => (
                      <option key={s.id} value={s.id}>{s.name} (Coeff {s.coefficient})</option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Enseignant</label>
                <select
                  value={formData.teacher_id}
                  onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">-- Aucun enseignant assigné --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>{t.first_name} {t.last_name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Début *</label>
                  <input
                    type="time"
                    required
                    value={formData.start_time}
                    onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                    className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Fin *</label>
                  <input
                    type="time"
                    required
                    value={formData.end_time}
                    onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                    className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Salle</label>
                  <input
                    type="text"
                    placeholder="Salle 12"
                    value={formData.room}
                    onChange={(e) => setFormData({ ...formData, room: e.target.value })}
                    className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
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
                  Valider le cours
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
