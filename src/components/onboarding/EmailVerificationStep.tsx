import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Button, LoadingSpinner } from '../ui';
import { OnboardingLayout } from './OnboardingLayout';

interface EmailVerificationStepProps {
  email: string;
  userId: string;
  onVerified: () => void;
  onBack: () => void;
}

type VerificationState = 'idle' | 'loading' | 'success' | 'error';

export const EmailVerificationStep: React.FC<EmailVerificationStepProps> = ({
  email,
  userId,
  onVerified,
  onBack,
}) => {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [state, setState] = useState<VerificationState>('idle');
  const [countdown, setCountdown] = useState(60);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const code = digits.join('');
  const isComplete = code.length === 6;

  // Countdown timer for resend
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Auto-continue on success
  useEffect(() => {
    if (state === 'success') {
      const timer = setTimeout(() => onVerified(), 2000);
      return () => clearTimeout(timer);
    }
  }, [state, onVerified]);

  const focusInput = useCallback((index: number) => {
    inputRefs.current[index]?.focus();
  }, []);

  const handleChange = useCallback(
    (index: number, value: string) => {
      // Only accept single digits
      if (value && !/^\d$/.test(value)) return;

      const newDigits = [...digits];
      newDigits[index] = value;
      setDigits(newDigits);
      setState('idle');

      // Auto-focus next input
      if (value && index < 5) {
        focusInput(index + 1);
      }
    },
    [digits, focusInput]
  );

  const handleKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace') {
        if (!digits[index] && index > 0) {
          // If current is empty, move to previous and clear it
          const newDigits = [...digits];
          newDigits[index - 1] = '';
          setDigits(newDigits);
          focusInput(index - 1);
        } else if (digits[index]) {
          // Clear current
          const newDigits = [...digits];
          newDigits[index] = '';
          setDigits(newDigits);
        }
      }
    },
    [digits, focusInput]
  );

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 0) return;

    const newDigits = [...Array(6).fill('')];
    for (let i = 0; i < pasted.length; i++) {
      newDigits[i] = pasted[i];
    }
    setDigits(newDigits);
    setState('idle');

    // Focus the next empty input or the last one
    const nextIndex = Math.min(pasted.length, 5);
    focusInput(nextIndex);
  }, [focusInput]);

  const handleVerify = async () => {
    if (!isComplete || state === 'loading') return;
    setState('loading');
    try {
      const result = await window.campusAPI?.emailVerification?.verify(userId, code);
      if (result?.success) {
        setState('success');
      } else {
        setState('error');
        setDigits(Array(6).fill(''));
        focusInput(0);
      }
    } catch {
      setState('error');
      setDigits(Array(6).fill(''));
      focusInput(0);
    }
  };

  const handleResend = () => {
    if (countdown > 0) return;
    setDigits(Array(6).fill(''));
    setCountdown(60);
    setState('idle');
    focusInput(0);
    // The actual resend is handled by the parent via IPC
  };

  const isLoadingState = state === 'loading';

  if (state === 'success') {
    return (
      <OnboardingLayout
        leftTitle="Vérifiez votre adresse e-mail"
        leftDescription="Nous avons envoyé un code de vérification à votre adresse e-mail."
        showStepper={true}
        currentStep={6}
        showBack={false}
      >
        <div className="py-6 flex flex-col items-center justify-center flex-1">
          <div className="w-16 h-16 rounded-full bg-campus-green/10 flex items-center justify-center">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path d="M8 16l6 6 10-12" stroke="#16A34A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <p className="mt-4 text-lg font-semibold text-campus-green">
            Adresse e-mail vérifiée
          </p>
        </div>
      </OnboardingLayout>
    );
  }

  if (isLoadingState) {
    return (
      <OnboardingLayout
        leftTitle="Vérifiez votre adresse e-mail"
        leftDescription="Nous avons envoyé un code de vérification à votre adresse e-mail."
        showStepper={true}
        currentStep={6}
        showBack={false}
      >
        <div className="py-6 flex flex-col items-center justify-center flex-1">
          <LoadingSpinner
            message="Vérification de votre email en cours..."
            size="large"
          />
          <p className="mt-8 text-center text-sm text-gray-500">
            Cela peut prendre quelques secondes...
          </p>
        </div>
      </OnboardingLayout>
    );
  }

  return (
    <OnboardingLayout
      leftTitle="Vérifiez votre adresse e-mail"
      leftDescription="Nous avons envoyé un code de vérification à votre adresse e-mail."
      showStepper={true}
      currentStep={6}
      showBack={true}
      onBack={onBack}
      onNext={handleVerify}
      nextLabel="Vérifier mon adresse →"
      nextDisabled={!isComplete}
    >
      <div className="py-6 max-w-md">
        <h2 className="text-2xl font-bold text-gray-900">
          Vérifiez votre adresse e-mail
        </h2>
        <p className="mt-2 text-gray-600">
          Nous avons envoyé un code de vérification à votre adresse e-mail.
        </p>
        <p className="mt-1 text-sm font-semibold text-gray-900">
          {email}
        </p>

        <div className="mt-8 flex justify-center gap-3">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => { inputRefs.current[index] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={index === 0 ? handlePaste : undefined}
              disabled={false}
              className={[
                'w-12 h-14 text-center text-xl font-semibold rounded-lg border-2 transition-colors duration-150',
                'focus:outline-none focus:border-campus-blue focus:ring-2 focus:ring-campus-blue/20',
                digit
                  ? 'border-campus-blue text-gray-900'
                  : 'border-gray-300 text-gray-900',
                state === 'error'
                  ? 'border-red-400'
                  : '',
                'bg-white',
              ].join(' ')}
            />
          ))}
        </div>

        {state === 'error' && (
          <p className="mt-4 text-center text-sm text-red-500">
            Code invalide. Veuillez réessayer.
          </p>
        )}

        <p className="mt-4 text-center text-sm text-gray-500">
          Code valable pendant 10 minutes.
        </p>

        <div className="mt-6 text-center">
          {countdown > 0 ? (
            <p className="text-sm text-gray-400">
              Renvoyer le code ({countdown}s)
            </p>
          ) : (
            <button
              type="button"
              onClick={handleResend}
              className="text-sm text-campus-blue hover:underline underline-offset-2"
            >
              Renvoyer le code
            </button>
          )}
        </div>
      </div>
    </OnboardingLayout>
  );
};
