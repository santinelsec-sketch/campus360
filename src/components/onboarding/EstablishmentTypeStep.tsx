import React from 'react';
import { Card } from '../ui/Card';
import { OnboardingLayout } from './OnboardingLayout';
import { EstablishmentType, COLLEGE_LEVELS, LYCEE_LEVELS } from '../../types';

interface EstablishmentTypeStepProps {
  value: EstablishmentType | null;
  onChange: (type: EstablishmentType) => void;
  onNext: () => void;
  onBack: () => void;
}

const ESTABLISHMENT_OPTIONS: {
  type: EstablishmentType;
  title: string;
  description: string;
  levels: string[];
}[] = [
  {
    type: 'COLLEGE',
    title: 'Collège',
    description: 'Gestion adaptée aux collèges',
    levels: COLLEGE_LEVELS,
  },
  {
    type: 'LYCEE',
    title: 'Lycée',
    description: 'Gestion adaptée aux lycées',
    levels: LYCEE_LEVELS,
  },
];

export const EstablishmentTypeStep: React.FC<EstablishmentTypeStepProps> = ({
  value,
  onChange,
  onNext,
  onBack,
}) => {
  return (
    <OnboardingLayout
      leftTitle="Choisissez votre type d'établissement"
      leftDescription="Campus360 s'adapte à votre structure scolaire. Sélectionnez le type correspondant pour une configuration optimale."
      showStepper={true}
      currentStep={1}
      onNext={onNext}
      onBack={onBack}
      nextDisabled={!value}
    >
      <div className="py-6">
        <h2 className="text-2xl font-bold text-gray-900">
          Quel type d'établissement souhaitez-vous gérer ?
        </h2>
        <p className="mt-2 text-gray-600">
          Sélectionnez le type d'établissement pour adapter Campus360 à vos besoins.
        </p>

        <div className="grid grid-cols-2 gap-6 mt-10">
          {ESTABLISHMENT_OPTIONS.map((option) => {
            const isSelected = value === option.type;
            return (
              <Card
                key={option.type}
                selected={isSelected}
                hover={!isSelected}
                padding="lg"
                onClick={() => onChange(option.type)}
                className={isSelected ? 'border-campus-green ring-2 ring-campus-green/20' : ''}
              >
                <div className="flex items-start justify-between">
                  <h3 className="text-lg font-semibold text-gray-900">
                    {option.title}
                  </h3>
                  {isSelected && (
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      className="text-campus-green flex-shrink-0"
                    >
                      <circle cx="12" cy="12" r="12" fill="#2E7D32" />
                      <path
                        d="M7 12.5l3 3 6-7"
                        stroke="white"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </div>
                <p className="mt-2 text-sm text-gray-500">
                  {option.description}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {option.levels.map((level) => (
                    <span
                      key={level}
                      className="inline-block px-3 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-700"
                    >
                      {level}
                    </span>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </OnboardingLayout>
  );
};
