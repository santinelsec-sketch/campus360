# Campus360 - Architecture Offline-First avec Licence Cryptographique

## 🏗️ Vue d'ensemble

Campus360 est une application **Electron** pour Windows avec une architecture **offline-first** sécurisée. Elle fonctionne complètement sans Internet après l'activation initiale d'une licence.

```
┌─────────────────────────────────────────────────────────────┐
│                   CAMPUS360 APPLICATION                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  1️⃣  Première visite → Page d'activation de licence         │
│  ↓                                                           │
│  2️⃣  Télécharge licence.json signé du serveur HTTPS        │
│  ↓                                                           │
│  3️⃣  Vérifie signature RSA avec clé publique               │
│  ↓                                                           │
│  4️⃣  Sauvegarde localement (chiffré AES-256)              │
│  ↓                                                           │
│  5️⃣  Fonctionne 100% OFFLINE                               │
│  ↓                                                           │
│  🔄 Avant expiration → Renouvellement en ligne             │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## 🔐 Système de Licence Cryptographique

### Architecture RSA

```
┌─────────────────────────────────────────────────────────────┐
│                    SERVEUR (Backend)                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ✅ Possède la CLÉ PRIVÉE (secrète)                        │
│  📝 Génère les licences JSON                                │
│  🔒 Signe avec: crypto.sign(license, privateKey)          │
│  📤 Envoie via HTTPS: { license, signature }               │
│                                                              │
└─────────────────────────────────────────────────────────────┘
                            ⬇️ HTTPS
┌─────────────────────────────────────────────────────────────┐
│                  CLIENT (Campus360 App)                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ✅ Possède la CLÉ PUBLIQUE (dans le code)                 │
│  🔎 Vérifie la signature: verify(license, signature, key) │
│  ✅ Résultat: VALIDE ou INVALIDE                           │
│  💾 Sauvegarde chiffré localement                          │
│  🚀 Fonctionne OFFLINE                                     │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Pourquoi RSA 2048?

- **Asymétrique** ✅ Clé privée reste secrète sur le serveur
- **Inviolable** ✅ Impossible de forger une signature sans la clé privée
- **Vérifiable** ✅ N'importe qui avec la clé publique peut vérifier
- **Sécurisé** ✅ 2048 bits = sûr jusqu'en 2030+

### Flux complet

```typescript
// SERVEUR - Générer une licence (Node.js)
const license = {
  licenseId: "uuid",
  establishmentId: "école-001",
  expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000,
  maxStudents: 500,
  features: ["attendance", "grades", "payments"],
  // ...
};

const signer = crypto.createSign('sha256');
signer.update(JSON.stringify(license));
const signature = signer.sign(PRIVATE_KEY, 'hex');

// Envoyer au client:
response.json({ license, signature });
```

```typescript
// CLIENT - Vérifier et activer (React/Electron)
const licenseFile = await downloadLicense(); // { license, signature }

const verifier = crypto.createVerify('sha256');
verifier.update(JSON.stringify(licenseFile.license));
const isValid = verifier.verify(PUBLIC_KEY, Buffer.from(licenseFile.signature, 'hex'));

if (isValid) {
  // Sauvegarder chiffré localement
  licenseManager.saveLicense(licenseFile);
} else {
  console.error("Signature invalide!");
}
```

## 💾 Chiffrement des Données Locales

### Architecture AES-256-GCM

```
┌──────────────────────────────────────────────────┐
│     Fichiers locaux (chiffrés + signés)          │
├──────────────────────────────────────────────────┤
│                                                  │
│  📁 ~/.local/share/Campus360/                   │
│    ├── license.json (AES-256-GCM chiffré)      │
│    ├── campus360.db (SQLite, données école)    │
│    └── backups/                                 │
│        ├── backup_*.c360bak (chiffrés)         │
│        ├── backup_*.c360bak                    │
│        └── ...                                 │
│                                                  │
│  Format: iv:authTag:encryptedData (hex)       │
│                                                  │
└──────────────────────────────────────────────────┘
```

### Clé de dérivation

