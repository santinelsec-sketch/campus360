# Campus360 - Quick Start Guide

## 🚀 Démarrer rapidement

### 1️⃣ Développement

```bash
# Installer les dépendances
npm install

# Lancer en mode développement (Vite + Electron)
npm run electron:dev

# L'app s'ouvre automatiquement sur http://localhost:5173
```

### 2️⃣ Build complet

```bash
# Compiler TypeScript + React + Electron
npm run electron:build

# Résultat dans le répertoire 'release/':
# ✅ Campus360-Setup.exe (Installeur)
# ✅ Campus360-Portable.exe (Exécutable standalone)
```

### 3️⃣ Installation

Double-cliquez sur `Campus360-Setup.exe` et suivez l'assistant.

---

## 📋 Architecture en 30 secondes

```
┌─────────────────────────────────────┐
│   USER INSTALLE L'APP               │
├─────────────────────────────────────┤
│ Campus360-Setup.exe                 │
│   ↓                                 │
│ Installe dans C:\Program Files\     │
│   ↓                                 │
│ Données dans %APPDATA%\Campus360\   │
└─────────────────────────────────────┘
         ↓
┌─────────────────────────────────────┐
│   USER LANCE L'APP                  │
├─────────────────────────────────────┤
│ Pas de licence → Page d'activation  │
│   ↓ (Upload license.json)           │
│ Vérifie signature RSA ✅            │
│   ↓                                 │
│ Sauvegarde chiffré localement       │
│   ↓                                 │
│ Application déverrouillée 🔓       │
│   ↓                                 │
│ 100% OFFLINE après ça! 🚀          │
└─────────────────────────────────────┘
```

---

## 🔑 Les 3 modules clés

### 1. License Manager
**Fichier**: `src/main/license-manager.ts`

```typescript
// Vérifier licence
const isValid = licenseManager.isLicenseValid();

// Charger infos
const license = licenseManager.getLicenseInfo();

// Sauvegarder nouvelle licence
licenseManager.saveLicense(licenseFile);
```

### 2. Backup Manager
**Fichier**: `src/main/backup-manager.ts`

```typescript
// Créer sauvegarde
await backupManager.createBackup(establishmentId);

// Lister sauvegardes
const backups = backupManager.listBackups(establishmentId);

// Restaurer
await backupManager.restoreBackup(filepath);
```

### 3. License IPC
**Fichier**: `src/main/license-ipc.ts`

```typescript
// Handlers pour le renderer
ipcMain.handle('license:check', () => {...});
ipcMain.handle('license:info', () => {...});
ipcMain.handle('backup:create', async (...) => {...});
// ... 8 handlers au total
```

---

## 🔐 Sécurité: Les 3 piliers

### 1. **RSA 2048** (Authentification)
Signature asymétrique → Impossible de forger licence

### 2. **AES-256-GCM** (Confidentialité + Intégrité)
Chiffrement symétrique → Données protégées localement

### 3. **SHA256 Checksum** (Vérification)
Hash des données → Détecter toute modification

---

## 📁 Où trouver quoi?

```
Code principal:
├── src/main/license-manager.ts      ← Gestion licences
├── src/main/backup-manager.ts       ← Sauvegardes
├── src/main/license-ipc.ts          ← Handlers IPC
├── src/main/preload.ts              ← API Renderer
└── src/pages/license/               ← UI Activation

Configuration:
├── build.nsi                        ← Installeur NSIS
├── package.json                     ← Dependencies
├── vite.config.ts                   ← Build Vite
└── tsconfig.json                    ← TypeScript

Documentation:
├── ARCHITECTURE.md                  ← Vue d'ensemble
├── BACKEND_GUIDE.md                 ← Serveur API
├── IMPLEMENTATION_SUMMARY.md        ← Résumé
├── CHANGELOG.md                     ← Versions
└── README.md                        ← Général (à créer)

Scripts:
└── scripts/generate-license-keys.js ← Gen clés RSA
```

---

## 💾 Données stockées localement

### Windows (pour USER)
```
%APPDATA%\Campus360\
├── campus360.db         (Base de données SQLite)
├── license.json         (Licence chiffrée AES-256)
├── backups/
│   ├── backup_*.c360bak (Sauvegardes chiffrées)
│   └── ...
└── logs/                (Logs applications)
```

### Permissions
```
Mode 0o600 = Seul le propriétaire peut lire/écrire
           = Maximum de sécurité
```

---

## 🔄 Flux complet d'activation

### Étape 1: Utilisateur reçoit licence par email
```
Email: "Bienvenue sur Campus360!"
Attachement: license_abc123def.json
```

### Étape 2: Ouvre l'application
```
App démarre
Vérifie licence localement
Pas trouvée → Affiche page d'activation
```

### Étape 3: Upload du fichier
```
Utilisateur clique → Sélectionne license.json
App affiche détails
Bouton "Activer"
```

