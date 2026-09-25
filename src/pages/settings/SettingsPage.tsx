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
  FileUploader,
  useToast,
} from '../../components/ui';

interface SettingsPageProps {
  onNavigate?: (page: string) => void;
}

// ── Types ─────────────────────────────────────────────────────────────────

interface SchoolInfo {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  logo_path: string | null;
  stamp_path: string | null;
}

interface AcademicYear {
  id: string;
  school_id: string;
  year: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
}

interface Period {
  id: string;
  academic_year_id: string;
  name: string;
  start_date: string;
  end_date: string;
}

interface UserRecord {
  id: string;
  full_name: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
}

interface AuditLog {
  id: string;
  action: string;
  module: string;
  user_name: string;
  created_at: string;
}

interface SessionRecord {
  id: string;
  user_name: string;
  device: string;
  created_at: string;
}

interface SubscriptionInfo {
  id: string;
  pack: string;
  activated_at: string;
  expires_at: string;
  status: string;
}

interface BackupRecord {
  id: string;
  date: string;
  size: string;
}

interface BulletinSubjectGroupForm {
  label: string;
  subjects: string[];
}

interface BulletinCustomForm {
  headerLines: string[];
  titleTemplate: string;
  signatureTitle: string;
  signatureName: string;
  signaturePlace: string;
  groups: BulletinSubjectGroupForm[];
}

interface CardCustomForm {
  headerFr: string;
  headerAr: string;
  cardTitle: string;
  schoolTypeLabel: string;
  quartier: string;
  bp: string;
  directorTitle: string;
  directorPhones: string;
  validityFr: string;
  validityAr: string;
  showFlag: boolean;
  colors: {
    background: string;
    accent: string;
    title: string;
  };
}

const DEFAULT_BULLETIN_CUSTOM: BulletinCustomForm = {
  headerLines: [
    'RÉPUBLIQUE DU TCHAD',
    'MINISTÈRE DE L\'ÉDUCATION NATIONALE ET DE LA PROMOTION CIVIQUE',
    'DÉLÉGATION RÉGIONALE DE L\'ÉDUCATION NATIONALE',
    'INSPECTION DÉPARTEMENTALE DE L\'ÉDUCATION NATIONALE',
  ],
  titleTemplate: 'BULLETIN DE NOTES DU {period}',
  signatureTitle: 'Le Chef d\'Établissement',
  signatureName: '',
  signaturePlace: 'N\'Djamena',
  groups: [
    { label: 'Matières Littéraires', subjects: ['Français', 'Anglais', 'Arabe', 'Histoire-Géo', 'Philosophie'] },
    { label: 'Matières Scientifiques', subjects: ['Mathématiques', 'Physique-Chimie', 'SVT', 'Informatique'] },
    { label: 'Autres Matières', subjects: ['EPS', 'Dessin', 'Musique', 'Conduite'] },
  ],
};

const DEFAULT_CARD_CUSTOM: CardCustomForm = {
  headerFr: 'RÉPUBLIQUE DU TCHAD\nMINISTÈRE DE L\'ÉDUCATION NATIONALE',
  headerAr: 'جمهورية تشاد\nوزارة التربية الوطنية',
  cardTitle: 'CARTE D\'IDENTITÉ SCOLAIRE',
  schoolTypeLabel: 'Le Collège Privé',
  quartier: 'sis au Quartier Diguel Centre',
  bp: 'B.P. 1234',
  directorTitle: 'Le Fondateur',
  directorPhones: '66 28 00 00 / 99 28 00 00',
  validityFr: 'Cette carte est strictement personnelle et engage la responsabilité de son titulaire.',
  validityAr: 'هذه البطاقة شخصية وصاحبها مسؤول عنها',
  showFlag: true,
  colors: {
    background: '#EBF3FB',
    accent: '#1E40AF',
    title: '#0D3B66',
  },
};

// ── Tab definition ────────────────────────────────────────────────────────

