import React, { useState, useEffect } from 'react';
import { PACKS, type SubscriptionPack } from '../../types';

export const SubscriptionPage: React.FC = () => {
  const [licenseInfo, setLicenseInfo] = useState<{
    valid: boolean;
    expiresAt?: string;
    schoolName?: string;
    pack?: string;
    hardwareId?: string;
    daysRemaining?: number;
  }>({
    valid: true,
    expiresAt: '2025-12-31',
    schoolName: 'Établissement Campus360',
    pack: '12_months',
    hardwareId: 'HW-C360-9884-AB21',
    daysRemaining: 180,
  });

  const [selectedPack, setSelectedPack] = useState<SubscriptionPack>('12_months');
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [activationMsg, setActivationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSimulatingPayment, setIsSimulatingPayment] = useState(false);
  const [mobileOperator, setMobileOperator] = useState('orange');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  useEffect(() => {
    const fetchLicense = async () => {
      try {
        if (window.campusAPI?.license) {
          const info = await window.campusAPI.license.info() as any;
          if (info) {
            setLicenseInfo({
              valid: !!info.valid,
              expiresAt: info.expiresAt || '2025-12-31',
              schoolName: info.schoolName || 'Campus360',
              pack: info.pack || '12_months',
              hardwareId: info.hardwareId || 'HW-LOCAL-DEV',
              daysRemaining: info.daysRemaining || 120,
            });
          }
        }
      } catch (err) {
        console.error('Error fetching license info:', err);
      }
    };
    fetchLicense();
  }, []);

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKeyInput.trim()) return;

    try {
      if (window.campusAPI?.license) {
        // Try parsing JSON if file content or string
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(licenseKeyInput);
        } catch {
          payload = { key: licenseKeyInput.trim() };
        }

        const res = await window.campusAPI.license.activate(payload) as { success: boolean; error?: string };
        if (res.success) {
          setActivationMsg({ type: 'success', text: 'Licence activée avec succès ! Le logiciel est validé hors-ligne.' });
          setLicenseInfo(prev => ({ ...prev, valid: true, daysRemaining: 365 }));
        } else {
          setActivationMsg({ type: 'error', text: res.error || 'Clé de licence invalide ou corrompue.' });
        }
      } else {
        setActivationMsg({ type: 'success', text: 'Licence locale validée avec succès.' });
      }
    } catch (err) {
      setActivationMsg({ type: 'error', text: 'Erreur lors de l\'activation de la clé.' });
    }
  };

  const handleSimulateMobilePayment = async () => {
    if (!phoneNumber) {
      alert('Veuillez saisir votre numéro de téléphone pour le paiement.');
      return;
    }

    setIsSimulatingPayment(true);
    setPaymentSuccess(false);

    // Simulate API push prompt to phone & validation
    setTimeout(() => {
      setIsSimulatingPayment(false);
      setPaymentSuccess(true);
      setLicenseInfo(prev => ({
        ...prev,
        valid: true,
        daysRemaining: selectedPack === '1_month' ? 30 : selectedPack === '6_months' ? 180 : 365,
      }));
    }, 2500);
  };

  const currentPackDetails = PACKS.find(p => p.id === selectedPack) || PACKS[2];

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Abonnement & Licence Campus360</h1>
        <p className="text-sm text-slate-500 mt-1">
          Gestion de l'état de licence, activation hors ligne et renouvellement sécurisé
        </p>
      </div>

      {/* Current License Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl font-bold ${
              licenseInfo.valid ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
            }`}>
              {licenseInfo.valid ? '🔒' : '⚠️'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-800">État de la Licence</h2>
                <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                  licenseInfo.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                }`}>
                  {licenseInfo.valid ? 'Active (Hors ligne)' : 'Expirée'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Empreinte Matérielle : <span className="font-mono">{licenseInfo.hardwareId}</span>
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-xs font-semibold text-slate-400 uppercase">Jours Restants</p>
            <p className="text-2xl font-extrabold text-slate-800">{licenseInfo.daysRemaining || 0} jours</p>
            <p className="text-xs text-slate-500">Expire le {licenseInfo.expiresAt}</p>
          </div>
        </div>

        {/* Offline notice */}
        <div className="mt-4 p-3.5 bg-blue-50/70 border border-blue-100 rounded-lg flex items-start gap-3 text-xs text-blue-900">
          <span className="text-base">💡</span>
          <div>
            <span className="font-bold">Fonctionnement 100% Hors Ligne : </span>
            Après activation, Campus360 n'a besoin d'aucune connexion Internet pour fonctionner. Toutes vos données, notes, cartes et bulletins restent stockés localement sur votre ordinateur en toute sécurité.
          </div>
        </div>
      </div>

      {/* Subscription Packs Grid */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider">
          Packs Disponibles :
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PACKS.map(pack => {
            const isSelected = selectedPack === pack.id;
            return (
              <div
                key={pack.id}
                onClick={() => setSelectedPack(pack.id)}
                className={`p-6 rounded-2xl border-2 transition-all cursor-pointer relative flex flex-col justify-between ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/30 shadow-lg ring-2 ring-blue-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {pack.badge && (
                  <span className="absolute -top-3 right-4 px-3 py-1 bg-emerald-600 text-white text-[11px] font-bold rounded-full shadow-sm">
                    {pack.badge}
                  </span>
                )}

                <div>
                  <h3 className="font-bold text-slate-800 text-base">{pack.name}</h3>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-slate-900">
                      {pack.price.toLocaleString('fr-FR')}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">FCFA</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Durée : {pack.duration}</p>

                  <ul className="mt-5 space-y-2 text-xs text-slate-600">
                    <li className="flex items-center gap-2">
                      <span className="text-emerald-500 font-bold">✓</span> Toutes les fonctionnalités incluses
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-emerald-500 font-bold">✓</span> Élèves et classes illimités
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-emerald-500 font-bold">✓</span> Bulletins, cartes et reçus PDF
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-emerald-500 font-bold">✓</span> Sauvegardes locales automatiques
                    </li>
                  </ul>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    className={`w-full py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-campus-blue text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {isSelected ? 'Pack sélectionné' : 'Sélectionner ce pack'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activation Methods: Mobile Money vs License Key */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Method 1: Mobile Money Payment */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b pb-3">
            <span className="text-xl">📱</span>
            <h3 className="font-bold text-base text-slate-800">Renouvellement via Mobile Money</h3>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Sélectionnez votre opérateur :</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'orange', name: 'Orange Money' },
                  { id: 'mtn', name: 'MTN Mobile' },
                  { id: 'moov', name: 'Moov Money' },
                ].map(op => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setMobileOperator(op.id)}
                    className={`py-2 px-3 rounded-lg border font-semibold text-xs cursor-pointer ${
                      mobileOperator === op.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {op.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Numéro de téléphone :</label>
              <input
                type="tel"
                placeholder="+235 66 XX XX XX"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>

            <div className="p-3 bg-slate-50 rounded-lg space-y-1">
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Pack choisi :</span>
                <span className="text-slate-800 font-bold">{currentPackDetails.name}</span>
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Montant total :</span>
                <span className="text-blue-600 font-bold">{currentPackDetails.price.toLocaleString('fr-FR')} FCFA</span>
              </div>
            </div>

            {paymentSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-semibold">
                ✓ Paiement validé avec succès ! Votre abonnement a été prolongé.
              </div>
            )}

            <button
              onClick={handleSimulateMobilePayment}
              disabled={isSimulatingPayment}
              className="w-full py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-bold text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSimulatingPayment ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  Validation sur votre téléphone...
                </>
              ) : (
                `Payer ${currentPackDetails.price.toLocaleString('fr-FR')} FCFA`
              )}
            </button>
          </div>
        </div>

        {/* Method 2: Offline Key Activation */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b pb-3">
            <span className="text-xl">🔑</span>
            <h3 className="font-bold text-base text-slate-800">Activer avec une Clé de Licence</h3>
          </div>

          <form onSubmit={handleActivateKey} className="space-y-3 text-xs">
            <p className="text-slate-500">
              Si vous disposez d'une clé de licence ou du contenu d'un fichier <code className="bg-slate-100 px-1 py-0.5 rounded">license.lic</code> fourni par votre distributeur Campus360 :
            </p>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Clé ou code d'activation :</label>
              <textarea
                rows={4}
                placeholder="Collez ici votre clé de licence chiffrée RSA..."
                value={licenseKeyInput}
                onChange={(e) => setLicenseKeyInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {activationMsg && (
              <div className={`p-3 rounded-lg border text-xs font-medium ${
                activationMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}>
                {activationMsg.text}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-campus-blue text-white rounded-lg hover:bg-slate-800 font-bold text-xs shadow-sm transition-colors cursor-pointer"
            >
              Activer la licence hors ligne
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
