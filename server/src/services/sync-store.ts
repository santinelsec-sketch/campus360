import { URL } from 'node:url';

export interface SyncActor {
  id: string;
  email: string;
  establishmentId: string;
  role: string;
  status: string;
  accessToken: string;
}

export class SyncStoreError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

function getSupabaseConfig(): SupabaseConfig {
  const urlValue = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const publishableKey = (
    process.env.SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  )?.trim();
  if (!urlValue || !publishableKey) {
    throw new SyncStoreError(503, 'SYNC_NOT_CONFIGURED', 'La synchronisation cloud n’est pas configurée sur le serveur.');
  }

  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    throw new SyncStoreError(503, 'SYNC_NOT_CONFIGURED', 'SUPABASE_URL doit être une URL valide.');
  }
  const localDevelopmentHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && localDevelopmentHost)) {
    throw new SyncStoreError(503, 'SYNC_NOT_CONFIGURED', 'L’URL Supabase du serveur doit utiliser HTTPS.');
  }
  if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new SyncStoreError(503, 'SYNC_NOT_CONFIGURED', 'SUPABASE_URL ne doit pas contenir d’identifiants ou de paramètres.');
  }
  return { url: url.toString().replace(/\/$/, ''), publishableKey };
}

async function supabaseRequest<T>(
  config: SupabaseConfig,
  path: string,
  apiKey: string,
  bearerToken: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`${config.url}${path}`, {
      method,
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${bearerToken}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > 4_000_000) {
      throw new SyncStoreError(502, 'SUPABASE_RESPONSE_TOO_LARGE', 'Réponse de synchronisation trop volumineuse.');
    }

    let data: unknown;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      throw new SyncStoreError(502, 'SUPABASE_INVALID_RESPONSE', 'Réponse invalide du service cloud.');
    }
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new SyncStoreError(401, 'INVALID_TOKEN', 'Jeton Supabase invalide ou expiré.');
      }
      if (response.status === 404) {
        throw new SyncStoreError(503, 'SYNC_MIGRATION_REQUIRED', 'Les migrations de synchronisation doivent être appliquées au projet Supabase.');
      }
      if (response.status === 400) {
        const message = typeof data === 'object' && data !== null && 'message' in data
          ? (data as { message?: unknown }).message
          : null;
        if (message === 'Active administrator profile required') {
          throw new SyncStoreError(403, 'FORBIDDEN', 'Seul un administrateur actif peut envoyer les données de l’établissement.');
        }
        if (message === 'Assigned teacher was not found in this establishment') {
          throw new SyncStoreError(400, 'TEACHER_NOT_FOUND', 'Le professeur affecté est introuvable, inactif ou rattaché à un autre établissement.');
        }
        if (
          message === 'Student class does not belong to this establishment' ||
          message === 'Subject class does not belong to this establishment' ||
          message === 'Subject ID belongs to another establishment' ||
          message === 'Record ID belongs to another establishment or could not be saved' ||
          message === 'An assigned teacher email is required'
        ) {
          throw new SyncStoreError(400, 'INVALID_RELATION', 'Une référence du lot est invalide ou ne correspond pas à cet établissement.');
        }
        throw new SyncStoreError(400, 'INVALID_SYNC_DATA', 'Le lot contient des données invalides ou des références non autorisées.');
      }
      throw new SyncStoreError(502, 'SUPABASE_REQUEST_FAILED', 'Le service cloud a refusé la synchronisation.');
    }
    return data as T;
  } catch (error) {
    if (error instanceof SyncStoreError) throw error;
    throw new SyncStoreError(502, 'SUPABASE_UNAVAILABLE', 'Le service cloud est temporairement indisponible.');
  } finally {
    clearTimeout(timeout);
  }
}

export async function authenticateSyncToken(accessToken: string): Promise<SyncActor> {
  const config = getSupabaseConfig();
  const user = await supabaseRequest<{ id?: unknown; email?: unknown }>(
    config,
    '/auth/v1/user',
    config.publishableKey,
    accessToken,
  );
  if (typeof user?.id !== 'string' || typeof user.email !== 'string') {
    throw new SyncStoreError(401, 'INVALID_TOKEN', 'Jeton Supabase invalide ou expiré.');
  }

  const query = new URLSearchParams({
    id: `eq.${user.id}`,
    select: 'id,establishment_id,role,status',
    limit: '1',
  });
  const profiles = await supabaseRequest<Array<{
    id?: unknown;
    establishment_id?: unknown;
    role?: unknown;
    status?: unknown;
  }>>(
    config,
    `/rest/v1/profiles?${query.toString()}`,
    config.publishableKey,
    accessToken,
  );
  const profile = profiles[0];
  if (
    !profile ||
    profile.id !== user.id ||
    typeof profile.establishment_id !== 'string' ||
    typeof profile.role !== 'string' ||
    typeof profile.status !== 'string'
  ) {
    throw new SyncStoreError(403, 'PROFILE_NOT_FOUND', 'Profil actif introuvable pour ce compte.');
  }
  if (profile.status.toLowerCase() !== 'active') {
    throw new SyncStoreError(403, 'ACCOUNT_INACTIVE', 'Ce compte est inactif.');
  }
  return {
    id: user.id,
    email: user.email,
    establishmentId: profile.establishment_id,
    role: profile.role,
    status: profile.status,
    accessToken,
  };
}

export async function pushSyncBatch(
  actor: SyncActor,
  entity: 'classes' | 'students' | 'subjects',
  items: Record<string, unknown>[],
): Promise<number> {
  const config = getSupabaseConfig();
  const result = await supabaseRequest<number | string>(
    config,
    '/rest/v1/rpc/campus360_sync_push_batch',
    config.publishableKey,
    actor.accessToken,
    'POST',
    { p_actor_user_id: actor.id, p_entity: entity, p_items: items },
  );
  const acceptedCount = typeof result === 'number' ? result : Number(result);
  if (!Number.isInteger(acceptedCount) || acceptedCount < 0) {
    throw new SyncStoreError(502, 'INVALID_PUSH_RESULT', 'Le service cloud a retourné un résultat de synchronisation invalide.');
  }
  return acceptedCount;
}

export async function pullSyncPage(
  actor: SyncActor,
  afterId: number,
  limit: number,
): Promise<Array<{ change_id: number | string; entity: 'grades' | 'attendance'; payload: Record<string, unknown> }>> {
  const config = getSupabaseConfig();
  const result = await supabaseRequest<Array<{
    change_id: number | string;
    entity: 'grades' | 'attendance';
    payload: Record<string, unknown>;
  }>>(
    config,
    '/rest/v1/rpc/campus360_sync_pull_page',
    config.publishableKey,
    actor.accessToken,
    'POST',
    {
      p_actor_user_id: actor.id,
      p_establishment_id: actor.establishmentId,
      p_after_id: afterId,
      p_limit: limit,
    },
  );
  if (!Array.isArray(result)) {
    throw new SyncStoreError(502, 'INVALID_PULL_RESULT', 'Le service cloud a retourné une page de synchronisation invalide.');
  }
  return result;
}
