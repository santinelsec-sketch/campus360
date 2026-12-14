import crypto from 'node:crypto';
import express, { Request, Response, type Router } from 'express';
import { createRateLimiter } from '../middleware/rate-limiter';
import {
  authenticateSyncToken,
  pushSyncBatch,
  pullSyncPage,
  SyncActor,
  SyncStoreError,
} from '../services/sync-store';

const MAX_BATCH_SIZE = 100;
const MAX_BODY_BYTES = 1_000_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ADMIN_ROLES = new Set([
  'admin', 'administrator', 'administrateur', 'school_admin', 'school_owner', 'owner',
  'director', 'directeur', 'directrice', 'headmaster', 'principal',
]);
const PULL_ROLES = new Set([
  ...ADMIN_ROLES,
  'teacher', 'enseignant', 'professeur', 'instructor', 'prof',
  'secretary', 'secretaire', 'surveillant', 'supervisor',
]);

interface SyncDependencies {
  authenticate: (token: string) => Promise<SyncActor>;
  push: (actor: SyncActor, entity: SyncEntity, items: Record<string, unknown>[]) => Promise<number>;
  pull: (actor: SyncActor, afterId: number, limit: number) => Promise<SyncChange[]>;
  cursorSecret: () => string;
}

type SyncEntity = 'classes' | 'students' | 'subjects';
interface SyncChange {
  change_id: number | string;
  entity: 'grades' | 'attendance';
  payload: Record<string, unknown>;
}

const defaultDependencies: SyncDependencies = {
  authenticate: authenticateSyncToken,
  push: pushSyncBatch,
  pull: pullSyncPage,
  cursorSecret: () => process.env.SYNC_CURSOR_SECRET?.trim() ?? '',
};

class SyncRouteError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertExactKeys(value: Record<string, unknown>, allowed: string[], path: string): void {
  const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unexpected.length) {
    throw new SyncRouteError(400, 'INVALID_INPUT', `${path} contient un champ non autorisé : ${unexpected[0]}.`);
  }
}

function readString(value: unknown, path: string, maxLength: number, nullable = false): string | null {
  if (nullable && (value === null || value === undefined)) return null;
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maxLength) {
    throw new SyncRouteError(400, 'INVALID_INPUT', `${path} doit être une chaîne valide de ${maxLength} caractères maximum.`);
  }
  return value.trim();
}

function readUuid(value: unknown, path: string, nullable = false): string | null {
  const result = readString(value, path, 36, nullable);
  if (result !== null && !UUID_PATTERN.test(result)) {
    throw new SyncRouteError(400, 'INVALID_INPUT', `${path} doit être un UUID valide.`);
  }
  return result;
}

function readTimestamp(value: unknown, path: string, nullable = false): string | null {
  const result = readString(value, path, 80, nullable);
  if (result !== null && Number.isNaN(Date.parse(result))) {
    throw new SyncRouteError(400, 'INVALID_INPUT', `${path} doit être une date valide.`);
  }
  return result;
}

function readOptionalText(value: unknown, path: string, maxLength: number): string | null {
  if (typeof value === 'string' && value.trim() === '') return null;
  return readString(value, path, maxLength, true);
}

