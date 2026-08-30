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
import type { OnboardingData, EstablishmentType, School, SubscriptionPack } from '../types';

// ── Dev-mode guard ───────────────────────────────────────────────────────────
const isDev = typeof window.campusAPI === 'undefined';

// ── Page imports ────────────────────────────────────────────────────────────
import { DashboardPage } from '../pages/dashboard';
import { StudentsPage } from '../pages/students';
import { StaffPage } from '../pages/staff';
import { ClassesPage } from '../pages/classes';
import { EnrollmentsPage } from '../pages/enrollments';
import { GradesPage } from '../pages/grades';
import { BulletinsPage } from '../pages/bulletins';
import { AttendancePage } from '../pages/attendance';
import { PaymentsPage } from '../pages/payments';
import { SettingsPage } from '../pages/settings';

// ── Page titles ─────────────────────────────────────────────────────────────
const PAGE_META: Record<string, { title: string; subtitle?: string }> = {
  dashboard: { title: 'Tableau de bord', subtitle: "Vue d'ensemble de votre établissement" },
  students: { title: 'Élèves', subtitle: 'Gestion des élèves' },
  staff: { title: 'Personnel', subtitle: 'Gestion du personnel' },
  classes: { title: 'Classes', subtitle: 'Gestion des classes' },
  enrollments: { title: 'Inscriptions', subtitle: 'Gestion des inscriptions' },
  grades: { title: 'Notes', subtitle: 'Saisie et gestion des notes' },
  bulletins: { title: 'Bulletins', subtitle: 'Génération des bulletins' },
  attendance: { title: 'Absences', subtitle: 'Suivi des absences' },
  payments: { title: 'Paiements', subtitle: 'Gestion des paiements' },
  settings: { title: 'Paramètres', subtitle: "Configuration de l'application" },
};

// ── App inner (needs Toast) ─────────────────────────────────────────────────
type AppView = 'onboarding' | 'app';

const AppInner: React.FC = () => {
  const { showToast } = useToast();

  const [view, setView] = useState<AppView>('onboarding');
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [isChecking, setIsChecking] = useState(true);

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

  // ── On mount: check if school already exists ────────────────────────────
  useEffect(() => {
    const checkExisting = async () => {
      if (isDev) {
        // In dev mode (no Electron), always start onboarding
        setIsChecking(false);
        return;
      }
      try {
        const school = await window.campusAPI!.school.get();
        if (school) {
          setView('app');
        }
      } catch {
        // No school found — start onboarding
      } finally {
        setIsChecking(false);
      }
    };
    checkExisting();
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
      const schoolResult = await window.campusAPI!.school.create({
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

      // Create email verification
      await window.campusAPI!.emailVerification.create(userId);

      goNext();
    } catch (err) {
      console.error('Account creation failed:', err);
      showToast("Une erreur est survenue lors de la création du compte. Veuillez réessayer.", 'error');
    }
  }, [onboardingData, logoPreview, stampPreview, goNext, showToast]);

  // ── Step 6: Email verified → continue ───────────────────────────────────
  const handleEmailVerified = useCallback(() => {
    goNext();
  }, [goNext]);

  // ── Step 8: Payment success → switch to app ─────────────────────────────
  const handlePaymentSuccess = useCallback(() => {
    if (isDev) {
      // In dev mode, skip subscription persistence and go straight to app
      setView('app');
      return;
    }
    try {
      // Mark email as verified
      window.campusAPI!.db.run(
        `UPDATE users SET is_email_verified = 1 WHERE email = ?`,
        onboardingData.admin.email,
      );
    } catch (err) {
      console.error('Failed to verify email in DB:', err);
    }
    setView('app');
  }, [onboardingData.admin.email]);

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
            onVerified={handleEmailVerified}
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
      case 'classes':
        return <ClassesPage onNavigate={setCurrentPage} />;
      case 'enrollments':
        return <EnrollmentsPage onNavigate={setCurrentPage} />;
      case 'grades':
        return <GradesPage onNavigate={setCurrentPage} />;
      case 'bulletins':
        return <BulletinsPage onNavigate={setCurrentPage} />;
      case 'attendance':
        return <AttendancePage onNavigate={setCurrentPage} />;
      case 'payments':
        return <PaymentsPage onNavigate={setCurrentPage} />;
      case 'settings':
        return <SettingsPage onNavigate={setCurrentPage} />;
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
