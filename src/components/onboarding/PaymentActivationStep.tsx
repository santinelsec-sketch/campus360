import React, { useState, useMemo } from 'react';
import { Button, Card } from '../ui';
import { OnboardingLayout } from './OnboardingLayout';
import { PACKS } from '../../types';
import type { School, SubscriptionPack } from '../../types';

interface PaymentActivationStepProps {
  schoolData: Partial<School>;
  adminData: { full_name: string; email: string };
  selectedPack: SubscriptionPack;
  onPaymentSuccess: () => void;
  onBack: () => void;
}

type SubState = 'PAYMENT' | 'ACTIVATION';

function getExpirationDate(pack: SubscriptionPack): string {
  const now = new Date();
  let months: number;
  switch (pack) {
    case '1_month':
      months = 1;
      break;
    case '6_months':
      months = 6;
      break;
    case '12_months':
      months = 12;
      break;
  }
  now.setMonth(now.getMonth() + months);
  return now.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getTodayFormatted(): string {
  return new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export const PaymentActivationStep: React.FC<PaymentActivationStepProps> = ({
  schoolData,
  adminData,
  selectedPack,
  onPaymentSuccess,
  onBack,
}) => {
  const [subState, setSubState] = useState<SubState>('PAYMENT');
  const [loading, setLoading] = useState(false);

  const packInfo = useMemo(
    () => PACKS.find((p) => p.id === selectedPack),
    [selectedPack]
  );

  const handlePayment = async () => {
    if (!packInfo || loading) return;
    setLoading(true);
    try {
      const result = await window.campusAPI?.subscription?.create({
        pack: selectedPack,
        amount: packInfo.price,
      } as Record<string, unknown>);
      if (result) {
        setSubState('ACTIVATION');
      }
    } catch {
      // Payment failed — could show error toast here
    } finally {
      setLoading(false);
    }
  };

  // ACTIVATION state — full-screen success view
  if (subState === 'ACTIVATION') {
    return (
      <OnboardingLayout
        leftTitle="Paiement"
        showStepper={true}
        currentStep={8}
        showBack={false}
      >
        <div className="py-6 max-w-md flex flex-col items-center">
          <div className="w-20 h-20 rounded-full bg-campus-green/10 flex items-center justify-center">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
              <path
                d="M10 20l7 7 13-14"
                stroke="#16A34A"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <h2 className="mt-6 text-2xl font-bold text-gray-900">
            Paiement réussi !
          </h2>
          <p className="mt-2 text-gray-600 text-center">
            Votre abonnement a été activé avec succès.
          </p>

          <div className="mt-8 w-full space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Pack</span>
              <span className="font-medium text-gray-900">
                {packInfo?.name ?? selectedPack}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Date d'activation</span>
              <span className="font-medium text-gray-900">
                {getTodayFormatted()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Date d'expiration</span>
              <span className="font-medium text-gray-900">
                {getExpirationDate(selectedPack)}
              </span>
            </div>
          </div>

          <div className="mt-10 w-full">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={onPaymentSuccess}
            >
              Accéder au tableau de bord →
            </Button>
          </div>
        </div>
      </OnboardingLayout>
    );
  }

  // PAYMENT state
  return (
    <OnboardingLayout
      leftTitle="Paiement"
      leftDescription="Vérifiez le récapitulatif de votre commande avant de procéder au paiement."
      showStepper={true}
      currentStep={8}
      onBack={onBack}
    >
      <div className="py-6 max-w-md">
        <h2 className="text-2xl font-bold text-gray-900">
          Paiement
        </h2>

        <Card className="mt-8">
          <h3 className="text-base font-semibold text-gray-900 mb-4">
            Récapitulatif
          </h3>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Établissement</span>
              <span className="font-medium text-gray-900">
                {schoolData.name ?? '---'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Compte</span>
              <span className="font-medium text-gray-900">
                {adminData.email ?? '---'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Pack</span>
              <span className="font-medium text-gray-900">
                {packInfo?.name ?? selectedPack}
              </span>
            </div>
            <div className="border-t border-gray-200 pt-3 flex justify-between">
              <span className="font-medium text-gray-900">Montant</span>
              <span className="text-lg font-bold text-campus-blue">
                {packInfo?.price.toLocaleString('fr-FR')} FCFA
              </span>
            </div>
          </div>
        </Card>

        <div className="mt-8">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={handlePayment}
            disabled={loading}
          >
            {loading ? 'Traitement en cours...' : 'Procéder au paiement'}
          </Button>
        </div>
      </div>
    </OnboardingLayout>
  );
};
