'use strict';
/**
 * Tests : /api/v1/payment-requests
 *
 * Vérifie :
 *  - Création d'une demande PENDING
 *  - Montant calculé côté serveur (jamais accepté du client)
 *  - Blocage double demande PENDING
 *  - Soumission de preuve
 *  - Approbation admin uniquement
 *  - Blocage double approbation
 *  - Rejet admin uniquement
 *  - Annulation par l'établissement
 *  - Lecture admin (toutes) vs établissement (les siennes)
 */
const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../dist/app/app.js');
const connection = require('../dist/database/connection.js');
const { signAccessToken } = require('../dist/auth/jwt.js');

describe('Payment Requests API – système de paiement manuel', () => {
  let server;
  let baseUrl;

  // ── Données en mémoire simulées ──────────────────────────────────────────
  let users;
  let establishments;
  let paymentRequests;
  let payments;
  let subscriptions;
  let licenses;
  let auditLogs;

  // ── Setup serveur ────────────────────────────────────────────────────────
  before((_, done) => {
    connection.query = async (text, params) => {
      const sql = text.toLowerCase().replace(/\s+/g, ' ').trim();

      // BEGIN / COMMIT / ROLLBACK (transactions simulées)
      if (sql === 'begin' || sql === 'commit' || sql === 'rollback') {
        return { rows: [] };
      }

      // Rôle utilisateur
      if (sql.includes('select role from users where id')) {
        const user = users.find((u) => u.id === params[0]);
        return { rows: user ? [{ role: user.role }] : [] };
      }

      // Update user status
      if (sql.includes('update users set status')) {
        return { rows: [] };
      }

      // Établissement par owner
      if (sql.includes('select id from establishments where owner_user_id')) {
        const est = establishments.find((e) => e.owner_user_id === params[0]);
        return { rows: est ? [{ id: est.id }] : [] };
      }

      // SELECT payment_requests WHERE status = 'PENDING'
      if (sql.includes('select id from payment_requests') && sql.includes("status = 'pending'")) {
        const pending = paymentRequests.filter(
          (r) => r.establishment_id === params[0] && r.status === 'PENDING',
        );
        return { rows: pending };
      }

      // INSERT payment_request
      if (sql.includes('insert into payment_requests')) {
        const [id, establishment_id, user_id, plan, amount, provider, payer_phone, transaction_reference] = params;
        paymentRequests.push({
          id,
          establishment_id,
          user_id,
          plan,
          amount,
          currency: 'XAF',
          provider,
          payer_phone,
          transaction_reference: transaction_reference || null,
          status: 'PENDING',
          proof_url: null,
          reviewed_at: null,
          reviewed_by: null,
          rejection_reason: null,
        });
        return { rows: [] };
      }

      // SELECT all payment_requests (admin)
      if (sql.includes('select pr.*, e.name as establishment_name') && !sql.includes('where pr.id')) {
        return {
          rows: paymentRequests.map((r) => ({
            ...r,
            establishment_name: establishments.find((e) => e.id === r.establishment_id)?.name || '',
          })),
        };
      }

      // SELECT payment_requests for establishment
      if (sql.includes('from payment_requests pr') && sql.includes('where pr.establishment_id')) {
        return { rows: paymentRequests.filter((r) => r.establishment_id === params[0]) };
      }

      // SELECT single payment_request by id (with establishment join)
      if (sql.includes('from payment_requests pr') && sql.includes('where pr.id')) {
        const pr = paymentRequests.find((r) => r.id === params[0]);
        if (!pr) return { rows: [] };
        return {
          rows: [{
            ...pr,
            establishment_name: establishments.find((e) => e.id === pr.establishment_id)?.name || '',
          }],
        };
      }

      // SELECT single payment_request by id AND establishment_id (ownership check)
      if (sql.includes('select * from payment_requests where id') && sql.includes('and establishment_id')) {
        const pr = paymentRequests.find(
          (r) => r.id === params[0] && r.establishment_id === params[1],
        );
        return { rows: pr ? [pr] : [] };
      }

      // SELECT single payment_request by id only
      if (sql.includes('select * from payment_requests where id')) {
        const pr = paymentRequests.find((r) => r.id === params[0]);
        return { rows: pr ? [pr] : [] };
      }

      // UPDATE proof
      if (sql.includes('update payment_requests') && sql.includes('proof_url')) {
        const pr = paymentRequests.find((r) => r.id === params[3]);
        if (pr) {
          pr.transaction_reference = params[0];
          pr.payer_phone = params[1];
          pr.proof_url = params[2];
        }
        return { rows: [] };
      }

      // UPDATE approve
      if (sql.includes("set status = 'approved'")) {
        const pr = paymentRequests.find((r) => r.id === params[1]);
        if (pr) {
          pr.status = 'APPROVED';
          pr.reviewed_by = params[0];
          pr.reviewed_at = new Date().toISOString();
        }
        return { rows: [] };
      }

      // UPDATE reject
      if (sql.includes("set status = 'rejected'")) {
        const pr = paymentRequests.find((r) => r.id === params[2]);
        if (pr) {
          pr.status = 'REJECTED';
          pr.reviewed_by = params[0];
          pr.rejection_reason = params[1];
        }
        return { rows: [] };
      }

      // UPDATE cancel
      if (sql.includes("set status = 'cancelled'")) {
        const pr = paymentRequests.find((r) => r.id === params[0]);
        if (pr) pr.status = 'CANCELLED';
        return { rows: [] };
      }

      // UPDATE subscriptions expire old
      if (sql.includes("update subscriptions set status = 'expired'")) {
        return { rows: [] };
      }

      // UPDATE licenses expire old
      if (sql.includes("update licenses set status = 'expired'")) {
        return { rows: [] };
      }

      // SELECT active subscription (pour calcul renouvellement)
      if (sql.includes('from subscriptions') && sql.includes("status = 'active'")) {
        const active = subscriptions.filter(
          (s) => s.establishment_id === params[0] && s.status === 'active',
        );
        return { rows: active };
      }

      // INSERT payment (PAID)
      if (sql.includes('insert into payments')) {
        payments.push({ id: params[0], status: 'paid' });
        return { rows: [] };
      }

      // INSERT subscription
      if (sql.includes('insert into subscriptions')) {
        subscriptions.push({ id: params[0], establishment_id: params[2], status: 'active' });
        return { rows: [] };
      }

      // INSERT license
      if (sql.includes('insert into licenses')) {
        licenses.push({ id: params[0], establishment_id: params[2], status: 'active' });
        return { rows: [] };
      }

      // INSERT audit_logs
      if (sql.includes('insert into audit_logs')) {
        const action = sql.includes('payment_request_approved')
          ? 'PAYMENT_REQUEST_APPROVED'
          : sql.includes('payment_request_rejected')
            ? 'PAYMENT_REQUEST_REJECTED'
            : params[2];
        auditLogs.push({ id: params[0], action });
        return { rows: [] };
      }

      return { rows: [] };
    };

    const app = createApp();
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => server.close(done));

  beforeEach(() => {
    users = [
      { id: 'user-owner-1', email: 'owner@school.cm', role: 'USER' },
      { id: 'user-admin-1', email: 'admin@campus360.com', role: 'CAMPUS360_ADMIN' },
      { id: 'user-other-1', email: 'other@school2.cm', role: 'USER' },
    ];
    establishments = [
      { id: 'est-1', name: 'École Primaire Test', owner_user_id: 'user-owner-1' },
      { id: 'est-2', name: 'Lycée Autre', owner_user_id: 'user-other-1' },
    ];
    paymentRequests = [];
    payments = [];
    subscriptions = [];
    licenses = [];
    auditLogs = [];
  });

  function ownerToken() {
    return `Bearer ${signAccessToken({ sub: 'user-owner-1', email: 'owner@school.cm' }, 900)}`;
  }
  function adminToken() {
    return `Bearer ${signAccessToken({ sub: 'user-admin-1', email: 'admin@campus360.com' }, 900)}`;
  }
  function otherToken() {
    return `Bearer ${signAccessToken({ sub: 'user-other-1', email: 'other@school2.cm' }, 900)}`;
  }

  function jsonHeaders(token) {
    return { Authorization: token, 'Content-Type': 'application/json' };
  }

  // ── 1. Création de demande ───────────────────────────────────────────────

  test('POST /payment-requests crée une demande PENDING avec montant serveur', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({
        plan: 'monthly',
        provider: 'AIRTEL_MONEY',
        payerPhone: '66000001',
      }),
    });
    assert.equal(res.status, 201, `Attendu 201, reçu ${res.status}`);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'PENDING');
    // Montant calculé côté serveur : monthly = 5000 FCFA
    assert.equal(body.data.amount, 5000, 'Le montant doit être calculé côté serveur (5000 pour monthly)');
    assert.equal(body.data.plan, 'monthly');
    assert.equal(body.data.currency, 'XAF');
    assert.ok(body.data.id, 'Un identifiant doit être retourné');
    assert.ok(body.data.instructions, 'Des instructions de paiement doivent être fournies');
  });

  test('POST /payment-requests – le client ne peut pas imposer un montant (non accepté)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({
        plan: 'annual',
        provider: 'MOOV_MONEY',
        payerPhone: '66000001',
        amount: 1,             // doit être ignoré
        expiresAt: '2099-01-01', // doit être ignoré
      }),
    });
    // La validation rejette les champs inconnus, OU le montant est imposé par le serveur
    if (res.status === 201) {
      const body = await res.json();
      assert.equal(body.data.amount, 60000, 'annual doit coûter 60000 FCFA, le client ne peut pas choisir');
    } else {
      // 400 car champ inconnu (amount/expiresAt non acceptés)
      assert.equal(res.status, 400);
    }
  });

  test('POST /payment-requests – plan invalide retourne 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({
        plan: 'lifetime',
        provider: 'AIRTEL_MONEY',
        payerPhone: '66000001',
      }),
    });
    assert.equal(res.status, 400);
  });

  test('POST /payment-requests – provider invalide retourne 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({
        plan: 'monthly',
        provider: 'ORANGE_MONEY',
        payerPhone: '66000001',
      }),
    });
    assert.equal(res.status, 400);
  });

  test('POST /payment-requests – bloque double demande PENDING', async () => {
    // Première demande
    const r1 = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    assert.equal(r1.status, 201);

    // Deuxième demande : doit échouer
    const r2 = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'annual', provider: 'MOOV_MONEY', payerPhone: '66000002' }),
    });
    assert.equal(r2.status, 409, 'Une demande PENDING existante doit bloquer une nouvelle');
    const body = await r2.json();
    assert.equal(body.error.code, 'PENDING_REQUEST_EXISTS');
  });

  test('POST /payment-requests – sans authentification retourne 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    assert.equal(res.status, 401);
  });

  // ── 2. Soumission de preuve ──────────────────────────────────────────────

  test('PATCH /payment-requests/:id/proof – met à jour la référence et la preuve', async () => {
    // Créer une demande
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'half_year', provider: 'MOOV_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    const patchRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/proof`, {
      method: 'PATCH',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({
        transactionReference: 'MOOV-TXN-20260914-001',
        payerPhone: '66000001',
      }),
    });
    assert.equal(patchRes.status, 200);
    const body = await patchRes.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'PENDING');
  });

  test("PATCH proof d'un autre établissement retourne 404", async () => {
    // Créer avec owner
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    // Tenter avec other
    const patchRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/proof`, {
      method: 'PATCH',
      headers: jsonHeaders(otherToken()),
      body: JSON.stringify({ transactionReference: 'HACK-TXN', payerPhone: '66999999' }),
    });
    assert.equal(patchRes.status, 404, 'Un tiers ne peut pas accéder à la preuve');
  });

  // ── 3. Approbation admin ─────────────────────────────────────────────────

  test('POST /:id/approve – seul un CAMPUS360_ADMIN peut approuver', async () => {
    // Créer une demande
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'annual', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    // Tenter d'approuver avec un utilisateur normal
    const ownerApproveRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
    });
    assert.equal(ownerApproveRes.status, 403, 'Un utilisateur non-admin ne doit pas pouvoir approuver');

    // Approuver avec l'admin
    const adminApproveRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });
    assert.equal(adminApproveRes.status, 200, `Attendu 200, reçu ${adminApproveRes.status}`);
    const body = await adminApproveRes.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'APPROVED');
    assert.ok(body.data.licenseId, 'Un licenseId doit être généré');
    assert.ok(body.data.subscriptionId, 'Un subscriptionId doit être généré');
    assert.ok(body.data.expiresAt, 'expiresAt doit être calculé côté serveur');
    assert.equal(body.data.durationDays, 365, 'annual = 365 jours');
  });

  test('POST /:id/approve – montant et durée calculés côté serveur', async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'half_year', provider: 'MOOV_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    const approveRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });
    assert.equal(approveRes.status, 200);
    const body = await approveRes.json();
    assert.equal(body.data.durationDays, 180, 'half_year = 180 jours côté serveur');

    // Vérifier que expiresAt est bien dans le futur (>= maintenant + 179 jours)
    const expiresAt = new Date(body.data.expiresAt).getTime();
    const expected = Date.now() + 179 * 24 * 60 * 60 * 1000;
    assert.ok(expiresAt >= expected, 'expiresAt doit être dans le futur');
  });

  test("POST /:id/approve – impossible d'approuver deux fois la même demande", async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    // Première approbation
    const r1 = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });
    assert.equal(r1.status, 200);

    // Deuxième approbation sur la même demande
    const r2 = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });
    assert.equal(r2.status, 409, 'Double approbation doit être bloquée');
    const body = await r2.json();
    assert.equal(body.error.code, 'INVALID_STATUS');
  });

  test('POST /:id/approve – une entrée audit est créée', async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'annual', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });

    assert.equal(auditLogs.length, 1, "Un log d'audit doit être créé lors de l'approbation");
    assert.equal(auditLogs[0].action, 'PAYMENT_REQUEST_APPROVED');
  });

  // ── 4. Rejet admin ───────────────────────────────────────────────────────

  test('POST /:id/reject – seul un admin peut rejeter', async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    // Tenter avec non-admin
    const ownerRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/reject`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ reason: 'Tentative de rejet non autorisée' }),
    });
    assert.equal(ownerRes.status, 403);

    // Admin rejette
    const adminRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/reject`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
      body: JSON.stringify({ reason: 'Référence de transaction invalide' }),
    });
    assert.equal(adminRes.status, 200);
    const body = await adminRes.json();
    assert.equal(body.data.status, 'REJECTED');
    assert.equal(body.data.reason, 'Référence de transaction invalide');
  });

  test('POST /:id/reject – impossible de rejeter une demande déjà approuvée', async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'MOOV_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    // Approuver d'abord
    await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });

    // Rejeter maintenant (doit échouer)
    const rejectRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/reject`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
      body: JSON.stringify({ reason: 'Erreur administrative' }),
    });
    assert.equal(rejectRes.status, 409);
    const body = await rejectRes.json();
    assert.equal(body.error.code, 'INVALID_STATUS');
  });

  test('POST /:id/reject – une entrée audit est créée', async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/reject`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
      body: JSON.stringify({ reason: 'Preuve illisible' }),
    });

    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].action, 'PAYMENT_REQUEST_REJECTED');
  });

  // ── 5. Annulation établissement ──────────────────────────────────────────

  test("POST /:id/cancel – l'établissement peut annuler une demande PENDING", async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    const cancelRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/cancel`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
    });
    assert.equal(cancelRes.status, 200);
    const body = await cancelRes.json();
    assert.equal(body.data.status, 'CANCELLED');
  });

  test("POST /:id/cancel – impossible d'annuler une demande APPROVED", async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });

    const cancelRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/cancel`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
    });
    assert.equal(cancelRes.status, 409);
  });

  // ── 6. Lecture ───────────────────────────────────────────────────────────

  test('GET /payment-requests – admin voit toutes les demandes', async () => {
    // Créer 2 demandes d'établissements différents
    await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });

    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      headers: { Authorization: adminToken() },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data), 'La réponse doit être un tableau');
  });

  test("GET /payment-requests – l'établissement ne voit que ses demandes", async () => {
    // Créer 1 demande
    await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'MOOV_MONEY', payerPhone: '66000001' }),
    });

    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      headers: { Authorization: ownerToken() },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data));
    // Toutes les demandes retournées appartiennent à l'établissement de owner
    for (const pr of body.data) {
      assert.equal(pr.establishment_id, 'est-1');
    }
  });

  test("GET /payment-requests/:id – non-admin ne peut pas voir la demande d'un tiers", async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    const res = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}`, {
      headers: { Authorization: otherToken() },
    });
    assert.equal(res.status, 403, "Un tiers ne peut pas lire la demande d'un autre établissement");
  });

  // ── 7. Sécurité : la preuve n'est pas exposée publiquement ──────────────

  test("proof_url n'est pas un chemin directement accessible", async () => {
    // Créer une demande avec une fausse preuve (simulée directement en mémoire)
    paymentRequests.push({
      id: 'pr-with-proof',
      establishment_id: 'est-1',
      user_id: 'user-owner-1',
      plan: 'annual',
      amount: 60000,
      currency: 'XAF',
      provider: 'AIRTEL_MONEY',
      payer_phone: '66000001',
      transaction_reference: 'TXN-001',
      status: 'PENDING',
      proof_url: 'proofs/a3f7c8d2e1b4f0a6c9d8e7f2a1b3c4d5.jpg',
    });

    // L'URL de preuve ne doit pas être accessible via GET /proofs/...
    const proofRes = await fetch(
      `${baseUrl}/proofs/a3f7c8d2e1b4f0a6c9d8e7f2a1b3c4d5.jpg`,
    );
    // Le serveur doit retourner 404 (pas de route statique exposée)
    assert.ok(
      proofRes.status === 404 || proofRes.status === 401,
      'La preuve ne doit pas être accessible publiquement',
    );
  });

  // ── 8. Renouvellement correct d'une licence existante ───────────────────

  test("POST /:id/approve prolonge à partir de l'expiration existante si active", async () => {
    // Simuler un abonnement actif existant
    const futureExpiry = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000); // +10 jours
    subscriptions = [{
      id: 'existing-sub',
      establishment_id: 'est-1',
      status: 'active',
      expires_at: futureExpiry.toISOString(),
    }];

    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    const approveRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/approve`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
    });
    assert.equal(approveRes.status, 200);
    const body = await approveRes.json();

    // expiresAt doit être au moins 10 + 30 jours dans le futur
    const expiresAt = new Date(body.data.expiresAt).getTime();
    const expected = Date.now() + 39 * 24 * 60 * 60 * 1000; // ~39 jours
    assert.ok(expiresAt >= expected, "Le renouvellement doit prolonger depuis l'expiration existante");
  });

  // ── 9. Validation des champs requis ─────────────────────────────────────

  test('POST /payment-requests – phone manquant retourne 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY' }),
    });
    assert.equal(res.status, 400);
  });

  test('POST /:id/reject – raison manquante retourne 400', async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/payment-requests`, {
      method: 'POST',
      headers: jsonHeaders(ownerToken()),
      body: JSON.stringify({ plan: 'monthly', provider: 'AIRTEL_MONEY', payerPhone: '66000001' }),
    });
    const { data } = await createRes.json();
    const prId = data.id;

    const rejectRes = await fetch(`${baseUrl}/api/v1/payment-requests/${prId}/reject`, {
      method: 'POST',
      headers: jsonHeaders(adminToken()),
      body: JSON.stringify({}),
    });
    assert.equal(rejectRes.status, 400);
  });

  test('GET /payment-requests/:id introuvable retourne 404', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payment-requests/00000000-0000-0000-0000-000000000000`, {
      headers: { Authorization: adminToken() },
    });
    assert.equal(res.status, 404);
  });
});
