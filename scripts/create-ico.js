const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const inputFile = path.join(__dirname, "../public/icon.png");
const outputFile = path.join(__dirname, "../public/icon.ico");

console.log("🔄 Conversion PNG → ICO...");

sharp(inputFile)
  .resize(256, 256)
  .toFile(outputFile)
  .then(() => {
    console.log("✅ icon.ico créé!");
    console.log("   Fichier:", outputFile);
    const stats = fs.statSync(outputFile);
    console.log("   Taille:", (stats.size / 1024).toFixed(2), "KB");
  })
  .catch((err) => {
    console.error("⚠️  Erreur conversion:", err.message);
  });
