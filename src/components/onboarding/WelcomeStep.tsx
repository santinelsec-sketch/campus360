import React from 'react';
import { Button } from '../ui/Button';
import { OnboardingLayout } from './OnboardingLayout';

interface WelcomeStepProps {
  onNext: () => void;
}

export const WelcomeStep: React.FC<WelcomeStepProps> = ({ onNext }) => {
  return (
    <OnboardingLayout
      leftTitle="La gestion scolaire, simplement."
      leftDescription="Campus360 est la solution complète pour gérer votre établissement scolaire : élèves, classes, notes, absences et bien plus encore."
      showStepper={false}
      showBack={false}
      onNext={onNext}
      nextLabel="Commencer →"
    >
      <div className="flex flex-col items-center justify-center h-full py-16">
        <h1 className="text-3xl font-bold text-campus-blue text-center">
          Bienvenue sur Campus360
        </h1>
        <p className="mt-4 text-lg text-gray-600 text-center max-w-md">
          Gérez votre établissement simplement, rapidement et efficacement.
        </p>
        <p className="mt-3 text-base text-gray-500 text-center max-w-md">
          Quelques étapes suffisent pour configurer votre établissement et commencer.
        </p>
      </div>
    </OnboardingLayout>
  );
};
