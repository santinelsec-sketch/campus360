import React from 'react';

interface LoadingSpinnerProps {
  message?: string;
  size?: 'small' | 'medium' | 'large';
  fullScreen?: boolean;
}

/**
 * Composant spinner de chargement
 * Affiche une animation de chargement avec message
 */
export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  message = 'Chargement...',
  size = 'medium',
  fullScreen = false,
}) => {
  const sizeClasses = {
    small: 'w-8 h-8',
    medium: 'w-12 h-12',
    large: 'w-16 h-16',
  };

  const spinnerContent = (
    <div className="flex flex-col items-center justify-center gap-4">
      {/* Spinner */}
      <div className="relative">
        <div
          className={`${sizeClasses[size]} rounded-full border-4 border-gray-200 border-t-blue-600 animate-spin`}
        />
      </div>

      {/* Message */}
      {message && (
        <p className="text-gray-600 text-center text-sm font-medium">
          {message}
        </p>
      )}

      {/* Indicateur de progression */}
      <div className="w-48 h-1 bg-gray-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-600 animate-pulse"
          style={{
            animation: 'slideIn 1.5s ease-in-out infinite',
          }}
        />
      </div>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8 shadow-xl">
          {spinnerContent}
        </div>
      </div>
    );
  }

  return spinnerContent;
};

/**
 * Composant de confirmation email avec spinner
 */
export const EmailVerificationSpinner: React.FC<{
  email: string;
  remainingTime?: number;
}> = ({ email, remainingTime = 60 }) => {
  const [timeLeft, setTimeLeft] = React.useState(remainingTime);

  React.useEffect(() => {
    if (timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft(t => t - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl p-8 max-w-md w-full">
        {/* En-tête */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
            <svg
              className="w-8 h-8 text-blue-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
              />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Vérification Email
          </h1>
        </div>

        {/* Message */}
        <div className="mb-6 text-center">
          <p className="text-gray-600 mb-2">
            Un email de confirmation a été envoyé à:
          </p>
          <p className="text-gray-900 font-semibold break-all text-sm">
            {email}
          </p>
        </div>

        {/* Spinner */}
        <div className="mb-8">
          <LoadingSpinner
            message="Vérification en cours..."
            size="medium"
          />
        </div>

        {/* Timer */}
        {timeLeft > 0 && (
          <div className="text-center mb-4">
            <p className="text-sm text-gray-500">
              Renouveau dans{' '}
              <span className="font-semibold text-blue-600">
                {timeLeft}s
              </span>
            </p>
          </div>
        )}

        {/* Instructions */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-gray-700">
          <p className="font-semibold mb-2">📝 Instructions:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Vérifiez votre boîte de réception</li>
            <li>Cliquez sur le lien dans l'email</li>
            <li>Revenez à cette page</li>
          </ul>
        </div>

        {/* Lien resend (optionnel) */}
        <div className="mt-6 text-center">
          <p className="text-xs text-gray-500 mb-2">
            Pas reçu d'email?
          </p>
          <button
            className="text-blue-600 hover:text-blue-700 font-medium text-sm"
            onClick={() => window.location.reload()}
          >
            Réessayer
          </button>
        </div>
      </div>

      <style>{`
        @keyframes slideIn {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(0); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
};

export default LoadingSpinner;
