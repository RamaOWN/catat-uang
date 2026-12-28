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
