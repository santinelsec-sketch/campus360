import React from 'react';
import { PricingCard } from '../ui';
import { OnboardingLayout } from './OnboardingLayout';
import { PACKS } from '../../types';
import type { SubscriptionPack } from '../../types';

interface SubscriptionStepProps {
  selectedPack: SubscriptionPack | null;
  onChange: (pack: SubscriptionPack) => void;
  onNext: () => void;
  onBack: () => void;
}

export const SubscriptionStep: React.FC<SubscriptionStepProps> = ({
  selectedPack,
  onChange,
  onNext,
  onBack,
}) => {
  return (
    <OnboardingLayout
      leftTitle="Choisissez le pack qui vous convient le mieux"
      leftDescription="Sélectionnez la durée d'abonnement adaptée à vos besoins."
      showStepper={true}
      currentStep={7}
      onNext={onNext}
      onBack={onBack}
      nextLabel="Valider et continuer →"
      nextDisabled={!selectedPack}
    >
      <div className="py-6">
        <h2 className="text-2xl font-bold text-gray-900">
          Choisissez le pack qui vous convient le mieux
        </h2>
        <p className="mt-2 text-gray-600">
          Sélectionnez la durée d'abonnement adaptée à vos besoins.
        </p>

        <div className="mt-8 grid grid-cols-3 gap-6">
          {PACKS.map((pack) => (
            <PricingCard
              key={pack.id}
              name={pack.name}
              price={pack.price}
              duration={pack.duration}
              badge={pack.badge}
              selected={selectedPack === pack.id}
              onSelect={() => onChange(pack.id)}
            />
          ))}
        </div>
      </div>
    </OnboardingLayout>
  );
};
