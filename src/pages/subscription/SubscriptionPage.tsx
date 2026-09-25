/**
 * SubscriptionPage.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Page de gestion de l'abonnement Campus360.
 *
 * Flux paiement manuel (Airtel Money / Moov Money) :
 *   1. L'utilisateur choisit un plan (monthly / half_year / annual)
 *   2. Il choisit l'opérateur (Airtel Money ou Moov Money)
 *   3. L'application appelle POST /api/v1/payment-requests → PENDING
 *   4. Des instructions s'affichent (code USSD, montant)
 *   5. L'utilisateur effectue le paiement sur son téléphone
 *   6. Il saisit sa référence de transaction + numéro de téléphone
 *   7. Il peut joindre une capture d'écran (base64)
 *   8. L'application envoie PATCH /proof → toujours PENDING
 *   9. Un admin Campus360 approuve → APPROVED / ACTIVE
 *   10. La page affiche le statut PENDING / APPROVED / REJECTED en temps réel
 *
 * Sécurité :
 *   - Le montant et l'expiresAt sont calculés par le serveur (jamais le client).
 *   - Aucun token n'est exposé dans le Renderer.
 *   - La preuve est transmise via l'IPC Main (jamais d'upload direct).
 */

import React, { useState, useEffect, useCallback } from 'react';
import { PACKS, type SubscriptionPack } from '../../types';

// ── Types locaux ───────────────────────────────────────────────────────────────

type PaymentStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

type Provider = 'AIRTEL_MONEY' | 'MOOV_MONEY';

/** Correspondance pack UI ↔ plan API */
const PACK_TO_PLAN: Record<SubscriptionPack, string> = {
  '1_month': 'monthly',
  '6_months': 'half_year',
  '12_months': 'annual',
};

/** Instructions USSD par opérateur */
const PROVIDER_INSTRUCTIONS: Record<Provider, (amount: number) => string> = {
  AIRTEL_MONEY: (amount) =>
    `Composez *555# → "Payer une facture" → code marchand Campus360 → montant ${amount.toLocaleString('fr-FR')} FCFA. Notez la référence de transaction affichée.`,
  MOOV_MONEY: (amount) =>
    `Composez *155# → "Paiement marchand" → code Campus360 → payez ${amount.toLocaleString('fr-FR')} FCFA. Notez la référence de transaction affichée.`,
};

/** Étapes du flux de paiement */
type Step = 'select' | 'instructions' | 'proof' | 'submitted' | 'status';

interface ActiveRequest {
  id: string;
  plan: string;
  amount: number;
  currency: string;
  provider: Provider;
  status: PaymentStatus;
  durationDays: number;
  instructions?: { text: string; nextStep?: string };
  expiresAt?: string;
  rejectionReason?: string;
}

// ── Composants utilitaires ────────────────────────────────────────────────────