### Étape 4: Vérification et sauvegarde
```
Backend:
1. Parse JSON
2. Extrait { license, signature }
3. Vérifie signature RSA avec clé publique
4. Si ✅ Valide:
   - Chiffre avec AES-256-GCM
   - Sauvegarde en %APPDATA%\Campus360\license.json
5. Si ❌ Invalide:
   - Affiche "Signature invalide"
```

### Étape 5: Accès déverrouillé
```
Redirection vers Dashboard
✅ Application pleinement fonctionnelle
🚀 Fonctionne sans Internet
```

---

## 🛠️ Commandes essentielles

```bash
# Développement
npm run dev                 # Juste Vite
npm run electron:dev       # Vite + Electron
npm run preview            # Preview build

# Production
npm run build              # Build react
npm run electron:build     # Build complet (NSIS)
npm run typecheck         # Vérifier types TypeScript

# Installation
npm install               # Installer dépendances
npm ci                    # Clean install

# Clés RSA (Serveur seulement)
node scripts/generate-license-keys.js
```

---

## 📚 Documentation rapide

### Architecture complète
→ Lire: `ARCHITECTURE.md`

### Serveur backend
→ Lire: `BACKEND_GUIDE.md`

### Résumé implémentation
→ Lire: `IMPLEMENTATION_SUMMARY.md`

### Historique des versions
→ Lire: `CHANGELOG.md`

---

## ⚠️ Important à retenir

### ✅ À FAIRE
```
1. Générer clés RSA une seule fois (serveur)
2. Garder private.key SECRET (env var)
3. Intégrer public.key dans l'app
4. Envoyer licences par HTTPS
5. Vérifier signatures avant d'accepter
6. Sauvegarde chiffrée localement
7. Tester activation avant production
```

### ❌ À ÉVITER
```
1. JAMAIS mettre private.key dans code
2. JAMAIS envoyer private.key au client
3. JAMAIS faire confiance sans vérifier
4. JAMAIS utiliser HTTP (sans S!)
5. JAMAIS ignorer les erreurs de signature
```

---

## 🆘 Troubleshooting rapide

### "Signature invalide"
```
1. Vérifier que public.key = clé utilisée pour signer
2. Vérifier que license.json n'est pas modifié
3. Vérifier format JSON valide
```

### "License expirée"
```
1. Vérifier l'horloge système (Settings > Time)
2. Vérifier que expiresAt en millisecondes
3. Vérifier que issuedAt < now
```

### "Horloge système modifiée"
```
1. L'app détecte si issuedAt > now
2. Vérifier avec: timedatectl ou Settings
3. Synchroniser avec serveur de temps NTP
```

### "Permission denied" sur license.json
```
1. Vérifier permissions: Mode 0o600
2. Vérifier que fichier n'est pas en lecture seule
3. Vérifier que %APPDATA% est accessible
```

---

## 📞 Support rapide

### Problème de build?
```bash
npm install
npm run typecheck
npm run electron:build
```

### Problème de clés RSA?
```bash
node scripts/generate-license-keys.js
```

### Besoin de doc complète?
```
→ ARCHITECTURE.md
→ BACKEND_GUIDE.md
```

---

## 📈 Prochaines étapes

### Court terme
1. [ ] Tester activation offline
2. [ ] Tester paiement Stripe
3. [ ] Tester email envoi licence
4. [ ] Tester renouvellement

### Moyen terme
1. [ ] Ajouter analytics
2. [ ] Admin dashboard
3. [ ] Multi-device sync
4. [ ] Cloud backup (optionnel)

### Long terme
1. [ ] macOS support
2. [ ] Mobile app
3. [ ] Web version

---

## 🎓 Pour apprendre

### Cryptographie
- RSA 2048: Asymmetric encryption for signatures
- SHA256: Hashing for integrity
- AES-256-GCM: Symmetric encryption with authentication
- HKDF: Key derivation function

### Electron
- Context isolation: Security feature
- IPC: Main ↔ Renderer communication
- Preload: Sandboxed bridge API
- Electron-builder: Packaging for Windows

### Node.js
- crypto module: Built-in cryptography
- file system: Disk operations
- path module: File paths

---

## 💻 Système requis

### Développement
```
Node.js 16+
npm 8+
Git
VS Code (recommandé)
```

### Production (Utilisateurs)
```
Windows 7 SP1+
500 MB espace disque
Accès Internet (première activation)
```

---

## 🚀 Lancer maintenant!

```bash
# 1. Installer
npm install

# 2. Développement
npm run electron:dev

# 3. Or build
npm run electron:build

# 4. Tester l'installeur
./release/Campus360-Setup.exe
```

**C'est parti! 🎉**

---

**Campus360 v1.0.0** | Quick Start Guide | 2026-08-30