```typescript
// La clé de chiffrement est DÉRIVÉE du chemin d'installation
// Cela lie les données chiffrées à cet ordinateur spécifique

const appPath = app.getAppPath(); // "C:\\Program Files\\Campus360"
const key = sha256(appPath);      // 32 bytes = 256 bits

// Impossible de déchiffrer si on déplace l'app!
// (Sécurité contre le vol de fichiers)
```

### Authentification GCM

- **IV** (16 bytes) = Vecteur d'initialisation aléatoire
- **AuthTag** (16 bytes) = Tag de vérification d'authenticité
- **Données chiffrées** = Contenu chiffré en hex

Protection contre:
- ✅ Modification des données
- ✅ Injection de code malveillant
- ✅ Corruption des fichiers

## 📦 Sauvegardes Chiffrées

### Création automatique

```typescript
// À chaque fermeture de l'app
app.on('window-all-closed', async () => {
  const license = licenseManager.getLicenseInfo();
  await backupManager.createBackup(license.establishmentId);
  closeDatabase();
  app.quit();
});
```

### Structure d'une sauvegarde

```json
{
  "metadata": {
    "timestamp": 1234567890,
    "version": "1.0.0",
    "establishmentId": "école-001",
    "checksum": "sha256_hash_of_data"
  },
  "encryptedData": "hex_encrypted_content",
  "iv": "hex_initialization_vector",
  "authTag": "hex_authentication_tag"
}
```

### Vérification d'intégrité

```
Lors de la restauration:
1. Déchiffrer avec clé dérivée
2. Calculer SHA256 des données
3. Comparer avec checksum sauvegardé
4. ✅ Valide ou ❌ Corrupted
```

## 🛠️ Installation et Déploiement

### 1. Génération des clés RSA (Serveur)

```bash
# À exécuter UNE SEULE FOIS sur le serveur
node scripts/generate-license-keys.js

# Génère:
# ✅ private.key (SECRET - à garder sur le serveur)
# ✅ public.key (à intégrer dans l'app)
# 📄 example-license.json (exemple de licence)
```

### 2. Intégration de la clé publique

Copier la clé publique dans `src/main/license-manager.ts`:

```typescript
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...
-----END PUBLIC KEY-----`;
```

### 3. Build de l'application

```bash
# Développement
npm run electron:dev

# Build Electron + NSIS Installer
npm run electron:build

# Résultat:
# ✅ release/Campus360-Setup.exe (Installeur)
# ✅ release/Campus360-Portable.exe (Exécutable)
```

### 4. Distribution

```
📦 Campus360-Setup.exe
  ├─ InstallDir: C:\Program Files\Campus360\
  ├─ AppData: %APPDATA%\Campus360\
  │   ├─ campus360.db (Base de données locale)
  │   ├─ license.json (Licence chiffrée)
  │   └─ backups/ (Sauvegardes automatiques)
  └─ Desktop/Start Menu (Raccourcis)
```

## 🔒 Flux de paiement et activation

### Étape 1: Création du compte
```
Utilisateur → Remplir formulaire onboarding
↓
Établissement créé avec ID unique
```

### Étape 2: Sélection du plan
```
Utilisateur → Choisir abonnement (Starter/Pro/Enterprise)
↓
Stripe/PayPal → Paiement
↓
Serveur valide le paiement
```

### Étape 3: Génération et envoi de la licence
```
Serveur backend:
1. Créer objet License JSON
2. Signer avec clé privée RSA
3. Sauvegarder en BD (établissement_id → licence)
4. Envoyer via email (HTTPS) ou afficher en ligne
```

### Étape 4: Activation dans l'app
```
Utilisateur → Télécharge le fichier license.json
↓
Copie dans l'app → Page d'activation
↓
Vérification signature RSA
↓
✅ Sauvegarde chiffré localement
↓
🚀 Application déverrouillée
```

## 🛡️ Sécurité avancée

### Protection contre la modification d'horloge

```typescript
// Vérification dans license-manager.ts
const license = loadLicense();

