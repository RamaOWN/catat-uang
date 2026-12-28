# Catat Uang: Panduan Lengkap

## 1. Struktur folder

```text
catat-uang/
├── .github/workflows/build-apk.yml
├── native/
│   ├── java/MainActivity.java
│   ├── java/EdgeToEdgePlugin.java
│   ├── res/drawable/ic_app_foreground.xml
│   ├── res/mipmap-anydpi-v26/ic_launcher.xml
│   ├── res/mipmap-anydpi-v26/ic_launcher_round.xml
│   ├── res/values/ic_launcher_background.xml
│   └── debug.keystore          (file biner, sudah ada di ZIP)
├── scripts/
│   ├── prepare-vendor.js
│   └── apply-native.js
├── www/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── vendor/                 (chart.umd.min.js dibuat oleh prepare-vendor)
├── .gitignore
├── capacitor.config.json
├── package.json
└── package-lock.json           (dibuat npm, sudah ada di ZIP)
```

## 2. package.json

### `package.json`

```json
{
  "name": "catat-uang",
  "version": "1.2.0",
  "description": "Pencatat pemasukan dan pengeluaran pribadi, 100% offline",
  "private": true,
  "engines": {
    "node": ">=20"
  },
  "scripts": {
    "prepare-vendor": "node scripts/prepare-vendor.js",
    "apply-native": "node scripts/apply-native.js",
    "sync": "npm run prepare-vendor && npx cap sync android && npm run apply-native"
  },
  "dependencies": {
    "@capacitor/android": "~7.6.0",
    "@capacitor/app": "~7.1.0",
    "@capacitor/core": "~7.6.0",
    "@capacitor/filesystem": "~7.1.0",
    "@capacitor/share": "~7.0.0",
    "chart.js": "^4.5.0"
  },
  "devDependencies": {
    "@capacitor/cli": "~7.6.0"
  }
}
```

Script pendukung:

### `scripts/prepare-vendor.js`

```js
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
```

### `scripts/apply-native.js`

```js
// Menyalin konfigurasi dari native/ ke proyek android/. Aman dijalankan berulang kali.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const native = path.join(root, 'native');
const appDir = path.join(root, 'android', 'app');
const mainDir = path.join(appDir, 'src', 'main');

if (!fs.existsSync(mainDir)) {
  console.error('Folder android/ belum ada. Jalankan "npx cap add android" dulu.');
  process.exit(1);
}

const { appId } = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));

// 1. Kode Java (fullscreen / edge-to-edge)
const javaDir = path.join(mainDir, 'java', ...appId.split('.'));
fs.mkdirSync(javaDir, { recursive: true });
fs.cpSync(path.join(native, 'java'), javaDir, { recursive: true });

// 2. Ikon aplikasi
fs.cpSync(path.join(native, 'res'), path.join(mainDir, 'res'), { recursive: true });

// 3. Keyboard tidak menutupi form
const manifestPath = path.join(mainDir, 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android:windowSoftInputMode')) {
  manifest = manifest.replace('<activity', '<activity\n            android:windowSoftInputMode="adjustResize"');
  fs.writeFileSync(manifestPath, manifest);
}

// 4. Kunci tanda tangan tetap, agar APK baru bisa menimpa yang lama tanpa hapus data
fs.copyFileSync(path.join(native, 'debug.keystore'), path.join(appDir, 'debug.keystore'));
const gradlePath = path.join(appDir, 'build.gradle');
const marker = '// catat-uang: signing';
if (!fs.readFileSync(gradlePath, 'utf8').includes(marker)) {
  fs.appendFileSync(gradlePath, `
${marker}
android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
}
`);
}

console.log('OK: konfigurasi native/ diterapkan ke android/');
```

### `.gitignore`

```text
node_modules/
android/
www/vendor/*.js
*.apk
```

## 3. capacitor.config.json

### `capacitor.config.json`

```json
{
  "appId": "com.pribadi.catatuang",
  "appName": "Catat Uang",
  "webDir": "www",
  "loggingBehavior": "debug",
  "backgroundColor": "#f2f2f2",
  "android": {
    "adjustMarginsForEdgeToEdge": "disable",
    "allowMixedContent": false
  }
}
```

## 4. Aplikasi web

### `www/index.html`