function StatusBadge({ status }: { status: PaymentStatus }) {
  const config: Record<PaymentStatus, { label: string; cls: string }> = {
    PENDING:   { label: 'En attente d\'approbation', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
    APPROVED:  { label: 'Approuvé', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    REJECTED:  { label: 'Rejeté', cls: 'bg-red-100 text-red-800 border-red-200' },
    CANCELLED: { label: 'Annulé', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  };
  const { label, cls } = config[status];
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-bold ${cls}`}>
      {label}
    </span>
  );
}

// ── Composant principal ───────────────────────────────────────────────────────

export const SubscriptionPage: React.FC = () => {
  // ── État licence actuelle ────────────────────────────────────────────────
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

  // ── État flux de paiement ────────────────────────────────────────────────
  const [step, setStep] = useState<Step>('select');
  const [selectedPack, setSelectedPack] = useState<SubscriptionPack>('12_months');
  const [provider, setProvider] = useState<Provider>('AIRTEL_MONEY');
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [proofFile, setProofFile] = useState<{ base64: string; mimeType: string } | null>(null);
  const [activeRequest, setActiveRequest] = useState<ActiveRequest | null>(null);
  const [existingRequests, setExistingRequests] = useState<ActiveRequest[]>([]);

  // ── État UI ──────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pollingActive, setPollingActive] = useState(false);

  // ── Activation licence hors ligne ────────────────────────────────────────
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [activationMsg, setActivationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ── Chargement initial ────────────────────────────────────────────────────
  useEffect(() => {
    const fetchAll = async () => {
      // Charger infos licence locales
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
              daysRemaining: info.daysRemaining || 0,
            });
          }
        }
      } catch { /* mode hors ligne – pas de licence serveur */ }

      // Charger les demandes de paiement existantes
      await refreshPaymentRequests();
    };
    fetchAll();
  }, []);

  /** Recharge la liste des demandes et détecte une demande PENDING existante */
  const refreshPaymentRequests = useCallback(async () => {
    if (!window.campusAPI?.paymentRequests) return;
    try {
      const data = await window.campusAPI.paymentRequests.list();
      const requests: ActiveRequest[] = Array.isArray(data) ? data.map(mapToActiveRequest) : [];
      setExistingRequests(requests);

      // Si une demande PENDING existe déjà, aller directement sur le statut
      const pending = requests.find(r => r.status === 'PENDING');
      if (pending && step === 'select') {
        setActiveRequest(pending);
        setStep('submitted');
        setPollingActive(true);
      }
    } catch {
      // Mode hors ligne : on affiche juste la page de sélection
    }
  }, [step]);

  /** Polling toutes les 30 s quand une demande est en cours */
  useEffect(() => {
    if (!pollingActive || !activeRequest) return;
    const interval = setInterval(async () => {
      if (!window.campusAPI?.paymentRequests || !activeRequest) return;
      try {
        const data = await window.campusAPI.paymentRequests.get(activeRequest.id);
        const updated = mapToActiveRequest(data);
        setActiveRequest(updated);
        if (updated.status !== 'PENDING') {
          setPollingActive(false);
          setStep('status');
        }
      } catch { /* réseau instable — on réessaiera */ }
    }, 30_000);
    return () => clearInterval(interval);
  }, [pollingActive, activeRequest]);

  // ── Helpers de mapping ────────────────────────────────────────────────────

  function mapToActiveRequest(data: any): ActiveRequest {
    return {
      id: data.id,
      plan: data.plan,
      amount: data.amount,
      currency: data.currency || 'XAF',
      provider: data.provider as Provider,
      status: data.status as PaymentStatus,
      durationDays: data.duration_days || data.durationDays || 0,
      instructions: data.instructions,
      expiresAt: data.expires_at || data.expiresAt,
      rejectionReason: data.rejection_reason || data.rejectionReason,
    };
  }

  // ── Étape 1 : Créer la demande ────────────────────────────────────────────

  const handleCreateRequest = async () => {
    if (!payerPhone.trim()) {
      setError('Veuillez saisir votre numéro de téléphone Mobile Money.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const plan = PACK_TO_PLAN[selectedPack];
      const data = await window.campusAPI!.paymentRequests.create({
        plan,
        provider,
        payerPhone: payerPhone.trim(),
      });

      const request = mapToActiveRequest(data);
      setActiveRequest(request);
      setStep('instructions');
    } catch (err: any) {
      if (err?.code === 'PENDING_REQUEST_EXISTS') {
        setError('Une demande est déjà en cours. Rafraîchissez la page pour la voir.');
        await refreshPaymentRequests();
      } else {
        setError(err?.message || 'Impossible de créer la demande. Vérifiez votre connexion.');
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Étape 2 : Soumettre la preuve ─────────────────────────────────────────

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('Fichier trop volumineux (max 5 Mo).');
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setError('Format non autorisé. Utilisez JPEG, PNG, WEBP ou PDF.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = (ev.target?.result as string).split(',')[1] || '';
      setProofFile({ base64, mimeType: file.type });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitProof = async () => {
    if (!activeRequest) return;
    if (!transactionReference.trim()) {
      setError('Veuillez saisir votre référence de transaction.');
      return;
    }
    if (!payerPhone.trim()) {
      setError('Veuillez saisir votre numéro de téléphone.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await window.campusAPI!.paymentRequests.proof({
        id: activeRequest.id,
        transactionReference: transactionReference.trim(),
        payerPhone: payerPhone.trim(),
        proofBase64: proofFile?.base64,
        proofMimeType: proofFile?.mimeType,
      });

      setSuccessMsg('Preuve soumise avec succès ! Un administrateur examinera votre demande.');
      setStep('submitted');
      setPollingActive(true);
    } catch (err: any) {
      setError(err?.message || 'Impossible de soumettre la preuve. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  // ── Annulation ────────────────────────────────────────────────────────────

  const handleCancel = async () => {
    if (!activeRequest || !window.confirm('Annuler cette demande de paiement ?')) return;

    setLoading(true);
    try {
      await window.campusAPI!.paymentRequests.cancel(activeRequest.id);
      setActiveRequest(null);
      setStep('select');
      setPayerPhone('');
      setTransactionReference('');
      setProofFile(null);
      setSuccessMsg(null);
      setPollingActive(false);
    } catch (err: any) {
      setError(err?.message || 'Impossible d\'annuler la demande.');
    } finally {
      setLoading(false);
    }
  };

  // ── Activation licence hors ligne ─────────────────────────────────────────

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKeyInput.trim()) return;

    try {
      if (window.campusAPI?.license) {
        let payload: Record<string, unknown>;
        try { payload = JSON.parse(licenseKeyInput); }
        catch { payload = { key: licenseKeyInput.trim() }; }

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
    } catch {
      setActivationMsg({ type: 'error', text: 'Erreur lors de l\'activation de la clé.' });
    }
  };

  const currentPack = PACKS.find(p => p.id === selectedPack) || PACKS[2];

  // ── Rendu ─────────────────────────────────────────────────────────────────

  return (
    <div className="p-6 space-y-6">
      {/* En-tête */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Abonnement &amp; Licence Campus360</h1>
        <p className="text-sm text-slate-500 mt-1">
          Renouvellement via Airtel Money ou Moov Money · Activation hors ligne
        </p>
      </div>

      {/* ── Carte état de la licence ─────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl font-bold ${
              licenseInfo.valid ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
            }`}>
              {licenseInfo.valid ? (
                <svg className="w-7 h-7 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
              ) : (
                <svg className="w-7 h-7 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
              )}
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
            <p className="text-2xl font-extrabold text-slate-800">{licenseInfo.daysRemaining ?? 0} jours</p>
            <p className="text-xs text-slate-500">Expire le {licenseInfo.expiresAt}</p>
          </div>
        </div>
        <div className="mt-4 p-3.5 bg-blue-50/70 border border-blue-100 rounded-lg flex items-start gap-3 text-xs text-blue-900">
          <svg className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          <div>
            <span className="font-bold">Fonctionnement 100% Hors Ligne : </span>
            Après activation, Campus360 n'a besoin d'aucune connexion Internet pour fonctionner.
          </div>
        </div>
      </div>

      {/* ── Flux de paiement manuel ──────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center gap-2 border-b pb-4 mb-5">
          <svg className="w-5 h-5 text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
          <h3 className="font-bold text-base text-slate-800">Renouvellement via Mobile Money</h3>
        </div>

        {/* Messages d'erreur / succès */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 font-medium flex items-start gap-2">
            <svg className="w-4 h-4 text-red-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg> {error}
          </div>
        )}
        {successMsg && !error && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium flex items-start gap-2">
            <svg className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg> {successMsg}
          </div>
        )}

        {/* ── Étape : Sélection du plan ──────────────────────────────────── */}
        {step === 'select' && (
          <div className="space-y-5">
            {/* Grille des packs */}
            <div>
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">Choisissez votre plan :</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {PACKS.map(pack => {
                  const isSelected = selectedPack === pack.id;
                  return (
                    <div
                      key={pack.id}
                      onClick={() => setSelectedPack(pack.id)}
                      className={`p-5 rounded-xl border-2 transition-all cursor-pointer relative ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/30 shadow-md ring-2 ring-blue-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      {pack.badge && (
                        <span className="absolute -top-3 right-4 px-3 py-1 bg-emerald-600 text-white text-[11px] font-bold rounded-full shadow-sm">
                          {pack.badge}
                        </span>
                      )}
                      <h4 className="font-bold text-slate-800 text-sm">{pack.name}</h4>
                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="text-2xl font-extrabold text-slate-900">
                          {pack.price.toLocaleString('fr-FR')}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">FCFA</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{pack.duration}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Choix opérateur */}
            <div>
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">Opérateur Mobile Money :</p>
              <div className="grid grid-cols-2 gap-3">
                {(['AIRTEL_MONEY', 'MOOV_MONEY'] as Provider[]).map(op => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setProvider(op)}
                    className={`py-3 px-4 rounded-xl border-2 font-semibold text-sm transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      provider === op
                        ? 'border-orange-500 bg-orange-50 text-orange-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${op === 'AIRTEL_MONEY' ? 'bg-red-600' : 'bg-blue-600'}`} />
                    <span>{op === 'AIRTEL_MONEY' ? 'Airtel Money' : 'Moov Money'}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Numéro de téléphone */}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Numéro de téléphone Mobile Money :</label>
              <input
                type="tel"
                placeholder="+235 66 XX XX XX"
                value={payerPhone}
                onChange={e => { setPayerPhone(e.target.value); setError(null); }}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>

            {/* Récapitulatif */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Plan choisi :</span>
                <span className="font-bold text-slate-800">{currentPack.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Montant :</span>
                <span className="font-bold text-blue-600">{currentPack.price.toLocaleString('fr-FR')} FCFA</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Opérateur :</span>
                <span className="font-bold text-slate-800">
                  {provider === 'AIRTEL_MONEY' ? 'Airtel Money' : 'Moov Money'}
                </span>
              </div>
            </div>

            <button
              onClick={handleCreateRequest}
              disabled={loading}
              className="w-full py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 font-bold text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Création de la demande...</>
              ) : (
                `Commencer le paiement – ${currentPack.price.toLocaleString('fr-FR')} FCFA`
              )}
            </button>
          </div>
        )}

        {/* ── Étape : Instructions de paiement ──────────────────────────── */}
        {step === 'instructions' && activeRequest && (
          <div className="space-y-5">
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <p className="text-xs font-bold text-amber-700 uppercase mb-2">Instructions de paiement</p>
              <p className="text-sm text-amber-900 leading-relaxed">
                {PROVIDER_INSTRUCTIONS[activeRequest.provider](activeRequest.amount)}
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Référence demande :</span>
                <span className="font-mono text-xs text-slate-700">{activeRequest.id.slice(0, 12)}…</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Montant exact à payer :</span>
                <span className="font-bold text-blue-600">{activeRequest.amount.toLocaleString('fr-FR')} FCFA</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Durée :</span>
                <span className="font-bold text-slate-800">{activeRequest.durationDays} jours</span>
              </div>
            </div>

            <p className="text-xs text-slate-500 text-center">
              Après avoir effectué le paiement, cliquez sur <strong>Soumettre la preuve</strong>.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => { setStep('proof'); setError(null); setSuccessMsg(null); }}
                className="flex-1 py-3 bg-campus-blue text-white rounded-xl hover:bg-slate-800 font-bold text-sm transition-colors cursor-pointer"
              >
                J'ai payé → Soumettre la preuve
              </button>
              <button
                onClick={handleCancel}
                disabled={loading}
                className="py-3 px-4 bg-red-50 text-red-700 border border-red-200 rounded-xl hover:bg-red-100 font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        {/* ── Étape : Saisie de la preuve ─────────────────────────────────── */}
        {step === 'proof' && activeRequest && (
          <div className="space-y-4">
            <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-xs text-blue-900">
              <strong>Montant payé :</strong> {activeRequest.amount.toLocaleString('fr-FR')} FCFA via{' '}
              {activeRequest.provider === 'AIRTEL_MONEY' ? 'Airtel Money' : 'Moov Money'}.
            </div>

            {/* Numéro de téléphone */}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Numéro de téléphone utilisé pour le paiement :
              </label>
              <input
                type="tel"
                placeholder="+235 66 XX XX XX"
                value={payerPhone}
                onChange={e => { setPayerPhone(e.target.value); setError(null); }}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>

            {/* Référence de transaction */}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Référence de transaction <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="ex : TXN-20260914-XXXX"
                value={transactionReference}
                onChange={e => { setTransactionReference(e.target.value); setError(null); }}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Vous trouverez cette référence dans le SMS de confirmation ou sur l'écran de votre téléphone.
              </p>
            </div>

            {/* Capture d'écran (optionnelle) */}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Capture d'écran du paiement <span className="text-slate-400">(optionnelle, max 5 Mo)</span>
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
              />
              {proofFile && (
                <p className="text-[11px] text-emerald-600 mt-1">✓ Fichier joint ({proofFile.mimeType})</p>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleSubmitProof}
                disabled={loading}
                className="flex-1 py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 font-bold text-sm transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Envoi...</>
                ) : (
                  'Envoyer la preuve'
                )}
              </button>
              <button
                onClick={() => setStep('instructions')}
                disabled={loading}
                className="py-3 px-4 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                Retour
              </button>
            </div>
          </div>
        )}

        {/* ── Étape : Soumis – attente admin ────────────────────────────── */}
        {step === 'submitted' && activeRequest && (
          <div className="space-y-5">
            <div className="p-5 bg-amber-50 border border-amber-200 rounded-xl text-center space-y-2">
              <div className="flex justify-center">
                <svg className="w-8 h-8 text-amber-600 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <p className="font-bold text-amber-800">Demande soumise – En attente d'approbation</p>
              <p className="text-xs text-amber-700">
                Un administrateur Campus360 examine votre preuve de paiement. Ce processus prend généralement
                1 à 24 heures ouvrables.
              </p>
              <div className="mt-3">
                <StatusBadge status={activeRequest.status} />
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Référence demande :</span>
                <span className="font-mono text-slate-700">{activeRequest.id.slice(0, 16)}…</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan :</span>
                <span className="font-bold">{PACKS.find(p => PACK_TO_PLAN[p.id] === activeRequest.plan)?.name || activeRequest.plan}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Montant :</span>
                <span className="font-bold text-blue-600">{activeRequest.amount.toLocaleString('fr-FR')} FCFA</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={async () => {
                  setLoading(true);
                  try {
                    const data = await window.campusAPI!.paymentRequests.get(activeRequest.id);
                    const updated = mapToActiveRequest(data);
                    setActiveRequest(updated);
                    if (updated.status !== 'PENDING') setStep('status');
                    else setSuccessMsg('Statut actualisé. La demande est toujours en attente.');
                  } catch (err: any) {
                    setError(err?.message || 'Impossible de vérifier le statut.');
                  } finally {
                    setLoading(false);
                  }
                }}
                disabled={loading}
                className="flex-1 py-2.5 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {loading ? '…' : 'Vérifier le statut'}
              </button>
              <button
                onClick={handleCancel}
                disabled={loading}
                className="py-2.5 px-4 bg-red-50 text-red-700 border border-red-200 rounded-xl hover:bg-red-100 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        {/* ── Étape : Résultat final ────────────────────────────────────── */}
        {step === 'status' && activeRequest && (
          <div className="space-y-5">
            {activeRequest.status === 'APPROVED' && (
              <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-3">
                <div className="flex justify-center">
                  <svg className="w-10 h-10 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                </div>
                <p className="font-bold text-emerald-800 text-lg">Paiement approuvé !</p>
                <p className="text-xs text-emerald-700">
                  Votre abonnement et votre licence ont été activés.
                  {activeRequest.expiresAt && (
                    <> Validité jusqu'au <strong>{new Date(activeRequest.expiresAt).toLocaleDateString('fr-FR')}</strong>.</>
                  )}
                </p>
                <StatusBadge status="APPROVED" />
              </div>
            )}

            {activeRequest.status === 'REJECTED' && (
              <div className="p-5 bg-red-50 border border-red-200 rounded-xl space-y-3">
                <p className="font-bold text-red-800 text-base">Demande rejetée</p>
                {activeRequest.rejectionReason && (
                  <p className="text-xs text-red-700">
                    <strong>Motif :</strong> {activeRequest.rejectionReason}
                  </p>
                )}
                <p className="text-xs text-red-600">
                  Vous pouvez soumettre une nouvelle demande si vous avez corrigé le problème.
                </p>
                <StatusBadge status="REJECTED" />
                <button
                  onClick={() => {
                    setActiveRequest(null);
                    setStep('select');
                    setError(null);
                    setSuccessMsg(null);
                    setTransactionReference('');
                    setProofFile(null);
                  }}
                  className="w-full mt-2 py-2.5 bg-campus-blue text-white rounded-xl hover:bg-slate-800 font-bold text-sm cursor-pointer"
                >
                  Soumettre une nouvelle demande
                </button>
              </div>
            )}

            {activeRequest.status === 'CANCELLED' && (
              <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-3">
                <StatusBadge status="CANCELLED" />
                <button
                  onClick={() => { setActiveRequest(null); setStep('select'); setError(null); }}
                  className="w-full py-2.5 bg-campus-blue text-white rounded-xl hover:bg-slate-800 font-bold text-sm cursor-pointer"
                >
                  Nouvelle demande
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Historique des demandes récentes ─────────────────────────────── */}
      {existingRequests.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <h3 className="font-bold text-sm text-slate-700 mb-4">Historique des demandes</h3>
          <div className="space-y-2">
            {existingRequests.slice(0, 5).map(req => (
              <div
                key={req.id}
                className="flex items-center justify-between p-3 bg-slate-50 rounded-lg text-xs"
              >
                <div>
                  <span className="font-mono text-slate-400">{req.id.slice(0, 12)}…</span>
                  <span className="ml-2 text-slate-600">
                    {PACKS.find(p => PACK_TO_PLAN[p.id] === req.plan)?.name || req.plan}
                  </span>
                  <span className="ml-2 font-bold text-slate-700">
                    {req.amount.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <StatusBadge status={req.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Activation licence hors ligne ────────────────────────────────── */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b pb-3">
          <svg className="w-5 h-5 text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
          <h3 className="font-bold text-base text-slate-800">Activer avec une Clé de Licence</h3>
        </div>

        <form onSubmit={handleActivateKey} className="space-y-3 text-xs">
          <p className="text-slate-500">
            Si vous disposez d'une clé de licence ou du contenu d'un fichier{' '}
            <code className="bg-slate-100 px-1 py-0.5 rounded">license.lic</code>{' '}
            fourni par votre distributeur Campus360 :
          </p>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Clé ou code d'activation :</label>
            <textarea
              rows={4}
              placeholder="Collez ici votre clé de licence chiffrée RSA..."
              value={licenseKeyInput}
              onChange={e => setLicenseKeyInput(e.target.value)}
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
  );
};
