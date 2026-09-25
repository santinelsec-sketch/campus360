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
  SubscriptionStep,
  PaymentActivationStep,
} from '../components/onboarding';
import { LoginPage } from '../pages/auth';
import { ActivationPage } from '../pages/auth/ActivationPage';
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
type AppView = 'onboarding' | 'login' | 'app' | 'activation';

type TimeoutResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: 'timeout' | 'error'; error?: any };

function withTimeoutResult<T>(promise: Promise<T>, timeoutMs: number): Promise<TimeoutResult<T>> {
  return new Promise<TimeoutResult<T>>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ ok: false, reason: 'timeout' });
      }
    }, timeoutMs);

    promise
      .then((value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ ok: true, value });
        }
      })
      .catch((error) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ ok: false, reason: 'error', error });
        }
      });
  });
}

const AppInner: React.FC = () => {
  const { showToast } = useToast();

  const [view, setView] = useState<AppView>('onboarding');
  const [activationToken, setActivationToken] = useState<string | null>(null);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [isChecking, setIsChecking] = useState(true);
  const [loginErrorMessage, setLoginErrorMessage] = useState<string | null>(null);

  // Authenticated user state
  const [currentUser, setCurrentUser] = useState<any>(null);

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
      // 1. Vérifier le lien d'activation
      const path = window.location.pathname;
      if (path.startsWith('/activate/')) {
        const token = path.split('/')[2];
        if (token) {
          setActivationToken(token);
          setView('activation');
          setIsChecking(false);
          return;
        }
      }

      if (isDev) {
        // En mode navigateur sans Electron
        setIsChecking(false);
        return;
      }

      try {
        // 2. Vérification automatique de session Supabase (timeout 5 secondes)
        if (window.campusAPI?.supabaseAuth) {
          try {
            const sessionRes = await withTimeoutResult(
              window.campusAPI.supabaseAuth.session(),
              5000,
            );

            if (sessionRes.ok && sessionRes.value && sessionRes.value.user_id) {
              const sessionData = sessionRes.value;

              // Session Supabase existante -> vérifier si le profil est toujours actif
              const profileRes = await withTimeoutResult(
                window.campusAPI.supabaseAuth.profile(),
                5000,
              );

              if (profileRes.ok && profileRes.value) {
                const profile = profileRes.value;
                if (profile.status === 'active') {
                  // Compte actif -> aller directement à l'écran principal
                  const restoredUser = {
                    id: profile.user_id,
                    email: profile.email || sessionData.email,
                    full_name: (profile.email || sessionData.email || '').split('@')[0],
                    role: 'admin',
                    establishment: profile.establishment_id,
                    account_status: profile.status,
                  };

                  // Synchroniser la session SQLite locale
                  if (window.campusAPI?.auth) {
                    try {
                      const email = restoredUser.email;
                      const localUser = await window.campusAPI.auth.localUser(email);
                      const localUserId = localUser ? localUser.id : restoredUser.id;

                      if (!localUser) {
                        await window.campusAPI.auth.createLocalUser({
                          id: localUserId,
                          fullName: restoredUser.full_name,
                          email,
                          passwordHash: 'from_supabase_auth',
                        });
                      } else {
                        await window.campusAPI.auth.verifyLocalUser(localUserId);
                      }

                      const localSession = await window.campusAPI.auth.createSession(localUserId);
                      if (localSession?.token) {
                        localStorage.setItem('campus360_session_token', localSession.token);
                      }
                    } catch (syncErr) {
                      console.error('Erreur synchronisation SQLite locale:', syncErr);
                    }
                  }

                  setCurrentUser(restoredUser);

                  // Vérification licence
                  try {
                    const licenseRes = await window.campusAPI?.license?.check();
                    if (licenseRes && !licenseRes.valid) {
                      setCurrentPage('subscription');
                    }
                  } catch {
                    setCurrentPage('subscription');
                  }

                  setView('app');
                  setIsChecking(false);
                  return;
                } else {
                  // Le compte n'est plus actif (ex: suspendu entre-temps)
                  await window.campusAPI.supabaseAuth.logout().catch(() => {});
                  const msg = profile.status === 'suspended'
                    ? 'Votre compte est suspendu. Contactez le support Campus360.'
                    : "Votre compte n'est pas encore activé. Contactez l'administrateur.";
                  setLoginErrorMessage(msg);
                  setView('login');
                  setIsChecking(false);
                  return;
                }
              } else if (!profileRes.ok && profileRes.reason === 'error') {
                const err = profileRes.error;
                const isSuspendedOrInactive =
                  err?.code === 'ACCOUNT_INACTIVE' ||
                  err?.message?.toLowerCase().includes('suspendu') ||
                  err?.message?.toLowerCase().includes('inactif');

                if (isSuspendedOrInactive) {
                  await window.campusAPI.supabaseAuth.logout().catch(() => {});
                  setLoginErrorMessage(err?.message || 'Votre compte est inactif ou suspendu.');
                  setView('login');
                  setIsChecking(false);
                  return;
                }
              }
            }
          } catch (sessionErr) {
            console.warn('Erreur vérification session Supabase au démarrage:', sessionErr);
          }
        }

        // 3. Fallback : Vérifier session locale SQLite existante
        const storedToken = localStorage.getItem('campus360_session_token');
        if (storedToken && window.campusAPI?.auth) {
          try {
            const sessionUser = await window.campusAPI.auth.verifySession(storedToken);
            if (sessionUser && sessionUser.id) {
              setCurrentUser(sessionUser);
              try {
                const licenseRes = await window.campusAPI?.license?.check();
                if (licenseRes && !licenseRes.valid) {
                  setCurrentPage('subscription');
                }
              } catch {
                setCurrentPage('subscription');
              }
              setView('app');
              setIsChecking(false);
              return;
            }
          } catch {
            localStorage.removeItem('campus360_session_token');
          }
        }

        // 4. Vérifier si un établissement existe (onboarding)
        const school = await window.campusAPI?.school?.get();
        if (!school) {
          setView('onboarding');
          setIsChecking(false);
          return;
        }

        // 5. Aucune session valide -> Afficher l'écran de connexion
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

  // ── Step 5: Create account via IPC/Server ─────────────────────────────
  const handleCreateAccount = useCallback(async () => {
    if (isDev) {
      goNext();
      return;
    }
    try {
      const { admin, school, establishmentType } = onboardingData;

      // 1. Appeler l'API serveur via le processus Main
      if (!window.campusAPI) {
        throw new Error("Le service de communication avec le serveur n'est pas disponible.");
      }
      const data = await window.campusAPI.serverAuth.register({
        schoolType: establishmentType ?? '',
        schoolName: school.name ?? '',
        contactName: admin.full_name,
        email: admin.email,
        password: admin.password,
      });

      const serverUserId = data.userId;

      // 2. Ne supprime aucune donnée SQLite : créer en local
      if (window.campusAPI) {
        const hashedPassword = await window.campusAPI.auth.hashPassword(admin.password);
        await window.campusAPI.school.create({
          name: school.name,
          type: establishmentType,
          address: school.address,
          phone: school.phone,
          email: school.email ?? '',
          academic_year: school.academic_year,
          logo_path: logoPreview,
          stamp_path: stampPreview,
        });

        const userId = serverUserId || crypto.randomUUID();
        await window.campusAPI.auth.createLocalUser({
          id: userId, fullName: admin.full_name, email: admin.email, passwordHash: hashedPassword,
        });
        setAdminUserId(userId);
      }

      showToast("Inscription réussie. Un email d'activation a été envoyé.", 'success');
      goNext();
    } catch (err: any) {
      console.error('Account creation failed:', err);
      showToast(err?.message || "Une erreur est survenue lors de la création du compte.", 'error');
    }
  }, [onboardingData, logoPreview, stampPreview, goNext, showToast]);

  // ── Step 6: Email verified → continue ───────────────────────────────────
  // ── Step 8: Payment success → switch to app ─────────────────────────────
  const handlePaymentSuccess = useCallback(async () => {
    if (isDev) {
      setView('app');
      return;
    }
    try {
      if (adminUserId && window.campusAPI) {
        const session = await window.campusAPI.auth.createSession(adminUserId);
        if (session?.token) {
          localStorage.setItem('campus360_session_token', session.token);
          const user = await window.campusAPI.auth.verifySession(session.token);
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
  const handleLoginSuccess = useCallback(async (data: { user: any; token: string }) => {
    setLoginErrorMessage(null);
    let finalToken = data?.token;
    
    // Prépare proprement la session SQLite locale après authentification serveur
    if (window.campusAPI && data.user) {
      try {
        const email = data.user.email;
        const localUser = await window.campusAPI.auth.localUser(email);
        let localUserId = localUser ? localUser.id : data.user.id;
        
        if (!localUser) {
           await window.campusAPI.auth.createLocalUser({
             id: localUserId, fullName: data.user.full_name, email, passwordHash: 'from_server_auth',
           });
        } else {
           await window.campusAPI.auth.verifyLocalUser(localUserId);
        }
        
        const localSession = await window.campusAPI.auth.createSession(localUserId);
        if (localSession?.token) {
          finalToken = localSession.token;
        }
      } catch (err) {
        console.error('Erreur préparation session locale SQLite:', err);
      }
    }

    if (finalToken) {
      localStorage.setItem('campus360_session_token', finalToken);
    }
    setCurrentUser(data.user);

    try {
      const licenseRes = await window.campusAPI?.license?.check();
      if (licenseRes && !licenseRes.valid) {
        setCurrentPage('subscription');
        showToast('Aucune licence active détectée. Veuillez activer ou souscrire un abonnement.', 'warning');
      }
    } catch {
      setCurrentPage('subscription');
    }

    setView('app');
    showToast(`Bienvenue ${data.user.full_name || ''} !`, 'success');
  }, [showToast]);

  const handleUnverifiedEmailFromLogin = useCallback((data: { userId: string; email: string }) => {
    void data;
    showToast('Consultez l’email envoyé par Campus360 pour confirmer votre adresse, puis reconnectez-vous.', 'info');
    setView('login');
  }, [showToast]);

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
    if (window.campusAPI?.supabaseAuth) {
      try {
        await window.campusAPI.supabaseAuth.logout();
      } catch {
        // ignore
      }
    }
    localStorage.removeItem('campus360_session_token');
    setCurrentUser(null);
    setLoginErrorMessage(null);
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
        initialError={loginErrorMessage}
        onStartOnboarding={() => {
          setOnboardingStep(0);
          setView('onboarding');
        }}
      />
    );
  }

  // ── Activation view ───────────────────────────────────────────────────────
  if (view === 'activation' && activationToken) {
    return <ActivationPage token={activationToken} />;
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
          <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
            <div className="w-full max-w-md rounded-xl bg-white p-8 text-center shadow-sm">
              <h2 className="text-xl font-semibold">Confirmez votre adresse email</h2>
              <p className="mt-3 text-gray-500">Un lien de confirmation a été envoyé par le serveur Campus360 à {onboardingData.admin.email}. Ouvrez ce lien pour activer votre compte.</p>
              <button className="mt-6 w-full rounded-lg bg-campus-blue px-4 py-3 font-semibold text-white" onClick={() => setView('login')}>Retour à la connexion</button>
            </div>
          </div>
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
