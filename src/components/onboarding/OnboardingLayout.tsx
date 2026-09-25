import React from 'react';
import { Button } from '../ui/Button';
import { Stepper } from '../ui/Stepper';
import iconPng from '../../../public/icon.png';

const ONBOARDING_STEPS = [
  { number: 1, label: 'Etablissement' },
  { number: 2, label: 'Informations' },
  { number: 3, label: 'Logo & Tampon' },
  { number: 4, label: 'Administrateur' },
  { number: 5, label: 'Abonnement' },
  { number: 6, label: 'Classes' },
  { number: 7, label: 'Confirmation' },
  { number: 8, label: 'Terminé' },
];

interface OnboardingLayoutProps {
  children: React.ReactNode;
  leftTitle: string;
  leftDescription?: string;
  showStepper?: boolean;
  currentStep?: number;
  onNext?: () => void;
  onBack?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  showBack?: boolean;
}

export const OnboardingLayout: React.FC<OnboardingLayoutProps> = ({
  children,
  leftTitle,
  leftDescription,
  showStepper = false,
  currentStep = 1,
  onNext,
  onBack,
  nextLabel = 'Suivant \u2192',
  nextDisabled = false,
  showBack = true,
}) => {
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      {/* Left panel */}
      <div
        className="w-[40%] flex-shrink-0 flex flex-col justify-between"
        style={{ backgroundColor: '#1B2A4A' }}
      >
        <div className="px-12 pt-10">
          <div className="flex items-center gap-3">
            <img src={iconPng} alt="Campus360" className="w-10 h-10 rounded-xl object-contain bg-white/10 p-1" />
            <h2 className="text-2xl font-bold text-white tracking-tight">Campus360</h2>
          </div>
        </div>

        <div className="px-12 flex-1 flex flex-col justify-center">
          <h1 className="text-3xl font-bold text-white leading-tight">
            {leftTitle}
          </h1>
          {leftDescription && (
            <p className="mt-4 text-base text-white/70 leading-relaxed">
              {leftDescription}
            </p>
          )}
        </div>

        <div className="px-12 pb-10">
          <p className="text-xs text-white/40 tracking-wide uppercase">
            Sécurisé &middot; Fiable &middot; Confidentiel
          </p>
        </div>
      </div>

      {/* Right panel */}
      <div className="w-[60%] flex-1 flex flex-col bg-white overflow-y-auto">
        {showStepper && (
          <div className="px-12 pt-8 pb-2 border-b border-gray-100">
            <Stepper steps={ONBOARDING_STEPS} currentStep={currentStep} />
          </div>
        )}

        <div className="flex-1 px-12 py-8">
          {children}
        </div>

        {/* Bottom navigation */}
        <div className="px-12 py-6 border-t border-gray-100 flex items-center justify-end gap-3">
          {showBack && onBack && (
            <Button variant="ghost" onClick={onBack}>
              Retour
            </Button>
          )}
          {onNext && (
            <Button
              variant="primary"
              size="lg"
              onClick={onNext}
              disabled={nextDisabled}
            >
              {nextLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
