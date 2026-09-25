import React, { useState, useEffect } from 'react';
import type { Student, Class, School } from '../../types';
import { generateAccessCardPdf, generateBatchCardsPdf, type CardModel, type CardData, type IdentiteCardCustomization } from '../../services/access-card-generator';

interface GuardianInfo {
  relationship?: string | null;
  phone?: string | null;
}

interface CardCustomization {
  card?: IdentiteCardCustomization;
}

export const CardsPage: React.FC = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [school, setSchool] = useState<School | null>(null);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedModel, setSelectedModel] = useState<CardModel>('moderne');
  const [loading, setLoading] = useState(true);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [customization, setCustomization] = useState<CardCustomization | null>(null);
  const [guardian, setGuardian] = useState<GuardianInfo | null>(null);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        if (window.campusAPI?.school) {
          const resS = await window.campusAPI.school.get();
          const dataS = (resS && 'data' in resS) ? (resS as any).data : resS;
          if (dataS) setSchool(dataS);
        }

        if (window.campusAPI?.class) {
          const resC = await window.campusAPI.class.getAll();
          const dataC = Array.isArray(resC) ? resC : (resC as any)?.data;
          if (dataC && dataC.length > 0) {
            setClasses(dataC);
            setSelectedClassId(dataC[0].id);
          }
        }

        if (window.campusAPI?.student) {
          const resSt = await window.campusAPI.student.getAll();
          const dataSt = Array.isArray(resSt) ? resSt : (resSt as any)?.data;
          if (dataSt && dataSt.length > 0) {
            setStudents(dataSt);
            setSelectedStudentId(dataSt[0].id);
          }
        }

        try {
          const cust = await window.campusAPI?.settings?.documentCustomization?.get() as CardCustomization | undefined;
          if (cust) setCustomization(cust);
        } catch { /* personnalisations absentes : valeurs par défaut */ }
      } catch (err) {
        console.error('Error loading cards data:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  // Chargement du tuteur pour les champs « Lien de Parenté / Tél du Parent »
  useEffect(() => {
    const st = students.find((s) => s.id === selectedStudentId);
    const sid = st?.guardian_id;
    if (!sid) {
      setGuardian(null);
      return;
    }
    (async () => {
      try {
        const g = await window.campusAPI?.guardians?.get(sid) as GuardianInfo | undefined;
        setGuardian(g ?? null);
      } catch {
        setGuardian(null);
      }
    })();
  }, [selectedStudentId, students]);

  const classStudents = students.filter(s => !selectedClassId || s.class_id === selectedClassId);
  const currentStudent = students.find(s => s.id === selectedStudentId) || classStudents[0] || students[0];
  const currentClass = classes.find(c => c.id === (currentStudent?.class_id || selectedClassId));
  const cardCustom = customization?.card ?? {};
  const cardBg = cardCustom.colors?.background || '#C9E8F5';
  const cardAccent = cardCustom.colors?.accent || '#1D6FB8';
  const cardTitleColor = cardCustom.colors?.title || '#D01F26';

  const buildCardData = (student: Student): CardData => {
    const cls = classes.find(c => c.id === student.class_id);
    return {
      school: {
        name: school?.name || 'Établissement Campus360',
        address: school?.address || 'N\'Djamena, Tchad',
        phone: school?.phone || '+235 66 00 00 00',
        logo: school?.logo_path || undefined,
        stamp: school?.stamp_path || undefined,
      },
      student: {
        lastName: student.last_name,
        firstName: student.first_name,
        class: cls?.name || 'Classe A',
        matricule: student.matricule,
        photo: student.photo_path || undefined,
        gender: student.gender,
        dateOfBirth: student.date_of_birth,
      },
      academicYear: school?.academic_year || '2024-2025',
      model: selectedModel,
      placeOfBirth: student.address || undefined,
      guardianRelationship: guardian?.relationship || undefined,
      guardianPhone: guardian?.phone || undefined,
      customization: customization?.card,
    };
  };

  const handleDownloadSinglePdf = async () => {
    if (!currentStudent) return;
    setGeneratingPdf(true);
    try {
      const data = buildCardData(currentStudent);
      const buffer = await generateAccessCardPdf(data);
      if (buffer) {
        const blob = new Blob([buffer as any], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `carte-scolaire-${currentStudent.matricule}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Error generating card PDF:', err);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadBatchClassPdf = async () => {
    if (classStudents.length === 0) return;
    setGeneratingPdf(true);
    try {
      const batchData = classStudents.map(s => buildCardData(s));
      const buffer = await generateBatchCardsPdf(batchData, selectedModel);
      if (buffer) {
        const blob = new Blob([buffer as any], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cartes-scolaires-${currentClass?.name || 'classe'}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Error generating batch card PDF:', err);
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Cartes Scolaires d'Élèves</h1>
          <p className="text-sm text-slate-500 mt-1">
            Génération, prévisualisation en direct et impression de badges d'accès avec QR code sécurisé
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleDownloadBatchClassPdf}
            disabled={generatingPdf || classStudents.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors shadow-sm text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Imprimer la classe entière ({classStudents.length} cartes)
          </button>
        </div>
      </div>

      {/* Model Selection Bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
          1. Choisissez un modèle de carte scolaire :
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Model 0: Identité Scolaire (recto/verso) */}
          <div
            onClick={() => setSelectedModel('identite')}
            className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
              selectedModel === 'identite'
                ? 'border-sky-600 bg-sky-50/50 shadow-md ring-2 ring-sky-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-sm text-slate-800">Carte d'Identité Scolaire</span>
              {selectedModel === 'identite' && <span className="text-sky-600 font-bold text-sm">✓ Actif</span>}
            </div>
            <p className="text-xs text-slate-500">
              Modèle national recto/verso : en-tête bilingue FR/AR, drapeau, photo à droite, champs tuteur, cachet et mention de validité. Personnalisable dans Paramètres.
            </p>
          </div>

          {/* Model 1: Moderne */}
          <div
            onClick={() => setSelectedModel('moderne')}
            className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
              selectedModel === 'moderne'
                ? 'border-blue-600 bg-blue-50/50 shadow-md ring-2 ring-blue-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-sm text-slate-800">Modèle Moderne</span>
              {selectedModel === 'moderne' && <span className="text-blue-600 font-bold text-sm">✓ Actif</span>}
            </div>
            <p className="text-xs text-slate-500">
              En-tête bleu nuit épuré, bande émeraude, QR code net et mise en page contemporaine.
            </p>
          </div>

          {/* Model 2: Classique */}
          <div
            onClick={() => setSelectedModel('classique')}
            className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
              selectedModel === 'classique'
                ? 'border-amber-600 bg-amber-50/50 shadow-md ring-2 ring-amber-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-sm text-slate-800">Modèle Classique</span>
              {selectedModel === 'classique' && <span className="text-amber-600 font-bold text-sm">✓ Actif</span>}
            </div>
            <p className="text-xs text-slate-500">
              Bordure double institutionnelle, sceau officiel et typographie académique traditionnelle.
            </p>
          </div>

          {/* Model 3: Élégant */}
          <div
            onClick={() => setSelectedModel('elegant')}
            className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
              selectedModel === 'elegant'
                ? 'border-indigo-600 bg-indigo-50/50 shadow-md ring-2 ring-indigo-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-sm text-slate-800">Modèle Élégant</span>
              {selectedModel === 'elegant' && <span className="text-indigo-600 font-bold text-sm">✓ Actif</span>}
            </div>
            <p className="text-xs text-slate-500">
              Bandeau latéral bleu sombre rehaussé d'un liséré doré, badge de classe distinctif.
            </p>
          </div>
        </div>
      </div>

      {/* Filter Selection and Interactive Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Controls */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
            2. Sélectionner l'élève :
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Classe :</label>
            <select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                const firstInClass = students.find(s => s.class_id === e.target.value);
                if (firstInClass) setSelectedStudentId(firstInClass.id);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
            >
              {classes.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Élève :</label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
            >
              {classStudents.map(s => (
                <option key={s.id} value={s.id}>
                  {s.last_name.toUpperCase()} {s.first_name} ({s.matricule})
                </option>
              ))}
            </select>
          </div>

          <div className="pt-4 border-t space-y-3">
            <button
              onClick={handleDownloadSinglePdf}
              disabled={generatingPdf || !currentStudent}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-campus-blue text-white rounded-lg hover:bg-slate-800 transition-colors shadow-sm text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              {generatingPdf ? 'Génération...' : 'Télécharger cette carte (PDF)'}
            </button>
          </div>
        </div>

        {/* Right: Live Interactive Card Preview */}
        <div className="lg:col-span-2 bg-slate-100 p-8 rounded-xl border border-slate-200 flex flex-col items-center justify-center">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4">
            Aperçu réel de la carte scolaire (Format Carte Bancaire standard 85.6 x 54 mm)
          </p>

          {currentStudent ? (
            selectedModel === 'identite' ? (
              <div className="flex flex-col xl:flex-row items-center justify-center gap-6">
                {/* RECTO */}
                <div className="w-[370px] h-[233px] rounded-lg shadow-xl relative select-none overflow-hidden border-2 border-slate-800" style={{ backgroundColor: cardBg }}>
                  {/* En-tête blanc */}
                  <div className="absolute top-0 left-0 right-0 h-[52px] bg-white border-b border-slate-300 flex items-center gap-2 px-2">
                    <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-600 shrink-0">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3" />
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0 text-center">
                      <p className="text-[11px] font-bold text-slate-900 truncate">
                        {cardCustom.headerFr || school?.name || 'ÉTABLISSEMENT'}
                      </p>
                      {cardCustom.headerAr && <p className="text-[10px] text-slate-800 truncate" dir="rtl">{cardCustom.headerAr}</p>}
                    </div>
                    {cardCustom.showFlag !== false && (
                      <div className="flex w-[26px] h-[19px] border border-slate-700 shrink-0">
                        <div className="flex-1" style={{ backgroundColor: '#002B7F' }}></div>
                        <div className="flex-1" style={{ backgroundColor: '#FECB00' }}></div>
                        <div className="flex-1" style={{ backgroundColor: '#C60C30' }}></div>
                      </div>
                    )}
                  </div>

                  {/* Titre encadré */}
                  <div className="absolute top-[58px] left-1/2 -translate-x-1/2 bg-white border-2 border-slate-800 px-2 py-0.5">
                    <p className="text-[12px] font-extrabold tracking-wide" style={{ color: cardTitleColor }}>
                      {cardCustom.cardTitle || "CARTE D'IDENTITÉ SCOLAIRE"}
                    </p>
                  </div>

                  {/* Champs */}
                  <div className="absolute top-[76px] left-2 right-[118px] text-[10.5px] leading-[15px] font-bold text-slate-900">
                    <p>Nom:<span className="ml-1">{currentStudent.last_name.toUpperCase()}</span></p>
                    <p>Prénoms:<span className="ml-1">{currentStudent.first_name}</span></p>
                    <p>Date de Naissance:<span className="ml-1" style={{ color: cardTitleColor }}>{currentStudent.date_of_birth || '-'}</span></p>
                    <p>lieu de Naissance:<span className="ml-1">{currentStudent.address || '-'}</span></p>
                    <p>classe:<span className="ml-1" style={{ color: cardAccent }}>{currentClass?.name || '-'}</span></p>
                    <p>Matricule:<span className="ml-1" style={{ color: cardAccent }}>{currentStudent.matricule}</span></p>
                    <p>Lien de Parenté:<span className="ml-1">{guardian?.relationship || 'Père'}</span></p>
                    <p>Tél du Parent:<span className="ml-1">{guardian?.phone || '-'}</span></p>
                  </div>

                  {/* Photo */}
                  <div className="absolute top-[76px] right-2 w-[104px] h-[118px] bg-white border-2 border-slate-800 flex items-center justify-center overflow-hidden">
                    {currentStudent.photo_path ? (
                      <img src={currentStudent.photo_path} alt="photo" className="w-full h-full object-cover" />
                    ) : (
                      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-300">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    )}
                  </div>
                  <p className="absolute bottom-[6px] right-2 w-[104px] text-center text-[9px] font-bold text-slate-900">
                    {school?.academic_year || '2024-2025'}
                  </p>
                </div>

                {/* VERSO */}
                <div className="w-[370px] h-[233px] rounded-lg shadow-xl relative select-none overflow-hidden border-2 border-slate-800" style={{ backgroundColor: cardBg }}>
                  <div className="absolute top-2 left-3">
                    <p className="text-[13px] font-extrabold text-slate-900">{cardCustom.directorTitle || 'Le Directeur'}</p>
                    <p className="text-[12px] font-bold text-slate-900">{cardCustom.directorPhones || school?.phone || ''}</p>
                  </div>

                  <div className="absolute top-2 right-2 w-14 h-14 rounded-full bg-white border border-slate-300 flex items-center justify-center text-slate-600">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3" />
                    </svg>
                  </div>

                  <div className="absolute top-[52px] left-4 w-16 h-16 rounded-full border-2 border-dashed border-purple-400 flex items-center justify-center text-[8px] text-purple-500 text-center">
                    Cachet &<br />signature
                  </div>

                  <div className="absolute top-[62px] left-1/2 -translate-x-1/2 text-center">
                    <p className="text-[22px] font-extrabold" style={{ color: cardTitleColor }}>
                      {cardCustom.schoolTypeLabel || (school?.type === 'LYCEE' ? 'Lycée' : 'Collège')}
                    </p>
                    <p className="text-[15px] font-extrabold mt-1" style={{ color: cardAccent }}>
                      Année Scolaire: {school?.academic_year || '2024-2025'}
                    </p>
                    <p className="text-[12px] font-bold text-slate-900 mt-2">
                      {cardCustom.quartier || school?.address || ''}
                    </p>
                    {cardCustom.bp && <p className="text-[12px] font-bold text-slate-900">BP:{cardCustom.bp}</p>}
                  </div>

                  <div className="absolute bottom-1 left-2 right-2 text-center">
                    <p className="text-[8.5px] text-slate-900 leading-tight">
                      {cardCustom.validityFr || "Cette carte signée et cachetée est valable pour une Année scolaire et ne peut être utilisée que par l'élève."}
                    </p>
                    {cardCustom.validityAr && <p className="text-[9px] font-bold text-slate-900" dir="rtl">{cardCustom.validityAr}</p>}
                  </div>
                </div>
              </div>
            ) : (
            <div className="w-[380px] h-[230px] rounded-xl shadow-xl overflow-hidden border border-slate-300 relative select-none transition-all">
              {/* MODÈLE MODERNE PREVIEW */}
              {selectedModel === 'moderne' && (
                <div className="w-full h-full bg-white flex flex-col justify-between p-3.5 relative">
                  {/* Top Bar */}
                  <div className="absolute top-0 left-0 right-0 h-14 bg-[#1B2A4A] px-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-white tracking-wider">
                        {(school?.name || 'CAMPUS360 ÉTABLISSEMENT').toUpperCase()}
                      </p>
                      <p className="text-[10px] text-slate-300">CARTE D'IDENTITÉ SCOLAIRE</p>
                    </div>
                    <div className="w-8 h-8 rounded bg-white/10 flex items-center justify-center text-xs font-bold text-white">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3" />
                      </svg>
                    </div>
                  </div>

                  <div className="absolute top-14 left-0 right-0 h-1 bg-emerald-500"></div>

                  {/* Card Content */}
                  <div className="mt-14 pt-3 flex gap-3">
                    <div className="w-24 h-28 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-400">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </div>
                    <div className="flex-1 space-y-1 text-xs">
                      <div>
                        <p className="text-[9px] font-bold text-slate-400">NOM & PRÉNOM</p>
                        <p className="font-bold text-slate-800 text-sm">
                          {currentStudent.last_name.toUpperCase()} {currentStudent.first_name}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold text-slate-400">CLASSE</p>
                        <p className="font-bold text-emerald-600">{currentClass?.name || '6e A'}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold text-slate-400">MATRICULE</p>
                        <p className="font-mono font-bold text-slate-700">{currentStudent.matricule}</p>
                      </div>
                    </div>
                    <div className="w-16 h-16 bg-slate-50 border border-slate-200 rounded p-1 flex items-center justify-center">
                      <div className="w-full h-full bg-slate-800/10 flex items-center justify-center text-[10px] font-mono font-bold text-slate-600">
                        QR CODE
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="border-t border-slate-100 pt-1.5 flex justify-between items-center text-[10px] text-slate-500">
                    <span>Année : {school?.academic_year || '2024-2025'}</span>
                    <span className="font-semibold text-emerald-600">Valide</span>
                  </div>
                </div>
              )}

              {/* MODÈLE CLASSIQUE PREVIEW */}
              {selectedModel === 'classique' && (
                <div className="w-full h-full bg-[#FEFEFC] border-4 border-amber-700 p-2 flex flex-col justify-between relative">
                  <div className="border border-amber-600/40 p-2 h-full flex flex-col justify-between">
                    <div className="bg-slate-800 text-white py-1 px-3 rounded text-center">
                      <p className="text-xs font-bold tracking-wider">{(school?.name || 'ÉTABLISSEMENT SCOLAIRE').toUpperCase()}</p>
                      <p className="text-[9px] text-amber-400 italic">CARTE D'ÉLÈVE OFFICIELLE</p>
                    </div>

                    <div className="flex gap-3 items-center py-2">
                      <div className="w-20 h-24 bg-slate-100 border border-slate-300 rounded flex items-center justify-center text-slate-400">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                      </div>
                      <div className="flex-1 space-y-1 text-xs text-slate-800">
                        <p><span className="font-bold">Nom :</span> {currentStudent.last_name.toUpperCase()}</p>
                        <p><span className="font-bold">Prénom :</span> {currentStudent.first_name}</p>
                        <p><span className="font-bold">Classe :</span> {currentClass?.name}</p>
                        <p><span className="font-bold">Matricule :</span> {currentStudent.matricule}</p>
                      </div>
                      <div className="w-14 h-14 border border-slate-300 rounded flex items-center justify-center text-[9px] font-mono text-slate-500">
                        QR
                      </div>
                    </div>

                    <div className="text-center text-[9px] font-bold text-amber-700 border-t border-amber-600/30 pt-1">
                      Année Académique : {school?.academic_year || '2024-2025'}
                    </div>
                  </div>
                </div>
              )}

              {/* MODÈLE ÉLÉGANT PREVIEW */}
              {selectedModel === 'elegant' && (
                <div className="w-full h-full bg-slate-50 flex relative overflow-hidden">
                  {/* Left Navy Column */}
                  <div className="w-28 bg-[#141E37] p-2.5 flex flex-col items-center justify-between text-white border-r-2 border-amber-500">
                    <div className="w-18 h-22 rounded bg-white/10 border border-white/20 flex items-center justify-center text-white/40">
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </div>
                    <div className="w-full py-0.5 bg-amber-500 text-white rounded text-[10px] font-bold text-center">
                      {currentClass?.name}
                    </div>
                  </div>

                  {/* Right Info Section */}
                  <div className="flex-1 p-3.5 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-900 leading-tight">
                        {school?.name || 'CAMPUS360 ÉTABLISSEMENT'}
                      </p>
                      <p className="text-[9px] text-slate-400 font-semibold mt-0.5">CARTE SCOLAIRE</p>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div>
                        <p className="text-[8px] font-bold text-slate-400 uppercase">Élève</p>
                        <p className="font-bold text-slate-800 text-xs">
                          {currentStudent.last_name.toUpperCase()} {currentStudent.first_name}
                        </p>
                      </div>
                      <div>
                        <p className="text-[8px] font-bold text-slate-400 uppercase">Matricule</p>
                        <p className="font-mono font-bold text-slate-700 text-xs">{currentStudent.matricule}</p>
                      </div>
                      <div>
                        <p className="text-[8px] font-bold text-slate-400 uppercase">Année Scolaire</p>
                        <p className="font-semibold text-slate-600 text-[11px]">{school?.academic_year || '2024-2025'}</p>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <div className="w-12 h-12 bg-slate-200 rounded flex items-center justify-center text-[8px] font-mono text-slate-600">
                        QR
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            )
          ) : (
            <p className="text-slate-400 text-sm">Veuillez sélectionner un élève</p>
          )}
        </div>
      </div>
    </div>
  );
};
