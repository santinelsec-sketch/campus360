const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createSyncRouter } = require('../dist/routes/sync.js');
const {
  authenticateSyncToken,
  pushSyncBatch,
  pullSyncPage,
  SyncStoreError,
} = require('../dist/services/sync-store.js');
const { errorHandler } = require('../dist/middleware/error-handler.js');

const actor = {
  id: '36e8f500-a1f6-4e8d-a3b6-a41012035fd0',
  email: 'admin@school.test',
  establishmentId: '4c4ae391-0488-4ed8-bafc-0202ba917cdf',
  role: 'admin',
  status: 'active',
};
const cursorSecret = 'test-secret-with-more-than-thirty-two-characters';

async function withServer(dependencies, callback) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(createSyncRouter(dependencies));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  try {
    return await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function dependencies(overrides = {}) {
  return {
    authenticate: async (token) => {
      if (token !== 'valid-access-token') {
        throw new SyncStoreError(401, 'INVALID_TOKEN', 'invalid token');
      }
      return actor;
    },
    push: async (_actor, _entity, items) => items.length,
    pull: async () => [],
    cursorSecret: () => cursorSecret,
    ...overrides,
  };
}

function bearerHeaders() {
  return {
    Authorization: 'Bearer valid-access-token',
    'Content-Type': 'application/json',
  };
}

test('push validates auth and accepts only sanitized batches', async () => {
  let pushCall;
  await withServer(dependencies({
    push: async (...args) => {
      pushCall = args;
      return args[2].length;
    },
  }), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify({
        version: 1,
        entity: 'students',
        items: [{
          id: '4c4ae391-0488-4ed8-bafc-0202ba917cde',
          matricule: 'S-01',
          first_name: 'Ada',
          last_name: 'Lovelace',
          gender: null,
          status: 'active',
          class_id: null,
          deleted_at: null,
          updated_at: '2026-01-01T00:00:00.000Z',
        }],
      }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, acceptedCount: 1 });
    assert.equal(pushCall[0].establishmentId, actor.establishmentId);
    assert.equal(pushCall[1], 'students');

    const unauthenticated = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 1, entity: 'students', items: [{}] }),
    });
    assert.equal(unauthenticated.status, 401);
  });
});

test('push rejects oversized batches and client-supplied tenant fields', async () => {
  await withServer(dependencies(), async (baseUrl) => {
    const oversized = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify({ version: 1, entity: 'classes', items: Array(101).fill({}) }),
    });
    assert.equal(oversized.status, 400);

    const forgedTenant = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify({
        version: 1,
        entity: 'classes',
        items: [{
          id: '4c4ae391-0488-4ed8-bafc-0202ba917cde',
          name: '6e',
          level: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: null,
          deleted_at: null,
          establishment_id: 'another-school',
        }],
      }),
    });
    assert.equal(forgedTenant.status, 400);

    const oversizedBody = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify({ version: 1, entity: 'classes', items: [{ padding: 'x'.repeat(1_000_100) }] }),
    });
    assert.equal(oversizedBody.status, 413);
  });
});

test('push refuses inactive accounts and non-administrator roles', async () => {
  for (const profile of [
    { ...actor, status: 'suspended' },
    { ...actor, role: 'teacher' },
  ]) {
    await withServer(dependencies({ authenticate: async () => profile }), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/push`, {
        method: 'POST',
        headers: bearerHeaders(),
        body: JSON.stringify({ version: 1, entity: 'classes', items: [{
          id: '4c4ae391-0488-4ed8-bafc-0202ba917cde',
          name: '6e',
          level: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: null,
          deleted_at: null,
        }] }),
      });
      assert.equal(response.status, 403);
    });
  }
});

test('pull pages at the total limit and resumes with a tenant-bound opaque cursor', async () => {
  const allChanges = Array.from({ length: 3 }, (_, index) => ({
    change_id: index + 1,
    entity: index % 2 ? 'attendance' : 'grades',
    payload: { id: `row-${index + 1}`, student_id: 'student-id' },
  }));
  await withServer(dependencies({
    pull: async (_requestedActor, afterId, limit) =>
      allChanges.filter((change) => change.change_id > afterId).slice(0, limit),
  }), async (baseUrl) => {
    const first = await fetch(`${baseUrl}/pull`, {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify({ version: 1, cursor: null, limit: 2 }),
    });
    const firstPage = await first.json();
    assert.equal(first.status, 200);
    assert.equal(firstPage.context.establishmentId, actor.establishmentId);
    assert.equal(firstPage.changes.grades.length + firstPage.changes.attendance.length, 2);
    assert.equal(firstPage.hasMore, true);
    assert.equal(typeof firstPage.nextCursor, 'string');

    const second = await fetch(`${baseUrl}/pull`, {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify({ version: 1, cursor: firstPage.nextCursor, limit: 2 }),
    });
    const secondPage = await second.json();
    assert.equal(second.status, 200);
    assert.equal(secondPage.changes.grades.length + secondPage.changes.attendance.length, 1);
    assert.equal(secondPage.hasMore, false);

    const wrongTenant = { ...actor, establishmentId: '7c4ae391-0488-4ed8-bafc-0202ba917cde' };
    const invalidCursor = await withServer(dependencies({
      authenticate: async () => wrongTenant,
    }), async (otherBaseUrl) => fetch(`${otherBaseUrl}/pull`, {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify({ version: 1, cursor: firstPage.nextCursor, limit: 2 }),
    }));
    assert.equal(invalidCursor.status, 400);
  });
});

test('Supabase sync uses the publishable key and signed-in token without a service-role key', async () => {
  const names = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  const originalFetch = global.fetch;
  const requests = [];
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://sync-test.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_key';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  global.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    const responseData = String(url).includes('/auth/v1/user')
      ? { id: actor.id, email: actor.email }
      : String(url).includes('/rest/v1/profiles')
        ? [{ id: actor.id, establishment_id: actor.establishmentId, role: 'admin', status: 'active' }]
        : String(url).includes('campus360_sync_push_batch')
          ? 1
          : [];
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify(responseData),
    };
  };

  try {
    const authenticated = await authenticateSyncToken('signed-in-user-token');
    assert.equal(authenticated.id, actor.id);
    assert.equal(authenticated.accessToken, 'signed-in-user-token');
    assert.equal(await pushSyncBatch(authenticated, 'classes', [{ id: 'class-id' }]), 1);
    await pullSyncPage(authenticated, 0, 100);
    assert.equal(requests.length, 4);
    for (const request of requests) {
      assert.equal(request.options.headers.apikey, 'sb_publishable_test_key');
      assert.equal(request.options.headers.Authorization, 'Bearer signed-in-user-token');
    }
  } finally {
    global.fetch = originalFetch;
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
