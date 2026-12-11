const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const androidMain = path.join(root, 'android', 'app', 'src', 'main');
const manifestPath = path.join(androidMain, 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.log('android/ folder not found yet, skipping AndroidManifest patch.');
  process.exit(0);
}

let manifest = fs.readFileSync(manifestPath, 'utf8');

// 1. Ensure CAMERA permission
if (!manifest.includes('android.permission.CAMERA')) {
  manifest = manifest.replace(
    '<application',
    '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n\n    <application'
  );
  console.log('[PATCH] Added CAMERA permission to AndroidManifest.xml');
}

// 2. Ensure FileProvider xml/file_paths.xml exists
const xmlDir = path.join(androidMain, 'res', 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const filePathsXml = path.join(xmlDir, 'file_paths.xml');
if (!fs.existsSync(filePathsXml)) {
  fs.writeFileSync(filePathsXml, `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="my_cache_files" path="." />
    <files-path name="my_files" path="." />
    <external-path name="my_external_files" path="." />
</paths>
`, 'utf8');
  console.log('[PATCH] Created res/xml/file_paths.xml');
}

if (!manifest.includes('androidx.core.content.FileProvider')) {
  manifest = manifest.replace(
    '</application>',
    `        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>`
  );
  console.log('[PATCH] Added FileProvider to AndroidManifest.xml');
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// 3. Copy logo.png to mipmap-* launcher icons if present
const logoSrc = path.join(root, 'logo.png');
if (fs.existsSync(logoSrc)) {
  const resDir = path.join(androidMain, 'res');
  for (const dir of fs.readdirSync(resDir)) {
    if (dir.startsWith('mipmap-')) {
      const targetDir = path.join(resDir, dir);
      for (const iconName of ['ic_launcher.png', 'ic_launcher_round.png']) {
        const iconPath = path.join(targetDir, iconName);
        if (fs.existsSync(iconPath)) {
          fs.copyFileSync(logoSrc, iconPath);
        }
      }
    }
  }
  console.log('[PATCH] Updated Android launcher icons with logo.png');
}
