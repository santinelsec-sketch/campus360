import React, { useState, useEffect, useCallback } from 'react';
import { ToastProvider, useToast } from '../components/ui/Toast';
import { MainLayout } from '../components/layout';
import {
  WelcomeStep,
  EstablishmentTypeStep,
  SchoolInfoStep,
  SchoolUploadStep,
  DocumentPreviewStep,
  CreateAccountStep,
  EmailVerificationStep,
  SubscriptionStep,
  PaymentActivationStep,
} from '../components/onboarding';
import { LoginPage } from '../pages/auth';
import type { OnboardingData, EstablishmentType, School, SubscriptionPack } from '../types';

// ── Dev-mode guard ───────────────────────────────────────────────────────────
const isDev = typeof window.campusAPI === 'undefined';

// ── Page imports ────────────────────────────────────────────────────────────
import { DashboardPage } from '../pages/dashboard';
import { StudentsPage } from '../pages/students';
import { StaffPage } from '../pages/staff';
import { TeachersPage } from '../pages/teachers';
import { ClassesPage } from '../pages/classes';
import { SubjectsPage } from '../pages/subjects';
import { TimetablePage } from '../pages/timetable';
import { EnrollmentsPage } from '../pages/enrollments';
import { GradesPage } from '../pages/grades';
import { BulletinsPage } from '../pages/bulletins';
import { CardsPage } from '../pages/cards';
import { AttendancePage } from '../pages/attendance';
import { PaymentsPage } from '../pages/payments';
import { StatisticsPage } from '../pages/statistics';
import { SettingsPage } from '../pages/settings';
import { SubscriptionPage } from '../pages/subscription';

// ── Page titles ─────────────────────────────────────────────────────────────
const PAGE_META: Record<string, { title: string; subtitle?: string }> = {
  dashboard: { title: 'Tableau de bord', subtitle: "Vue d'ensemble de votre établissement" },
  students: { title: 'Élèves', subtitle: 'Gestion des élèves' },
  staff: { title: 'Personnel', subtitle: 'Gestion du personnel' },
  teachers: { title: 'Enseignants', subtitle: 'Gestion du corps professoral' },
  classes: { title: 'Classes', subtitle: 'Gestion des classes' },
  subjects: { title: 'Matières', subtitle: 'Gestion des matières et coefficients' },
  timetable: { title: 'Emploi du temps', subtitle: 'Planning et gestion des cours' },
  enrollments: { title: 'Inscriptions', subtitle: 'Gestion des inscriptions' },
  grades: { title: 'Notes', subtitle: 'Saisie et gestion des notes' },
  bulletins: { title: 'Bulletins', subtitle: 'Génération des bulletins' },
  cards: { title: 'Cartes scolaires', subtitle: 'Génération et impression des cartes élèves' },
  attendance: { title: 'Absences', subtitle: 'Suivi des absences' },
  payments: { title: 'Paiements', subtitle: 'Gestion des paiements' },
  statistics: { title: 'Statistiques', subtitle: "Analyses et rapports d'établissement" },
  settings: { title: 'Paramètres', subtitle: "Configuration de l'application" },
  subscription: { title: 'Abonnement', subtitle: 'Gestion de la licence et souscription' },
};

// ── App view types ──────────────────────────────────────────────────────────
type AppView = 'onboarding' | 'login' | 'verify-email' | 'app';