```html
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' https://localhost; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:">
  <meta name="color-scheme" content="light dark">
  <title>Catat Uang</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="appbar">
    <h1>Catat Uang</h1>
    <div class="appbar-actions">
      <button id="btnTheme" class="icon-btn" type="button" aria-label="Ganti tema">🌙</button>
      <button id="btnData" class="icon-btn" type="button" aria-label="Backup dan restore">💾</button>
    </div>
  </header>

  <main>
    <section class="hero">
      <span class="label">Saldo bulan ini</span>
      <strong id="balanceMonth">Rp 0</strong>
      <div class="hero-row">
        <div><span class="label">↓ Pemasukan</span><b id="incomeMonth">Rp 0</b></div>
        <div><span class="label">↑ Pengeluaran</span><b id="totalMonth">Rp 0</b></div>
      </div>
    </section>

    <section class="summary">
      <div class="card stat">
        <span class="label">Masuk hari ini</span>
        <strong id="incomeToday">Rp 0</strong>
      </div>
      <div class="card stat">
        <span class="label">Keluar hari ini</span>
        <strong id="totalToday">Rp 0</strong>
      </div>
    </section>
    <p class="hint total-all">Saldo keseluruhan: <b id="balanceAll">Rp 0</b></p>

    <section class="month-bar">
      <button id="btnPrevMonth" class="icon-btn" type="button" aria-label="Bulan sebelumnya">‹</button>
      <select id="monthFilter" aria-label="Filter bulan"></select>
      <button id="btnNextMonth" class="icon-btn" type="button" aria-label="Bulan berikutnya">›</button>
    </section>

    <section class="card">
      <h2>Grafik per kategori</h2>
      <div id="chartType" class="segment">
        <button type="button" data-value="expense">Pengeluaran</button>
        <button type="button" data-value="income">Pemasukan</button>
      </div>
      <div id="chartEmpty" class="empty"></div>
      <div id="chartArea" class="chart-area" hidden>
        <div class="chart-box">
          <canvas id="categoryChart" aria-label="Grafik donat kategori" role="img"></canvas>
          <div class="chart-center">
            <span>Total</span>
            <strong id="chartTotal">Rp 0</strong>
          </div>
        </div>
        <ul id="legend" class="legend"></ul>
      </div>
    </section>

    <section>
      <h2>Riwayat</h2>
      <div id="historyFilter" class="segment">
        <button type="button" data-value="all">Semua</button>
        <button type="button" data-value="income">Masuk</button>
        <button type="button" data-value="expense">Keluar</button>
      </div>
      <input id="search" class="input" type="search" placeholder="🔍 Cari catatan..." autocomplete="off">
      <p id="searchInfo" class="hint" hidden></p>
      <div id="history"></div>
    </section>
  </main>

  <button id="btnAdd" class="fab" type="button" aria-label="Tambah transaksi">+</button>

  <!-- Form tambah / edit -->
  <div id="formSheet" class="overlay" hidden>
    <form id="form" class="sheet" novalidate>
      <div class="sheet-head">
        <h2 id="formTitle">Tambah Pengeluaran</h2>
        <button class="icon-btn" type="button" data-close aria-label="Tutup">✕</button>
      </div>

      <div id="formType" class="segment">
        <button type="button" data-value="expense">↑ Pengeluaran</button>
        <button type="button" data-value="income">↓ Pemasukan</button>
      </div>

      <label class="field-label" for="amount">Nominal</label>
      <div class="amount-wrap">
        <span>Rp</span>
        <input id="amount" type="text" inputmode="numeric" placeholder="0" autocomplete="off">
      </div>

      <span class="field-label">Kategori</span>
      <div id="categories" class="categories" role="radiogroup"></div>

      <label class="field-label" for="note">Catatan (opsional)</label>
      <input id="note" class="input" type="text" maxlength="100" placeholder="mis. makan siang" autocomplete="off">

      <label class="field-label" for="date">Tanggal</label>
      <input id="date" class="input" type="date">

      <p id="formError" class="error" role="alert" hidden></p>

      <div class="actions">
        <button id="btnDelete" class="btn btn-danger" type="button" hidden>Hapus</button>
        <button class="btn btn-primary" type="submit">Simpan</button>
      </div>
    </form>
  </div>

  <!-- Backup & restore -->
  <div id="dataSheet" class="overlay" hidden>
    <div class="sheet">
      <div class="sheet-head">
        <h2>Data &amp; Backup</h2>
        <button class="icon-btn" type="button" data-close aria-label="Tutup">✕</button>
      </div>
      <p id="dataInfo" class="hint"></p>
      <button id="btnExportJson" class="btn btn-block" type="button">📦 Export JSON (backup penuh)</button>
      <button id="btnExportCsv" class="btn btn-block" type="button">📊 Export CSV (untuk Excel)</button>
      <button id="btnImport" class="btn btn-block" type="button">♻️ Import JSON (restore)</button>
      <input id="fileInput" type="file" accept=".json,application/json" hidden>
      <p class="hint">Data hanya tersimpan di HP ini. Menghapus aplikasi atau "Hapus data" akan menghilangkannya, jadi lakukan backup secara rutin.</p>
    </div>
  </div>

  <!-- Dialog konfirmasi -->
  <div id="dialog" class="overlay overlay-center" hidden>
    <div class="dialog" role="alertdialog" aria-labelledby="dialogTitle">
      <h2 id="dialogTitle"></h2>
      <p id="dialogText"></p>
      <div id="dialogButtons" class="actions"></div>
    </div>
  </div>

  <div id="toast" class="toast" role="status" hidden></div>

  <script src="vendor/chart.umd.min.js"></script>
  <script src="app.js"></script>
</body>
</html>
```

### `www/style.css`

