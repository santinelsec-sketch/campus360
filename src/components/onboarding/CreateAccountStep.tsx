import React, { useMemo, useState } from 'react';
import { Input, Button } from '../ui';
import { OnboardingLayout } from './OnboardingLayout';

interface CreateAccountStepProps {
  data: { full_name: string; email: string; password: string };
  onChange: (data: { full_name: string; email: string; password: string }) => void;
  onNext: () => void;
  onBack: () => void;
}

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

export const CreateAccountStep: React.FC<CreateAccountStepProps> = ({
  data,
  onChange,
  onNext,
  onBack,
}) => {
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const passwordChecks = useMemo(() => getPasswordChecks(data.password), [data.password]);

  const allPasswordCriteriaMet = passwordChecks.every((c) => c.passed);
  const passwordsMatch = data.password === confirmPassword && confirmPassword.length > 0;
  const showPasswordMismatch = confirmPassword.length > 0 && !passwordsMatch;

  const isFormValid =
    data.full_name.trim().length > 0 &&
    data.email.trim().length > 0 &&
    data.password.length > 0 &&
    confirmPassword.length > 0 &&
    allPasswordCriteriaMet &&
    passwordsMatch &&
    acceptedTerms;

  const handleChange = (field: string, value: string) => {
    onChange({ ...data, [field]: value });
  };

  return (
    <OnboardingLayout
      leftTitle="Créer votre compte administrateur"
      leftDescription="Ce compte vous permettra d'administrer votre établissement et d'accéder à Campus360."
      showStepper={true}
      currentStep={5}
      onNext={onNext}
      onBack={onBack}
      nextLabel="Créer mon compte →"
      nextDisabled={!isFormValid}
    >
      <div className="py-6 max-w-lg">
        <h2 className="text-2xl font-bold text-gray-900">
          Créer votre compte administrateur
        </h2>
        <p className="mt-2 text-gray-600">
          Ce compte vous permettra d'administrer votre établissement et d'accéder à Campus360.
        </p>

        <div className="mt-8 space-y-5">
          <Input
            label="Nom complet"
            name="full_name"
            value={data.full_name}
            onChange={(e) => handleChange('full_name', e.target.value)}
            placeholder="Jean Dupont"
            required
          />

          <Input
            label="Adresse e-mail"
            name="email"
            type="email"
            value={data.email}
            onChange={(e) => handleChange('email', e.target.value)}
            placeholder="jean@etablissement.cm"
            required
          />

          <div>
            <Input
              label="Mot de passe"
              name="password"
              type="password"
              value={data.password}
              onChange={(e) => handleChange('password', e.target.value)}
              placeholder="Minimum 8 caractères"
              required
            />
            {data.password.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {passwordChecks.map((check) => (
                  <p
                    key={check.label}
                    className={`text-sm ${check.passed ? 'text-campus-green' : 'text-gray-400'}`}
                  >
                    {check.passed ? '✓' : '✗'} {check.label}
                  </p>
                ))}
              </div>
            )}
          </div>

          <Input
            label="Confirmer le mot de passe"
            name="confirm_password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Retapez le mot de passe"
            required
            error={showPasswordMismatch ? 'Les mots de passe ne correspondent pas.' : undefined}
          />

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-gray-300 text-campus-blue focus:ring-campus-blue/20"
            />
            <span className="text-sm text-gray-700">
              J'accepte les{' '}
              <span className="text-campus-blue underline underline-offset-2">conditions d'utilisation</span>
              {' '}et la{' '}
              <span className="text-campus-blue underline underline-offset-2">politique de confidentialité</span>.
            </span>
          </label>
        </div>
      </div>
    </OnboardingLayout>
  );
};
