const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../dist/app/app.js');
const connection = require('../dist/database/connection.js');
const { hashPassword } = require('../dist/security/password.js');
const { hashActivationToken } = require('../dist/auth/activation-token.js');
const { generateRefreshToken, hashRefreshToken } = require('../dist/auth/jwt.js');
const emailService = require('../dist/utils/email-service.js');

// Mock email service
emailService.sendActivationEmail = async () => {};

describe('Auth Endpoints', () => {
  let server;
  let baseUrl;
  
  // Mock DB state
  let users = [];
  let establishments = [];
  let tokens = [];
  let refreshTokens = [];

  before((_, done) => {
    // Monkey-patch the query method
    connection.query = async (text, params) => {
      text = text.toLowerCase().trim();
      
      if (text === 'begin' || text === 'commit' || text === 'rollback') {
        return { rows: [] };
      }
      
      // ── Users ────────────────────────────────────────────────────────────────
      if (text.includes('insert into users')) {
        const id = 'user-' + Date.now();
        const user = { 
          id, 
          email: params[0], 
          full_name: params[1], 
          password_hash: params[2], 
          status: params[3],
          email_verified: false
        };
        users.push(user);
        return { rows: [{ id }] };
      }
      
      if (text.includes('select id, email, full_name, status, email_verified from users where id')) {
        const u = users.filter(u => u.id === params[0]);
        return { rows: u };
      }

      if (text.includes('select id, full_name, password_hash, status, email from users where email')) {
        const u = users.filter(u => u.email === params[0]);
        return { rows: u };
      }
      
      if (text.includes('select id from users where email')) {
        const u = users.filter(u => u.email === params[0]);
        return { rows: u };
      }
      
      if (text.includes('select id, full_name, status from users where email')) {
        const u = users.filter(u => u.email === params[0]);
        return { rows: u };
      }
      
      if (text.includes('select id, status from users where id')) {
        const u = users.filter(u => u.id === params[0]);
        return { rows: u };
      }

      if (text.includes('update users set status = $1, email_verified = true')) {
        users = users.map(u => {
          if (u.id === params[1]) return { ...u, status: params[0], email_verified: true };
          return u;
        });
        return { rows: [] };
      }
      
      // ── Establishments ───────────────────────────────────────────────────────
      if (text.includes('insert into establishments')) {
        const id = 'est-' + Date.now();
        establishments.push({ id, name: params[0], type: params[1], owner_user_id: params[2], status: 'ACTIVE' });
        return { rows: [{ id }] };
      }
      
      if (text.includes('select id, name, type, status from establishments where owner_user_id')) {
        const e = establishments.filter(e => e.owner_user_id === params[0]);
        return { rows: e };
      }

      // ── Refresh tokens ───────────────────────────────────────────────────────
      if (text.includes('insert into refresh_tokens')) {
        const id = 'rt-' + Date.now();
        refreshTokens.push({
          id,
          user_id: params[0],
          token_hash: params[1],
          expires_at: params[2],
          revoked_at: null,
        });
        return { rows: [{ id }] };
      }

      if (text.includes('update refresh_tokens set revoked_at = now() where token_hash')) {
        refreshTokens = refreshTokens.map(rt => {
          if (rt.token_hash === params[0] && !rt.revoked_at) {
            return { ...rt, revoked_at: new Date() };
          }
          return rt;
        });
        return { rows: [] };
      }

      if (text.includes('select rt.id, rt.user_id, rt.expires_at, rt.revoked_at')) {
        const rt = refreshTokens.filter(rt => rt.token_hash === params[0]);
        if (rt.length === 0) return { rows: [] };
        // Join with users
        const user = users.find(u => u.id === rt[0].user_id);
        if (!user) return { rows: [] };
        return { rows: [{ ...rt[0], email: user.email, full_name: user.full_name, status: user.status }] };
      }

      // ── Activation tokens ────────────────────────────────────────────────────
      if (text.includes('insert into email_activation_tokens')) {
        const id = 'token-' + Date.now();
        tokens.push({
          id,
          user_id: params[0],
          token_hash: params[1],
          expires_at: params[2],
          used_at: null
        });
        return { rows: [{ id }] };
      }
      
      if (text.includes('update email_activation_tokens set used_at = now() where user_id = $1 and used_at is null')) {
        tokens = tokens.map(t => {
          if (t.user_id === params[0] && !t.used_at) {
            return { ...t, used_at: new Date() };
          }
          return t;
        });
        return { rows: [] };
      }
      
      if (text.includes('select id, user_id, token_hash, expires_at, used_at from email_activation_tokens where token_hash')) {
        const t = tokens.filter(t => t.token_hash === params[0]);
        return { rows: t };
      }
      
      if (text.includes('update email_activation_tokens set used_at = now() where id')) {
        tokens = tokens.map(t => {
          if (t.id === params[0]) return { ...t, used_at: new Date() };
          return t;
        });
        return { rows: [] };
      }

      return { rows: [] };
    };

    const app = createApp();
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
      done();
    });
  });

  after((_, done) => {
    server.close(done);
  });
  
  beforeEach(() => {
    users = [];
    establishments = [];
    tokens = [];
    refreshTokens = [];
  });

  // ── POST /register ────────────────────────────────────────────────────────────

  test('POST /api/v1/auth/register : données invalides', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schoolType: 'wrong' })
    });
    assert.equal(res.status, 400);
  });

  test('POST /api/v1/auth/register : inscription valide, création établissement, état PENDING_EMAIL', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schoolType: 'college',
        schoolName: 'Test School',
        contactName: 'Admin',
        email: 'test@school.cm',
        password: 'Password123!'
      })
    });
    assert.equal(res.status, 201);
    
    assert.equal(users.length, 1);
    assert.equal(users[0].status, 'PENDING_EMAIL');
    
    assert.equal(establishments.length, 1);
    assert.equal(establishments[0].name, 'Test School');
    
    assert.equal(tokens.length, 1);
  });

  test('POST /api/v1/auth/register : email déjà utilisé', async () => {
    users.push({ id: '1', email: 'test@school.cm', status: 'PENDING_EMAIL' });
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schoolType: 'college',
        schoolName: 'Test School 2',
        contactName: 'Admin',
        email: 'test@school.cm',
        password: 'Password123!'
      })
    });
    assert.equal(res.status, 409);
  });

  // ── POST /login ───────────────────────────────────────────────────────────────

  test('POST /api/v1/auth/login : identifiants invalides', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@school.cm', password: 'wrong' })
    });
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.error.code, 'INVALID_CREDENTIALS');
  });

  test('POST /api/v1/auth/login : email non vérifié renvoie 403 UNVERIFIED_EMAIL', async () => {
    const pwd = await hashPassword('Password123!');
    users.push({ id: 'u1', email: 'unverified@school.cm', full_name: 'Test', password_hash: pwd, status: 'PENDING_EMAIL', email_verified: false });

    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'unverified@school.cm', password: 'Password123!' })
    });
    assert.equal(res.status, 403);
    const data = await res.json();
    assert.equal(data.error.code, 'UNVERIFIED_EMAIL');
  });

  test('POST /api/v1/auth/login : connexion valide renvoie accessToken, refreshToken, establishment, role, accountStatus, emailVerified', async () => {
    const pwd = await hashPassword('Password123!');
    users.push({ id: 'u1', email: 'admin@school.cm', full_name: 'Admin', password_hash: pwd, status: 'EMAIL_CONFIRMED', email_verified: true });
    establishments.push({ id: 'e1', name: 'My School', type: 'COLLEGE', owner_user_id: 'u1', status: 'ACTIVE' });

    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@school.cm', password: 'Password123!' })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.success, 'success doit être true');

    const data = body.data;
    // Vérifier le contrat de réponse complet
    assert.ok(data.accessToken, 'accessToken doit être présent');
    assert.ok(data.refreshToken, 'refreshToken doit être présent');
    assert.ok(data.expiresAt, 'expiresAt doit être présent');
    assert.ok(data.user, 'user doit être présent');
    assert.equal(data.user.id, 'u1');
    assert.ok(data.establishment, 'establishment doit être présent');
    assert.equal(data.establishment.name, 'My School');
    assert.ok(data.role, 'role doit être présent');
    assert.ok(data.accountStatus, 'accountStatus doit être présent');
    assert.equal(typeof data.emailVerified, 'boolean');
    assert.equal(data.emailVerified, true);
  });

  // ── GET /me ───────────────────────────────────────────────────────────────────

  test('GET /api/v1/auth/me : sans token renvoie 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.error.code, 'UNAUTHORIZED');
  });

  test('GET /api/v1/auth/me : token invalide renvoie 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer badtoken' }
    });
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.error.code, 'INVALID_TOKEN');
  });

  test('GET /api/v1/auth/me : token valide renvoie user, establishment, role, accountStatus, emailVerified', async () => {
    const pwd = await hashPassword('Password123!');
    users.push({ id: 'u1', email: 'admin@school.cm', full_name: 'Admin', password_hash: pwd, status: 'EMAIL_CONFIRMED', email_verified: true });
    establishments.push({ id: 'e1', name: 'My School', type: 'COLLEGE', owner_user_id: 'u1', status: 'ACTIVE' });

    // Obtenir un token via login
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@school.cm', password: 'Password123!' })
    });
    assert.equal(loginRes.status, 200);
    const loginData = (await loginRes.json()).data;
    const accessToken = loginData.accessToken;

    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.ok(meBody.success);

    const me = meBody.data;
    assert.ok(me.user, 'user doit être présent');
    assert.equal(me.user.id, 'u1');
    assert.ok(me.establishment, 'establishment doit être présent');
    assert.equal(me.establishment.name, 'My School');
    assert.ok(me.role, 'role doit être présent');
    assert.ok(me.accountStatus, 'accountStatus doit être présent');
    assert.equal(typeof me.emailVerified, 'boolean');
  });

  // ── POST /logout ──────────────────────────────────────────────────────────────

  test('POST /api/v1/auth/logout : refreshToken manquant renvoie 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(res.status, 400);
  });

  test('POST /api/v1/auth/logout : révocation du refreshToken réussie', async () => {
    const { token: rawRefresh, tokenHash } = generateRefreshToken();
    refreshTokens.push({
      id: 'rt1',
      user_id: 'u1',
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      revoked_at: null,
    });

    const res = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rawRefresh })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.success);
    // Vérifier que le refreshToken est révoqué dans la DB mock
    assert.ok(refreshTokens.find(rt => rt.id === 'rt1').revoked_at !== null, 'refreshToken doit être révoqué');
  });

  // ── GET /activate/:token ──────────────────────────────────────────────────────

  test('GET /api/v1/auth/activate/:token : token invalide', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/activate/badtoken`);
    // Length < 10 returns 400 immediately
    assert.equal(res.status, 400);
    
    const res2 = await fetch(`${baseUrl}/api/v1/auth/activate/verylongbadtokenbutnotindb`);
    assert.equal(res2.status, 404);
  });

  test('GET /api/v1/auth/activate/:token : token valide (transition PENDING_EMAIL -> EMAIL_CONFIRMED)', async () => {
    // Generate actual token to get real hash
    const crypto = require('crypto');
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashActivationToken(rawToken);
    
    users.push({ id: 'u1', email: 'test@school.cm', status: 'PENDING_EMAIL' });
    tokens.push({
      id: 't1',
      user_id: 'u1',
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + 15 * 60 * 1000),
      used_at: null
    });
    
    const res = await fetch(`${baseUrl}/api/v1/auth/activate/${rawToken}`);
    assert.equal(res.status, 200);
    
    assert.equal(users[0].status, 'EMAIL_CONFIRMED');
    assert.ok(tokens[0].used_at !== null);
  });

  test('GET /api/v1/auth/activate/:token : token déjà utilisé', async () => {
    const crypto = require('crypto');
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashActivationToken(rawToken);
    
    users.push({ id: 'u1', email: 'test@school.cm', status: 'PENDING_EMAIL' });
    tokens.push({
      id: 't1',
      user_id: 'u1',
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + 15 * 60 * 1000),
      used_at: new Date()
    });
    
    const res = await fetch(`${baseUrl}/api/v1/auth/activate/${rawToken}`);
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.error.code, 'TOKEN_USED');
  });

  test('GET /api/v1/auth/activate/:token : token expiré', async () => {
    const crypto = require('crypto');
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashActivationToken(rawToken);
    
    users.push({ id: 'u1', email: 'test@school.cm', status: 'PENDING_EMAIL' });
    tokens.push({
      id: 't1',
      user_id: 'u1',
      token_hash: tokenHash,
      expires_at: new Date(Date.now() - 15 * 60 * 1000), // In the past
      used_at: null
    });
    
    const res = await fetch(`${baseUrl}/api/v1/auth/activate/${rawToken}`);
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.error.code, 'TOKEN_EXPIRED');
  });

  test('POST /api/v1/auth/resend-activation : ancien token invalidé après renvoi, puis cooldown respecté', async () => {
    users.push({ id: 'u1', email: 'test@school.cm', status: 'PENDING_EMAIL', full_name: 'test' });
    tokens.push({
      id: 't1',
      user_id: 'u1',
      token_hash: 'oldhash',
      expires_at: new Date(Date.now() + 15 * 60 * 1000),
      used_at: null
    });
    
    const res = await fetch(`${baseUrl}/api/v1/auth/resend-activation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@school.cm' })
    });
    assert.equal(res.status, 200);
    
    // The old token should be invalidated
    assert.ok(tokens.find(t => t.id === 't1').used_at !== null);
    // A new token should be created
    assert.equal(tokens.length, 2);
    assert.equal(tokens[1].used_at, null);

    // Immediate second request should be rate-limited (429)
    const req2 = await fetch(`${baseUrl}/api/v1/auth/resend-activation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@school.cm' })
    });
    assert.equal(req2.status, 429);
  });
});
