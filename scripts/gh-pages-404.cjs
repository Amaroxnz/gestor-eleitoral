/**
 * Copia index.html → 404.html para o React Router funcionar no GitHub Pages
 * (refresh em /GESTOR-ELEITORAL/login não dá 404 do GitHub)
 */
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const index = path.join(dist, 'index.html');
const notFound = path.join(dist, '404.html');

if (!fs.existsSync(index)) {
  console.error('[gh-pages] Execute npm run build:ghpages antes.');
  process.exit(1);
}

fs.copyFileSync(index, notFound);
console.log('[gh-pages] 404.html criado a partir de index.html');
