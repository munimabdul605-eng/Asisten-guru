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

// 3. Configure Adaptive Icon (API 26+) & Legacy Launcher Icons using logo-dark.png + icon-512.png (black logo on solid white)
const logoDarkSrc = path.join(root, 'logo-dark.png');
const icon512Src = path.join(root, 'icon-512.png');
const logoSrc = fs.existsSync(logoDarkSrc) ? logoDarkSrc : path.join(root, 'logo.png');
const legacyIconSrc = fs.existsSync(icon512Src) ? icon512Src : logoSrc;
if (fs.existsSync(logoSrc)) {
  const resDir = path.join(androidMain, 'res');

  // 3a. Copy logo-dark.png to drawable/app_logo_mark.png
  const drawableDir = path.join(resDir, 'drawable');
  fs.mkdirSync(drawableDir, { recursive: true });
  fs.copyFileSync(logoSrc, path.join(drawableDir, 'app_logo_mark.png'));

  // 3b. Remove default Capacitor ic_launcher_foreground.xml if present
  for (const sub of ['drawable', 'drawable-v24']) {
    const oldFg = path.join(resDir, sub, 'ic_launcher_foreground.xml');
    if (fs.existsSync(oldFg)) fs.unlinkSync(oldFg);
  }

  // 3c. Background color (#FFFFFF solid white) matching black logo-dark.png contrast
  const valuesDir = path.join(resDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(path.join(valuesDir, 'ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FFFFFF</color>
</resources>
`, 'utf8');

  // 3d. Safe-zone inset (20%) for Adaptive Icon foreground
  fs.writeFileSync(path.join(drawableDir, 'ic_launcher_foreground_inset.xml'), `<?xml version="1.0" encoding="utf-8"?>
<inset xmlns:android="http://schemas.android.com/apk/res/android"
    android:drawable="@drawable/app_logo_mark"
    android:insetLeft="20%"
    android:insetTop="20%"
    android:insetRight="20%"
    android:insetBottom="20%" />
`, 'utf8');

  // 3e. Adaptive Icon XMLs (mipmap-anydpi-v26)
  const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground_inset" />
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');

  // 3f. Legacy mipmap-* PNG fallback icons
  for (const dir of fs.readdirSync(resDir)) {
    if (dir.startsWith('mipmap-') && dir !== 'mipmap-anydpi-v26') {
      const targetDir = path.join(resDir, dir);
      for (const iconName of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        const iconPath = path.join(targetDir, iconName);
        if (fs.existsSync(iconPath)) {
          fs.copyFileSync(legacyIconSrc, iconPath);
        }
      }
    }
  }
  console.log('[PATCH] Configured Adaptive & Legacy Android launcher icons with logo-dark.png & icon-512.png');

  // 4. Replace default Capacitor splash screens with clean white branded splash
  for (const dir of fs.readdirSync(resDir)) {
    if (dir.startsWith('drawable')) {
      const oldSplash = path.join(resDir, dir, 'splash.png');
      if (fs.existsSync(oldSplash)) fs.unlinkSync(oldSplash);
    }
  }
  const splashXml = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@android:color/white" />
    <item>
        <shape android:shape="rectangle">
            <solid android:color="#FFFFFF" />
        </shape>
    </item>
    <item android:width="76dp" android:height="76dp" android:gravity="center" android:drawable="@drawable/app_logo_mark" />
</layer-list>
`;
  fs.writeFileSync(path.join(drawableDir, 'splash.xml'), splashXml, 'utf8');
  console.log('[PATCH] Configured clean branded Android splash screen');
}

// 5. Patch MainActivity.java to implement ModifiedMainActivityForSocialLoginPlugin (required for Google Drive scopes)
const mainActivityPath = path.join(androidMain, 'java', 'id', 'asistenguru', 'app', 'MainActivity.java');
fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
const mainActivityJava = `package id.asistenguru.app;

import android.content.Intent;
import android.util.Log;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN && requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            PluginHandle pluginHandle = getBridge().getPlugin("SocialLogin");
            if (pluginHandle == null) {
                Log.i("Google Activity Result", "SocialLogin login handle is null");
                return;
            }
            Plugin plugin = pluginHandle.getInstance();
            if (!(plugin instanceof SocialLoginPlugin)) {
                Log.i("Google Activity Result", "SocialLogin plugin instance is not SocialLoginPlugin");
                return;
            }
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
}
`;
fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
console.log('[PATCH] Patched MainActivity.java for SocialLoginPlugin Google Drive scopes');

// 6. Sync Android versionCode and versionName in build.gradle with APP_VERSION in index.html
let appVersion = '1.0.0';
const indexHtmlPath = path.join(root, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  const htmlContent = fs.readFileSync(indexHtmlPath, 'utf8');
  const m = htmlContent.match(/const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  if (m && m[1]) appVersion = m[1].trim();
} else {
  const pkgPath = path.join(root, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg && pkg.version) appVersion = String(pkg.version).trim();
    } catch (e) {}
  }
}
const verParts = appVersion.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
const versionCode = (verParts[0] || 0) * 10000 + (verParts[1] || 0) * 100 + (verParts[2] || 0);
const buildGradlePath = path.join(root, 'android', 'app', 'build.gradle');
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  gradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
    .replace(/versionName\s+["'][^"']+["']/, `versionName "${appVersion}"`);
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
  console.log(`[PATCH] Synced build.gradle versionCode=${versionCode}, versionName="${appVersion}"`);
}
