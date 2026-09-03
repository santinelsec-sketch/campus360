import React, { useState } from 'react';
import { Button, Input, Card } from '../../components/ui';

interface LoginPageProps {
  onLoginSuccess: (data: { user: any; token: string }) => void;
  onUnverifiedEmail: (data: { userId: string; email: string }) => void;
  onStartOnboarding?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onUnverifiedEmail,
  onStartOnboarding,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Veuillez renseigner votre email et votre mot de passe.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (typeof window.campusAPI === 'undefined') {
        // Dev mode without Electron
        onLoginSuccess({
          user: { id: 'dev-user', full_name: 'Administrateur (Dev)', email, role: 'admin' },
          token: 'dev-token',
        });
        return;
      }

      const res = await window.campusAPI.auth.login({ email, password });
      
      // If login succeeds
      if (res && res.token && res.user) {
        onLoginSuccess(res);
      }
    } catch (err: any) {
      const errMessage = err?.message || 'Identifiants invalides ou erreur serveur.';
      
      // Check if unverified error
      if (err?.unverified && err?.userId) {
        onUnverifiedEmail({ userId: err.userId, email: err.email || email.trim() });
        return;
      }

      if (errMessage.includes('non vérifiée') || errMessage.includes('unverified')) {
        try {
          // Look up user id by email to redirect to verification
          const userRow = (await window.campusAPI?.db?.get(
            'SELECT id, email, is_email_verified FROM users WHERE LOWER(email) = ?',
            email.trim().toLowerCase(),
          )) as { id: string; email: string; is_email_verified: number } | undefined;

          if (userRow && userRow.is_email_verified === 0) {
            onUnverifiedEmail({ userId: userRow.id, email: userRow.email });
            return;
          }
        } catch {
          // ignore lookup error and show generic error
        }
      }

      setError(errMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-campus-blue text-white text-2xl font-bold shadow-lg shadow-campus-blue/20 mb-4">
            🏫
          </div>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Campus360</h1>
          <p className="mt-1 text-sm text-gray-500">Connexion à votre espace d'administration</p>
        </div>

        {/* Login Card */}
        <Card className="shadow-xl border-gray-100 backdrop-blur-sm bg-white/95 p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-2">
                <span className="text-base">⚠️</span>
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