function validatePushItems(entity: SyncEntity, items: unknown[]): Record<string, unknown>[] {
  if (items.length < 1 || items.length > MAX_BATCH_SIZE) {
    throw new SyncRouteError(400, 'INVALID_BATCH_SIZE', `Un lot doit contenir entre 1 et ${MAX_BATCH_SIZE} lignes.`);
  }

  return items.map((item, index) => {
    const path = `items[${index}]`;
    if (!isRecord(item)) throw new SyncRouteError(400, 'INVALID_INPUT', `${path} doit être un objet.`);

    if (entity === 'classes') {
      assertExactKeys(item, ['id', 'name', 'level', 'created_at', 'updated_at', 'deleted_at'], path);
      return {
        id: readUuid(item.id, `${path}.id`),
        name: readString(item.name, `${path}.name`, 255),
        level: readOptionalText(item.level, `${path}.level`, 100),
        created_at: readTimestamp(item.created_at, `${path}.created_at`),
        updated_at: readTimestamp(item.updated_at, `${path}.updated_at`, true),
        deleted_at: readTimestamp(item.deleted_at, `${path}.deleted_at`, true),
      };
    }

    if (entity === 'students') {
      assertExactKeys(item, [
        'id', 'matricule', 'first_name', 'last_name', 'gender', 'status',
        'class_id', 'deleted_at', 'updated_at',
      ], path);
      return {
        id: readUuid(item.id, `${path}.id`),
        matricule: readOptionalText(item.matricule, `${path}.matricule`, 100),
        first_name: readString(item.first_name, `${path}.first_name`, 150),
        last_name: readString(item.last_name, `${path}.last_name`, 150),
        gender: readOptionalText(item.gender, `${path}.gender`, 40),
        status: readString(item.status, `${path}.status`, 40),
        class_id: readUuid(item.class_id, `${path}.class_id`, true),
        deleted_at: readTimestamp(item.deleted_at, `${path}.deleted_at`, true),
        updated_at: readTimestamp(item.updated_at, `${path}.updated_at`, true),
      };
    }

    assertExactKeys(item, ['subject', 'class_subject', 'teacher_email', 'teacher_required'], path);
    if (!isRecord(item.subject) || !isRecord(item.class_subject)) {
      throw new SyncRouteError(400, 'INVALID_INPUT', `${path} doit contenir subject et class_subject.`);
    }
    assertExactKeys(item.subject, ['id', 'name', 'deleted_at'], `${path}.subject`);
    assertExactKeys(item.class_subject, [
      'id', 'class_id', 'subject_id', 'coefficient', 'deleted_at', 'updated_at',
    ], `${path}.class_subject`);
    const coefficient = item.class_subject.coefficient;
    if (coefficient !== null && (typeof coefficient !== 'number' || !Number.isFinite(coefficient) || coefficient < 0 || coefficient > 1000)) {
      throw new SyncRouteError(400, 'INVALID_INPUT', `${path}.class_subject.coefficient doit être un nombre valide ou null.`);
    }
    if (typeof item.teacher_required !== 'boolean') {
      throw new SyncRouteError(400, 'INVALID_INPUT', `${path}.teacher_required doit être un booléen.`);
    }
    const teacherEmail = readOptionalText(item.teacher_email, `${path}.teacher_email`, 254);
    if (teacherEmail !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(teacherEmail)) {
      throw new SyncRouteError(400, 'INVALID_INPUT', `${path}.teacher_email doit être une adresse valide ou null.`);
    }
    const subjectId = readUuid(item.subject.id, `${path}.subject.id`);
    const classSubjectId = readUuid(item.class_subject.subject_id, `${path}.class_subject.subject_id`);
    if (subjectId !== classSubjectId) {
      throw new SyncRouteError(400, 'INVALID_RELATION', `${path} référence une matière incohérente.`);
    }
    return {
      subject: {
        id: subjectId,
        name: readString(item.subject.name, `${path}.subject.name`, 150),
        deleted_at: readTimestamp(item.subject.deleted_at, `${path}.subject.deleted_at`, true),
      },
      class_subject: {
        id: readUuid(item.class_subject.id, `${path}.class_subject.id`),
        class_id: readUuid(item.class_subject.class_id, `${path}.class_subject.class_id`),
        subject_id: classSubjectId,
        coefficient,
        deleted_at: readTimestamp(item.class_subject.deleted_at, `${path}.class_subject.deleted_at`, true),
        updated_at: readTimestamp(item.class_subject.updated_at, `${path}.class_subject.updated_at`, true),
      },
      teacher_email: teacherEmail?.toLowerCase() ?? null,
      teacher_required: item.teacher_required,
    };
  });
}