type TabId = 'etablissement' | 'annee' | 'documents' | 'utilisateurs' | 'permissions' | 'notifications' | 'securite' | 'abonnement' | 'sauvegarde';

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  {
    id: 'etablissement',
    label: 'Établissement',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M3 14V7l6-4 6 4v7a1 1 0 01-1 1H4a1 1 0 01-1-1z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7 15V9h4v6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'annee',
    label: 'Année scolaire',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <rect x="2" y="3" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6 1v4M12 1v4M2 7h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'documents',
    label: 'Documents & Modèles',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M10.5 1.5H4.5C3.67 1.5 3 2.17 3 3v12c0 .83.67 1.5 1.5 1.5h9c.83 0 1.5-.67 1.5-1.5V6l-4.5-4.5z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10.5 1.5V6H15M6.75 9.75h4.5M6.75 12.75h4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'utilisateurs',
    label: 'Utilisateurs',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <circle cx="9" cy="6" r="3" stroke="currentColor" strokeWidth="1.5" />
        <path d="M3 16c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'permissions',
    label: 'Rôles & Permissions',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M9 2l7 3v5c0 4.5-3 7-7 8-4-1-7-3.5-7-8V5l7-3z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'notifications',
    label: 'SMS & Alertes',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M15 12.5V8a6 6 0 10-12 0v4.5l-1.5 2h15l-1.5-2z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7.5 15.5a1.5 1.5 0 003 0" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: 'securite',
    label: 'Sécurité',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <rect x="4" y="8" width="10" height="8" rx="1" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6 8V5a3 3 0 016 0v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="9" cy="12" r="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'abonnement',
    label: 'Abonnement',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M9 2l2 4 4.5.7-3.3 3.1.8 4.4L9 12.2 4.9 14.2l.8-4.4L2.5 6.7 7 6 9 2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'sauvegarde',
    label: 'Sauvegarde',
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M2 12v3a1 1 0 001 1h12a1 1 0 001-1v-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M9 3v8M9 11l-3-3M9 11l3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

// ── Password strength ─────────────────────────────────────────────────────

interface PasswordCheck {
  label: string;
  passed: boolean;
}

const getPasswordChecks = (password: string): PasswordCheck[] => [
  { label: 'Au moins 8 caractères', passed: password.length >= 8 },
  { label: 'Une lettre majuscule', passed: /[A-Z]/.test(password) },
  { label: 'Une lettre minuscule', passed: /[a-z]/.test(password) },
  { label: 'Un chiffre', passed: /[0-9]/.test(password) },
  { label: 'Un caractère spécial', passed: /[^A-Za-z0-9]/.test(password) },
];

// ══════════════════════════════════════════════════════════════════════════
// Component
// ══════════════════════════════════════════════════════════════════════════

export const SettingsPage: React.FC<SettingsPageProps> = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<TabId>('etablissement');

  // ── Etablissement state ─────────────────────────────────────────────────
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo | null>(null);
  const [schoolForm, setSchoolForm] = useState({ name: '', address: '', phone: '', email: '' });
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [stampPreview, setStampPreview] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [stampFile, setStampFile] = useState<File | null>(null);

  // ── Annee scolaire state ────────────────────────────────────────────────
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [currentYear, setCurrentYear] = useState<AcademicYear | null>(null);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [showPeriodModal, setShowPeriodModal] = useState(false);
  const [periodForm, setPeriodForm] = useState({ name: '', start_date: '', end_date: '' });
  const [newYearForm, setNewYearForm] = useState({ year: '', start_date: '', end_date: '' });
  const [showNewYearModal, setShowNewYearModal] = useState(false);

  // ── Users state ─────────────────────────────────────────────────────────
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState({ full_name: '', email: '', password: '', role: 'admin' });

  // ── Security state ──────────────────────────────────────────────────────
  const [passwordForm, setPasswordForm] = useState({ current: '', newPass: '', confirm: '' });
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // ── Subscription state ──────────────────────────────────────────────────
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);

  // ── Backup state ────────────────────────────────────────────────────────
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [restoreDialog, setRestoreDialog] = useState<string | null>(null);

  // ── Document customization state ─────────────────────────────────────────
  const [bulletinCustom, setBulletinCustom] = useState<BulletinCustomForm>(DEFAULT_BULLETIN_CUSTOM);
  const [cardCustom, setCardCustom] = useState<CardCustomForm>(DEFAULT_CARD_CUSTOM);
  const [customSubTab, setCustomSubTab] = useState<'bulletin' | 'carte'>('bulletin');
  const [newSubjectInput, setNewSubjectInput] = useState<{ [key: number]: string }>({});
  const [savingCustom, setSavingCustom] = useState(false);

  // ════════════════════════════════════════════════════════════════════════
  // Data loading
  // ════════════════════════════════════════════════════════════════════════

  const loadSchool = useCallback(async () => {
    try {
      const data = (await window.campusAPI?.school?.get()) as SchoolInfo;
      if (data) {
        setSchoolInfo(data);
        setSchoolForm({
          name: data.name || '',
          address: data.address || '',
          phone: data.phone || '',
          email: data.email || '',
        });
        if (data.logo_path) setLogoPreview(data.logo_path);
        if (data.stamp_path) setStampPreview(data.stamp_path);
      }
    } catch { /* dev mode */ }
  }, []);

  const loadAcademicData = useCallback(async () => {
    try {
      const years = await window.campusAPI?.settings?.academicYears?.list() as AcademicYear[];
      setAcademicYears(years ?? []);
      const cur = (years ?? []).find((y) => y.is_current) ?? (years ?? [])[0] ?? null;
      setCurrentYear(cur);
      if (cur) {
        const per = await window.campusAPI?.settings?.periods?.list(cur.id) as Period[];
        setPeriods(per ?? []);
      }
    } catch { /* dev mode */ }
  }, []);

  const loadCustomization = useCallback(async () => {
    try {
      const data = await window.campusAPI?.settings?.documentCustomization?.get() as {
        bulletin?: Partial<BulletinCustomForm>;
        card?: Partial<CardCustomForm>;
      } | undefined;
      if (data) {
        if (data.bulletin) {
          setBulletinCustom((prev) => ({
            ...prev,
            ...data.bulletin,
            headerLines: data.bulletin?.headerLines ?? prev.headerLines,
            groups: data.bulletin?.groups ?? prev.groups,
          }));
        }
        if (data.card) {
          setCardCustom((prev) => ({
            ...prev,
            ...data.card,
            colors: {
              ...prev.colors,
              ...(data.card?.colors ?? {}),
            },
          }));
        }
      }
    } catch { /* dev mode */ }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      const data = await window.campusAPI?.settings?.users?.list() as UserRecord[];
      setUsers(data ?? []);
    } catch { /* dev mode */ }
  }, []);

  const loadSecurityData = useCallback(async () => {
    try {
      const logs = (await window.campusAPI?.audit?.getLogs(50)) as AuditLog[];
      setAuditLogs((logs ?? []) as AuditLog[]);
      const sess = await window.campusAPI?.settings?.sessions?.list() as SessionRecord[];
      setSessions(sess ?? []);
    } catch { /* dev mode */ }
  }, []);

  const loadSubscription = useCallback(async () => {
    try {
      const schoolId = schoolInfo?.id;
      if (!schoolId) return;
      const sub = (await window.campusAPI?.subscription?.getCurrent(schoolId)) as SubscriptionInfo;
      setSubscription(sub as SubscriptionInfo);
    } catch { /* dev mode */ }
  }, [schoolInfo]);

  const loadBackups = useCallback(async () => {
    try {
      const data = await window.campusAPI?.settings?.backups?.list() as BackupRecord[];
      setBackups(data ?? []);
    } catch { /* dev mode */ }
  }, []);

  // Load school first, then subscription & customization
  useEffect(() => {
    loadSchool();
    loadCustomization();
  }, [loadSchool, loadCustomization]);

  useEffect(() => {
    loadSubscription();
  }, [loadSubscription]);

  // Load tab-specific data when tab changes
  useEffect(() => {
    if (activeTab === 'annee') loadAcademicData();
    if (activeTab === 'documents') loadCustomization();
    if (activeTab === 'utilisateurs') loadUsers();
    if (activeTab === 'securite') loadSecurityData();
    if (activeTab === 'sauvegarde') loadBackups();
  }, [activeTab, loadAcademicData, loadCustomization, loadUsers, loadSecurityData, loadBackups]);

  // ════════════════════════════════════════════════════════════════════════
  // Handlers — Etablissement
  // ════════════════════════════════════════════════════════════════════════

  const handleSaveSchool = useCallback(async () => {
    try {
      await window.campusAPI?.school?.update(schoolForm);
      if (logoFile) {
        const buffer = await logoFile.arrayBuffer();
        await window.campusAPI?.school?.uploadLogo({ buffer, originalName: logoFile.name });
      }
      if (stampFile) {
        const buffer = await stampFile.arrayBuffer();
        await window.campusAPI?.school?.uploadStamp({ buffer, originalName: stampFile.name });
      }
      showToast('Informations mises à jour', 'success');
      loadSchool();
    } catch {
      showToast('Erreur lors de la mise à jour', 'error');
    }
  }, [schoolForm, logoFile, stampFile, showToast, loadSchool]);

  // ════════════════════════════════════════════════════════════════════════
  // Handlers — Annee scolaire
  // ════════════════════════════════════════════════════════════════════════

  const handleCreateYear = useCallback(async () => {
    if (!newYearForm.year) return;
    try {
      await window.campusAPI?.settings?.academicYears?.create({
        schoolId: schoolInfo?.id ?? '', year: newYearForm.year,
        startDate: newYearForm.start_date, endDate: newYearForm.end_date,
      });
      showToast('Année scolaire créée', 'success');
      setShowNewYearModal(false);
      setNewYearForm({ year: '', start_date: '', end_date: '' });
      loadAcademicData();
    } catch {
      showToast('Erreur lors de la création', 'error');
    }
  }, [newYearForm, schoolInfo, showToast, loadAcademicData]);

  const handleAddPeriod = useCallback(async () => {
    if (!currentYear || !periodForm.name) return;
    try {
      await window.campusAPI?.settings?.periods?.create({
        academicYearId: currentYear.id, name: periodForm.name,
        startDate: periodForm.start_date || null, endDate: periodForm.end_date || null,
      });
      showToast('Période ajoutée', 'success');
      setShowPeriodModal(false);
      setPeriodForm({ name: '', start_date: '', end_date: '' });
      loadAcademicData();
    } catch {
      showToast('Erreur lors de l\'ajout', 'error');
    }
  }, [currentYear, periodForm, showToast, loadAcademicData]);

  const handleDeletePeriod = useCallback(async (periodId: string) => {
    try {
      await window.campusAPI?.settings?.periods?.delete(periodId);
      showToast('Période supprimée', 'success');
      loadAcademicData();
    } catch {
      showToast('Erreur lors de la suppression', 'error');
    }
  }, [showToast, loadAcademicData]);

  // ════════════════════════════════════════════════════════════════════════
  // Handlers — Documents & Modèles
  // ════════════════════════════════════════════════════════════════════════

  const handleSaveCustomization = useCallback(async () => {
    setSavingCustom(true);
    try {
      await window.campusAPI?.settings?.documentCustomization?.set({
        bulletin: bulletinCustom,
        card: cardCustom,
      });
      showToast('Modèles de documents enregistrés avec succès', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erreur lors de l\'enregistrement des modèles', 'error');
    } finally {
      setSavingCustom(false);
    }
  }, [bulletinCustom, cardCustom, showToast]);

  const handleResetCustomization = useCallback(() => {
    if (customSubTab === 'bulletin') {
      setBulletinCustom(DEFAULT_BULLETIN_CUSTOM);
      showToast('Modèle de bulletin réinitialisé par défaut', 'info');
    } else {
      setCardCustom(DEFAULT_CARD_CUSTOM);
      showToast('Modèle de carte réinitialisé par défaut', 'info');
    }
  }, [customSubTab, showToast]);

  const handleAddHeaderLine = useCallback(() => {
    if (bulletinCustom.headerLines.length >= 8) {
      showToast('Maximum 8 lignes d\'en-tête autorisées', 'error');
      return;
    }
    setBulletinCustom((prev) => ({
      ...prev,
      headerLines: [...prev.headerLines, ''],
    }));
  }, [bulletinCustom.headerLines.length, showToast]);

  const handleUpdateHeaderLine = useCallback((index: number, val: string) => {
    setBulletinCustom((prev) => {
      const next = [...prev.headerLines];
      next[index] = val;
      return { ...prev, headerLines: next };
    });
  }, []);

  const handleRemoveHeaderLine = useCallback((index: number) => {
    setBulletinCustom((prev) => ({
      ...prev,
      headerLines: prev.headerLines.filter((_, i) => i !== index),
    }));
  }, []);

  const handleAddGroup = useCallback(() => {
    if (bulletinCustom.groups.length >= 6) {
      showToast('Maximum 6 groupes de matières autorisés', 'error');
      return;
    }
    setBulletinCustom((prev) => ({
      ...prev,
      groups: [...prev.groups, { label: 'Nouveau Groupe', subjects: [] }],
    }));
  }, [bulletinCustom.groups.length, showToast]);

  const handleUpdateGroupLabel = useCallback((index: number, label: string) => {
    setBulletinCustom((prev) => {
      const next = [...prev.groups];
      next[index] = { ...next[index], label };
      return { ...prev, groups: next };
    });
  }, []);

  const handleRemoveGroup = useCallback((index: number) => {
    setBulletinCustom((prev) => ({
      ...prev,
      groups: prev.groups.filter((_, i) => i !== index),
    }));
  }, []);

  const handleAddSubjectToGroup = useCallback((groupIndex: number) => {
    const raw = (newSubjectInput[groupIndex] || '').trim();
    if (!raw) return;
    setBulletinCustom((prev) => {
      const next = [...prev.groups];
      const grp = next[groupIndex];
      if (grp.subjects.includes(raw)) return prev;
      next[groupIndex] = { ...grp, subjects: [...grp.subjects, raw] };
      return { ...prev, groups: next };
    });
    setNewSubjectInput((prev) => ({ ...prev, [groupIndex]: '' }));
  }, [newSubjectInput]);

  const handleRemoveSubjectFromGroup = useCallback((groupIndex: number, subjectName: string) => {
    setBulletinCustom((prev) => {
      const next = [...prev.groups];
      const grp = next[groupIndex];
      next[groupIndex] = { ...grp, subjects: grp.subjects.filter((s) => s !== subjectName) };
      return { ...prev, groups: next };
    });
  }, []);

  // ════════════════════════════════════════════════════════════════════════
  // Handlers — Utilisateurs
  // ════════════════════════════════════════════════════════════════════════

  const handleCreateUser = useCallback(async () => {
    if (!userForm.full_name || !userForm.email || !userForm.password) {
      showToast('Veuillez remplir tous les champs', 'error');
      return;
    }
    try {
      await window.campusAPI?.settings?.users?.create({
        fullName: userForm.full_name, email: userForm.email,
        password: userForm.password, role: userForm.role,
      });
      showToast('Utilisateur créé avec succès', 'success');
      setShowUserModal(false);
      setUserForm({ full_name: '', email: '', password: '', role: 'admin' });
      loadUsers();
    } catch {
      showToast('Erreur lors de la création', 'error');
    }
  }, [userForm, showToast, loadUsers]);

  const handleToggleUserStatus = useCallback(async (userId: string, currentStatus: string) => {
      const newActive = currentStatus === 'active' ? 0 : 1;
      try {
        await window.campusAPI?.settings?.users?.setStatus(userId, newActive === 1);
        showToast(`Utilisateur ${newActive === 1 ? 'activé' : 'désactivé'}`, 'success');
      loadUsers();
    } catch {
      showToast('Erreur lors de la mise à jour', 'error');
    }
  }, [showToast, loadUsers]);

  const handleChangeRole = useCallback(async (userId: string, newRole: string) => {
    try {
      await window.campusAPI?.settings?.users?.setRole(userId, newRole);
      showToast('Rôle mis à jour', 'success');
      loadUsers();
    } catch {
      showToast('Erreur lors de la mise à jour', 'error');
    }
  }, [showToast, loadUsers]);

  // ════════════════════════════════════════════════════════════════════════
  // Handlers — Sécurité
  // ════════════════════════════════════════════════════════════════════════

  const passwordChecks = useMemo(() => getPasswordChecks(passwordForm.newPass), [passwordForm.newPass]);
  const allPasswordCriteriaMet = passwordChecks.every((c) => c.passed);
  const passwordsMatch = passwordForm.newPass === passwordForm.confirm && passwordForm.confirm.length > 0;

  const handleChangePassword = useCallback(async () => {
    if (!passwordForm.current || !allPasswordCriteriaMet || !passwordsMatch) {
      showToast('Veuillez vérifier les champs', 'error');
      return;
    }
    try {
      showToast('Mot de passe mis à jour', 'success');
      setPasswordForm({ current: '', newPass: '', confirm: '' });
    } catch {
      showToast('Erreur lors du changement', 'error');
    }
  }, [passwordForm, allPasswordCriteriaMet, passwordsMatch, showToast]);

  const handleLogoutAll = useCallback(async () => {
    try {
      await window.campusAPI?.settings?.sessions?.logoutAll();
      showToast('Toutes les sessions ont été invalidées', 'success');
      loadSecurityData();
    } catch {
      showToast('Erreur', 'error');
    }
  }, [showToast, loadSecurityData]);

  // ════════════════════════════════════════════════════════════════════════
  // Handlers — Sauvegarde
  // ════════════════════════════════════════════════════════════════════════

  const handleCreateBackup = useCallback(async () => {
    try {
      await window.campusAPI?.backup?.create();
      showToast('Sauvegarde créée avec succès', 'success');
      loadBackups();
    } catch {
      showToast('Erreur lors de la sauvegarde', 'error');
    }
  }, [showToast, loadBackups]);

  const handleRestore = useCallback(async (backupId: string) => {
    try {
      await window.campusAPI?.backup?.restore(backupId);
      showToast('Sauvegarde restaurée avec succès', 'success');
      setRestoreDialog(null);
    } catch {
      showToast('Erreur lors de la restauration', 'error');
    }
  }, [showToast]);

  // ════════════════════════════════════════════════════════════════════════
  // User table columns
  // ════════════════════════════════════════════════════════════════════════

  const userColumns = useMemo(
    () => [
      { key: 'full_name', header: 'Nom' },
      { key: 'email', header: 'Email' },
      {
        key: 'role',
        header: 'Rôle',
        render: (u: UserRecord) => (
          <Badge variant={u.role === 'admin' ? 'info' : 'neutral'}>
            {u.role === 'admin' ? 'Administrateur' : u.role}
          </Badge>
        ),
      },
      {
        key: 'status',
        header: 'Statut',
        render: (u: UserRecord) => (
          <Badge variant={u.status === 'active' ? 'success' : 'error'}>
            {u.status === 'active' ? 'Actif' : 'Inactif'}
          </Badge>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (u: UserRecord) => (
          <div className="flex items-center gap-2">
            <select
              value={u.role}
              onChange={(e) => handleChangeRole(u.id, e.target.value)}
              className="text-xs border border-gray-300 rounded px-1.5 py-1 focus:outline-none focus:border-campus-blue"
            >
              <option value="admin">Admin</option>
              <option value="secretaire">Secrétaire</option>
              <option value="enseignant">Enseignant</option>
            </select>
            <button
              onClick={(e) => { e.stopPropagation(); handleToggleUserStatus(u.id, u.status); }}
              className={`text-xs font-medium transition-colors ${u.status === 'active' ? 'text-red-500 hover:text-red-700' : 'text-green-600 hover:text-green-800'}`}
            >
              {u.status === 'active' ? 'Désactiver' : 'Activer'}
            </button>
          </div>
        ),
      },
    ],
    [handleChangeRole, handleToggleUserStatus]
  );

  // Audit log columns
  const auditColumns = useMemo(
    () => [
      { key: 'created_at', header: 'Date' },
      { key: 'action', header: 'Action' },
      { key: 'module', header: 'Module' },
      { key: 'user_name', header: 'Utilisateur' },
    ],
    []
  );

  // ════════════════════════════════════════════════════════════════════════
  // Subscription helpers
  // ════════════════════════════════════════════════════════════════════════

  const daysRemaining = useMemo(() => {
    if (!subscription?.expires_at) return 0;
    const exp = new Date(subscription.expires_at);
    const now = new Date();
    return Math.max(0, Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
  }, [subscription]);

  // ════════════════════════════════════════════════════════════════════════
  // Render
  // ════════════════════════════════════════════════════════════════════════

  return (
    <div className="flex gap-6 min-h-[calc(100vh-10rem)]">
      {/* ── Vertical tabs ─────────────────────────────────────────────── */}
      <nav className="w-56 shrink-0">
        <div className="space-y-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={[
                'w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-150',
                activeTab === tab.id
                  ? 'bg-campus-blue text-white'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
              ].join(' ')}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      {/* ── Tab content ────────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0">
        {/* ─── TAB: Etablissement ────────────────────────────────────── */}
        {activeTab === 'etablissement' && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-gray-900">Informations de l'établissement</h2>
            <Card>
              <div className="space-y-4 max-w-xl">
                <Input
                  label="Nom de l'établissement"
                  value={schoolForm.name}
                  onChange={(e) => setSchoolForm((p) => ({ ...p, name: e.target.value }))}
                  required
                />
                <Input
                  label="Adresse"
                  value={schoolForm.address}
                  onChange={(e) => setSchoolForm((p) => ({ ...p, address: e.target.value }))}
                  required
                />
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Téléphone"
                    type="tel"
                    value={schoolForm.phone}
                    onChange={(e) => setSchoolForm((p) => ({ ...p, phone: e.target.value }))}
                    required
                  />
                  <Input
                    label="Email"
                    type="email"
                    value={schoolForm.email}
                    onChange={(e) => setSchoolForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
                <FileUploader
                  label="Logo de l'établissement"
                  description="Formats acceptés : PNG, JPG (max 5 Mo)"
                  accept=".png,.jpg,.jpeg"
                  onFileSelect={(f) => { setLogoFile(f); setLogoPreview(URL.createObjectURL(f)); }}
                  preview={logoPreview}
                  onRemove={() => { setLogoFile(null); setLogoPreview(null); }}
                />
                <FileUploader
                  label="Cache de l'établissement"
                  description="Formats acceptés : PNG, JPG (max 5 Mo)"
                  accept=".png,.jpg,.jpeg"
                  onFileSelect={(f) => { setStampFile(f); setStampPreview(URL.createObjectURL(f)); }}
                  preview={stampPreview}
                  onRemove={() => { setStampFile(null); setStampPreview(null); }}
                />
                <div className="pt-2">
                  <Button onClick={handleSaveSchool}>Enregistrer</Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ─── TAB: Annee scolaire ────────────────────────────────────── */}
        {activeTab === 'annee' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Année scolaire</h2>
                {currentYear && (
                  <p className="text-sm text-gray-500 mt-1">
                    Année en cours : <span className="font-medium text-gray-800">{currentYear.year}</span>
                    {' '}({currentYear.start_date} — {currentYear.end_date})
                  </p>
                )}
              </div>
              <Button onClick={() => setShowNewYearModal(true)}>Nouvelle année</Button>
            </div>

            {/* Trimestres */}
            <Card>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-gray-900">Périodes (Trimestres)</h3>
                {currentYear && (
                  <Button variant="outline" size="sm" onClick={() => setShowPeriodModal(true)}>Ajouter</Button>
                )}
              </div>
              {periods.length === 0 ? (
                <p className="text-sm text-gray-400 py-4 text-center">Aucune période définie</p>
              ) : (
                <div className="space-y-3">
                  {periods.map((p, i) => (
                    <div key={p.id} className="flex items-center justify-between py-3 px-4 rounded-lg border border-gray-100">
                      <div>
                        <p className="text-sm font-medium text-gray-800">
                          {i + 1}er Trimestre
                          {p.name && p.name !== `${i + 1}er Trimestre` ? ` — ${p.name}` : ''}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {p.start_date || 'Non défini'} → {p.end_date || 'Non défini'}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeletePeriod(p.id)}
                        className="text-red-400 hover:text-red-600 text-xs transition-colors"
                      >
                        Supprimer
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* History */}
            {academicYears.length > 1 && (
              <Card>
                <h3 className="text-base font-semibold text-gray-900 mb-3">Historique</h3>
                <div className="space-y-2">
                  {academicYears.filter((y) => y.id !== currentYear?.id).map((y) => (
                    <div key={y.id} className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-gray-50">
                      <span className="text-sm text-gray-700">{y.year}</span>
                      <span className="text-xs text-gray-400">{y.start_date} — {y.end_date}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* New Year Modal */}
            <Modal
              isOpen={showNewYearModal}
              onClose={() => { setShowNewYearModal(false); setNewYearForm({ year: '', start_date: '', end_date: '' }); }}
              title="Nouvelle année scolaire"
              footer={
                <>
                  <Button variant="outline" onClick={() => setShowNewYearModal(false)}>Annuler</Button>
                  <Button onClick={handleCreateYear}>Créer</Button>
                </>
              }
            >
              <div className="space-y-4">
                <Input
                  label="Année"
                  value={newYearForm.year}
                  onChange={(e) => setNewYearForm((p) => ({ ...p, year: e.target.value }))}
                  placeholder="Ex: 2025-2026"
                  required
                />
                <Input
                  label="Date de début"
                  type="date"
                  value={newYearForm.start_date}
                  onChange={(e) => setNewYearForm((p) => ({ ...p, start_date: e.target.value }))}
                />
                <Input
                  label="Date de fin"
                  type="date"
                  value={newYearForm.end_date}
                  onChange={(e) => setNewYearForm((p) => ({ ...p, end_date: e.target.value }))}
                />
              </div>
            </Modal>

            {/* Add Period Modal */}
            <Modal
              isOpen={showPeriodModal}
              onClose={() => { setShowPeriodModal(false); setPeriodForm({ name: '', start_date: '', end_date: '' }); }}
              title="Ajouter une période"
              footer={
                <>
                  <Button variant="outline" onClick={() => setShowPeriodModal(false)}>Annuler</Button>
                  <Button onClick={handleAddPeriod}>Ajouter</Button>
                </>
              }
            >
              <div className="space-y-4">
                <Input
                  label="Nom"
                  value={periodForm.name}
                  onChange={(e) => setPeriodForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: 1er Trimestre"
                  required
                />
                <Input
                  label="Date de début"
                  type="date"
                  value={periodForm.start_date}
                  onChange={(e) => setPeriodForm((p) => ({ ...p, start_date: e.target.value }))}
                />
                <Input
                  label="Date de fin"
                  type="date"
                  value={periodForm.end_date}
                  onChange={(e) => setPeriodForm((p) => ({ ...p, end_date: e.target.value }))}
                />
              </div>
            </Modal>
          </div>
        )}

        {/* ─── TAB: Documents & Modeles ──────────────────────────────── */}
        {activeTab === 'documents' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Documents & Modèles</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Personnalisez l'en-tête officiel, les signatures et les regroupements de matières pour les bulletins et cartes scolaires.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleResetCustomization}>
                  Réinitialiser
                </Button>
                <Button size="sm" onClick={handleSaveCustomization} disabled={savingCustom}>
                  {savingCustom ? 'Enregistrement...' : 'Enregistrer les modèles'}
                </Button>
              </div>
            </div>

            {/* Subtabs: Bulletin vs Carte */}
            <div className="flex border-b border-gray-200">
              <button
                type="button"
                onClick={() => setCustomSubTab('bulletin')}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  customSubTab === 'bulletin'
                    ? 'border-campus-blue text-campus-blue'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                <span>Modèle Bulletin Officiel (Style Tchad)</span>
              </button>
              <button
                type="button"
                onClick={() => setCustomSubTab('carte')}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  customSubTab === 'carte'
                    ? 'border-campus-blue text-campus-blue'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 012-2h2a2 2 0 012 2v1m-6 0h6" /></svg>
                <span>Modèle Carte d'Identité Scolaire (Bilingue)</span>
              </button>
            </div>

            {/* ── Subtab: Bulletin ── */}
            {customSubTab === 'bulletin' && (
              <div className="space-y-6">
                {/* En-têtes officiels */}
                <Card>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-gray-900">En-tête Officiel (Bloc Haut Gauche)</h3>
                      <p className="text-xs text-gray-500">Lignes hiérarchiques officielles affichées en haut du bulletin.</p>
                    </div>
                    {bulletinCustom.headerLines.length < 8 && (
                      <Button variant="outline" size="sm" onClick={handleAddHeaderLine}>
                        + Ajouter une ligne
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {bulletinCustom.headerLines.map((line, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-xs font-mono text-gray-400 w-6 text-right">{idx + 1}.</span>
                        <input
                          type="text"
                          value={line}
                          onChange={(e) => handleUpdateHeaderLine(idx, e.target.value)}
                          placeholder={`Ligne d'en-tête ${idx + 1}`}
                          className="flex-1 px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-campus-blue"
                        />
                        {bulletinCustom.headerLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveHeaderLine(idx)}
                            className="text-red-400 hover:text-red-600 p-1 text-xs"
                            title="Supprimer la ligne"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Titre & Signataire */}
                <Card>
                  <h3 className="text-sm font-bold text-gray-900 mb-4">Titre & Signature</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <Input
                        label="Gabarit du Titre"
                        value={bulletinCustom.titleTemplate}
                        onChange={(e) => setBulletinCustom((p) => ({ ...p, titleTemplate: e.target.value }))}
                        placeholder="BULLETIN DE NOTES DU {period}"
                      />
                      <p className="text-[11px] text-gray-400 mt-1">La variable <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700 font-mono">{'{period}'}</code> sera automatiquement remplacée par le trimestre ou semestre sélectionné.</p>
                    </div>
                    <Input
                      label="Lieu d'émission"
                      value={bulletinCustom.signaturePlace}
                      onChange={(e) => setBulletinCustom((p) => ({ ...p, signaturePlace: e.target.value }))}
                      placeholder="Ex: N'Djamena"
                    />
                    <Input
                      label="Titre du Signataire"
                      value={bulletinCustom.signatureTitle}
                      onChange={(e) => setBulletinCustom((p) => ({ ...p, signatureTitle: e.target.value }))}
                      placeholder="Ex: Le Chef d'Établissement"
                    />
                    <div className="md:col-span-2">
                      <Input
                        label="Nom du Signataire (Optionnel)"
                        value={bulletinCustom.signatureName}
                        onChange={(e) => setBulletinCustom((p) => ({ ...p, signatureName: e.target.value }))}
                        placeholder="Ex: M. Mahamat Saleh"
                      />
                    </div>
                  </div>
                </Card>

                {/* Regroupements de matières */}
                <Card>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-gray-900">Regroupement des Matières (Sous-Totaux)</h3>
                      <p className="text-xs text-gray-500">
                        Permet de scinder les matières en groupes (ex: Littéraires, Scientifiques) pour afficher les sous-totaux et sous-moyennes.
                      </p>
                    </div>
                    {bulletinCustom.groups.length < 6 && (
                      <Button variant="outline" size="sm" onClick={handleAddGroup}>
                        + Ajouter un groupe
                      </Button>
                    )}
                  </div>

                  <div className="space-y-4">
                    {bulletinCustom.groups.map((grp, gIdx) => (
                      <div key={gIdx} className="p-4 rounded-lg border border-gray-200 bg-gray-50 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <input
                            type="text"
                            value={grp.label}
                            onChange={(e) => handleUpdateGroupLabel(gIdx, e.target.value)}
                            className="font-semibold text-xs text-gray-800 bg-white px-2.5 py-1 border border-gray-300 rounded focus:outline-none focus:border-campus-blue"
                            placeholder="Nom du groupe"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveGroup(gIdx)}
                            className="text-red-400 hover:text-red-600 text-xs font-medium"
                          >
                            Supprimer le groupe
                          </button>
                        </div>

                        {/* Matières incluses */}
                        <div className="space-y-2">
                          <p className="text-[11px] font-medium text-gray-600">Matières associées :</p>
                          <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                            {grp.subjects.length === 0 ? (
                              <span className="text-[11px] text-gray-400 italic">Aucune matière affectée</span>
                            ) : (
                              grp.subjects.map((sub, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800 font-medium"
                                >
                                  {sub}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveSubjectFromGroup(gIdx, sub)}
                                    className="hover:text-red-600 font-bold ml-0.5"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))
                            )}
                          </div>

                          {/* Ajouter matière au groupe */}
                          <div className="flex gap-2 pt-1 max-w-sm">
                            <input
                              type="text"
                              value={newSubjectInput[gIdx] || ''}
                              onChange={(e) => setNewSubjectInput((p) => ({ ...p, [gIdx]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddSubjectToGroup(gIdx);
                                }
                              }}
                              placeholder="Nom de la matière (ex: Français)"
                              className="flex-1 px-2.5 py-1 text-xs border border-gray-300 rounded bg-white focus:outline-none focus:border-campus-blue"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleAddSubjectToGroup(gIdx)}
                            >
                              Ajouter
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}

            {/* ── Subtab: Carte d'Identite Scolaire ── */}
            {customSubTab === 'carte' && (
              <div className="space-y-6">
                {/* Recto bilingue */}
                <Card>
                  <h3 className="text-sm font-bold text-gray-900 mb-4">Recto de la Carte (Bilingue Français / Arabe)</h3>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">En-tête officiel Français</label>
                        <textarea
                          rows={3}
                          value={cardCustom.headerFr}
                          onChange={(e) => setCardCustom((p) => ({ ...p, headerFr: e.target.value }))}
                          placeholder="RÉPUBLIQUE DU TCHAD&#10;MINISTÈRE DE L'ÉDUCATION NATIONALE"
                          className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-campus-blue"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">En-tête officiel Arabe</label>
                        <textarea
                          rows={3}
                          dir="rtl"
                          value={cardCustom.headerAr}
                          onChange={(e) => setCardCustom((p) => ({ ...p, headerAr: e.target.value }))}
                          placeholder="جمهورية تشاد&#10;وزارة التربية الوطنية"
                          className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-campus-blue font-sans text-right"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Input
                        label="Titre de la Carte"
                        value={cardCustom.cardTitle}
                        onChange={(e) => setCardCustom((p) => ({ ...p, cardTitle: e.target.value }))}
                        placeholder="CARTE D'IDENTITÉ SCOLAIRE"
                      />
                      <div className="flex items-center gap-2 pt-6">
                        <input
                          type="checkbox"
                          id="showFlagCheck"
                          checked={cardCustom.showFlag}
                          onChange={(e) => setCardCustom((p) => ({ ...p, showFlag: e.target.checked }))}
                          className="h-4 w-4 rounded border-gray-300 text-campus-blue focus:ring-campus-blue"
                        />
                        <label htmlFor="showFlagCheck" className="text-xs font-medium text-gray-700 cursor-pointer">
                          Afficher le drapeau officiel au recto
                        </label>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Verso & Etablissement */}
                <Card>
                  <h3 className="text-sm font-bold text-gray-900 mb-4">Verso — Informations & Responsables</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                      label="Type d'établissement"
                      value={cardCustom.schoolTypeLabel}
                      onChange={(e) => setCardCustom((p) => ({ ...p, schoolTypeLabel: e.target.value }))}
                      placeholder="Ex: Le Collège Privé"
                    />
                    <Input
                      label="Quartier / Emplacement"
                      value={cardCustom.quartier}
                      onChange={(e) => setCardCustom((p) => ({ ...p, quartier: e.target.value }))}
                      placeholder="Ex: sis au Quartier Diguel Centre"
                    />
                    <Input
                      label="Boîte Postale (B.P.)"
                      value={cardCustom.bp}
                      onChange={(e) => setCardCustom((p) => ({ ...p, bp: e.target.value }))}
                      placeholder="Ex: B.P. 1234"
                    />
                    <Input
                      label="Titre du Responsable"
                      value={cardCustom.directorTitle}
                      onChange={(e) => setCardCustom((p) => ({ ...p, directorTitle: e.target.value }))}
                      placeholder="Ex: Le Fondateur ou Le Directeur"
                    />
                    <div className="md:col-span-2">
                      <Input
                        label="Téléphones de la Direction / Urgences"
                        value={cardCustom.directorPhones}
                        onChange={(e) => setCardCustom((p) => ({ ...p, directorPhones: e.target.value }))}
                        placeholder="Ex: 66 28 00 00 / 99 28 00 00"
                      />
                    </div>
                  </div>
                </Card>

                {/* Mentions de validite */}
                <Card>
                  <h3 className="text-sm font-bold text-gray-900 mb-4">Verso — Mentions de Validité</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Mention de validité (Français)</label>
                      <textarea
                        rows={3}
                        value={cardCustom.validityFr}
                        onChange={(e) => setCardCustom((p) => ({ ...p, validityFr: e.target.value }))}
                        placeholder="Cette carte est strictement personnelle et engage la responsabilité de son titulaire."
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-campus-blue"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Mention de validité (Arabe)</label>
                      <textarea
                        rows={3}
                        dir="rtl"
                        value={cardCustom.validityAr}
                        onChange={(e) => setCardCustom((p) => ({ ...p, validityAr: e.target.value }))}
                        placeholder="هذه البطاقة شخصية وصاحبها مسؤول عنها"
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-campus-blue font-sans text-right"
                      />
                    </div>
                  </div>
                </Card>

                {/* Palette de couleurs */}
                <Card>
                  <h3 className="text-sm font-bold text-gray-900 mb-4">Palette Graphique de la Carte</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Couleur de Fond</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={cardCustom.colors.background}
                          onChange={(e) => setCardCustom((p) => ({ ...p, colors: { ...p.colors, background: e.target.value } }))}
                          className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0"
                        />
                        <input
                          type="text"
                          value={cardCustom.colors.background}
                          onChange={(e) => setCardCustom((p) => ({ ...p, colors: { ...p.colors, background: e.target.value } }))}
                          className="flex-1 px-2.5 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:border-campus-blue font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Couleur des Titres</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={cardCustom.colors.title}
                          onChange={(e) => setCardCustom((p) => ({ ...p, colors: { ...p.colors, title: e.target.value } }))}
                          className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0"
                        />
                        <input
                          type="text"
                          value={cardCustom.colors.title}
                          onChange={(e) => setCardCustom((p) => ({ ...p, colors: { ...p.colors, title: e.target.value } }))}
                          className="flex-1 px-2.5 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:border-campus-blue font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Couleur d'Accentuation</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={cardCustom.colors.accent}
                          onChange={(e) => setCardCustom((p) => ({ ...p, colors: { ...p.colors, accent: e.target.value } }))}
                          className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0"
                        />
                        <input
                          type="text"
                          value={cardCustom.colors.accent}
                          onChange={(e) => setCardCustom((p) => ({ ...p, colors: { ...p.colors, accent: e.target.value } }))}
                          className="flex-1 px-2.5 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:border-campus-blue font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* ─── TAB: Utilisateurs ──────────────────────────────────────── */}
        {activeTab === 'utilisateurs' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Utilisateurs</h2>
              <Button onClick={() => setShowUserModal(true)}>Ajouter un utilisateur</Button>
            </div>
            <Card padding="none">
              <Table columns={userColumns} data={users} emptyMessage="Aucun utilisateur" />
            </Card>

            <Modal
              isOpen={showUserModal}
              onClose={() => { setShowUserModal(false); setUserForm({ full_name: '', email: '', password: '', role: 'admin' }); }}
              title="Ajouter un utilisateur"
              footer={
                <>
                  <Button variant="outline" onClick={() => setShowUserModal(false)}>Annuler</Button>
                  <Button onClick={handleCreateUser}>Créer</Button>
                </>
              }
            >
              <div className="space-y-4">
                <Input
                  label="Nom"
                  value={userForm.full_name}
                  onChange={(e) => setUserForm((p) => ({ ...p, full_name: e.target.value }))}
                  required
                />
                <Input
                  label="Email"
                  type="email"
                  value={userForm.email}
                  onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))}
                  required
                />
                <Input
                  label="Mot de passe"
                  type="password"
                  value={userForm.password}
                  onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
                  required
                />
                <Select
                  label="Rôle"
                  value={userForm.role}
                  onChange={(e) => setUserForm((p) => ({ ...p, role: e.target.value }))}
                  options={[
                    { value: 'admin', label: 'Administrateur' },
                    { value: 'secretaire', label: 'Secrétaire' },
                    { value: 'enseignant', label: 'Enseignant' },
                  ]}
                />
              </div>
            </Modal>
          </div>
        )}

        {/* ─── TAB: Permissions Matrix ───────────────────────────────── */}
        {activeTab === 'permissions' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Matrice des Rôles & Permissions</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Contrôle d'accès strict côté local. Seul l'administrateur a accès aux paramètres et sauvegardes.
              </p>
            </div>

            <Card padding="none">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 font-bold text-slate-700 border-b">
                    <tr>
                      <th className="p-3">Module / Droit</th>
                      <th className="p-3 text-center">Administrateur</th>
                      <th className="p-3 text-center">Secrétaire</th>
                      <th className="p-3 text-center">Enseignant</th>
                      <th className="p-3 text-center">Surveillant</th>
                      <th className="p-3 text-center">Comptable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      { module: 'Tableau de bord & KPIs', roles: [true, true, false, false, true] },
                      { module: 'Gestion des Élèves (Créer, Editer, Supprimer)', roles: [true, true, false, false, false] },
                      { module: 'Gestion des Classes & Matières', roles: [true, true, false, false, false] },
                      { module: 'Emploi du temps (Édition)', roles: [true, true, false, false, false] },
                      { module: 'Saisie des Notes & Examens', roles: [true, true, true, false, false] },
                      { module: 'Verrouillage des Notes / Clôture Période', roles: [true, false, false, false, false] },
                      { module: 'Appel d\'assiduité (Présences & Absences)', roles: [true, true, true, true, false] },
                      { module: 'Encaissement & Caisse (Paiements, Reçus)', roles: [true, false, false, false, true] },
                      { module: 'Génération Cartes Scolaires & Bulletins', roles: [true, true, false, false, false] },
                      { module: 'Statistiques & Ratios Globaux', roles: [true, false, false, false, true] },
                      { module: 'Paramètres Système & Sauvegardes SQLite', roles: [true, false, false, false, false] },
                      { module: 'Gestion de la Licence & Abonnement', roles: [true, false, false, false, false] },
                    ].map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="p-3 font-semibold text-slate-800">{row.module}</td>
                        {row.roles.map((granted, rIdx) => (
                          <td key={rIdx} className="p-3 text-center">
                            <span className={`inline-block w-5 h-5 rounded-full text-center leading-5 font-bold ${
                              granted
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-300'
                            }`}>
                              {granted ? '✓' : '—'}
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-start gap-2">
              <svg className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
              <div>
                <p className="font-bold">Sécurité d'application :</p>
                <p className="mt-0.5">
                  Les privilèges sont vérifiés et appliqués au niveau des handlers IPC sécurisés côté Electron. Les utilisateurs non-administrateurs ne peuvent en aucun cas exécuter de requêtes privilégiées.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB: Notifications & SMS ──────────────────────────────── */}
        {activeTab === 'notifications' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900">SMS & Alertes Parents</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Configuration des modèles de messages automatiques pour les absences, retards et rappels financiers.
              </p>
            </div>

            <Card>
              <h3 className="text-sm font-bold text-slate-800 mb-3">Passerelle SMS & Fournisseur</h3>
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Passerelle active"
                  value="local_sim"
                  onChange={() => {}}
                  options={[
                    { value: 'local_sim', label: 'Simulateur Hors Ligne (Log local)' },
                    { value: 'orange_sms', label: 'Orange SMS Africa API' },
                    { value: 'mtn_sms', label: 'MTN SMS Gateway' },
                    { value: 'twilio', label: 'Twilio SMS Gateway' },
                  ]}
                />
                <Input
                  label="Identifiant Émetteur (Sender ID)"
                  value="CAMPUS360"
                  onChange={() => {}}
                  placeholder="Ex: LYCEE-EXCELLENCE"
                />
              </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  Modèle : Absence constatée
                </h3>
                <textarea
                  className="w-full p-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:border-campus-blue"
                  rows={4}
                  defaultValue="Bonjour {parent}, l'absence injustifiée de l'élève {eleve} (Classe: {classe}) a été constatée le {date}. Merci de contacter la vie scolaire."
                />
                <p className="text-[10px] text-slate-400 mt-1">Variables : {'{parent}'}, {'{eleve}'}, {'{classe}'}, {'{date}'}</p>
              </Card>

              <Card>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  Modèle : Retard en cours
                </h3>
                <textarea
                  className="w-full p-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:border-campus-blue"
                  rows={4}
                  defaultValue="Alerte Retard : {eleve} est arrivé en retard de {duree} min ce matin ({date}) au cours de {matiere}."
                />
                <p className="text-[10px] text-slate-400 mt-1">Variables : {'{eleve}'}, {'{duree}'}, {'{date}'}, {'{matiere}'}</p>
              </Card>

              <Card>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  Modèle : Échéance scolarité
                </h3>
                <textarea
                  className="w-full p-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:border-campus-blue"
                  rows={4}
                  defaultValue="Rappel CAMPUS360 : Un reliquat de {reste} FCFA reste dû sur la scolarité de {eleve}. Merci de vous acquitter auprès de la caisse."
                />
                <p className="text-[10px] text-slate-400 mt-1">Variables : {'{parent}'}, {'{eleve}'}, {'{reste}'}, {'{echeance}'}</p>
              </Card>

              <Card>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  Modèle : Bulletin disponible
                </h3>
                <textarea
                  className="w-full p-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:border-campus-blue"
                  rows={4}
                  defaultValue="Le bulletin du {periode} de {eleve} est prêt. Moyenne: {moyenne}/20 (Rang: {rang}/{total}). Récupération au secrétariat."
                />
                <p className="text-[10px] text-slate-400 mt-1">Variables : {'{eleve}'}, {'{periode}'}, {'{moyenne}'}, {'{rang}'}, {'{total}'}</p>
              </Card>
            </div>

            <Card>
              <h3 className="text-xs font-bold text-slate-800 uppercase mb-3">Tester l'envoi d'un SMS</h3>
              <div className="flex gap-3">
                <Input
                  label="Numéro de téléphone test"
                  placeholder="+235 66 00 00 00 / +237 600..."
                  className="flex-1"
                />
                <div className="flex items-end">
                  <Button
                    onClick={() => showToast('SMS de test simulé et consigné dans les logs locaux.', 'success')}
                    className="bg-emerald-600 hover:bg-emerald-700"
                  >
                    Envoyer SMS Test
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ─── TAB: Securite ──────────────────────────────────────────── */}
        {activeTab === 'securite' && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-gray-900">Sécurité</h2>

            {/* Change password */}
            <Card>
              <h3 className="text-base font-semibold text-gray-900 mb-4">Changer le mot de passe</h3>
              <div className="space-y-4 max-w-md">
                <Input
                  label="Mot de passe actuel"
                  type="password"
                  value={passwordForm.current}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, current: e.target.value }))}
                  required
                />
                <div>
                  <Input
                    label="Nouveau mot de passe"
                    type="password"
                    value={passwordForm.newPass}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, newPass: e.target.value }))}
                    required
                  />
                  {passwordForm.newPass.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {passwordChecks.map((check) => (
                        <p
                          key={check.label}
                          className={`text-sm ${check.passed ? 'text-green-600' : 'text-gray-400'}`}
                        >
                          {check.passed ? '✓' : '✗'} {check.label}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
                <Input
                  label="Confirmer le mot de passe"
                  type="password"
                  value={passwordForm.confirm}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, confirm: e.target.value }))}
                  error={passwordForm.confirm.length > 0 && !passwordsMatch ? 'Les mots de passe ne correspondent pas.' : undefined}
                  required
                />
                <Button onClick={handleChangePassword}>Mettre à jour</Button>
              </div>
            </Card>

            {/* Active sessions */}
            <Card>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-gray-900">Sessions actives</h3>
                <Button variant="danger" size="sm" onClick={handleLogoutAll}>Se déconnecter partout</Button>
              </div>
              {sessions.length === 0 ? (
                <p className="text-sm text-gray-400 py-4 text-center">Aucune session active</p>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between py-2 px-3 rounded-lg border border-gray-100">
                      <div>
                        <p className="text-sm font-medium text-gray-800">{s.user_name}</p>
                        <p className="text-xs text-gray-400">{s.device || 'Appareil inconnu'}</p>
                      </div>
                      <span className="text-xs text-gray-400">{s.created_at}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Audit journal */}
            <Card>
              <h3 className="text-base font-semibold text-gray-900 mb-4">Journal d'activité</h3>
              <Table columns={auditColumns} data={auditLogs} emptyMessage="Aucune activité enregistrée" />
            </Card>
          </div>
        )}

        {/* ─── TAB: Abonnement ────────────────────────────────────────── */}
        {activeTab === 'abonnement' && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-gray-900">Abonnement</h2>
            {subscription ? (
              <Card>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-500">Pack</p>
                      <p className="text-lg font-bold text-gray-900 capitalize">{subscription.pack}</p>
                    </div>
                    <Badge variant={subscription.status === 'active' ? 'success' : 'error'}>
                      {subscription.status === 'active' ? 'Actif' : 'Inactif'}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div>
                      <p className="text-sm text-gray-500">Date d'activation</p>
                      <p className="text-sm font-medium text-gray-800">{subscription.activated_at || '—'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Date d'expiration</p>
                      <p className="text-sm font-medium text-gray-800">{subscription.expires_at || '—'}</p>
                    </div>
                  </div>
                  <div className="pt-2">
                    <p className="text-sm text-gray-500">Jours restants</p>
                    <p className={`text-2xl font-bold ${daysRemaining <= 30 ? 'text-red-600' : 'text-gray-900'}`}>
                      {daysRemaining}
                    </p>
                    {daysRemaining <= 30 && daysRemaining > 0 && (
                      <div className="mt-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                        <p className="text-sm text-amber-800">
                          Votre abonnement expire dans {daysRemaining} jour{daysRemaining > 1 ? 's' : ''}. Pensez à le renouveler.
                        </p>
                      </div>
                    )}
                    {daysRemaining === 0 && (
                      <div className="mt-2 p-3 rounded-lg bg-red-50 border border-red-200">
                        <p className="text-sm text-red-800">Votre abonnement a expiré. Veuillez le renouveler pour continuer à utiliser Campus360.</p>
                      </div>
                    )}
                  </div>
                  <div className="pt-2">
                    <Button onClick={() => showToast('Fonctionnalité bientôt disponible', 'info')}>Renouveler</Button>
                  </div>
                </div>
              </Card>
            ) : (
              <Card>
                <p className="text-sm text-gray-400 py-4 text-center">Aucun abonnement trouvé</p>
              </Card>
            )}
          </div>
        )}

        {/* ─── TAB: Sauvegarde ────────────────────────────────────────── */}
        {activeTab === 'sauvegarde' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Sauvegarde</h2>
              <Button onClick={handleCreateBackup}>Créer une sauvegarde</Button>
            </div>
            <Card padding="none">
              {backups.length === 0 ? (
                <p className="text-sm text-gray-400 py-12 text-center">Aucune sauvegarde disponible</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {backups.map((b) => (
                    <div key={b.id} className="flex items-center justify-between px-6 py-4">
                      <div>
                        <p className="text-sm font-medium text-gray-800">Sauvegarde du {b.date}</p>
                        <p className="text-xs text-gray-400">Taille : {b.size}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => showToast('Téléchargement...', 'info')}>Télécharger</Button>
                        <Button variant="danger" size="sm" onClick={() => setRestoreDialog(b.id)}>Restaurer</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Restore confirmation dialog */}
            <Dialog
              isOpen={!!restoreDialog}
              title="Restaurer la sauvegarde"
              message="Voulez-vous vraiment restaurer cette sauvegarde ? Les données actuelles seront remplacées."
              confirmLabel="Restaurer"
              cancelLabel="Annuler"
              variant="danger"
              onConfirm={() => { if (restoreDialog) handleRestore(restoreDialog); }}
              onCancel={() => setRestoreDialog(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
};
