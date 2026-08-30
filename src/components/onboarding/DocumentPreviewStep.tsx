import React from 'react';
import { DocumentPreview } from '../ui';
import { OnboardingLayout } from './OnboardingLayout';
import type { School } from '../../types';

interface DocumentPreviewStepProps {
  schoolData: Partial<School>;
  logoPreview: string | null;
  stampPreview: string | null;
  onNext: () => void;
  onBack: () => void;
}

export const DocumentPreviewStep: React.FC<DocumentPreviewStepProps> = ({
  schoolData,
  logoPreview,
  stampPreview,
  onNext,
  onBack,
}) => {
  return (
    <OnboardingLayout
      leftTitle="Aperçu de vos documents"
      leftDescription="Voici un aperçu de vos modèles personnalisés. Vérifiez les informations avant de continuer."
      showStepper={true}
      currentStep={4}
      onNext={onNext}
      onBack={onBack}
      nextLabel="Valider et continuer →"
    >
      <div className="py-6">
        <h2 className="text-2xl font-bold text-gray-900">
          Aperçu de vos documents
        </h2>
        <p className="mt-2 text-gray-600">
          Voici un aperçu de vos modèles personnalisés. Vérifiez les informations avant de continuer.
        </p>

        <div className="mt-8 grid grid-cols-2 gap-8">
          <div>
            <DocumentPreview
              type="bulletin"
              schoolName={schoolData.name ?? ''}
              schoolAddress={schoolData.address ?? ''}
              schoolPhone={schoolData.phone ?? ''}
              schoolEmail={schoolData.email ?? ''}
              academicYear={schoolData.academic_year ?? ''}
              logo={logoPreview}
              stamp={stampPreview}
            />
            <p className="mt-3 text-center text-sm font-medium text-campus-green">
              Modèle bulletin prêt ✓
            </p>
          </div>

          <div>
            <DocumentPreview
              type="card"
              schoolName={schoolData.name ?? ''}
              schoolAddress={schoolData.address ?? ''}
              schoolPhone={schoolData.phone ?? ''}
              schoolEmail={schoolData.email ?? ''}
              academicYear={schoolData.academic_year ?? ''}
              logo={logoPreview}
              stamp={stampPreview}
            />
            <p className="mt-3 text-center text-sm font-medium text-campus-green">
              Modèle carte prêt ✓
            </p>
          </div>
        </div>
      </div>
    </OnboardingLayout>
  );
};
