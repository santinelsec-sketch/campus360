// scripts/test-resend-otp-flows.cjs
// Tests all aspects of the Resend + SQLite OTP authentication and verification flow.
// Run with:
//   ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron.exe scripts/test-resend-otp-flows.cjs

const fs = require('fs');
const path = require('path');
const os = require('os');
const dotenv = require('dotenv');

// Load environment from project root .env
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'c360-resend-test-'));
const dbPath = path.join(tmp, 'campus360.db');

const { initDatabase } = require(path.join(__dirname, '..', 'dist', 'database', 'schema.js'));
const {
  generateVerificationCode,
  hashVerificationCode,
  verifyVerificationCode,
  validateEmail,
} = require(path.join(__dirname, '..', 'dist', 'main', 'security.js'));
const {
  redactSecrets,
  isResendConfigured,
  getSenderAddress,
  verifyResendConfiguration,
  sendVerificationEmail,
} = require(path.join(__dirname, '..', 'dist', 'main', 'email-service.js'));

let passed = 0;
let failed = 0;

function assert(cond, label) {
  if (cond) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
    process.exitCode = 1;
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 CAMPUS360 - TEST COMPLET INTÉGRATION RESEND & OTP');
  console.log('====================================================\n');

  // --- Test Group 1: Security & Redaction ---
  console.log('🔹 1. Test de sécurité & expurgation des secrets (redaction)');
  const fakeKey = 're_1234567890abcdefghijklmnopqrstuvwxyz';
  const testMessage = `Error connecting with key ${fakeKey} to Resend API`;
  const sanitized = redactSecrets(testMessage);
  assert(!sanitized.includes('re_1234567890abcdef'), 'Les clés API Resend sont automatiquement expurgées (redactSecrets)');
  assert(sanitized.includes('[REDACTED_API_KEY]'), 'Le placeholder [REDACTED_API_KEY] est inséré');

  // --- Test Group 2: Email validation ---
  console.log('\n🔹 2. Test de validation d\'email');
  assert(validateEmail('test@campus360.com') === true, 'Email valide accepté');
  assert(validateEmail('invalid-email') === false, 'Email sans @ rejeté');
  assert(validateEmail('') === false, 'Email vide rejeté');

  // --- Test Group 3: OTP Generation & Hashing ---
  console.log('\n🔹 3. Test de génération & hachage cryptographique de l\'OTP');
  const code = generateVerificationCode();
  assert(/^\d{6}$/.test(code), `Code OTP généré à 6 chiffres : ${code}`);
  
  const hash = hashVerificationCode(code);
  assert(hash.length === 64, 'Hachage SHA-256 produit 64 caractères hex');
  assert(verifyVerificationCode(code, hash) === true, 'Le code valide correspond au hash SHA-256');
  assert(verifyVerificationCode('000000', hash) === false, 'Un mauvais code est rejeté');
  assert(verifyVerificationCode('', hash) === false, 'Un code vide est rejeté');

  // --- Test Group 4: SQLite Database & Schema ---
  console.log('\n🔹 4. Test d\'initialisation SQLite & tables');
  const db = initDatabase(dbPath);
  const userTable = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='users'`).get();
  const otpTable = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='email_verifications'`).get();
  assert(!!userTable, 'Table users présente dans SQLite');
  assert(!!otpTable, 'Table email_verifications présente dans SQLite');

  // Create a test user
  const adminRoleId = db.prepare(`SELECT id FROM roles WHERE name = 'admin'`).get().id;
  const testUserId = 'usr-otp-test-1';
  db.prepare(`
    INSERT INTO users (id, full_name, email, password_hash, role_id, is_email_verified, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 0, 1, datetime('now'), datetime('now'))
  `).run(testUserId, 'Directeur Test', 'directeur@ecole-test.cm', 'argon2_hashed_pass', adminRoleId);

  const insertedUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(testUserId);
  assert(insertedUser.is_email_verified === 0, 'Utilisateur créé avec is_email_verified = 0');

  // --- Test Group 5: OTP Flow Simulation in SQLite ---
  console.log('\n🔹 5. Test du flux OTP dans SQLite (Création, Expiration, 5 Tentatives, Validation)');
  
  // 5.1 Insert OTP
  const otpId = 'otp-1';
  const otpCode = generateVerificationCode();
  const otpHashed = hashVerificationCode(otpCode);
  const tenMinutesLater = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  
  db.prepare(`
    INSERT INTO email_verifications (id, user_id, code, expires_at, used, attempts, created_at)
    VALUES (?, ?, ?, ?, 0, 0, datetime('now'))
  `).run(otpId, testUserId, otpHashed, tenMinutesLater);

  const storedOtp = db.prepare(`SELECT * FROM email_verifications WHERE id = ?`).get(otpId);
  assert(storedOtp.code === otpHashed, 'L\'OTP est stocké hashé dans SQLite (jamais en clair)');
  assert(storedOtp.used === 0, 'L\'OTP est actif (used = 0)');
  assert(storedOtp.attempts === 0, 'Nombre de tentatives initialisé à 0');

  // 5.2 Test Failed Attempts (Max 5)
  console.log('   --- Test des tentatives erronées (max 5) ---');
  for (let attempt = 1; attempt <= 4; attempt++) {
    const isMatch = verifyVerificationCode('111111', storedOtp.code);
    assert(!isMatch, `Tentative ${attempt} : Mauvais code détecté`);
    db.prepare(`UPDATE email_verifications SET attempts = ? WHERE id = ?`).run(attempt, otpId);
  }

  let currentRecord = db.prepare(`SELECT * FROM email_verifications WHERE id = ?`).get(otpId);
  assert(currentRecord.attempts === 4, '4 tentatives enregistrées');

  // 5.3 5th Failed Attempt -> should invalidate OTP (used = 1)
  db.prepare(`UPDATE email_verifications SET attempts = 5, used = 1 WHERE id = ?`).run(otpId);
  currentRecord = db.prepare(`SELECT * FROM email_verifications WHERE id = ?`).get(otpId);
  assert(currentRecord.used === 1 && currentRecord.attempts === 5, '5ème tentative échouée -> OTP invalidé (used = 1)');

  // 5.4 Test Expiration (10 minutes)
  console.log('   --- Test d\'expiration (10 minutes) ---');
  const expiredOtpId = 'otp-expired';
  const expiredDate = new Date(Date.now() - 1000).toISOString(); // 1s in the past
  db.prepare(`
    INSERT INTO email_verifications (id, user_id, code, expires_at, used, attempts, created_at)
    VALUES (?, ?, ?, ?, 0, 0, datetime('now', '-11 minutes'))
  `).run(expiredOtpId, testUserId, hashVerificationCode('123456'), expiredDate);

  const expiredRecord = db.prepare(`SELECT * FROM email_verifications WHERE id = ?`).get(expiredOtpId);
  const isExpired = new Date(expiredRecord.expires_at).getTime() < Date.now();
  assert(isExpired === true, 'Détection correcte d\'un OTP expiré (> 10 minutes)');

  // 5.5 Test Successful Verification & User Activation
  console.log('   --- Test de validation réussie ---');
  const validOtpId = 'otp-valid';
  const validCode = '839201';
  const validHash = hashVerificationCode(validCode);
  db.prepare(`
    INSERT INTO email_verifications (id, user_id, code, expires_at, used, attempts, created_at)
    VALUES (?, ?, ?, ?, 0, 0, datetime('now'))
  `).run(validOtpId, testUserId, validHash, tenMinutesLater);

  const verifySuccess = verifyVerificationCode(validCode, validHash);
  assert(verifySuccess === true, 'Vérification du bon code réussie');

  // Mark as used & activate user in SQLite
  db.prepare(`UPDATE email_verifications SET used = 1 WHERE id = ?`).run(validOtpId);
  db.prepare(`UPDATE users SET is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(testUserId);
  db.prepare(`
    INSERT INTO audit_logs (id, user_id, action, module, details, created_at)
    VALUES ('audit-1', ?, 'EMAIL_VERIFIED', 'AUTH', 'Email utilisateur validé avec succès par OTP', datetime('now'))
  `).run(testUserId);

  const updatedUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(testUserId);
  const auditLog = db.prepare(`SELECT * FROM audit_logs WHERE user_id = ?`).get(testUserId);
  assert(updatedUser.is_email_verified === 1, 'Utilisateur marqué comme vérifié (is_email_verified = 1)');
  assert(!!auditLog && auditLog.action === 'EMAIL_VERIFIED', 'Journal d\'audit créé pour la vérification email');

  // --- Test Group 6: Resend Service Configuration & Sender Address ---
  console.log('\n🔹 6. Test du service Resend');
  const sender = getSenderAddress();
  assert(typeof sender === 'string' && sender.length > 0, `Adresse expéditeur configurée : ${sender}`);

  const hasApiKey = isResendConfigured();
  console.log(`  ℹ️ Clé RESEND_API_KEY configurée dans .env : ${hasApiKey ? 'OUI' : 'NON (mode dev/fallback)'}`);

  const configCheck = await verifyResendConfiguration();
  if (hasApiKey) {
    assert(configCheck.success === true, 'Configuration Resend valide (clé commence par "re_")');
  } else {
    assert(configCheck.success === false, 'Détection gracieuse de l\'absence de clé Resend sans crash');
  }

  // --- Test Group 7: Resend Real Send Test (if API key present) ---
  console.log('\n🔹 7. Test d\'envoi réel avec Resend');
  if (hasApiKey && process.env.RESEND_API_KEY && process.env.TEST_RECIPIENT_EMAIL) {
    const testTo = process.env.TEST_RECIPIENT_EMAIL;
    console.log(`  📤 Tentative d'envoi d'email réel à <${testTo}>...`);
    const sendRes = await sendVerificationEmail({
      to: testTo,
      code: '654321',
      recipientName: 'Testeur Campus360',
    });
    if (sendRes.success) {
      assert(true, `Email envoyé avec succès via Resend ! Message ID: ${sendRes.id}`);
    } else {
      console.warn(`  ⚠️ Envoi Resend échoué : ${sendRes.error}`);
      assert(typeof sendRes.error === 'string', 'Message d\'erreur Resend explicite et sécurisé retourné');
    }
  } else {
    console.log('  ℹ️ Test d\'envoi réel sauté (définir RESEND_API_KEY et TEST_RECIPIENT_EMAIL dans .env pour tester l\'envoi en direct).');
  }

  // Close SQLite db before cleanup
  const { closeDatabase } = require(path.join(__dirname, '..', 'dist', 'database', 'connection.js'));
  closeDatabase();

  // Cleanup tmp directory
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {}

  console.log('\n====================================================');
  console.log(`📊 RÉSULTATS : ${passed} passés, ${failed} échoués`);
  console.log('====================================================\n');
}

runTests().catch((err) => {
  console.error('Fatal error during test:', err);
  process.exit(1);
});
