/**
 * supabase-auth.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Fonctions d'authentification Supabase pour le processus Main d'Electron.
 * Remplace / complète la connexion via l'API Campus360 propre en utilisant
 * directement Supabase Auth (même projet que le site web).
 *
 * Principes de sécurité :
 * - Toutes les opérations sont exécutées UNIQUEMENT dans le Main process.
 * - Les tokens (access_token, refresh_token) ne sont JAMAIS envoyés au Renderer.
 * - Seules les données publiques (email, rôle, establishment_id, status)
 *   transitent vers le Renderer via contextBridge.
 * - La clé Supabase utilisée est la clé anon (publishable) — jamais service_role.
 */

import supabase, { clearSupabaseStorage } from './supabase-client';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SupabaseConnexionResult {
  success: true;
  accessToken: string;
  refreshToken: string;
  userId: string;
  email: string;
  expiresAt: string;
}

export interface SupabaseConnexionError {
  success: false;
  message: string;
  code?: string;
}

export type ConnexionResult = SupabaseConnexionResult | SupabaseConnexionError;

export interface ProfilData {
  userId: string;
  establishmentId: string;
  status: string;
  email: string;
}

export interface ProfilError {
  success: false;
  message: string;
  code?: string;
}

export type ProfilResult = ({ success: true } & ProfilData) | ProfilError;

// ── Connexion ─────────────────────────────────────────────────────────────────

/**
 * Connecte un utilisateur via Supabase Auth (signInWithPassword).
 * Nécessite une connexion internet.
 *
 * @param email    Adresse email de l'utilisateur
 * @param motDePasse  Mot de passe de l'utilisateur
 * @returns Résultat de connexion (session ou message d'erreur)
 */
export async function connexion(
  email: string,
  motDePasse: string,
): Promise<ConnexionResult> {
  if (!email || !email.trim()) {
    return { success: false, message: 'Veuillez renseigner votre adresse email.' };
  }
  if (!motDePasse) {
    return { success: false, message: 'Veuillez renseigner votre mot de passe.' };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: motDePasse,
    });

    if (error) {
      // Traduire les erreurs Supabase en messages français
      return {
        success: false,
        message: traduireErreurSupabase(error.message, error.status),
        code: error.status?.toString(),
      };
    }

    if (!data.session) {
      return {
        success: false,
        message: 'Connexion échouée : aucune session retournée par le serveur.',
      };
    }

    const session = data.session;

    return {
      success: true,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      userId: session.user.id,
      email: session.user.email ?? email.trim(),
      expiresAt: new Date(session.expires_at! * 1000).toISOString(),
    };
  } catch (err) {
    // Erreur réseau ou autre exception inattendue
    const msg = err instanceof Error ? err.message : 'Erreur inconnue';
    if (isNetworkError(msg)) {
      return {
        success: false,
        message: 'Impossible de contacter le serveur. Vérifiez votre connexion internet.',
        code: 'NETWORK_ERROR',
      };
    }
    return {
      success: false,
      message: `Erreur de connexion : ${msg}`,
    };
  }
}

// ── Récupérer le profil ───────────────────────────────────────────────────────

/**
 * Lit la table `profiles` dans Supabase pour l'utilisateur connecté.
 * Vérifie que `status = 'active'`.
 *
 * @returns Les données du profil ou un message d'erreur
 */
export async function recupererProfil(): Promise<ProfilResult> {
  try {
    // Vérifier qu'on a une session active
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
      return {
        success: false,
        message: 'Aucune session active. Veuillez vous connecter.',
        code: 'NO_SESSION',
      };
    }

    const userId = sessionData.session.user.id;
    const userEmail = sessionData.session.user.email ?? '';

    // Lire la table profiles
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('establishment_id, status')
      .eq('id', userId)
      .single();

    if (profileError) {
      // Cas spécial : profil non trouvé
      if (profileError.code === 'PGRST116') {
        return {
          success: false,
          message: 'Profil introuvable. Contactez le support Campus360.',
          code: 'PROFILE_NOT_FOUND',
        };
      }
      return {
        success: false,
        message: `Erreur lors de la récupération du profil : ${profileError.message}`,
        code: profileError.code,
      };
    }

    if (!profile) {
      return {
        success: false,
        message: 'Profil introuvable dans la base de données.',
        code: 'PROFILE_NOT_FOUND',
      };
    }

    // Vérifier que le statut est 'active'
    if (profile.status !== 'active') {
      return {
        success: false,
        message: `Votre compte est ${profile.status === 'suspended' ? 'suspendu' : 'inactif'}. Contactez le support Campus360.`,
        code: 'ACCOUNT_INACTIVE',
      };
    }

    return {
      success: true,
      userId,
      establishmentId: profile.establishment_id,
      status: profile.status,
      email: userEmail,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur inconnue';
    if (isNetworkError(msg)) {
      return {
        success: false,
        message: 'Impossible de contacter le serveur. Vérifiez votre connexion internet.',
        code: 'NETWORK_ERROR',
      };
    }
    return {
      success: false,
      message: `Erreur lors de la récupération du profil : ${msg}`,
    };
  }
}

// ── Déconnexion ───────────────────────────────────────────────────────────────

/**
 * Déconnecte l'utilisateur de Supabase et efface les données de session.
 */
export async function deconnexion(): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch {
    // Le serveur est peut-être injoignable — on continue quand même
    console.log('[SupabaseAuth] Déconnexion serveur échouée. Session locale supprimée.');
  }
  clearSupabaseStorage();
}

// ── Vérifier la session existante ─────────────────────────────────────────────

/**
 * Vérifie si une session Supabase valide existe (persiste entre redémarrages).
 * Retourne les informations publiques si oui, null sinon.
 */
export async function verifierSession(): Promise<{
  userId: string;
  email: string;
  expiresAt: string;
} | null> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) return null;

    return {
      userId: data.session.user.id,
      email: data.session.user.email ?? '',
      expiresAt: new Date(data.session.expires_at! * 1000).toISOString(),
    };
  } catch {
    return null;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Traduit les messages d'erreur Supabase en français compréhensible.
 */
function traduireErreurSupabase(message: string, status?: number): string {
  const msg = message.toLowerCase();

  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return 'Identifiants invalides. Vérifiez votre email et votre mot de passe.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Votre adresse email n\'a pas encore été confirmée. Consultez vos emails.';
  }
  if (msg.includes('user not found')) {
    return 'Aucun compte associé à cette adresse email.';
  }
  if (msg.includes('too many requests') || status === 429) {
    return 'Trop de tentatives de connexion. Veuillez patienter quelques minutes.';
  }
  if (msg.includes('signup is disabled')) {
    return 'L\'inscription est désactivée. Contactez le support Campus360.';
  }
  if (isNetworkError(msg)) {
    return 'Impossible de contacter le serveur. Vérifiez votre connexion internet.';
  }

  // Message générique si non reconnu
  return `Erreur de connexion : ${message}`;
}

function isNetworkError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('network') ||
    lower.includes('fetch failed') ||
    lower.includes('failed to fetch')
  );
}
