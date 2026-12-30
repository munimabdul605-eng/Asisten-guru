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

// 1. Ensure CAMERA & legacy storage permissions
if (!manifest.includes('android.permission.CAMERA')) {
  manifest = manifest.replace(
    '<application',
    '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n\n    <application'
  );
  console.log('[PATCH] Added CAMERA permission to AndroidManifest.xml');
}
if (!manifest.includes('android.permission.READ_EXTERNAL_STORAGE')) {
  manifest = manifest.replace(
    '<application',
    '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />\n    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />\n    <application'
  );
  console.log('[PATCH] Added legacy storage permissions to AndroidManifest.xml');
}
if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
  manifest = manifest.replace(
    '<application',
    '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application'
  );
  console.log('[PATCH] Added REQUEST_INSTALL_PACKAGES permission to AndroidManifest.xml');
}

// 2. Ensure FileProvider xml/file_paths.xml exists
const xmlDir = path.join(androidMain, 'res', 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const filePathsXml = path.join(xmlDir, 'file_paths.xml');
if (!fs.existsSync(filePathsXml)) {
  fs.writeFileSync(filePathsXml, `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="my_cache_files" path="." />
    <cache-path name="apk_updates" path="updates/" />
    <files-path name="my_files" path="." />
    <external-path name="my_external_files" path="." />
</paths>
`, 'utf8');
  console.log('[PATCH] Created res/xml/file_paths.xml');
} else {
  let fpContent = fs.readFileSync(filePathsXml, 'utf8');
  if (!fpContent.includes('path="updates/"') && fpContent.includes('</paths>')) {
    fpContent = fpContent.replace(
      '</paths>',
      '    <cache-path name="apk_updates" path="updates/" />\n</paths>'
    );
    fs.writeFileSync(filePathsXml, fpContent, 'utf8');
    console.log('[PATCH] Added apk_updates cache path to res/xml/file_paths.xml');
  }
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

// 5. Sync Android versionCode and versionName in build.gradle with APP_VERSION in index.html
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
const versionCode = (verParts[0] || 0) * 100000 + (verParts[1] || 0) * 1000 + (verParts[2] || 0);
const buildGradlePath = path.join(root, 'android', 'app', 'build.gradle');
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  gradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
    .replace(/versionName\s+["'][^"']+["']/, `versionName "${appVersion}"`);
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
  console.log(`[PATCH] Synced build.gradle versionCode=${versionCode}, versionName="${appVersion}"`);
}

// 6. Generate native AppUpdaterPlugin.java & register it in MainActivity.java
const javaPkgDir = path.join(androidMain, 'java', 'id', 'asistenguru', 'app');
fs.mkdirSync(javaPkgDir, { recursive: true });

const appUpdaterJava = `package id.asistenguru.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final String DEFAULT_RELEASES_URL =
        "https://api.github.com/repos/munimabdul605-eng/Asisten-guru/releases/latest";
    private static final int MAX_REDIRECTS = 6;
    private static final String[] ALLOWED_HOSTS = new String[] {
        "github.com",
        "api.github.com",
        "objects.githubusercontent.com",
        "github-releases.githubusercontent.com",
        "release-assets.githubusercontent.com"
    };
    private static final Pattern SHA256_BODY_PATTERN =
        Pattern.compile("(?im)^\\\\s*SHA256\\\\s*:\\\\s*${'`'}?([a-fA-F0-9]{64})${'`'}?");

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloadInProgress = new AtomicBoolean(false);
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);

    private volatile String pendingInstallApkPath = null;
    private volatile boolean waitingUnknownSourcesPermission = false;

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasInstallPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void checkLatest(PluginCall call) {
        final String apiUrl = DEFAULT_RELEASES_URL;
        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String currentVersion = getInstalledVersionName();
                conn = openValidatedConnection(apiUrl, true, currentVersion);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    call.reject("Gagal memeriksa rilis GitHub (HTTP " + status + ").");
                    return;
                }
                String bodyText = readStreamUtf8(conn.getInputStream());
                JSONObject json = new JSONObject(bodyText);
                String tagName = json.optString("tag_name", "").trim();
                String latestVersion = tagName.replaceFirst("^[vV]", "");
                if (latestVersion.isEmpty()) {
                    call.reject("Tag versi rilis tidak ditemukan.");
                    return;
                }
                String releaseNotes = json.optString("body", "").trim();
                String htmlUrl = json.optString("html_url", "").trim();

                String apkUrl = "";
                long apkSize = 0L;
                String expectedSha256 = "";
                JSONArray assets = json.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject asset = assets.optJSONObject(i);
                        if (asset == null) continue;
                        String assetName = asset.optString("name", "").toLowerCase(Locale.US);
                        if (assetName.endsWith(".apk")) {
                            String candidate = asset.optString("browser_download_url", "").trim();
                            if (isAllowedGithubHttpsUrl(candidate)) {
                                apkUrl = candidate;
                                apkSize = asset.optLong("size", 0L);
                                String digest = asset.optString("digest", "").trim();
                                if (digest.toLowerCase(Locale.US).startsWith("sha256:")) {
                                    expectedSha256 = digest.substring(7).trim();
                                }
                                break;
                            }
                        }
                    }
                }
                if (expectedSha256.isEmpty() && !releaseNotes.isEmpty()) {
                    Matcher m = SHA256_BODY_PATTERN.matcher(releaseNotes);
                    if (m.find()) {
                        expectedSha256 = m.group(1).toLowerCase(Locale.US);
                    }
                }

                JSObject result = new JSObject();
                result.put("currentVersion", currentVersion);
                result.put("latestVersion", latestVersion);
                result.put("tagName", tagName);
                result.put("updateAvailable", compareVersions(latestVersion, currentVersion) > 0);
                result.put("apkUrl", apkUrl);
                result.put("apkSize", apkSize);
                result.put("expectedSha256", expectedSha256);
                result.put("releaseNotes", releaseNotes);
                result.put("htmlUrl", htmlUrl);
                call.resolve(result);
            } catch (Exception ex) {
                call.reject("Gagal memeriksa update: " + ex.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        final String apkUrl = call.getString("apkUrl", "").trim();
        final String versionRaw = call.getString("version", "latest").trim();
        final String expectedSha = call.getString("expectedSha256", "").trim().toLowerCase(Locale.US);

        if (!isAllowedGithubHttpsUrl(apkUrl)) {
            call.reject("URL unduhan APK tidak diizinkan.");
            return;
        }
        if (!downloadInProgress.compareAndSet(false, true)) {
            call.reject("Unduhan update sedang berlangsung.");
            return;
        }
        cancelRequested.set(false);

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File partFile = null;
            try {
                File updatesDir = getUpdatesDir();
                cleanupOldApks(updatesDir);

                String safeVersion = versionRaw.replaceAll("[^a-zA-Z0-9._-]", "");
                if (safeVersion.isEmpty()) safeVersion = "latest";
                File finalApk = new File(updatesDir, "AsistenGuru-" + safeVersion + ".apk");
                partFile = new File(updatesDir, "AsistenGuru-" + safeVersion + ".apk.part");
                if (partFile.exists()) partFile.delete();

                String currentVer = getInstalledVersionName();
                conn = openValidatedConnection(apkUrl, false, currentVer);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    call.reject("Gagal mengunduh APK (HTTP " + status + ").");
                    return;
                }

                long totalBytes = parseContentLengthHeader(conn.getHeaderField("Content-Length"));
                long downloaded = 0L;
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                long lastEmitAt = 0L;

                try (InputStream in = new BufferedInputStream(conn.getInputStream(), 16384);
                     FileOutputStream out = new FileOutputStream(partFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelRequested.get()) {
                            throw new InterruptedException("Unduhan dibatalkan oleh pengguna.");
                        }
                        out.write(buffer, 0, read);
                        md.update(buffer, 0, read);
                        downloaded += read;

                        long now = System.currentTimeMillis();
                        if (now - lastEmitAt >= 120L || (totalBytes > 0 && downloaded >= totalBytes)) {
                            lastEmitAt = now;
                            emitProgress(downloaded, totalBytes, "downloading");
                        }
                    }
                    out.flush();
                }

                if (totalBytes > 0 && downloaded != totalBytes) {
                    throw new IllegalStateException("Ukuran file unduhan tidak lengkap.");
                }

                String actualSha = bytesToHex(md.digest());
                if (!expectedSha.isEmpty() && expectedSha.matches("^[a-f0-9]{64}$") && !actualSha.equalsIgnoreCase(expectedSha)) {
                    throw new SecurityException("Verifikasi SHA-256 APK tidak cocok.");
                }

                if (finalApk.exists() && !finalApk.delete()) {
                    throw new IllegalStateException("Gagal mengganti file APK sementara.");
                }
                if (!partFile.renameTo(finalApk)) {
                    throw new IllegalStateException("Gagal menyimpan file APK selesai.");
                }

                emitProgress(downloaded, totalBytes > 0 ? totalBytes : downloaded, "ready");
                JSObject result = new JSObject();
                result.put("apkPath", finalApk.getCanonicalPath());
                result.put("version", versionRaw);
                result.put("sha256", actualSha);
                result.put("bytesDownloaded", downloaded);
                call.resolve(result);
            } catch (InterruptedException ex) {
                if (partFile != null && partFile.exists()) partFile.delete();
                call.reject("Unduhan dibatalkan.");
            } catch (Exception ex) {
                if (partFile != null && partFile.exists()) partFile.delete();
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Gagal mengunduh APK.");
            } finally {
                if (conn != null) conn.disconnect();
                downloadInProgress.set(false);
            }
        });
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelRequested.set(true);
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String apkPath = call.getString("apkPath", "").trim();
        if (apkPath.isEmpty()) {
            call.reject("Path file APK kosong.");
            return;
        }
        try {
            File updatesDir = getUpdatesDir().getCanonicalFile();
            File apkFile = new File(apkPath).getCanonicalFile();
            String prefix = updatesDir.getPath() + File.separator;
            if (!apkFile.getPath().startsWith(prefix) || !apkFile.getName().endsWith(".apk") || !apkFile.exists()) {
                call.reject("File APK update tidak valid atau sudah terhapus.");
                return;
            }

            if (!hasInstallPermission()) {
                pendingInstallApkPath = apkFile.getPath();
                waitingUnknownSourcesPermission = true;
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                startExternalIntent(permIntent);

                JSObject ret = new JSObject();
                ret.put("started", false);
                ret.put("permissionRequired", true);
                call.resolve(ret);
                return;
            }

            pendingInstallApkPath = null;
            waitingUnknownSourcesPermission = false;
            launchPackageInstaller(apkFile);

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("permissionRequired", false);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Gagal membuka installer APK: " + ex.getMessage());
        }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (!waitingUnknownSourcesPermission || pendingInstallApkPath == null) return;

        waitingUnknownSourcesPermission = false;
        String targetPath = pendingInstallApkPath;
        JSObject eventData = new JSObject();
        if (!hasInstallPermission()) {
            eventData.put("started", false);
            eventData.put("permissionDenied", true);
            notifyListeners("updateInstallLaunched", eventData);
            return;
        }

        try {
            File updatesDir = getUpdatesDir().getCanonicalFile();
            File apkFile = new File(targetPath).getCanonicalFile();
            String prefix = updatesDir.getPath() + File.separator;
            if (apkFile.getPath().startsWith(prefix) && apkFile.exists()) {
                pendingInstallApkPath = null;
                launchPackageInstaller(apkFile);
                eventData.put("started", true);
                eventData.put("apkPath", apkFile.getPath());
                notifyListeners("updateInstallLaunched", eventData);
            } else {
                eventData.put("started", false);
                eventData.put("error", "File APK tidak ditemukan setelah izin diberikan.");
                notifyListeners("updateInstallLaunched", eventData);
            }
        } catch (Exception ex) {
            eventData.put("started", false);
            eventData.put("error", ex.getMessage());
            notifyListeners("updateInstallLaunched", eventData);
        }
    }

    @Override
    protected void handleOnDestroy() {
        cancelRequested.set(true);
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private boolean hasInstallPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void launchPackageInstaller(File apkFile) {
        Context ctx = getContext();
        Uri contentUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        startExternalIntent(installIntent);
    }

    private void startExternalIntent(Intent intent) {
        Activity act = getActivity();
        if (act != null && !act.isFinishing()) {
            act.startActivity(intent);
        } else {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
    }

    private File getUpdatesDir() {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private void cleanupOldApks(File updatesDir) {
        File[] files = updatesDir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isFile() && (f.getName().endsWith(".apk") || f.getName().endsWith(".part"))) {
                f.delete();
            }
        }
    }

    private void emitProgress(long downloaded, long total, String stage) {
        JSObject data = new JSObject();
        data.put("downloadedBytes", downloaded);
        data.put("totalBytes", total);
        int percent = total > 0 ? (int) Math.min(100L, (downloaded * 100L) / total) : -1;
        data.put("percent", percent);
        data.put("stage", stage);
        notifyListeners("updateProgress", data);
    }

    private HttpURLConnection openValidatedConnection(String startUrl, boolean isApi, String currentVer) throws Exception {
        String currentUrl = startUrl;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            if (!isAllowedGithubHttpsUrl(currentUrl)) {
                throw new SecurityException("Redirect menuju host tidak diizinkan.");
            }
            URL url = new URL(currentUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(isApi ? 15000 : 120000);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "AsistenGuru-Android/" + currentVer);
            if (isApi) {
                conn.setRequestProperty("Accept", "application/vnd.github+json");
            }

            int status = conn.getResponseCode();
            if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IllegalStateException("Header Location redirect kosong.");
                }
                currentUrl = new URL(url, location.trim()).toString();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("Terlalu banyak redirect saat mengunduh update.");
    }

    private boolean isAllowedGithubHttpsUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URL url = new URL(rawUrl.trim());
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost();
            if (host == null || host.isEmpty()) return false;
            String lower = host.toLowerCase(Locale.US);
            for (String allowed : ALLOWED_HOSTS) {
                if (lower.equals(allowed) || lower.endsWith("." + allowed)) {
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    private String getInstalledVersionName() {
        try {
            PackageInfo pInfo = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            return pInfo.versionName != null ? pInfo.versionName : "0.0.0";
        } catch (Exception e) {
            return "0.0.0";
        }
    }

    private static int compareVersions(String a, String b) {
        String[] pa = String.valueOf(a).replaceFirst("^[vV]", "").split("[^0-9]+");
        String[] pb = String.valueOf(b).replaceFirst("^[vV]", "").split("[^0-9]+");
        int maxLen = Math.max(pa.length, pb.length);
        for (int i = 0; i < maxLen; i++) {
            int na = (i < pa.length && !pa[i].isEmpty()) ? parseIntSafe(pa[i]) : 0;
            int nb = (i < pb.length && !pb[i].isEmpty()) ? parseIntSafe(pb[i]) : 0;
            if (na != nb) return na > nb ? 1 : -1;
        }
        return 0;
    }

    private static int parseIntSafe(String s) {
        try {
            return Integer.parseInt(s);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static long parseContentLengthHeader(String raw) {
        if (raw == null || raw.trim().isEmpty()) return -1L;
        try {
            long v = Long.parseLong(raw.trim());
            return v > 0L ? v : -1L;
        } catch (NumberFormatException e) {
            return -1L;
        }
    }

    private static String readStreamUtf8(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        return out.toString(StandardCharsets.UTF_8.name());
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'AppUpdaterPlugin.java'), appUpdaterJava, 'utf8');
console.log('[PATCH] Generated AppUpdaterPlugin.java');

const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  let mainActivity = fs.readFileSync(mainActivityPath, 'utf8');
  if (!mainActivity.includes('AppUpdaterPlugin.class')) {
    if (mainActivity.includes('super.onCreate(savedInstanceState)')) {
      mainActivity = mainActivity.replace(
        'super.onCreate(savedInstanceState);',
        'registerPlugin(AppUpdaterPlugin.class);\n        super.onCreate(savedInstanceState);'
      );
    } else {
      mainActivity = `package id.asistenguru.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
    }
    fs.writeFileSync(mainActivityPath, mainActivity, 'utf8');
    console.log('[PATCH] Registered AppUpdaterPlugin in MainActivity.java');
  }
}
