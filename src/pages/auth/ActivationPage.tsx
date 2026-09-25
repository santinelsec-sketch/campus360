import React, { useEffect, useState } from 'react';
import { Button } from '../../components/ui';

interface ActivationPageProps {
  token: string;
}

export const ActivationPage: React.FC<ActivationPageProps> = ({ token }) => {
  const [status, setStatus] = useState<'loading' | 'success' | 'invalid' | 'expired' | 'used' | 'error'>('loading');

  useEffect(() => {
    const activate = async () => {
      try {
        // ── Sécurité : aucun appel HTTP direct depuis le Renderer ──────────
        // Déléguer au Main process via IPC (couche API centralisée).
        if (!window.campusAPI?.serverAuth?.activate) {
          console.error('[ActivationPage] campusAPI.serverAuth.activate non disponible.');
          setStatus('error');
          return;
        }

        await window.campusAPI.serverAuth.activate({ token });
        setStatus('success');
      } catch (err: any) {
        // Interpréter le code d'erreur renvoyé par le Main process
        const code: string | undefined = err?.code ?? err?.error;
        switch (code) {
          case 'TOKEN_USED':
            setStatus('used');
            break;
          case 'TOKEN_EXPIRED':
            setStatus('expired');
            break;
          case 'INVALID_TOKEN':
          case 'NOT_FOUND':
            setStatus('invalid');
            break;
          default:
            setStatus('error');
            break;
        }
      }
    };
    activate();
  }, [token]);

  const goToApp = () => {
    window.location.href = '/';
  };

  return (
    <div className="flex flex-col items-center justify-center h-screen w-screen bg-gray-50 p-4">
      <div className="bg-white p-8 rounded-xl shadow-sm max-w-md w-full text-center">
        {status === 'loading' && (
          <div>
            <div className="w-12 h-12 border-4 border-campus-blue border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-semibold">Activation en cours...</h2>
            <p className="text-gray-500 mt-2">Veuillez patienter pendant que nous vérifions votre lien.</p>
          </div>
        )}
        {status === 'success' && (
          <div>
            <div className="text-campus-green text-5xl mb-4">✓</div>
            <h2 className="text-xl font-semibold">Compte activé !</h2>
            <p className="text-gray-500 mt-2">Votre adresse email a été confirmée avec succès. Vous pouvez maintenant vous connecter à votre établissement.</p>
            <Button className="mt-6 w-full" onClick={goToApp}>Retourner vers Campus360</Button>
          </div>
        )}
        {status === 'invalid' && (
          <div>
            <div className="text-red-500 text-5xl mb-4">✗</div>
            <h2 className="text-xl font-semibold">Lien invalide</h2>
            <p className="text-gray-500 mt-2">Le lien d'activation est incorrect ou introuvable.</p>
            <Button className="mt-6 w-full" onClick={goToApp}>Retourner vers Campus360</Button>
          </div>
        )}
        {status === 'expired' && (
          <div>
            <div className="w-14 h-14 mx-auto bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mb-4">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold">Lien expiré</h2>
            <p className="text-gray-500 mt-2">Ce lien d'activation a expiré. Veuillez demander un nouveau lien de confirmation.</p>
            <Button className="mt-6 w-full" onClick={goToApp}>Retourner vers Campus360</Button>
          </div>
        )}
        {status === 'used' && (
          <div>
            <div className="w-14 h-14 mx-auto bg-blue-50 text-campus-blue rounded-full flex items-center justify-center mb-4">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold">Lien déjà utilisé</h2>
            <p className="text-gray-500 mt-2">Ce compte a déjà été activé. Vous pouvez vous connecter directement.</p>
            <Button className="mt-6 w-full" onClick={goToApp}>Retourner vers Campus360</Button>
          </div>
        )}
        {status === 'error' && (
          <div>
            <div className="text-red-500 text-5xl mb-4">!</div>
            <h2 className="text-xl font-semibold">Erreur serveur</h2>
            <p className="text-gray-500 mt-2">Une erreur est survenue lors de l'activation. Veuillez réessayer ultérieurement.</p>
            <Button className="mt-6 w-full" onClick={goToApp}>Retourner vers Campus360</Button>
          </div>
        )}
      </div>
    </div>
  );
};
