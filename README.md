# Glanced

React Native **Android** app for a short task queue with a **home screen widget**: the widget shows your **top task**; **tap the widget** to mark it done and show the next one. Manage tasks in the app (add, edit, reorder, remove).

Inspired by [One Task](https://sindresorhus.com/one-task) and [One Thing](https://sindresorhus.com/one-thing).

## Requirements

- Node.js **25+** (aggressive stack; satisfies [React Native 0.85 engines](https://www.npmjs.com/package/react-native))
- **JDK 21** (Temurin recommended) and Android SDK (Android Studio) for local Android builds
- **Gradle 9.5.0** + **Kotlin 2.3.20** — Gradle 9.5 bundles Kotlin 2.3; Meta’s `@react-native/gradle-plugin` still pins Kotlin **2.1.20**, which cannot compile against that stdlib. We **`patch-package`** the plugin to Kotlin **2.3.20** and set `KotlinCompile` **`apiVersion`** to **2.2** (Kotlin 2.3 rejects 1.8; 1.9 is deprecated). See `patches/` + `postinstall`. Remove the patch after a future RN release aligns versions.
- **ESLint 8** (pinned): `@react-native/eslint-config@0.85`’s Flow plugin is not compatible with ESLint 9 yet

## Run locally

The Gradle plugin patch also upgrades Foojay's toolchain resolver to **1.0.0**.
The upstream **0.5.0** resolver references `JvmVendorSpec.IBM_SEMERU`, removed
in Gradle 9, and fails before Android configuration on a fresh installation.

```bash
npm install
npm start
# other terminal:
npm run android
```

After installing, long-press the home screen → **Widgets** → add **Glanced**.

### Standalone APK for sideloading

With `JAVA_HOME` and `ANDROID_HOME` set, run from `android/`:

```bash
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. It includes
the JavaScript bundle and works without Metro. Release builds require
`ANDROID_KEYSTORE_PATH`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and
`ANDROID_KEY_PASSWORD`; they fail when credentials are missing. Debug builds
still use the debug key. Keep the production key for all future updates.

The Private 1Password vault contains **Glanced Android production signing**
(credentials) and **Glanced Android production keystore** (PKCS12 document).
Retrieve the document to a temporary local file, set `ANDROID_KEYSTORE_PATH`,
and use `op run` with these references:

```text
ANDROID_STORE_PASSWORD=op://Private/Glanced Android production signing/password
ANDROID_KEY_ALIAS=op://Private/Glanced Android production signing/key alias
ANDROID_KEY_PASSWORD=op://Private/Glanced Android production signing/key password
```

The package remains `com.glanced`. The initial test-signed APK must be
uninstalled before installing a production-signed build, removing local tasks.

## Data & widget

Tasks are stored in app `SharedPreferences` as JSON so the **widget and app stay in sync** (including completions from the widget). When the queue is empty, tapping the widget opens the app.

Tap **Edit** on a task to change its title, then **Save** or **Cancel**. Editing keeps the task's position in the queue and updates the widget when editing the top task. Task changes appear after storage confirms the save; if a save fails, your input stays available to retry. If loading fails, tap **Retry loading tasks** before making changes.

## CI / Play release

GitHub Actions (`.github/workflows/ci.yml`) runs lint, tests, and `assembleDebug` on every PR to `main`.

**Signed APK and AAB** (`.github/workflows/release-android.yml`): trigger manually (**Actions → Release Android**) or push a tag `v*`. These **repository secrets** provide signing:

| Secret | Description |
|--------|-------------|
| `ANDROID_KEYSTORE_BASE64` | Base64 of your Play **upload** keystore file (`.jks` / `.keystore`) |
| `ANDROID_STORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

Create an upload keystore and enable [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9849410). Bump `versionCode` / `versionName` in `android/app/build.gradle` before each Play submission.

## iOS

This MVP targets **Google Play** (Android). An App Store build would need a separate macOS/Xcode workflow and an iOS app target.

---

MIT (match your license as needed).
