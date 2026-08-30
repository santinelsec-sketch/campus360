import React, { useState } from 'react';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Card } from '@ui/Card';
import { Toast } from '@ui/Toast';

/**
 * Page d'activation de licence Campus360
 * Permet à l'utilisateur d'entrer et d'activer une licence
 */

interface LicenseData {
  licenseId: string;
  establishmentName: string;
  ownerEmail: string;
  ownerName: string;
  planName: string;
  expiresAt: number;
}

export const LicenseActivationPage: React.FC<{ onActivated?: () => void }> = ({ onActivated }) => {
  const [licenseJson, setLicenseJson] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [licenseInfo, setLicenseInfo] = useState<LicenseData | null>(null);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const content = await file.text();
      setLicenseJson(content);
      setError('');

      // Parser et afficher les infos
      const licenseFile = JSON.parse(content);
      const license = licenseFile.license;
      setLicenseInfo({
        licenseId: license.licenseId,
        establishmentName: license.establishmentName,
        ownerEmail: license.ownerEmail,
        ownerName: license.ownerName,
        planName: license.planName,
        expiresAt: license.expiresAt,
      });
    } catch (err) {
      setError('Fichier invalide. Assurez-vous que c\'est un fichier de licence valide.');
    }
  };

  const handleActivate = async () => {
    if (!licenseJson) {
      setError('Veuillez charger un fichier de licence');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const licenseFile = JSON.parse(licenseJson);

      // Appeler l'API d'activation via IPC
      const result = await (window as any).campusAPI.license.activate(licenseFile);

      if (result.success) {
        setSuccess('✅ Licence activée avec succès!');
        setLicenseJson('');
        setLicenseInfo(null);

        // Attendre 2 secondes puis rediriger
        setTimeout(() => {
          onActivated?.();
        }, 2000);
      } else {
        setError('Erreur lors de l\'activation: ' + result.error);
      }
    } catch (err) {
      setError('Erreur: ' + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const expiresDate = licenseInfo
    ? new Date(licenseInfo.expiresAt).toLocaleDateString('fr-FR')
    : '';

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-2xl">
        <div className="p-8">
          {/* En-tête */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-full mb-4">
              <svg
                className="w-8 h-8 text-indigo-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Activation de Licence</h1>
            <p className="text-gray-600">Entrez votre fichier de licence pour activer Campus360</p>
          </div>

          {/* Messages */}
          {error && (
            <Toast
              message={error}
              type="error"
              onClose={() => setError('')}
              className="mb-4"
            />
          )}

          {success && (
            <Toast
              message={success}
              type="success"
              onClose={() => setSuccess('')}
              className="mb-4"
            />
          )}

          {/* Upload */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Fichier de Licence
            </label>
            <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-indigo-400 transition">
              <input
                type="file"
                accept=".json"
                onChange={handleFileUpload}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <svg
                className="mx-auto h-12 w-12 text-gray-400"
                stroke="currentColor"
                fill="none"
                viewBox="0 0 48 48"
              >
                <path
                  d="M28 8H12a4 4 0 00-4 4v20a4 4 0 004 4h24a4 4 0 004-4V20"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M32 4v12m0 0l-4-4m4 4l4-4"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p className="mt-2 text-sm text-gray-500">
                Cliquez ou glissez votre fichier de licence
              </p>
            </div>
          </div>

          {/* Infos licence */}
          {licenseInfo && (
            <div className="mb-6 p-4 bg-indigo-50 rounded-lg border border-indigo-200">
              <h3 className="font-semibold text-gray-900 mb-3">Détails de la Licence</h3>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-gray-600">Établissement:</dt>
                  <dd className="font-medium text-gray-900">{licenseInfo.establishmentName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-600">Propriétaire:</dt>
                  <dd className="font-medium text-gray-900">{licenseInfo.ownerName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-600">Email:</dt>
                  <dd className="font-medium text-gray-900 truncate">{licenseInfo.ownerEmail}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-600">Plan:</dt>
                  <dd className="font-medium text-indigo-600">{licenseInfo.planName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-600">Expire le:</dt>
                  <dd className="font-medium text-gray-900">{expiresDate}</dd>
                </div>
              </dl>
            </div>
          )}

          {/* Boutons */}
          <div className="flex gap-3">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => {
                setLicenseJson('');
                setLicenseInfo(null);
                setError('');
              }}
            >
              Annuler
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              onClick={handleActivate}
              disabled={!licenseJson || isLoading}
              loading={isLoading}
            >
              Activer
            </Button>
          </div>

          {/* Info supplémentaire */}
          <p className="mt-6 text-xs text-gray-500 text-center">
            💡 Vous recevrez votre fichier de licence par email après le paiement de votre abonnement.
          </p>
        </div>
      </Card>
    </div>
  );
};

export default LicenseActivationPage;
