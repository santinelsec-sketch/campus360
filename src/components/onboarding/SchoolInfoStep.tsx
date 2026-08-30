import React, { useCallback } from 'react';
import { Input } from '../ui/Input';
import { OnboardingLayout } from './OnboardingLayout';
import { EstablishmentType, School } from '../../types';

interface SchoolInfoStepProps {
  data: Partial<School>;
  establishmentType: EstablishmentType;
  onChange: (data: Partial<School>) => void;
  onNext: () => void;
  onBack: () => void;
}

function getDefaultAcademicYear(): string {
  const now = new Date();
  const currentYear = now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear();
  return `${currentYear}-${currentYear + 1}`;
}

export const SchoolInfoStep: React.FC<SchoolInfoStepProps> = ({
  data,
  establishmentType,
  onChange,
  onNext,
  onBack,
}) => {
  const typeLabel = establishmentType === 'COLLEGE' ? 'Collège' : 'Lycée';
  const academicYear = data.academic_year || getDefaultAcademicYear();

  const nameError = !data.name?.trim()
    ? "Veuillez saisir le nom de l'établissement."
    : undefined;
  const addressError = !data.address?.trim()
    ? "Veuillez saisir l'adresse de l'établissement."
    : undefined;
  const phoneError = !data.phone?.trim()
    ? 'Veuillez saisir le numéro de téléphone.'
    : undefined;
  const yearError = !academicYear.trim()
    ? "Veuillez saisir l'année scolaire."
    : undefined;

  const isValid =
    data.name?.trim() &&
    data.address?.trim() &&
    data.phone?.trim() &&
    academicYear.trim();

  const handleChange = useCallback(
    (field: keyof Partial<School>) => (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange({ ...data, [field]: e.target.value });
    },
    [data, onChange]
  );

  return (
    <OnboardingLayout
      leftTitle="Informations de votre établissement"
      leftDescription="Renseignez les informations essentielles de votre établissement pour personnaliser Campus360."
      showStepper={true}
      currentStep={2}
      onNext={onNext}
      onBack={onBack}
      nextDisabled={!isValid}
    >
      <div className="py-6 max-w-lg">
        <h2 className="text-2xl font-bold text-gray-900">
          Informations de l'établissement
        </h2>
        <p className="mt-2 text-gray-600">
          Saisissez les informations principales de votre établissement.
        </p>

        <div className="mt-8 space-y-5">
          <Input
            label="Nom de l'établissement"
            name="name"
            value={data.name || ''}
            onChange={handleChange('name')}
            placeholder="Ex: Collège Saint-Michel"
            required
            error={nameError}
          />

          <Input
            label="Type d'établissement"
            name="type"
            value={typeLabel}
            disabled
          />

          <Input
            label="Adresse"
            name="address"
            value={data.address || ''}
            onChange={handleChange('address')}
            placeholder="Ex: 12 Rue de la Paix, Abidjan"
            required
            error={addressError}
          />

          <Input
            label="Téléphone"
            name="phone"
            type="tel"
            value={data.phone || ''}
            onChange={handleChange('phone')}
            placeholder="Ex: +225 07 00 00 00 00"
            required
            error={phoneError}
          />

          <Input
            label="Email"
            name="email"
            type="email"
            value={data.email || ''}
            onChange={handleChange('email')}
            placeholder="Ex: contact@etablissement.com"
          />

          <Input
            label="Année scolaire"
            name="academic_year"
            value={academicYear}
            onChange={handleChange('academic_year')}
            required
            error={yearError}
          />
        </div>
      </div>
    </OnboardingLayout>
  );
};
