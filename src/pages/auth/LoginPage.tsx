import React, { useState, useEffect } from 'react';
import { Button, Input, Card } from '../../components/ui';
import iconPng from '../../../public/icon.png';

interface LoginPageProps {
  onLoginSuccess: (data: { user: any; token: string }) => void;
  onUnverifiedEmail: (data: { userId: string; email: string }) => void;
  onStartOnboarding?: () => void;
  initialError?: string | null;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onUnverifiedEmail,
  onStartOnboarding,
  initialError,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);
  const [appVersion, setAppVersion] = useState<string>('');

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  useEffect(() => {
    if (typeof window.campusAPI !== 'undefined') {
      window.campusAPI.app.getVersion()
        .then((v: string) => setAppVersion(v))
        .catch(() => {/* ignore — version remains empty */});
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Veuillez renseigner votre email et votre mot de passe.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // ── Sécurité : aucun appel direct depuis le Renderer ───────────────────
      // Le Renderer délègue au Main process via IPC (preload/contextBridge).
      // Les tokens Supabase sont stockés chiffrés côté Main process.
      if (!window.campusAPI?.supabaseAuth) {
        throw new Error("Service d'authentification non disponible. Veuillez redémarrer l'application.");
      }

      // 1. Authentification Supabase (Main process)
      const loginRes = await window.campusAPI.supabaseAuth.login({
        email: email.trim(),
        password,
      });

      // 2. Récupération du profil et vérification de l'activation
      const profile = await window.campusAPI.supabaseAuth.profile();

      if (profile.status !== 'active') {
        await window.campusAPI.supabaseAuth.logout().catch(() => {});
        const msg = profile.status === 'suspended'
          ? 'Votre compte est suspendu, contactez le support.'
          : "Votre compte n'est pas encore activé.";
        setError(msg);
        return;
      }

      // 3. Succès -> informer l'application
      onLoginSuccess({
        user: {
          id: profile.user_id || loginRes.user_id,
          email: profile.email || loginRes.email || email.trim(),
          full_name: (profile.email || loginRes.email || email.trim()).split('@')[0],
          role: 'admin',
          establishment: profile.establishment_id,
          account_status: profile.status,
        },
        token: '',
      });

      /* ── ANCIEN FLUX serverAuth (conservé en fallback désactivé) ──────────
      if (window.campusAPI?.serverAuth) {
        const sessionInfo = await window.campusAPI.serverAuth.login({
          email: email.trim(),
          password,
        });

        onLoginSuccess({
          user: {
            id: sessionInfo.user_id,
            email: sessionInfo.email,
            full_name: sessionInfo.full_name ?? '',
            role: sessionInfo.role,
            establishment: sessionInfo.establishment,
            account_status: sessionInfo.account_status,
          },
          token: '',
        });
      }
      ─────────────────────────────────────────────────────────────────────── */
    } catch (err: any) {
      // Cas spécial : email non confirmé
      if (
        err?.code === 'UNVERIFIED_EMAIL' ||
        err?.message?.toLowerCase().includes('confirmée') ||
        err?.message?.toLowerCase().includes('non confirm')
      ) {
        onUnverifiedEmail({ userId: '', email: email.trim() });
        return;
      }
      setError(err?.message || 'Identifiants invalides ou erreur serveur.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-campus-blue shadow-lg shadow-campus-blue/20 mb-4 overflow-hidden p-1">
            <img src={iconPng} alt="Campus360" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Campus360</h1>
          <p className="mt-1 text-sm text-gray-500">Connexion à votre espace d'administration</p>
        </div>

        {/* Login Card */}
        <Card className="shadow-xl border-gray-100 backdrop-blur-sm bg-white/95 p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-2">
                <svg className="w-5 h-5 text-red-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span className="flex-1">{error}</span>
              </div>
            )}

            <Input
              label="Adresse e-mail"
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@etablissement.cm"
              autoComplete="email"
              required
            />

            <div>
              <Input
                label="Mot de passe"
                type="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Votre mot de passe"
                autoComplete="current-password"
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full justify-center py-2.5 text-base font-semibold"
              loading={isLoading}
              disabled={isLoading || !email.trim() || !password}
            >
              Se connecter →
            </Button>
          </form>

          {onStartOnboarding && (
            <div className="mt-6 pt-6 border-t border-gray-100 text-center">
              <button
                type="button"
                onClick={onStartOnboarding}
                className="text-xs text-gray-500 hover:text-campus-blue transition-colors hover:underline"
              >
                Configurer un nouvel établissement
              </button>
            </div>
          )}
        </Card>

        {/* Footer info */}
        <p className="mt-6 text-center text-xs text-gray-400">
          Campus360 v1.0.0 — Gestion scolaire sécurisée
        </p>
      </div>
    </div>
  );
};