if (license.issuedAt > Date.now()) {
  console.error("Horloge système potentiellement modifiée!");
  return false; // Rejeter la licence
}
```

### Suppression sécurisée des fichiers

```typescript
// Avant suppression: overwrite avec données aléatoires
const randomData = crypto.randomBytes(fileSize);
fs.writeFileSync(filepath, randomData);
fs.unlinkSync(filepath); // Puis supprimer
```

### Permissions restrictives

```
private.key → Mode 0o600 (Owner read/write only)
public.key → Mode 0o644 (Readable by all)
license.json → Mode 0o600 (Chiffré + restrictif)
```

## 📊 Architecture des fichiers

```
c:\Users\HP\Desktop\CAMPUS360\
├── src\
│   ├── main\
│   │   ├── main.ts              (Point d'entrée Electron)
│   │   ├── license-manager.ts    (Gestion licences)
│   │   ├── license-ipc.ts        (Handlers IPC)
│   │   ├── backup-manager.ts     (Gestion sauvegardes)
│   │   └── preload.ts            (API bridge)
│   ├── pages\
│   │   └── license\
│   │       └── LicenseActivationPage.tsx
│   └── database\
│       ├── schema.ts
│       └── connection.ts
├── scripts\
│   └── generate-license-keys.js  (Générateur clés RSA)
├── public\
│   ├── icon.ico                 (Icône app)
│   └── header.bmp               (Images NSIS)
├── build.nsi                     (Script NSIS)
└── package.json                  (Config + dépendances)
```

## 🚀 Utilisation des APIs

### Gestion de licence

```typescript
// Vérifier la licence
const { valid } = await window.campusAPI.license.check();

// Obtenir les infos
const license = await window.campusAPI.license.info();

// Activer nouvelle licence
await window.campusAPI.license.activate(licenseFile);
```

### Gestion des sauvegardes

```typescript
// Créer sauvegarde manuelle
await window.campusAPI.backup.create('établissement-001');

// Lister les sauvegardes
const backups = await window.campusAPI.backup.list('établissement-001');

// Restaurer une sauvegarde
await window.campusAPI.backup.restore('/path/to/backup.c360bak');

// Supprimer une sauvegarde
await window.campusAPI.backup.delete('/path/to/backup.c360bak');
```

## ⚙️ Configuration d'exécution

### Variables d'environnement (Serveur Backend)

```env
CAMPUS360_PRIVATE_KEY=<contents of private.key>
CAMPUS360_STRIPE_KEY=sk_live_...
CAMPUS360_EMAIL_SERVICE=smtp://...
```

### Jamais en clair!

```typescript
// ❌ MAUVAIS
const privateKey = "-----BEGIN PRIVATE KEY-----..."; // Dans le code!

// ✅ BON
const privateKey = process.env.CAMPUS360_PRIVATE_KEY; // Via env
```

## 🔄 Renouvellement de licence

### Avant expiration (30 jours avant)

```
L'app affiche une notification:
"Votre licence expire le XX/XX/XXXX"
↓
Bouton: "Renouveler maintenant"
↓
Redirection vers portail de renouvellement (en ligne)
↓
Paiement
↓
Nouvelle licence générale
↓
Sauvegarde chiffrée localement
```

## 📈 Scalabilité

### Pour 1000+ établissements

```
- Chaque établissement = Licence unique
- Serveur stocke: license_hash → établissement_id
- Vérification rapide: hash(license) → lookup
- Aucune dépendance: app fonctionne offline
- Bande passante minimal: Une seule requête HTTPS par activation
```

## 🐛 Troubleshooting

### "Signature invalide"

```
1. Vérifier que PUBLIC_KEY dans l'app = private key utilisée pour signer
2. Vérifier l'encodage (hex, pem, etc.)
3. Vérifier l'algorithme (SHA256)
```

### "Horloge système modifiée"

```
1. Vérifier l'heure Windows: Settings > Time & Language
2. Autoriser Windows Update pour la synchronisation
3. Contacter l'admin IT si le problème persiste
```

### "License expirée mais valide"

```
1. Vérifier expiresAt en millisecondes (pas secondes)
2. Vérifier la timezone locale
3. S'assurer que Date.now() en UTF+0
```

## 📞 Support

Pour toute question sur l'architecture ou la sécurité:
- Documentation: https://github.com/campus360/docs
- Sécurité: security@campus360.com
- Technique: tech-support@campus360.com

---

**Campus360 v1.0.0** | Architecture Offline-First | Licence RSA 2048 | AES-256-GCM
