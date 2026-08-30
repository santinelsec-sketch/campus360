// Marks dist/ as CommonJS so Electron loads the tsc output (CJS) correctly
// while the project root stays "type": "module" for Vite.
const fs = require('fs');
const path = require('path');

const distDir = path.join(__dirname, '..', 'dist');
fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(
  path.join(distDir, 'package.json'),
  JSON.stringify({ type: 'commonjs' }, null, 2) + '\n'
);
console.log('dist/package.json marked as commonjs');
