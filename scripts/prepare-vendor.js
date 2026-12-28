// Menyalin Chart.js dari node_modules ke www/vendor agar aplikasi 100% offline.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'node_modules', 'chart.js', 'dist');
const source = ['chart.umd.min.js', 'chart.umd.js'] // nama file berbeda antar versi Chart.js
  .map((name) => path.join(dist, name))
  .find((file) => fs.existsSync(file));

if (!source) {
  console.error('Chart.js tidak ditemukan. Jalankan "npm install" dulu.');
  process.exit(1);
}

const target = path.join(root, 'www', 'vendor', 'chart.umd.min.js');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.copyFileSync(source, target);
console.log('OK: ' + path.relative(root, source) + ' -> ' + path.relative(root, target));