function getCursorKey(secret: string): Buffer {
  if (secret.length < 32) {
    throw new SyncRouteError(503, 'SYNC_NOT_CONFIGURED', 'La clé de curseur de synchronisation doit contenir au moins 32 caractères.');
  }
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

function encodeCursor(secret: string, actor: SyncActor, changeId: number): string {
  const key = getCursorKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const payload = JSON.stringify({ version: 1, userId: actor.id, establishmentId: actor.establishmentId, changeId });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function decodeCursor(secret: string, actor: SyncActor, cursor: unknown): number {
  if (cursor === null) return 0;
  if (typeof cursor !== 'string' || cursor.length > 2048) {
    throw new SyncRouteError(400, 'INVALID_CURSOR', 'Le curseur de synchronisation est invalide.');
  }
  try {
    const encoded = Buffer.from(cursor, 'base64url');
    if (encoded.length < 29 || encoded.toString('base64url') !== cursor) throw new Error('Invalid cursor encoding');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getCursorKey(secret), encoded.subarray(0, 12));
    decipher.setAuthTag(encoded.subarray(12, 28));
    const plaintext = Buffer.concat([decipher.update(encoded.subarray(28)), decipher.final()]).toString('utf8');
    const decoded = JSON.parse(plaintext) as {
      version?: unknown;
      userId?: unknown;
      establishmentId?: unknown;
      changeId?: unknown;
    };
    if (
      decoded.version !== 1 ||
      decoded.userId !== actor.id ||
      decoded.establishmentId !== actor.establishmentId ||
      !Number.isSafeInteger(decoded.changeId) ||
      (decoded.changeId as number) < 0
    ) {
      throw new Error('Cursor scope mismatch');
    }
    return decoded.changeId as number;
  } catch {
    throw new SyncRouteError(400, 'INVALID_CURSOR', 'Le curseur est invalide ou ne correspond pas à ce compte.');
  }
}

function getBearerToken(req: Request): string {
  const header = req.headers.authorization;
  const match = typeof header === 'string' ? /^Bearer ([^\s]+)$/.exec(header) : null;
  if (!match || match[1].length > 8192) {
    throw new SyncRouteError(401, 'UNAUTHORIZED', 'Un jeton Supabase valide est requis.');
  }
  return match[1];
}

function ensureBodySize(req: Request): void {
  if (Buffer.byteLength(JSON.stringify(req.body ?? null), 'utf8') > MAX_BODY_BYTES) {
    throw new SyncRouteError(413, 'PAYLOAD_TOO_LARGE', 'Le corps de la synchronisation dépasse 1 Mo.');
  }
}

function requirePushBody(body: unknown): { entity: SyncEntity; items: unknown[] } {
  if (!isRecord(body)) throw new SyncRouteError(400, 'INVALID_INPUT', 'Un objet JSON est attendu.');
  assertExactKeys(body, ['version', 'entity', 'items'], 'body');
  if (body.version !== 1) throw new SyncRouteError(400, 'INVALID_VERSION', 'Version de synchronisation non prise en charge.');
  if (!['classes', 'students', 'subjects'].includes(String(body.entity))) {
    throw new SyncRouteError(400, 'INVALID_ENTITY', 'Entité de synchronisation non autorisée.');
  }
  if (!Array.isArray(body.items)) throw new SyncRouteError(400, 'INVALID_INPUT', 'items doit être un tableau.');
  return { entity: body.entity as SyncEntity, items: body.items };
}

function requirePullBody(body: unknown): { cursor: unknown; limit: number } {
  if (!isRecord(body)) throw new SyncRouteError(400, 'INVALID_INPUT', 'Un objet JSON est attendu.');
  assertExactKeys(body, ['version', 'cursor', 'limit'], 'body');
  if (body.version !== 1) throw new SyncRouteError(400, 'INVALID_VERSION', 'Version de synchronisation non prise en charge.');
  if (body.cursor !== null && typeof body.cursor !== 'string') {
    throw new SyncRouteError(400, 'INVALID_CURSOR', 'Le curseur doit être une chaîne ou null.');
  }
  const limit = body.limit;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > MAX_BATCH_SIZE) {
    throw new SyncRouteError(400, 'INVALID_LIMIT', `limit doit être un entier compris entre 1 et ${MAX_BATCH_SIZE}.`);
  }
  return { cursor: body.cursor, limit };
}