const AppInner: React.FC = () => {
  const { showToast } = useToast();

  const [view, setView] = useState<AppView>('onboarding');
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [isChecking, setIsChecking] = useState(true);

  // Authenticated user state
  const [currentUser, setCurrentUser] = useState<any>(null);

  // For unverified user redirected to OTP verification
  const [unverifiedUser, setUnverifiedUser] = useState<{ userId: string; email: string } | null>(null);

  // Optional DEV OTP code helper
  const [devOtpHelper, setDevOtpHelper] = useState<string | undefined>(undefined);

  const [onboardingData, setOnboardingData] = useState<OnboardingData>({
    establishmentType: null,
    school: {},
    admin: { full_name: '', email: '', password: '' },
    selectedPack: null,
  });

  // Temporary file previews (object URLs, not persisted)
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [stampPreview, setStampPreview] = useState<string | null>(null);

  // Admin user ID (created in step 5, used in step 6)
  const [adminUserId, setAdminUserId] = useState<string>('');

  // ── On mount: check school existence and verify existing session ────────
  useEffect(() => {
    const checkAuthAndSchool = async () => {
      if (isDev) {
        // In dev browser mode without Electron, start onboarding
        setIsChecking(false);
        return;
      }
      try {
        const school = await window.campusAPI!.school.get();
        if (!school) {
          // No school configured yet -> Go to onboarding
          setView('onboarding');
          setIsChecking(false);
          return;
        }

        // School exists -> check existing saved session
        const storedToken = localStorage.getItem('campus360_session_token');
        if (storedToken) {
          try {
            const sessionUser = await window.campusAPI!.auth.verifySession(storedToken);
            if (sessionUser && sessionUser.id) {
              setCurrentUser(sessionUser);
              setView('app');
              setIsChecking(false);
              return;
            }
          } catch {
            localStorage.removeItem('campus360_session_token');
          }
        }

        // No active session -> require login
        setView('login');
      } catch {
        setView('login');
      } finally {
        setIsChecking(false);
      }
    };
    checkAuthAndSchool();
  }, []);

  // ── Onboarding step navigation ──────────────────────────────────────────
  const goNext = useCallback(() => setOnboardingStep((s) => Math.min(s + 1, 8)), []);
  const goBack = useCallback(() => setOnboardingStep((s) => Math.max(s - 1, 0)), []);

  // ── Step 5: Create account via IPC ──────────────────────────────────────
  const handleCreateAccount = useCallback(async () => {
    if (isDev) {
      goNext();
      return;
    }
    try {
      const { admin, school, establishmentType } = onboardingData;
      const hashedPassword = await window.campusAPI!.auth.hashPassword(admin.password);

      // Create school
      await window.campusAPI!.school.create({
        name: school.name,
        type: establishmentType,
        address: school.address,
        phone: school.phone,
        email: school.email ?? '',
        academic_year: school.academic_year,
        logo_path: logoPreview,
        stamp_path: stampPreview,
      });

      // Create admin user (role looked up by name — roles are seeded with UUID ids)
      const userId = crypto.randomUUID();
      const roleRow = (await window.campusAPI!.db.get(
        `SELECT id FROM roles WHERE name = 'admin'`,
      )) as { id: string } | undefined;
      if (!roleRow) throw new Error('Rôle admin introuvable');

      await window.campusAPI!.db.run(
        `INSERT INTO users (id, full_name, email, password_hash, role_id, is_email_verified, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, 1, datetime('now'), datetime('now'))`,
        userId, admin.full_name, admin.email, hashedPassword, roleRow.id,
      );
      setAdminUserId(userId);

      // Create email verification & send OTP
      const res = await window.campusAPI!.emailVerification.create(userId);
      if (res?.devOtpCode) {
        setDevOtpHelper(res.devOtpCode);
      }
      if (res?.emailSent) {
        showToast('Un email contenant votre code de confirmation vous a été envoyé.', 'info');
      } else if (res?.emailError) {
        showToast(res.emailError, 'warning');
      }

      goNext();
    } catch (err: any) {
      console.error('Account creation failed:', err);
      showToast(err?.message || "Une erreur est survenue lors de la création du compte.", 'error');
    }
  }, [onboardingData, logoPreview, stampPreview, goNext, showToast]);

  // ── Step 6: Email verified → continue ───────────────────────────────────
  const handleEmailVerifiedInOnboarding = useCallback(() => {
    showToast('Adresse email confirmée !', 'success');
    goNext();
  }, [goNext, showToast]);

  // ── Step 8: Payment success → switch to app ─────────────────────────────
  const handlePaymentSuccess = useCallback(async () => {
    if (isDev) {
      setView('app');
      return;
    }
    try {
      if (adminUserId) {
        const session = await window.campusAPI!.auth.createSession(adminUserId);
        if (session?.token) {
          localStorage.setItem('campus360_session_token', session.token);
          const user = await window.campusAPI!.auth.verifySession(session.token);
          if (user) {
            setCurrentUser(user);
          }
        }
      }
    } catch (err) {
      console.error('Failed to initialize session after payment:', err);
    }
    setView('app');
  }, [adminUserId]);

  // ── Login Handlers ──────────────────────────────────────────────────────
  const handleLoginSuccess = useCallback((data: { user: any; token: string }) => {
    if (data?.token) {
      localStorage.setItem('campus360_session_token', data.token);
    }
    setCurrentUser(data.user);
    setView('app');
    showToast(`Bienvenue ${data.user.full_name || ''} !`, 'success');
  }, [showToast]);

  const handleUnverifiedEmailFromLogin = useCallback((data: { userId: string; email: string }) => {
    setUnverifiedUser(data);
    setView('verify-email');
    if (window.campusAPI?.emailVerification) {
      window.campusAPI.emailVerification.create(data.userId)
        .then((res) => {
          if (res?.devOtpCode) setDevOtpHelper(res.devOtpCode);
        })
        .catch(() => {});
    }
    showToast('Veuillez saisir le code de confirmation envoyé à votre adresse email.', 'info');
  }, [showToast]);

  const handleStandaloneEmailVerified = useCallback(async () => {
    showToast('Adresse email confirmée avec succès !', 'success');
    if (unverifiedUser?.userId && window.campusAPI?.auth) {
      try {
        const session = await window.campusAPI.auth.createSession(unverifiedUser.userId);
        if (session?.token) {
          localStorage.setItem('campus360_session_token', session.token);
          const user = await window.campusAPI.auth.verifySession(session.token);
          if (user) {
            setCurrentUser(user);
            setView('app');
            return;
          }
        }
      } catch {
        // fallback to login
      }
    }
    setView('login');
  }, [unverifiedUser, showToast]);

  // ── Logout Handler ──────────────────────────────────────────────────────
  const handleLogout = useCallback(async () => {
    const token = localStorage.getItem('campus360_session_token');
    if (token && window.campusAPI?.auth) {
      try {
        await window.campusAPI.auth.invalidateSession(token);
      } catch {
        // ignore
      }
    }
    localStorage.removeItem('campus360_session_token');
    setCurrentUser(null);
    setView('login');
    showToast('Vous avez été déconnecté.', 'info');
  }, [showToast]);

  // ── Loading state ───────────────────────────────────────────────────────
  if (isChecking) {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-campus-blue border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-gray-500">Chargement de Campus360...</p>
        </div>
      </div>
    );
  }

  // ── Login view ──────────────────────────────────────────────────────────
  if (view === 'login') {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        onUnverifiedEmail={handleUnverifiedEmailFromLogin}
        onStartOnboarding={() => {
          setOnboardingStep(0);
          setView('onboarding');
        }}
      />
    );
  }

  // ── Standalone Email Verification view ──────────────────────────────────
  if (view === 'verify-email' && unverifiedUser) {
    return (
      <EmailVerificationStep
        email={unverifiedUser.email}
        userId={unverifiedUser.userId}
        initialDevOtp={devOtpHelper}
        onVerified={handleStandaloneEmailVerified}
        onBack={() => setView('login')}
      />
    );
  }

  // ── Onboarding view ─────────────────────────────────────────────────────
  if (view === 'onboarding') {
    switch (onboardingStep) {
      case 0:
        return (
          <WelcomeStep onNext={goNext} />
        );

      case 1:
        return (
          <EstablishmentTypeStep
            value={onboardingData.establishmentType}
            onChange={(type: EstablishmentType) =>
              setOnboardingData((d) => ({ ...d, establishmentType: type }))
            }
            onNext={goNext}
            onBack={goBack}
          />
        );

      case 2:
        return (
          <SchoolInfoStep
            data={onboardingData.school}
            establishmentType={onboardingData.establishmentType!}
            onChange={(data: Partial<School>) =>
              setOnboardingData((d) => ({ ...d, school: { ...d.school, ...data } }))
            }
            onNext={goNext}
            onBack={goBack}
          />
        );

      case 3:
        return (
          <SchoolUploadStep
            logoPath={logoPreview}
            stampPath={stampPreview}
            onLogoChange={setLogoPreview}
            onStampChange={setStampPreview}
            onNext={goNext}
            onBack={goBack}
          />
        );

      case 4:
        return (
          <DocumentPreviewStep
            schoolData={onboardingData.school}
            logoPreview={logoPreview}
            stampPreview={stampPreview}
            onNext={goNext}
            onBack={goBack}
          />
        );

      case 5:
        return (
          <CreateAccountStep
            data={onboardingData.admin}
            onChange={(data) =>
              setOnboardingData((d) => ({ ...d, admin: { ...d.admin, ...data } }))
            }
            onNext={handleCreateAccount}
            onBack={goBack}
          />
        );

      case 6:
        return (
          <EmailVerificationStep
            email={onboardingData.admin.email}
            userId={adminUserId}
            initialDevOtp={devOtpHelper}
            onVerified={handleEmailVerifiedInOnboarding}
            onBack={goBack}
          />
        );

      case 7:
        return (
          <SubscriptionStep
            selectedPack={onboardingData.selectedPack}
            onChange={(pack: SubscriptionPack) =>
              setOnboardingData((d) => ({ ...d, selectedPack: pack }))
            }
            onNext={goNext}
            onBack={goBack}
          />
        );

      case 8:
        return (
          <PaymentActivationStep
            schoolData={onboardingData.school}
            adminData={{
              full_name: onboardingData.admin.full_name,
              email: onboardingData.admin.email,
            }}
            selectedPack={onboardingData.selectedPack!}
            onPaymentSuccess={handlePaymentSuccess}
            onBack={goBack}
          />
        );

      default:
        return null;
    }
  }

  // ── App view: render current page ───────────────────────────────────────
  const meta = PAGE_META[currentPage] ?? { title: 'Campus360' };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setCurrentPage} />;
      case 'students':
        return <StudentsPage onNavigate={setCurrentPage} />;
      case 'staff':
        return <StaffPage onNavigate={setCurrentPage} />;
      case 'teachers':
        return <TeachersPage />;
      case 'classes':
        return <ClassesPage onNavigate={setCurrentPage} />;
      case 'subjects':
        return <SubjectsPage />;
      case 'timetable':
        return <TimetablePage />;
      case 'enrollments':
        return <EnrollmentsPage onNavigate={setCurrentPage} />;
      case 'grades':
        return <GradesPage onNavigate={setCurrentPage} />;
      case 'bulletins':
        return <BulletinsPage onNavigate={setCurrentPage} />;
      case 'cards':
        return <CardsPage />;
      case 'attendance':
        return <AttendancePage onNavigate={setCurrentPage} />;
      case 'payments':
        return <PaymentsPage onNavigate={setCurrentPage} />;
      case 'statistics':
        return <StatisticsPage />;
      case 'settings':
        return <SettingsPage onNavigate={setCurrentPage} />;
      case 'subscription':
        return <SubscriptionPage />;
      default:
        return null;
    }
  };

  return (
    <MainLayout
      currentPage={currentPage}
      onNavigate={setCurrentPage}
      pageTitle={meta.title}
      pageSubtitle={meta.subtitle}
      currentUser={currentUser}
      onLogout={handleLogout}
    >
      {renderPage()}
    </MainLayout>
  );
};

// ── Root App component (wraps with ToastProvider) ────────────────────────────
function App() {
  return (
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  );
}

export default App;