```css
/* Tema hitam-putih dengan gradient dan efek kaca (glass) */
:root {
  --bg: #f2f2f2;
  --page: linear-gradient(160deg, #ffffff 0%, #e4e4e4 45%, #fafafa 70%, #d2d2d2 100%);
  --orb-1: rgba(0, 0, 0, .20);
  --orb-2: rgba(0, 0, 0, .12);
  --text: #0a0a0a;
  --muted: #555555;
  --glass: linear-gradient(145deg, rgba(255, 255, 255, .72), rgba(255, 255, 255, .38));
  --bar: rgba(248, 248, 248, .95);
  --glass-strong: linear-gradient(160deg, #ffffff, #ececec);
  --edge: rgba(255, 255, 255, .9);
  --line: rgba(0, 0, 0, .10);
  --shadow: 0 2px 10px rgba(0, 0, 0, .08);
  --accent: linear-gradient(135deg, #3a3a3a 0%, #000000 100%);
  --on-accent: #ffffff;

  /* Diisi dari Android (EdgeToEdgePlugin); 0 di browser biasa */
  --native-top: 0px;
  --native-right: 0px;
  --native-bottom: 0px;
  --native-left: 0px;

  --safe-top: max(env(safe-area-inset-top, 0px), var(--native-top));
  --safe-right: max(env(safe-area-inset-right, 0px), var(--native-right));
  --safe-bottom: max(env(safe-area-inset-bottom, 0px), var(--native-bottom));
  --safe-left: max(env(safe-area-inset-left, 0px), var(--native-left));
  color-scheme: light;
}

:root[data-theme="dark"] {
  --bg: #050505;
  --page: linear-gradient(160deg, #1c1c1c 0%, #050505 45%, #111111 72%, #000000 100%);
  --orb-1: rgba(255, 255, 255, .22);
  --orb-2: rgba(255, 255, 255, .12);
  --text: #f7f7f7;
  --muted: #a8a8a8;
  --glass: linear-gradient(145deg, rgba(255, 255, 255, .12), rgba(255, 255, 255, .04));
  --bar: rgba(14, 14, 14, .95);
  --glass-strong: linear-gradient(160deg, #2a2a2a, #0e0e0e);
  --edge: rgba(255, 255, 255, .16);
  --line: rgba(255, 255, 255, .10);
  --shadow: 0 2px 10px rgba(0, 0, 0, .45);
  --accent: linear-gradient(135deg, #ffffff 0%, #bdbdbd 100%);
  --on-accent: #0a0a0a;
  color-scheme: dark;
}

* { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
[hidden] { display: none !important; }

html { background: var(--bg); }
body {
  min-height: 100vh;
  color: var(--text);
  font: 15px/1.45 system-ui, Roboto, sans-serif;
  overscroll-behavior: none;
}
/* Latar gradient + bulatan cahaya, diam saat halaman digulir (membuat efek kaca terlihat) */
body::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  transform: translateZ(0); /* digambar sekali, lalu dipakai ulang GPU */
  background:
    radial-gradient(circle at 92% 8%, var(--orb-1), transparent 38%),
    radial-gradient(circle at 0% 48%, var(--orb-2), transparent 42%),
    radial-gradient(circle at 85% 88%, var(--orb-1), transparent 40%),
    var(--page);
}
body.locked { overflow: hidden; }

button, input, select { font: inherit; color: inherit; }
button { cursor: pointer; }
h1 { font-size: 21px; letter-spacing: -.02em; }
h2 { font-size: 15px; margin-bottom: 10px; }

.card, .hero, .icon-btn, .day-list, .segment, .month-bar select, .input {
  background: var(--glass);
  border: 1px solid var(--edge);
}
.card, .hero { box-shadow: var(--shadow); }

.appbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--bar);
  border-bottom: 1px solid var(--line);
  padding-top: calc(var(--safe-top) + 10px);
  padding-bottom: 10px;
  padding-left: calc(var(--safe-left) + 16px);
  padding-right: calc(var(--safe-right) + 12px);
}
.appbar-actions { display: flex; gap: 6px; }

main {
  max-width: 640px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 96px) calc(var(--safe-left) + 16px);
}

.icon-btn { border-color: var(--line) !important; width: 40px; height: 40px; flex: none; border-radius: 13px; font-size: 18px; }
.icon-btn:disabled { opacity: .35; }
/* Ikon emoji dibuat hitam-putih */
.icon-btn, .emoji { filter: grayscale(1); }

.card, .hero { border-radius: 22px; padding: 16px; }
.label { font-size: 13px; color: var(--muted); }

.hero { display: flex; flex-direction: column; gap: 2px; padding: 20px; }
.hero > strong { font-size: clamp(28px, 9vw, 40px); letter-spacing: -.03em; overflow-wrap: anywhere; }
.hero-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 14px; }
.hero-row div { display: flex; flex-direction: column; min-width: 0; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--line); overflow-wrap: anywhere; }
.hero-row div:first-child { background: var(--accent); color: var(--on-accent); border-color: transparent; }
.hero-row div:first-child .label { color: var(--on-accent); opacity: .75; }

.summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.stat { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.stat strong { font-size: clamp(16px, 5vw, 22px); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.total-all { text-align: center; margin: -4px 0; }
.total-all b { color: var(--text); }

.segment { position: relative; display: flex; gap: 4px; padding: 4px; border-radius: 15px; margin-bottom: 12px; }
.segment::before {
  content: "";
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc((100% - 8px - (var(--n, 2) - 1) * 4px) / var(--n, 2));
  border-radius: 11px;
  background: var(--accent);
  transform: translateX(calc(var(--i, 0) * (100% + 4px)));
  transition: transform .25s var(--ease);
}
.segment button { position: relative; flex: 1; min-height: 38px; border: 0; border-radius: 11px; background: transparent; color: var(--muted); font-size: 13px; font-weight: 600; transition: color .2s; }
.segment button[aria-pressed="true"] { color: var(--on-accent); }

.month-bar { display: flex; gap: 8px; }
.month-bar select, .input { width: 100%; height: 44px; padding: 0 12px; border-radius: 13px; }
.month-bar select { text-align: center; text-align-last: center; }
select option { background: var(--bg); color: var(--text); }

.empty { color: var(--muted); text-align: center; padding: 24px 8px; }
.hint { color: var(--muted); font-size: 13px; margin: 8px 0; }
.error { font-size: 13px; font-weight: 600; margin-top: 10px; }

.chart-box { position: relative; height: 200px; }
.chart-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; }
.chart-center span { font-size: 12px; color: var(--muted); }
.chart-center strong { font-size: 14px; }

.legend { list-style: none; margin-top: 14px; display: flex; flex-direction: column; gap: 8px; }
.legend li { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.legend .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.legend .name { flex: 1; }
.legend .pct { color: var(--muted); min-width: 44px; text-align: right; }

.day-head { display: flex; justify-content: space-between; gap: 8px; margin: 16px 4px 6px; font-size: 13px; color: var(--muted); }
.day-list { border-radius: 18px; overflow: hidden; }
.item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: 0; background: transparent; text-align: left; }
.item + .item { border-top: 1px solid var(--line); }
.item:active { background: var(--line); }
.item .icon { width: 40px; height: 40px; flex: none; display: grid; place-items: center; border-radius: 13px; border: 1px solid var(--line); font-size: 20px; }
.item.income .icon { background: var(--accent); }
.item .info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.item .info small { color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item .value { font-variant-numeric: tabular-nums; white-space: nowrap; }
.item.income .value { font-weight: 800; }

.fab {
  position: fixed;
  right: calc(var(--safe-right) + 20px);
  bottom: calc(var(--safe-bottom) + 20px);
  z-index: 6;
  width: 60px;
  height: 60px;
  border: 1px solid var(--edge);
  border-radius: 21px;
  background: var(--accent);
  color: var(--on-accent);
  font-size: 32px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, .4);
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(0, 0, 0, .45);
}
.overlay-center { z-index: 20; align-items: center; padding: 24px; }
.sheet, .dialog { background: var(--glass-strong); border: 1px solid var(--edge); }
.sheet {
  width: 100%;
  max-width: 640px;
  max-height: calc(100% - var(--safe-top) - 8px);
  overflow-y: auto;
  border-radius: 26px 26px 0 0;
  padding: 16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);
  animation: sheet-in .28s var(--ease);
}
.sheet-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.sheet-head h2 { margin: 0; font-size: 17px; }

.field-label { display: block; margin: 14px 0 6px; font-size: 13px; color: var(--muted); }
.amount-wrap { display: flex; align-items: center; gap: 8px; border-bottom: 2px solid var(--text); font-size: 28px; font-weight: 700; }
.amount-wrap input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; font-weight: 700; padding: 4px 0; }

.categories { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.cat { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 4px; border: 1px solid var(--line); border-radius: 15px; background: var(--glass); font-size: 12px; line-height: 1.2; }
.cat .emoji { font-size: 24px; }
.cat[aria-checked="true"] { background: var(--accent); color: var(--on-accent); border-color: transparent; font-weight: 600; }

.actions { display: flex; gap: 10px; margin-top: 18px; }
.btn { flex: 1; min-height: 48px; padding: 0 14px; border: 1px solid var(--line); border-radius: 15px; background: var(--glass); font-weight: 600; }
.btn-primary { background: var(--accent); border-color: transparent; color: var(--on-accent); }
.btn-danger { border: 2px dashed var(--text); }
.btn-block { display: block; width: 100%; margin-top: 10px; }

.dialog { width: 100%; max-width: 340px; border-radius: 22px; padding: 20px; box-shadow: var(--shadow); }
.dialog p { color: var(--muted); }
.dialog .actions { flex-direction: column; }
.dialog .btn { flex: none; }

.toast {
  position: fixed;
  left: 16px;
  right: 16px;
  bottom: calc(var(--safe-bottom) + 92px);
  z-index: 30;
  max-width: 420px;
  margin: 0 auto;
  padding: 12px 16px;
  border-radius: 14px;
  background: var(--accent);
  color: var(--on-accent);
  box-shadow: var(--shadow);
  text-align: center;
}

/* ---------- Animasi: hanya transform & opacity agar tetap ringan ---------- */
:root { --ease: cubic-bezier(.2, .8, .2, 1); }

.overlay { animation: fade-in .2s ease-out; }
.overlay.closing { pointer-events: none; animation: fade-out .2s ease-in forwards; }
.overlay.closing .sheet { animation: sheet-out .2s ease-in forwards; }
.dialog { animation: pop-in .22s var(--ease); }
.toast { animation: toast-in .25s var(--ease); }
.toast.closing { animation: toast-out .2s ease-in forwards; }

.icon-btn, .btn, .cat, .fab, .item, .month-bar select { touch-action: manipulation; }
.icon-btn, .btn, .cat, .fab, .item { transition: transform .12s var(--ease); }
.icon-btn:active, .btn:active, .cat:active { transform: scale(.95); }
.fab:active { transform: scale(.9); }
.item:active { transform: scale(.98); }

/* Grup di luar layar tidak ikut digambar */
.day { content-visibility: auto; contain-intrinsic-size: auto 160px; }
.enter { animation: rise .3s var(--ease) backwards; }
.fresh { animation: rise .45s var(--ease); }
.more { display: block; width: 100%; margin-top: 14px; }

@keyframes fade-in { from { opacity: 0; } }
@keyframes fade-out { to { opacity: 0; } }
@keyframes sheet-in { from { transform: translateY(100%); } }
@keyframes sheet-out { to { transform: translateY(100%); } }
@keyframes pop-in { from { transform: scale(.92); opacity: 0; } }
@keyframes toast-in { from { transform: translateY(16px); opacity: 0; } }
@keyframes toast-out { to { transform: translateY(16px); opacity: 0; } }
@keyframes rise { from { transform: translateY(12px); opacity: 0; } }

::view-transition-old(root), ::view-transition-new(root) { animation-duration: .25s; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
```

