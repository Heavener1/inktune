import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const overlayDir = path.join(rootDir, "src-tauri", "android-overlay");
const androidRoot = path.join(rootDir, "src-tauri", "gen", "android");
const appMainDir = path.join(androidRoot, "app", "src", "main");
const pkgDir = path.join(appMainDir, "java", "com", "heavener", "inktune");

if (!fs.existsSync(androidRoot)) {
  console.error(
    "[android-overlay] src-tauri/gen/android does not exist. Run `npx tauri android init --ci` first.",
  );
  process.exit(1);
}

// 1. Copy custom MainActivity.kt and MediaNotificationListenerService.kt
fs.mkdirSync(pkgDir, { recursive: true });
for (const fileName of [
  "MainActivity.kt",
  "MediaNotificationListenerService.kt",
]) {
  const src = path.join(overlayDir, fileName);
  const dst = path.join(pkgDir, fileName);
  fs.copyFileSync(src, dst);
  console.log(`[android-overlay] Synced ${path.relative(rootDir, dst)}`);
}

// 2. Patch AndroidManifest.xml idempotently to declare MediaNotificationListenerService
const manifestPath = path.join(appMainDir, "AndroidManifest.xml");
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, "utf8");
  const serviceSnippet = `
        <service
            android:name=".MediaNotificationListenerService"
            android:label="InkTune 媒体伴读同步"
            android:exported="true"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>`;

  if (!manifest.includes("MediaNotificationListenerService")) {
    manifest = manifest.replace(
      "</application>",
      `${serviceSnippet}\n    </application>`,
    );
    fs.writeFileSync(manifestPath, manifest, "utf8");
    console.log(
      "[android-overlay] Patched AndroidManifest.xml with MediaNotificationListenerService",
    );
  } else {
    console.log(
      "[android-overlay] AndroidManifest.xml already contains MediaNotificationListenerService",
    );
  }
}

// 3. Ensure ProGuard / R8 keeps @JavascriptInterface methods and NotificationListenerService
const proguardPath = path.join(androidRoot, "app", "proguard-rules.pro");
const proguardSnippet = `
# InkTune Android JavascriptInterface & Media Notification Listener
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.heavener.inktune.MainActivity$** { *; }
-keep class com.heavener.inktune.MediaNotificationListenerService { *; }
`;

const existingProguard = fs.existsSync(proguardPath)
  ? fs.readFileSync(proguardPath, "utf8")
  : "";
if (!existingProguard.includes("InkTune Android JavascriptInterface")) {
  fs.writeFileSync(proguardPath, existingProguard + proguardSnippet, "utf8");
  console.log("[android-overlay] Updated app/proguard-rules.pro");
}
