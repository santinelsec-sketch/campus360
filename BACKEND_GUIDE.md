# Campus360 - Guide Backend (Serveur)

Ce document explique comment configurer le serveur backend pour générer et signer les licences Campus360.

## 🚀 Démarrage rapide

### 1. Générer les clés RSA (UNE SEULE FOIS)

Sur votre serveur Node.js:

```bash
cd /path/to/campus360
node scripts/generate-license-keys.js
```

Résultat:
```
✅ private.key  (SECRET - À garder!)
✅ public.key   (À copier dans l'app React)
📄 example-license.json (Exemple de licence)
```

### 2. Intégrer la clé publique dans l'app

Copier `public.key` dans `src/main/license-manager.ts`:

```typescript
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
[Copiez le contenu de public.key ici]
-----END PUBLIC KEY-----`;
```

### 3. Utiliser la clé privée sur le serveur

Stocker `private.key` de manière SÉCURISÉE:

```bash
# Option 1: Variable d'environnement
export CAMPUS360_PRIVATE_KEY=$(cat private.key)

# Option 2: Fichier avec permissions restrictives
chmod 600 private.key
chown app:app private.key

# Option 3: Secret manager (AWS Secrets, Azure Key Vault, etc.)
```

---

## 🔐 Génération de licences (Code serveur)

### API: POST /api/licenses/generate

```typescript
// backend/api/licenses.ts

import crypto from 'crypto';

interface CreateLicenseRequest {
  establishmentId: string;
  establishmentName: string;
  ownerEmail: string;
  ownerName: string;
  planId: 'starter' | 'professional' | 'enterprise';
  durationDays: number; // 365, 730, etc.
}

interface License {
  licenseId: string;
  establishmentId: string;
  establishmentName: string;
  ownerEmail: string;
  ownerName: string;
  planId: string;
  planName: string;
  issuedAt: number;
  expiresAt: number;
  maxStudents: number;
  maxStaff: number;
  maxClasses: number;
  features: string[];
  status: 'active';
}

// Récupérer la clé privée depuis les variables d'environnement
const PRIVATE_KEY = process.env.CAMPUS360_PRIVATE_KEY || '';

if (!PRIVATE_KEY) {
  throw new Error('CAMPUS360_PRIVATE_KEY non définie!');
}

function createLicense(request: CreateLicenseRequest): {
  license: License;
  signature: string;
} {
  // 1. Déterminer les limites en fonction du plan
  const planLimits = {
    starter: { maxStudents: 100, maxStaff: 10, maxClasses: 5 },
    professional: { maxStudents: 500, maxStaff: 50, maxClasses: 20 },
    enterprise: { maxStudents: 5000, maxStaff: 500, maxClasses: 200 },
  };

  const limits = planLimits[request.planId];
  const planNames = {
    starter: 'Plan Starter',
    professional: 'Plan Professionnel',
    enterprise: 'Plan Entreprise',
  };

  // 2. Créer l'objet licence
  const now = Date.now();
  const license: License = {
    licenseId: crypto.randomUUID(),
    establishmentId: request.establishmentId,
    establishmentName: request.establishmentName,
    ownerEmail: request.ownerEmail,
    ownerName: request.ownerName,
    planId: request.planId,
    planName: planNames[request.planId],
    issuedAt: now,
    expiresAt: now + request.durationDays * 24 * 60 * 60 * 1000,
    maxStudents: limits.maxStudents,
    maxStaff: limits.maxStaff,
    maxClasses: limits.maxClasses,
    features: getFeaturesByPlan(request.planId),
    status: 'active' as const,
  };

  // 3. Signer la licence avec la clé privée
  const signer = crypto.createSign('sha256');
  signer.update(JSON.stringify(license, null, 2));
  const signature = signer.sign(PRIVATE_KEY, 'hex');

  // 4. Retourner la licence signée
  return { license, signature };
}

function getFeaturesByPlan(planId: string): string[] {
  const features = {
    starter: ['attendance', 'basic_grades'],
    professional: [
      'attendance',
      'grades',
      'payments',
      'reports',
      'email_integration',
    ],
    enterprise: [
      'attendance',
      'grades',
      'payments',
      'reports',
      'email_integration',
      'api_access',
      'custom_fields',
      'advanced_analytics',
    ],
  };

  return features[planId] || [];
}