### `www/app.js`

```js
(function () {
  'use strict';

  const STORAGE_KEY = 'catatUang.transactions';
  const THEME_KEY = 'catatUang.theme';
  const MAX_DIGITS = 13;

  // Warna grafik hitam-putih: urutan abu-abu dipakai menurut besar nominal
  const SHADES = {
    light: ['#0a0a0a', '#4a4a4a', '#767676', '#9e9e9e', '#c2c2c2', '#dcdcdc'],
    dark: ['#ffffff', '#c9c9c9', '#9a9a9a', '#747474', '#525252', '#383838']
  };
  const CATEGORIES = {
    expense: [
      { id: 'makan', name: 'Makanan & Minuman', icon: '🍜' },
      { id: 'transport', name: 'Transportasi', icon: '🛵' },
      { id: 'belanja', name: 'Belanja', icon: '🛍️' },
      { id: 'tagihan', name: 'Tagihan & Pulsa', icon: '🧾' },
      { id: 'hiburan', name: 'Hiburan', icon: '🎮' },
      { id: 'lainnya', name: 'Lainnya', icon: '📦' }
    ],
    income: [
      { id: 'gaji', name: 'Gaji', icon: '💼' },
      { id: 'usaha', name: 'Usaha & Jualan', icon: '🏪' },
      { id: 'bonus', name: 'Bonus & Hadiah', icon: '🎁' },
      { id: 'kiriman', name: 'Kiriman & Transfer', icon: '💸' },
      { id: 'investasi', name: 'Investasi', icon: '📈' },
      { id: 'masuk_lain', name: 'Lainnya', icon: '💰' }
    ]
  };
  const TYPE_NAME = { expense: 'Pengeluaran', income: 'Pemasukan' };

  const $ = (id) => document.getElementById(id);
  const plugins = (window.Capacitor && window.Capacitor.Plugins) || {};
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

  /* ---------- Format ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  // Tanggal lokal HP (toISOString memakai UTC sehingga bisa mundur sehari)
  const toDateKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const todayKey = () => toDateKey(new Date());
  const thisMonth = () => todayKey().slice(0, 7);
  const parseDateKey = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d || 1);
  };
  const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rupiah = (n) => 'Rp ' + thousands(n);
  const monthLabel = (key) => parseDateKey(key + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const dayLabel = (key) => {
    if (key === todayKey()) return 'Hari ini';
    const y = new Date();
    y.setDate(y.getDate() - 1);
    if (key === toDateKey(y)) return 'Kemarin';
    return parseDateKey(key).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const sum = (list) => list.reduce((total, t) => total + t.amount, 0);
  const categoryOf = (type, id) => CATEGORIES[type].find((c) => c.id === id) || CATEGORIES[type][CATEGORIES[type].length - 1];
  const ofType = (list, type) => list.filter((t) => t.type === type);
  const balance = (list) => sum(ofType(list, 'income')) - sum(ofType(list, 'expense'));
  const money = (n) => (n < 0 ? '−' : '') + rupiah(Math.abs(n));
  const signed = (t) => (t.type === 'income' ? '+' : '−') + rupiah(t.amount);
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- Penyimpanan ---------- */
  function isValidDate(key) {
    return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && toDateKey(parseDateKey(key)) === key;
  }

  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const amount = Math.round(Number(raw.amount));
    if (!Number.isFinite(amount) || amount <= 0 || String(amount).length > MAX_DIGITS || !isValidDate(raw.date)) return null;
    const type = raw.type === 'income' ? 'income' : 'expense';
    return {
      type,
      id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
      amount,
      category: categoryOf(type, raw.category).id,
      note: String(raw.note || '').slice(0, 100),
      date: raw.date,
      createdAt: Number(raw.createdAt) || Date.now()
    };
  }

  function load() {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return [];
    try {
      const list = JSON.parse(text);
      if (!Array.isArray(list)) throw new Error('format');
      return list.map(sanitize).filter(Boolean);
    } catch (e) {
      // Simpan salinan data rusak agar tidak tertimpa
      localStorage.setItem(STORAGE_KEY + '.rusak.' + Date.now(), text);
      setTimeout(() => toast('Data tersimpan rusak. Pulihkan dari file backup.'), 0);
      return [];
    }
  }

  // Data di memori hanya diganti kalau penyimpanan berhasil
  function commit(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      toast('Gagal menyimpan: memori penuh.');
      return false;
    }
    transactions = list;
    render();
    return true;
  }

  let transactions = [];
  let selectedMonth = thisMonth();
  let editingId = null;
  let formType = 'expense';
  let selectedCategory = CATEGORIES.expense[0].id;
  let chartType = 'expense';
  let picked = {}; // pilihan kategori per jenis selama form terbuka
  let historyFilter = 'all';
  let chart = null;
  let chartSignature = '';
  const PAGE_SIZE = 40;
  let historyLimit = PAGE_SIZE;
  let historyKey = '';
  let freshId = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Tampilan ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const counters = new Map();
  function countTo(id, value, format) {
    const node = $(id);
    const state = counters.get(id) || { value: 0, frame: 0 };
    counters.set(id, state);
    cancelAnimationFrame(state.frame);
    const from = state.value;
    if (from === value || reducedMotion.matches || document.hidden) {
      state.value = value;
      node.textContent = format(value);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - start) / 350));
      state.value = p === 1 ? value : Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3)));
      node.textContent = format(state.value);
      if (p < 1) state.frame = requestAnimationFrame(step);
    };
    state.frame = requestAnimationFrame(step);
  }

  function render() {
    const month = transactions.filter((t) => t.date.startsWith(thisMonth()));
    const today = transactions.filter((t) => t.date === todayKey());
    countTo('balanceMonth', balance(month), money);
    countTo('incomeMonth', sum(ofType(month, 'income')), rupiah);
    countTo('totalMonth', sum(ofType(month, 'expense')), rupiah);
    countTo('incomeToday', sum(ofType(today, 'income')), rupiah);
    countTo('totalToday', sum(ofType(today, 'expense')), rupiah);
    countTo('balanceAll', balance(transactions), money);
    renderMonthFilter();
    const monthList = transactions.filter((t) => t.date.startsWith(selectedMonth));
    renderChart(monthList);
    renderHistory(monthList);
  }

  // Tandai tombol aktif pada pilihan Pengeluaran / Pemasukan / Semua
  function markSegment(id, value) {
    const buttons = [...document.querySelectorAll('#' + id + ' button')];
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
    $(id).style.setProperty('--n', buttons.length);
    $(id).style.setProperty('--i', buttons.findIndex((b) => b.dataset.value === value));
  }

  function onSegment(id, handler) {
    document.querySelectorAll('#' + id + ' button').forEach((b) => b.addEventListener('click', () => handler(b.dataset.value)));
  }

  function renderMonthFilter() {
    const months = new Set(transactions.map((t) => t.date.slice(0, 7)));
    months.add(thisMonth());
    months.add(selectedMonth);
    const sorted = [...months].sort().reverse();
    const select = $('monthFilter');
    select.replaceChildren(...sorted.map((m) => new Option(monthLabel(m), m)));
    select.value = selectedMonth;
    const i = sorted.indexOf(selectedMonth);
    $('btnPrevMonth').disabled = i === sorted.length - 1;
    $('btnNextMonth').disabled = i === 0;
  }

  function renderChart(monthList) {
    const list = ofType(monthList, chartType);
    const total = sum(list);
    const shades = SHADES[document.documentElement.dataset.theme] || SHADES.light;
    markSegment('chartType', chartType);
    $('chartEmpty').textContent = 'Belum ada ' + TYPE_NAME[chartType].toLowerCase() + ' di bulan ini.';
    $('chartEmpty').hidden = total > 0;
    $('chartArea').hidden = total === 0;
    if (!total) return;

    const rows = CATEGORIES[chartType]
      .map((c) => ({ ...c, total: sum(list.filter((t) => t.category === c.id)) }))
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total)
      .map((r, i) => ({ ...r, color: shades[i] }));

    $('chartTotal').textContent = rupiah(total);
    $('legend').replaceChildren(...rows.map((r) => {
      const li = el('li');
      const dot = el('span', 'dot');
      dot.style.background = r.color;
      const pct = (r.total / total) * 100;
      li.append(dot, el('span', 'emoji', r.icon), el('span', 'name', r.name), el('span', 'value', rupiah(r.total)),
        el('span', 'pct', (pct < 1 ? '<1' : Math.round(pct)) + '%'));
      return li;
    }));

    if (!window.Chart) return; // daftar persentase tetap tampil
    // Gambar ulang grafik hanya kalau datanya atau warnanya berubah
    const signature = JSON.stringify(rows.map((r) => [r.id, r.total, r.color]));
    if (signature === chartSignature) return;
    chartSignature = signature;
    const data = {
      labels: rows.map((r) => r.name),
      datasets: [{ data: rows.map((r) => r.total), backgroundColor: rows.map((r) => r.color), borderWidth: 0, spacing: rows.length > 1 ? 3 : 0, borderRadius: 4 }]
    };
    if (chart) {
      chart.data = data;
      chart.update();
      return;
    }
    chart = new window.Chart($('categoryChart'), {
      type: 'doughnut',
      data,
      options: {
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: reducedMotion.matches ? 0 : 450 },
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => ' ' + rupiah(ctx.parsed) } }
        }
      }
    });
  }

  function renderHistory(monthList) {
    const query = $('search').value.trim().toLowerCase();
    markSegment('historyFilter', historyFilter);
    const list = monthList
      .filter((t) => historyFilter === 'all' || t.type === historyFilter)
      .filter((t) => !query || t.note.toLowerCase().includes(query))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

    const key = selectedMonth + '|' + historyFilter;
    const animate = key !== historyKey;
    if (animate) historyLimit = PAGE_SIZE;
    historyKey = key;

    $('searchInfo').hidden = !query;
    $('searchInfo').textContent = list.length + ' hasil · masuk ' + rupiah(sum(ofType(list, 'income'))) +
      ' · keluar ' + rupiah(sum(ofType(list, 'expense')));

    if (!list.length) {
      $('history').replaceChildren(el('div', 'empty', query ? 'Tidak ada catatan yang cocok.' : 'Belum ada transaksi. Tekan + untuk menambah.'));
      return;
    }

    const groups = new Map();
    list.forEach((t) => {
      if (!groups.has(t.date)) groups.set(t.date, []);
      groups.get(t.date).push(t);
    });

    const nodes = [];
    let shown = 0;
    groups.forEach((items, date) => {
      if (shown >= historyLimit) return;
      shown += items.length;
      const day = el('div', 'day' + (animate && nodes.length < 6 ? ' enter' : ''));
      day.style.animationDelay = nodes.length * 40 + 'ms';
      const head = el('div', 'day-head');
      head.append(el('span', '', dayLabel(date)), el('span', '', money(balance(items))));
      const box = el('div', 'day-list');
      items.forEach((t) => {
        const category = categoryOf(t.type, t.category);
        const row = el('button', 'item ' + t.type + (t.id === freshId ? ' fresh' : ''));
        row.type = 'button';
        const info = el('span', 'info');
        info.append(el('span', '', category.name), el('small', '', t.note || 'Tanpa catatan'));
        row.append(el('span', 'icon', category.icon), info, el('span', 'value', signed(t)));
        row.addEventListener('click', () => openForm(t));
        box.append(row);
      });
      day.append(head, box);
      nodes.push(day);
    });
    freshId = null;
    if (shown < list.length) {
      const more = el('button', 'btn more', 'Tampilkan lebih banyak');
      more.type = 'button';
      more.addEventListener('click', () => {
        historyLimit += PAGE_SIZE;
        renderHistory(monthList);
      });
      nodes.push(more);
    }
    $('history').replaceChildren(...nodes);
  }

  /* ---------- Sheet, dialog, toast ---------- */
  const isOpen = (id) => !$(id).hidden && !$(id).classList.contains('closing');
  const hideTimers = {};

  function show(id) {
    clearTimeout(hideTimers[id]);
    $(id).classList.remove('closing');
    $(id).hidden = false;
  }

  function hide(id) {
    if (!isOpen(id)) return;
    $(id).classList.add('closing');
    hideTimers[id] = setTimeout(() => {
      $(id).hidden = true;
      $(id).classList.remove('closing');
    }, 200);
  }

  function openSheet(id) {
    show(id);
    document.body.classList.add('locked');
  }

  function closeSheets() {
    clearTimeout(focusTimer);
    hide('formSheet');
    hide('dataSheet');
    document.body.classList.remove('locked');
    document.activeElement.blur();
  }

  let resolveDialog = null;
  function ask(title, text, buttons) {
    $('dialogTitle').textContent = title;
    $('dialogText').textContent = text;
    $('dialogButtons').replaceChildren(...buttons.concat({ label: 'Batal', value: null }).map((b) => {
      const button = el('button', 'btn ' + (b.style || ''), b.label);
      button.type = 'button';
      button.addEventListener('click', () => answer(b.value));
      return button;
    }));
    show('dialog');
    return new Promise((resolve) => { resolveDialog = resolve; });
  }

  function answer(value) {
    hide('dialog');
    if (resolveDialog) resolveDialog(value);
    resolveDialog = null;
  }

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    show('toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => hide('toast'), 3500);
  }

  /* ---------- Form ---------- */
  function selectCategory(id) {
    selectedCategory = id;
    picked[formType] = id;
    document.querySelectorAll('.cat').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === id)));
  }

  function setFormType(type, categoryId) {
    formType = type;
    markSegment('formType', type);
    $('formTitle').textContent = (editingId ? 'Edit ' : 'Tambah ') + TYPE_NAME[type];
    $('note').placeholder = type === 'income' ? 'mis. gaji bulanan' : 'mis. makan siang';
    $('categories').replaceChildren(...CATEGORIES[type].map((c) => {
      const button = el('button', 'cat');
      button.type = 'button';
      button.dataset.id = c.id;
      button.setAttribute('role', 'radio');
      button.append(el('span', 'emoji', c.icon), el('span', '', c.name));
      button.addEventListener('click', () => selectCategory(c.id));
      return button;
    }));
    selectCategory(categoryOf(type, categoryId || picked[type] || CATEGORIES[type][0].id).id);
  }

  let focusTimer;
  function openForm(transaction) {
    editingId = transaction ? transaction.id : null;
    picked = {};
    $('amount').value = transaction ? thousands(transaction.amount) : '';
    $('note').value = transaction ? transaction.note : '';
    $('date').value = transaction ? transaction.date : todayKey();
    $('btnDelete').hidden = !transaction;
    $('formError').hidden = true;
    if (transaction) setFormType(transaction.type, transaction.category);
    else setFormType('expense');
    openSheet('formSheet');
    // Keyboard dimunculkan setelah animasi selesai agar tidak patah-patah
    clearTimeout(focusTimer);
    if (!transaction) focusTimer = setTimeout(() => $('amount').focus(), 300);
  }

  // Format ribuan saat diketik tanpa membuat kursor loncat
  function formatAmountInput() {
    const input = $('amount');
    const digitsBeforeCursor = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
    const raw = input.value.replace(/\D/g, '');
    const digits = raw.replace(/^0+/, '').slice(0, MAX_DIGITS);
    input.value = digits ? thousands(digits) : '';

    let remaining = Math.max(0, digitsBeforeCursor - (raw.length - raw.replace(/^0+/, '').length));
    let position = 0;
    while (position < input.value.length && remaining > 0) {
      if (input.value[position] !== '.') remaining--;
      position++;
    }
    input.setSelectionRange(position, position);
  }

  function formError(message) {
    $('formError').textContent = message;
    $('formError').hidden = false;
  }

  let saving = false;
  async function saveForm(event) {
    event.preventDefault();
    if (saving || !isOpen('formSheet')) return;
    const amount = Number($('amount').value.replace(/\D/g, ''));
    const date = $('date').value;
    if (!amount) return formError('Nominal harus lebih dari 0.');
    if (!isValidDate(date)) return formError('Tanggal belum diisi.');

    saving = true;
    try {
      const old = transactions.find((t) => t.id === editingId);
      if (old && !(await ask('Simpan perubahan?', signed(old) + ' → ' + signed({ type: formType, amount }), [
        { label: 'Simpan', value: true, style: 'btn-primary' }
      ]))) return;

      const item = sanitize({
        id: old ? old.id : newId(),
        createdAt: old ? old.createdAt : Date.now(),
        type: formType,
        amount,
        date,
        category: selectedCategory,
        note: $('note').value.trim()
      });
      const list = old ? transactions.map((t) => (t.id === old.id ? item : t)) : transactions.concat(item);
      selectedMonth = date.slice(0, 7);
      freshId = item.id;
      if (commit(list)) {
        closeSheets();
        toast(old ? 'Perubahan disimpan' : TYPE_NAME[item.type] + ' dicatat');
      }
    } finally {
      saving = false;
    }
  }

  async function deleteCurrent() {
    const target = transactions.find((t) => t.id === editingId);
    if (!target) return;
    const ok = await ask('Hapus transaksi?', categoryOf(target.type, target.category).name + ' · ' + signed(target), [
      { label: 'Hapus', value: true, style: 'btn-danger' }
    ]);
    if (ok && commit(transactions.filter((t) => t.id !== target.id))) {
      closeSheets();
      toast('Transaksi dihapus');
    }
  }

  /* ---------- Export & Import ---------- */
  function buildJson() {
    return JSON.stringify({ app: 'catat-uang', version: 2, exportedAt: new Date().toISOString(), transactions }, null, 2);
  }

  function csvCell(value) {
    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; // cegah teks dibaca Excel sebagai rumus
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function buildCsv() {
    const rows = [['Tanggal', 'Jenis', 'Kategori', 'Nominal', 'Catatan']].concat(
      transactions.slice().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
        .map((t) => [t.date, TYPE_NAME[t.type], categoryOf(t.type, t.category).name, t.amount, t.note]));
    // BOM + titik koma: langsung rapi di Excel berbahasa Indonesia
    return '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
  }

  async function exportFile(extension, content, mimeType) {
    if (!transactions.length) return toast('Belum ada data untuk diexport.');
    const now = new Date();
    const name = 'catat-uang_' + todayKey() + '_' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.' + extension;

    if (!isNative) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      return;
    }

    const { Filesystem, Share } = plugins;
    const options = { data: content, encoding: 'utf8', recursive: true };
    let savedToDocuments = false;
    try {
      await Filesystem.writeFile({ ...options, path: 'CatatUang/' + name, directory: 'DOCUMENTS' });
      savedToDocuments = true;
      toast('Tersimpan di Documents/CatatUang/' + name);
    } catch (e) { /* sebagian HP menolak; lanjut ke menu Bagikan */ }

    try {
      const { uri } = await Filesystem.writeFile({ ...options, path: name, directory: 'CACHE' });
      await Share.share({ title: name, files: [uri], dialogTitle: 'Simpan atau kirim backup' });
    } catch (e) {
      if (!savedToDocuments) toast('Export belum selesai. Coba lagi dan pilih aplikasi tujuan.');
    }
  }

  async function importFile(file) {
    let incoming;
    let skipped;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('besar');
      const data = JSON.parse((await file.text()).replace(/^\ufeff/, ''));
      const list = Array.isArray(data) ? data : data.transactions;
      if (!Array.isArray(list)) throw new Error('format');
      incoming = list.map(sanitize).filter(Boolean);
      skipped = list.length - incoming.length;
    } catch (e) {
      return toast('File bukan backup JSON yang valid.');
    }
    if (!incoming.length) return toast('Tidak ada transaksi di file ini.');

    const info = incoming.length + ' transaksi ditemukan' + (skipped ? ', ' + skipped + ' dilewati karena tidak valid' : '') +
      '. Saat ini ada ' + transactions.length + ' transaksi di HP.';
    const mode = await ask('Pulihkan data', info, [
      { label: 'Gabungkan', value: 'merge', style: 'btn-primary' },
      { label: 'Ganti semua data', value: 'replace', style: 'btn-danger' }
    ]);
    if (!mode) return;

    const byId = new Map(mode === 'merge' ? transactions.map((t) => [t.id, t]) : []);
    incoming.forEach((t) => byId.set(t.id, t));
    if (commit([...byId.values()])) {
      closeSheets();
      toast('Data berhasil dipulihkan');
    }
  }

  /* ---------- Tema & fullscreen ---------- */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('btnTheme').textContent = theme === 'dark' ? '☀️' : '🌙';
    const styles = getComputedStyle(document.documentElement);
    const text = styles.getPropertyValue('--muted').trim();
    if (window.Chart) window.Chart.defaults.color = text;
    if (isNative && plugins.EdgeToEdge) {
      plugins.EdgeToEdge.setTheme({ dark: theme === 'dark', background: styles.getPropertyValue('--bg').trim() });
    }
  }

  function applyInsets(insets) {
    ['top', 'right', 'bottom', 'left'].forEach((side) => {
      document.documentElement.style.setProperty('--native-' + side, (insets[side] || 0) + 'px');
    });
  }

  function setupNative() {
    if (!isNative) return;
    if (plugins.EdgeToEdge) {
      plugins.EdgeToEdge.addListener('insetsChanged', applyInsets);
      plugins.EdgeToEdge.getInsets().then(applyInsets);
    }
    if (plugins.App) {
      plugins.App.addListener('backButton', () => {
        if (isOpen('dialog')) answer(null);
        else if (isOpen('formSheet') || isOpen('dataSheet')) closeSheets();
        else plugins.App.exitApp();
      });
    }
  }

  /* ---------- Mulai ---------- */
  function init() {
    onSegment('formType', (type) => setFormType(type));
    onSegment('chartType', (type) => { chartType = type; render(); });
    onSegment('historyFilter', (value) => { historyFilter = value; render(); });

    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(localStorage.getItem(THEME_KEY) || (systemDark ? 'dark' : 'light'));
    setupNative();
    transactions = load();

    $('btnTheme').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      const change = () => {
        applyTheme(next);
        if (chart) chart.options.animation = false;
        render(); // warna grafik mengikuti tema
        if (chart) chart.options.animation = { duration: reducedMotion.matches ? 0 : 450 };
      };
      if (document.startViewTransition && !reducedMotion.matches) document.startViewTransition(change);
      else change();
    });
    $('btnAdd').addEventListener('click', () => openForm(null));
    $('btnData').addEventListener('click', () => {
      $('dataInfo').textContent = transactions.length + ' transaksi tersimpan di HP ini.';
      openSheet('dataSheet');
    });
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));
    ['formSheet', 'dataSheet'].forEach((id) => $(id).addEventListener('click', (e) => {
      if (e.target.id === id) closeSheets();
    }));

    $('amount').addEventListener('input', formatAmountInput);
    $('form').addEventListener('submit', saveForm);
    $('btnDelete').addEventListener('click', deleteCurrent);

    $('monthFilter').addEventListener('change', (e) => { selectedMonth = e.target.value; render(); });
    const step = (offset) => {
      const options = [...$('monthFilter').options].map((o) => o.value); // terbaru -> terlama
      const next = options[options.indexOf(selectedMonth) + offset];
      if (next) { selectedMonth = next; render(); }
    };
    $('btnPrevMonth').addEventListener('click', () => step(1));
    $('btnNextMonth').addEventListener('click', () => step(-1));
    let searchTimer;
    $('search').addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        historyLimit = PAGE_SIZE;
        renderHistory(transactions.filter((t) => t.date.startsWith(selectedMonth)));
      }, 150);
    });

    $('btnExportJson').addEventListener('click', () => exportFile('json', buildJson(), 'application/json'));
    $('btnExportCsv').addEventListener('click', () => exportFile('csv', buildCsv(), 'text/csv;charset=utf-8'));
    $('btnImport').addEventListener('click', () => $('fileInput').click());
    $('fileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (file) importFile(file);
    });

    // Segarkan "Hari ini" saat aplikasi dibuka kembali di hari lain
    let lastDay = todayKey();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || lastDay === todayKey()) return;
      if (selectedMonth === lastDay.slice(0, 7)) selectedMonth = thisMonth();
      lastDay = todayKey();
      render();
    });

    render();
  }

  init();
})();
```

