import React, { useCallback } from 'react';
import { FileUploader } from '../ui/FileUploader';
import { OnboardingLayout } from './OnboardingLayout';

interface SchoolUploadStepProps {
  logoPath: string | null;
  stampPath: string | null;
  onLogoChange: (path: string | null) => void;
  onStampChange: (path: string | null) => void;
  onNext: () => void;
  onBack: () => void;
}

export const SchoolUploadStep: React.FC<SchoolUploadStepProps> = ({
  logoPath,
  stampPath,
  onLogoChange,
  onStampChange,
  onNext,
  onBack,
}) => {
  const handleLogoSelect = useCallback(
    (file: File) => {
      const url = URL.createObjectURL(file);
      onLogoChange(url);
    },
    [onLogoChange]
  );

  const handleStampSelect = useCallback(
    (file: File) => {
      const url = URL.createObjectURL(file);
      onStampChange(url);
    },
    [onStampChange]
  );

  return (
    <OnboardingLayout
      leftTitle="Personnalisez votre établissement"
      leftDescription="Ajoutez le logo et le tampon de votre établissement pour donner une identité visuelle à vos documents officiels."
      showStepper={true}
      currentStep={3}
      onNext={onNext}
      onBack={onBack}
    >
      <div className="py-6 max-w-lg">
        <h2 className="text-2xl font-bold text-gray-900">
          Logo et tampon
        </h2>
        <p className="mt-2 text-gray-600">
          Ajoutez les images de votre établissement (facultatif).
        </p>

        <div className="mt-8 space-y-10">
          <FileUploader
            label="Logo de l'établissement"
            description="Ce logo apparaîtra sur les bulletins de notes et les cartes scolaires."
            accept=".png,.jpg,.jpeg,.svg"
            onFileSelect={handleLogoSelect}
            preview={logoPath}
            onRemove={() => onLogoChange(null)}
          />

          <FileUploader
            label="Cache / Tampon de l'établissement"
            description="Ce tampon sera apposé sur les documents officiels et les attestations."
            accept=".png,.jpg,.jpeg,.svg"
            onFileSelect={handleStampSelect}
            preview={stampPath}
            onRemove={() => onStampChange(null)}
          />
        </div>
      </div>
    </OnboardingLayout>
  );
};