// Endpoint Express
app.post('/api/licenses/generate', async (req, res) => {
  try {
    // 1. Vérifier l'authentification (admin/API key)
    if (!isAdmin(req.user)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // 2. Valider la requête
    const { error, value } = validateLicenseRequest(req.body);
    if (error) {
      return res.status(400).json({ error: error.message });
    }

    // 3. Créer et signer la licence
    const licenseFile = createLicense(value);

    // 4. Sauvegarder en BD (optionnel)
    await db.licenses.create({
      licenseId: licenseFile.license.licenseId,
      establishmentId: licenseFile.license.establishmentId,
      planId: licenseFile.license.planId,
      issuedAt: new Date(licenseFile.license.issuedAt),
      expiresAt: new Date(licenseFile.license.expiresAt),
      active: true,
    });

    // 5. Retourner la licence signée
    res.json(licenseFile);
  } catch (error) {
    console.error('Erreur génération licence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default createLicense;
```

---

## 💰 Intégration Paiement (Stripe)

### Flux: Paiement → Licence générée

```typescript
// backend/api/payments.ts

import Stripe from 'stripe';
import { createLicense } from './licenses';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

// Webhook Stripe
app.post('/webhook/stripe', express.raw({type: 'application/json'}), async (req, res) => {
  const sig = req.headers['stripe-signature'] as string;
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET!;

  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
  } catch (err) {
    console.error('Webhook signature verification failed', err);
    return res.status(400).send(`Webhook Error: ${(err as Error).message}`);
  }

  // Traiter l'événement
  if (event.type === 'charge.succeeded') {
    const charge = event.data.object as Stripe.Charge;

    try {
      // 1. Récupérer les infos du client
      const customer = await db.customers.findById(charge.customer);

      // 2. Créer la licence
      const licenseFile = createLicense({
        establishmentId: customer.establishmentId,
        establishmentName: customer.establishmentName,
        ownerEmail: customer.email,
        ownerName: customer.name,
        planId: customer.selectedPlan,
        durationDays: getPlanDuration(customer.selectedPlan),
      });

      // 3. Envoyer par email
      await sendLicenseEmail(customer.email, licenseFile);

      // 4. Marquer la commande comme complète
      await db.orders.update(charge.id, {
        status: 'completed',
        licenseId: licenseFile.license.licenseId,
        downloadedAt: null,
      });

      console.log(`Licence générée pour ${customer.establishmentId}`);
    } catch (error) {
      console.error('Erreur traitement paiement:', error);
    }
  }

  res.json({received: true});
});

function getPlanDuration(planId: string): number {
  return { starter: 365, professional: 365, enterprise: 365 }[planId] || 365;
}

async function sendLicenseEmail(
  email: string,
  licenseFile: { license: License; signature: string }
) {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT!),
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const licenseJson = JSON.stringify(licenseFile, null, 2);

  await transporter.sendMail({
    from: 'noreply@campus360.com',
    to: email,
    subject: '🎉 Votre licence Campus360 est prête!',
    html: `
      <h1>Bienvenue sur Campus360!</h1>
      <p>Votre abonnement a été activé avec succès.</p>
      <p><strong>Établissement:</strong> ${licenseFile.license.establishmentName}</p>
      <p><strong>Plan:</strong> ${licenseFile.license.planName}</p>
      <p><strong>Valide jusqu'au:</strong> ${new Date(licenseFile.license.expiresAt).toLocaleDateString('fr-FR')}</p>
      <p>Téléchargez votre fichier de licence ci-joint.</p>
    `,
    attachments: [
      {
        filename: `license_${licenseFile.license.licenseId}.json`,
        content: licenseJson,
        contentType: 'application/json',
      },
    ],
  });
}
```

---

## 📤 Endpoint de téléchargement (Portail web)

### API: GET /api/licenses/download/:licenseId

```typescript
app.get('/api/licenses/download/:licenseId', async (req, res) => {
  try {
    // 1. Vérifier l'authentification
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // 2. Récupérer la licence depuis la BD
    const license = await db.licenses.findById(req.params.licenseId);

    if (!license) {
      return res.status(404).json({ error: 'License not found' });
    }

    // 3. Vérifier que c'est l'établissement de l'utilisateur
    if (license.establishmentId !== req.user.establishmentId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // 4. Récréer la signature (ou la récupérer de la BD)
    const licenseFile = {
      license: {
        licenseId: license.licenseId,
        // ... autres champs
      },
      signature: license.signature,
    };

    // 5. Retourner le fichier
    res.json(licenseFile);
  } catch (error) {
    console.error('Erreur téléchargement licence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
```

---

## 🔄 Renouvellement automatique

### Reminder 30 jours avant expiration

```typescript
// backend/jobs/license-renewal-reminder.ts

import cron from 'node-cron';

// Tous les jours à 09:00
cron.schedule('0 9 * * *', async () => {
  try {
    // 1. Trouver les licences qui expirent dans 30 jours
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    const expiringLicenses = await db.licenses.findWhere({
      expiresAt: { $lte: thirtyDaysFromNow },
      active: true,
      reminderSent: false,
    });

    // 2. Envoyer des emails de rappel
    for (const license of expiringLicenses) {
      const establishment = await db.establishments.findById(
        license.establishmentId
      );

      await sendReminderEmail(establishment.ownerEmail, license);

      // Marquer comme rappelé
      await db.licenses.update(license.id, { reminderSent: true });
    }

    console.log(`${expiringLicenses.length} rappels de renouvellement envoyés`);
  } catch (error) {
    console.error('Erreur job renouvellement:', error);
  }
});

async function sendReminderEmail(email: string, license: License) {
  const daysLeft = Math.ceil(
    (license.expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)
  );

  const transporter = nodemailer.createTransport({...});

  await transporter.sendMail({
    from: 'noreply@campus360.com',
    to: email,
    subject: `⏰ Votre licence Campus360 expire dans ${daysLeft} jours`,
    html: `
      <h2>Renouvellement de licence</h2>
      <p>Votre licence Campus360 expire dans <strong>${daysLeft} jours</strong>.</p>
      <p><a href="https://campus360.com/renew/${license.licenseId}">Renouveler maintenant</a></p>
    `,
  });
}
```

---

## ⚙️ Variables d'environnement (Serveur)

```bash
# .env

# Licence RSA
CAMPUS360_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----

# Stripe
STRIPE_SECRET_KEY=sk_live_51234567890...
STRIPE_PUBLIC_KEY=pk_live_51234567890...
STRIPE_WEBHOOK_SECRET=whsec_1234567890...

# Email
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=noreply@campus360.com
SMTP_PASS=****

# BD
DATABASE_URL=postgresql://user:pass@localhost:5432/campus360

# API
API_URL=https://api.campus360.com
CORS_ORIGIN=https://app.campus360.com
```

---

## 🧪 Test de génération de licence

### Utiliser le script exemple

```bash
node scripts/generate-license-keys.js
# Génère et teste la signature

# Résultat:
# ✅ Signature valide: OUI
```

### Test manuel

```javascript
const crypto = require('crypto');
const fs = require('fs');

// Charger les clés
const privateKey = fs.readFileSync('private.key', 'utf-8');
const publicKey = fs.readFileSync('public.key', 'utf-8');

// Créer une licence
const license = {
  licenseId: 'test-123',
  establishmentId: 'école-001',
  // ... autres champs
};

// Signer
const signer = crypto.createSign('sha256');
signer.update(JSON.stringify(license));
const signature = signer.sign(privateKey, 'hex');

// Vérifier
const verifier = crypto.createVerify('sha256');
verifier.update(JSON.stringify(license));
const isValid = verifier.verify(publicKey, Buffer.from(signature, 'hex'));

console.log('Signature valide:', isValid); // true
```

---

## 🔒 Bonnes pratiques

### ✅ À FAIRE

```
✅ Stocker private.key en variable d'environnement
✅ Utiliser HTTPS pour toutes les transmissions
✅ Vérifier le signature avant d'accepter
✅ Sauvegarder les licences en BD
✅ Envoyer les licences par email chiffré
✅ Implémenter l'expiration des licences
✅ Monitorer les activations de licence
✅ Avoir une trace complète des transactions
```

### ❌ À ÉVITER

```
❌ Jamais mettre private.key dans le code
❌ Jamais envoyer private.key au client
❌ Jamais faire confiance à une signature non-vérifiée
❌ Jamais utiliser HTTP pour les licences
❌ Jamais laisser private.key en clair dans les fichiers
❌ Jamais importer private.key du côté client
```

---

## 🚀 Déploiement

### 1. Générer les clés RSA

```bash
# Sur le serveur (dev ou prod)
node scripts/generate-license-keys.js

# Sauvegarder
cp private.key /secure/location/private.key
chmod 600 /secure/location/private.key
```

### 2. Configurer les variables d'environnement

```bash
# Charger la clé privée
export CAMPUS360_PRIVATE_KEY=$(cat /secure/location/private.key)

# Autres config
export DATABASE_URL=postgresql://...
export STRIPE_SECRET_KEY=sk_live_...
```

### 3. Déployer l'API

```bash
npm install
npm run build
npm start

# Vérifier
curl https://api.campus360.com/health
```

### 4. Distribuer la clé publique à l'app

```bash
# Copier public.key
cat /secure/location/public.key

# Intégrer dans src/main/license-manager.ts
# Recompiler l'app
npm run electron:build
```

---

## 📊 Monitoring

### Alertes importantes

```typescript
// Envoyer une alerte si:
- Nombre d'activations anormal
- Tentatives de signature invalide
- Licences expirées pas renouvelées
- Erreurs de vérification
- Accès non autorisés
```

### Métriques à tracker

```
- Licences actives par plan
- Taux de renouvellement
- Taux d'expiration
- Temps moyen d'activation
- Erreurs de vérification
```

---

## 📞 Support Backend

Pour d'autres questions, consulter:
- ARCHITECTURE.md → Vue complète
- src/main/license-manager.ts → Implémentation client
- scripts/generate-license-keys.js → Génération clés

---

**Campus360 Backend Guide** | Version 1.0 | 2026-08-30