## 5. Konfigurasi native dan GitHub Actions

### `native/java/MainActivity.java`

```java
package com.pribadi.catatuang;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin lokal harus didaftarkan sebelum super.onCreate
        registerPlugin(EdgeToEdgePlugin.class);
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams params = window.getAttributes();
            params.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(params);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
    }
}
```

### `native/java/EdgeToEdgePlugin.java`

```java
package com.pribadi.catatuang;

import android.graphics.Color;
import android.view.View;
import android.view.Window;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Mengirim ukuran status bar / notch / navigation bar ke CSS (banyak WebView Android
 * tidak mengisi env(safe-area-inset-*) dengan benar), dan mengatur warna ikon sistem.
 */
@CapacitorPlugin(name = "EdgeToEdge")
public class EdgeToEdgePlugin extends Plugin {
    private float top, right, bottom, left;

    @Override
    public void load() {
        getActivity().runOnUiThread(() -> {
            View container = (View) getBridge().getWebView().getParent();
            ViewCompat.setOnApplyWindowInsetsListener(container, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                boolean keyboard = windowInsets.isVisible(WindowInsetsCompat.Type.ime());
                int keyboardHeight = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom;

                // Saat keyboard muncul, kecilkan WebView agar form tetap terlihat
                view.setPadding(0, 0, 0, keyboard ? keyboardHeight : 0);

                float density = view.getResources().getDisplayMetrics().density;
                top = bars.top / density;
                right = bars.right / density;
                bottom = keyboard ? 0 : bars.bottom / density;
                left = bars.left / density;
                notifyListeners("insetsChanged", currentInsets(), true);

                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(container);
        });
    }

    private JSObject currentInsets() {
        JSObject data = new JSObject();
        data.put("top", (double) top);
        data.put("right", (double) right);
        data.put("bottom", (double) bottom);
        data.put("left", (double) left);
        return data;
    }

    @PluginMethod
    public void getInsets(PluginCall call) {
        call.resolve(currentInsets());
    }

    @PluginMethod
    public void setTheme(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        String background = call.getString("background", dark ? "#050505" : "#f2f2f2");
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, window.getDecorView());
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
            ((View) getBridge().getWebView().getParent()).setBackgroundColor(Color.parseColor(background));
            call.resolve();
        });
    }
}
```

