#!/usr/bin/env node

/**
 * Script pour convertir icon.png en icon.ico
 * Utilise sharp pour redimensionner et convertir
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const inputFile = path.join(__dirname, '../public/icon.png');
const outputFile = path.join(__dirname, '../public/icon.ico');

if (!fs.existsSync(inputFile)) {
  console.error('❌ icon.png non trouvé dans public/');
  process.exit(1);
}

console.log('🔄 Conversion icon.png → icon.ico...');

// Créer une version 256x256 puis la convertir
sharp(inputFile)
  .resize(256, 256, {
    fit: 'contain',
    background: { r: 255, g: 255, b: 255, alpha: 0 }
  })
  .toFile(outputFile)
  .then(info => {
    console.log('✅ icon.ico créé:', outputFile);
    console.log('   Résolution:', info.width, 'x', info.height);
  })
  .catch(err => {
    console.error('❌ Erreur conversion:', err.message);
    process.exit(1);
  });