async function authenticatedActor(req: Request, dependencies: SyncDependencies): Promise<SyncActor> {
  const actor = await dependencies.authenticate(getBearerToken(req));
  if (actor.status.toLowerCase() !== 'active') {
    throw new SyncRouteError(403, 'ACCOUNT_INACTIVE', 'Ce compte est inactif.');
  }
  return actor;
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof SyncRouteError) {
    res.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof SyncStoreError) {
    res.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  console.error('[Sync API] Échec de synchronisation:', error instanceof Error ? error.message : 'Erreur inconnue');
  res.status(500).json({ success: false, error: { code: 'SYNC_FAILED', message: 'La synchronisation a échoué. Réessayez plus tard.' } });
}

export function createSyncRouter(dependencies: SyncDependencies = defaultDependencies): Router {
  const router = express.Router();
  const limiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 300,
    message: 'Trop de requêtes de synchronisation. Réessayez plus tard.',
  });

  router.use(limiter);
  router.post('/push', async (req: Request, res: Response) => {
    try {
      ensureBodySize(req);
      const actor = await authenticatedActor(req, dependencies);
      if (!ADMIN_ROLES.has(actor.role.trim().toLowerCase())) {
        throw new SyncRouteError(403, 'FORBIDDEN', 'Seul un administrateur actif peut envoyer les données de l’établissement.');
      }
      const { entity, items: rawItems } = requirePushBody(req.body);
      const items = validatePushItems(entity, rawItems);
      const acceptedCount = await dependencies.push(actor, entity, items);
      if (acceptedCount !== items.length) {
        throw new SyncRouteError(500, 'INCOMPLETE_BATCH', 'Le serveur n’a pas confirmé toutes les lignes du lot.');
      }
      res.json({ success: true, acceptedCount });
    } catch (error) {
      sendError(res, error);
    }
  });

  router.post('/pull', async (req: Request, res: Response) => {
    try {
      ensureBodySize(req);
      const { cursor, limit } = requirePullBody(req.body);
      const actor = await authenticatedActor(req, dependencies);
      if (!PULL_ROLES.has(actor.role.trim().toLowerCase())) {
        throw new SyncRouteError(403, 'FORBIDDEN', 'Ce rôle ne peut pas récupérer les données synchronisées.');
      }
      const secret = dependencies.cursorSecret();
      const afterId = decodeCursor(secret, actor, cursor);
      const fetched = await dependencies.pull(actor, afterId, limit + 1);
      let previousId = afterId;
      for (const change of fetched) {
        const changeId = Number(change.change_id);
        if (!Number.isSafeInteger(changeId) || changeId <= previousId || !isRecord(change.payload)) {
          throw new SyncRouteError(500, 'INVALID_CHANGE_CURSOR', 'Le serveur a retourné une page de synchronisation incohérente.');
        }
        previousId = changeId;
      }
      const hasMore = fetched.length > limit;
      const included = fetched.slice(0, limit);
      const changes = { grades: [] as Record<string, unknown>[], attendance: [] as Record<string, unknown>[] };
      for (const change of included) {
        if (change.entity !== 'grades' && change.entity !== 'attendance') {
          throw new SyncRouteError(500, 'INVALID_CHANGE_ENTITY', 'Le journal cloud contient une entité inconnue.');
        }
        changes[change.entity].push(change.payload);
      }
      const nextId = included.length
        ? Number(included[included.length - 1].change_id)
        : afterId;
      if (!Number.isSafeInteger(nextId) || nextId < afterId) {
        throw new SyncRouteError(500, 'INVALID_CHANGE_CURSOR', 'Le serveur a retourné un curseur invalide.');
      }
      res.json({
        success: true,
        context: { establishmentId: actor.establishmentId },
        changes,
        nextCursor: encodeCursor(secret, actor, nextId),
        hasMore,
      });
    } catch (error) {
      sendError(res, error);
    }
  });

  return router;
}

export const syncRouter = createSyncRouter();