### `native/res/drawable/ic_app_foreground.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- dompet -->
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M34,36h36a6,6 0,0 1,6 6v2H38a2,2 0,0 0,0 4h40a2,2 0,0 1,2 2v22a6,6 0,0 1,-6 6H34a6,6 0,0 1,-6 -6V42a6,6 0,0 1,6 -6z" />
    <path
        android:fillColor="#0A0A0A"
        android:pathData="M68,61m-4,0a4,4 0,1 1,8 0a4,4 0,1 1,-8 0" />
</vector>
```

### `native/res/mipmap-anydpi-v26/ic_launcher.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_app_foreground" />
</adaptive-icon>
```

### `native/res/mipmap-anydpi-v26/ic_launcher_round.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_app_foreground" />
</adaptive-icon>
```

### `native/res/values/ic_launcher_background.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0A0A0A</color>
</resources>
```

### `.github/workflows/build-apk.yml`

```yaml
name: Build APK

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - name: Checkout
        uses: actions/checkout@v5

      - name: Setup Node.js 20
        uses: actions/setup-node@v5
        with:
          node-version: 20

      - name: Setup JDK 21
        uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 21
          cache: gradle
          cache-dependency-path: |
            package.json
            package-lock.json

      - name: Install dependensi
        run: npm ci

      - name: Siapkan vendor (Chart.js lokal)
        run: npm run prepare-vendor

      - name: Buat proyek Android
        run: if [ ! -d android ]; then npx cap add android; fi

      - name: Sinkronisasi Capacitor
        run: npx cap sync android

      - name: Terapkan konfigurasi native
        run: npm run apply-native

      - name: Rakit APK debug
        working-directory: android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug --no-daemon

      - name: Unggah APK
        uses: actions/upload-artifact@v6
        with:
          name: app-debug
          path: android/app/build/outputs/apk/debug/app-debug.apk
          if-no-files-found: error
```

## 6. Perintah terminal (CMD)

Syarat: Node.js 20 atau lebih baru, Git, dan akun GitHub. Android Studio tidak diperlukan.

Buat dulu repository **private** dan **kosong** (tanpa README) di https://github.com/new dengan nama `catat-uang`. Ekstrak ZIP, lalu buka CMD di folder hasil ekstrak:

```bat
cd catat-uang
npm install
npm run prepare-vendor
npx cap add android
npx cap sync android
npm run apply-native

git init
git add .
git commit -m "Catat Uang: lebih ringan dan beranimasi"
git branch -M main
git remote add origin https://github.com/USERNAME/catat-uang.git
git push -u origin main
```

Ganti `USERNAME` dengan nama akun GitHub Anda. Setelah push: tab **Actions** → **Build APK** → buka run terbaru → **Artifacts** → unduh `app-debug`, ekstrak, pasang `app-debug.apk` di HP (izinkan "instal dari sumber tidak dikenal").

Kalau nanti mengubah kode:

```bat
git add .
git commit -m "Perbarui aplikasi"
git push
```
