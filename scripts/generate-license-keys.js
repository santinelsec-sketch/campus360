#!/usr/bin/env node

/**
 * Campus360 - Script de génération de licence cryptographique
 * 
 * À EXÉCUTER SUR LE SERVEUR BACKEND SEULEMENT
 * 
 * Ce script génère:
 * 1. Une paire de clés RSA 2048 bits
 * 2. Des exemples de licences signées
 * 
 * ⚠️ IMPORTANT:
 * - La clé PRIVÉE doit rester secrète sur le serveur
 * - La clé PUBLIQUE doit être intégrée dans l'application client
 * - Jamais exposer la clé privée!
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

// ====================================
// GÉNÉRATEUR DE CLÉS RSA
// ====================================

function generateKeyPair() {
  console.log('🔐 Génération de la paire de clés RSA 2048...\n');

  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });

  return { publicKey, privateKey };
}

// ====================================
// CRÉATEUR DE LICENCE SIGNÉE
// ====================================

function createLicense(licenseData, privateKeyPem) {
  const signer = crypto.createSign('sha256');
  signer.update(JSON.stringify(licenseData, null, 2));
  const signature = signer.sign(privateKeyPem, 'hex');

  return {
    license: licenseData,
    signature,
  };
}

// ====================================
// VÉRIFICATEUR DE LICENCE (pour test)
// ====================================

function verifyLicense(licenseFile, publicKeyPem) {
  const verifier = crypto.createVerify('sha256');
  verifier.update(JSON.stringify(licenseFile.license, null, 2));
  return verifier.verify(publicKeyPem, Buffer.from(licenseFile.signature, 'hex'));
}

// ====================================
// EXEMPLE D'UTILISATION
// ====================================

function main() {
  // 1. Générer les clés
  const { publicKey, privateKey } = generateKeyPair();

  console.log('✅ Clés générées avec succès!\n');

  // 2. Créer un exemple de licence
  const exampleLicense = {
    licenseId: crypto.randomUUID(),
    establishmentId: 'école-demo-001',
    establishmentName: 'École Démonstration',
    ownerEmail: 'admin@ecole-demo.com',
    ownerName: 'Admin Démo',
    planId: 'professional',
    planName: 'Plan Professionnel',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000, // 1 an
    maxStudents: 500,
    maxStaff: 50,
    maxClasses: 20,
    features: [
      'attendance',
      'grades',
      'payments',
      'reports',
      'api-access',
      'email-integration',
    ],
    status: 'active',
  };

  // 3. Signer la licence
  const signedLicense = createLicense(exampleLicense, privateKey);

  // 4. Vérifier la signature
  const isValid = verifyLicense(signedLicense, publicKey);

  console.log('📋 Exemple de licence créé:');
  console.log(JSON.stringify(exampleLicense, null, 2));
  console.log('\n🔒 Signature (hex):');
  console.log(signedLicense.signature);
  console.log(`\n✓ Signature valide: ${isValid ? '✅ OUI' : '❌ NON'}\n`);

  // 5. Sauvegarder les clés
  console.log('💾 Sauvegarde des clés...\n');

  fs.writeFileSync('private.key', privateKey, { mode: 0o600 });
  fs.writeFileSync('public.key', publicKey, { mode: 0o644 });

  console.log('✅ Clé privée sauvegardée: private.key (GARDEZ SECRET!)');
  console.log('✅ Clé publique sauvegardée: public.key');

  // 6. Afficher la clé publique pour intégration dans l'app
  console.log('\n' + '='.repeat(60));
  console.log('🔑 CLÉS PUBLIC KEY À INTÉGRER DANS L\'APP:');
  console.log('='.repeat(60));
  console.log(publicKey);
  console.log('='.repeat(60) + '\n');

  // 7. Exporter l'exemple de licence
  fs.writeFileSync(
    'example-license.json',
    JSON.stringify(signedLicense, null, 2)
  );

  console.log('📄 Exemple de fichier de licence: example-license.json\n');

  // 8. Afficher les instructions d'utilisation
  console.log('📖 INSTRUCTIONS D\'UTILISATION:\n');
  console.log('1️⃣  Serveur Backend:');
  console.log('   - Gardez la clé PRIVÉE (private.key) secrète');
  console.log('   - Quand un client paie, générez une licence JSON signée');
  console.log('   - Envoyez la licence signée (JSON) au client via HTTPS\n');

  console.log('2️⃣  Application Client:');
  console.log('   - Intégrez la clé PUBLIC dans le code source');
  console.log('   - Quand l\'utilisateur active la licence:');
  console.log('     * Vérifie la signature avec la clé publique');
  console.log('     * Sauvegarde localement (chiffré)');
  console.log('     * Fonctionne en mode OFFLINE\n');

  console.log('3️⃣  Avant expiration:');
  console.log('   - L\'app demande un renouvellement en ligne');
  console.log('   - Utilisateur paie à nouveau');
  console.log('   - Reçoit une nouvelle licence signée\n');

  console.log('⚠️  SÉCURITÉ:');
  console.log('   - Jamais partager la clé privée!');
  console.log('   - Utiliser HTTPS pour toutes les transmissions');
  console.log('   - Vérifier l\'expiration ET la signature');
  console.log('   - Détecter les modifications d\'horloge système\n');
}

main();
