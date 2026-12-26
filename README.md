# Glanced

React Native Android app and home screen widget for Analog-style task cards: a fresh **Today** card each day, plus running **Next** and **Someday** cards, with an archive of past days. Data lives on the device and syncs through [glanced-api](https://github.com/icco/glanced-api).

## Usage

- Each card has 10 lines. Tap a line to edit it, tap its dot to cycle to do, in progress, and done, and long-press for delegated, move, or delete.
- Tap the three dots on a Today card to rate the day.
- On a new day, the app offers to carry over unfinished lines from the last Today card.
- Add the widget: long-press the home screen, then Widgets, then Glanced. Switch cards with its tabs, tap a dot to check off a line, and tap a line or + to open the app.
- To sync, open Settings (the gear), and sign in with an account created by `glanced-api user create`. Without an account, everything stays on the device.
- Settings also holds daily reminders: pick a time, type a label such as "Write a post", and tap Add to get a notification at that time every day. Reminders stay on the device and are scheduled with [expo-notifications](https://docs.expo.dev/versions/latest/sdk/notifications/).
- Settings also links to Help, which explains every symbol and button, and About, which shows the version and open source licenses.
- After changing dependencies, run `pnpm licenses:js` and `cd android && ./gradlew :app:exportLibraryDefinitions` to regenerate `src/about/`. CI fails when those files are stale.

## Requirements

- Node.js **26** (satisfies [React Native 0.85 engines](https://www.npmjs.com/package/react-native))
- pnpm **12.31.0**, pinned by `packageManager` in `package.json`; Node 25+ no longer bundles Corepack, so run `npm install -g corepack && corepack enable`
- **JDK 21** (Temurin recommended) and Android SDK (Android Studio) for local Android builds
- **Gradle 9.3.1** + **Kotlin 2.1.20**, the versions React Native 0.85 and Expo SDK 56 are released against. Expo's Gradle plugin is built with Kotlin 2.1.20 and does not compile on Gradle 9.5, which bundles Kotlin 2.3.
- **ESLint 10** with a flat config (`eslint.config.mjs`): typescript-eslint type-checked rules, `@eslint-react`, and `eslint-plugin-react-hooks`

## Run locally

`patches/` upgrades Foojay's toolchain resolver in `@react-native/gradle-plugin` to **1.0.0**. The upstream **0.5.0** resolver references `JvmVendorSpec.IBM_SEMERU`, removed in Gradle 9, and fails before Android configuration on a fresh installation. Remove the patch once a React Native release ships the newer resolver.

```bash
npm install -g corepack
corepack enable
pnpm install
pnpm start
# other terminal:
pnpm android
```

After installing, long-press the home screen, then **Widgets**, then add **Glanced**.

### Standalone APK for sideloading

With `JAVA_HOME` and `ANDROID_HOME` set, run from `android/`:

```bash
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. It includes the JavaScript bundle and works without Metro. Release builds require `ANDROID_KEYSTORE_PATH`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`; they fail when credentials are missing. Debug builds still use the debug key. Keep the production key for all future updates.

The Private 1Password vault contains **Glanced Android production signing** (credentials) and **Glanced Android production keystore** (PKCS12 document). Retrieve the document to a temporary local file, set `ANDROID_KEYSTORE_PATH`, and use `op run` with these references:

```text
ANDROID_STORE_PASSWORD=op://Private/Glanced Android production signing/password
ANDROID_KEY_ALIAS=op://Private/Glanced Android production signing/key alias
ANDROID_KEY_PASSWORD=op://Private/Glanced Android production signing/key password
```

The package is `com.timeclimbers.glanced`. The initial test-signed APK must be uninstalled before installing a production-signed build, removing local tasks.

## Data & widget

Cards and lines live in a SQLite database, `glanced.db` (`android/app/src/main/java/com/timeclimbers/glanced/GlancedDb.kt`, schema in `android/app/src/main/assets/schema.sql`). The app reaches it through the `NativeGlanced` TurboModule (`specs/NativeGlanced.ts`) and the widget reads and writes it directly, so changes from either side show up in the other.

## CI / Play release

GitHub Actions (`.github/workflows/ci.yml`) runs lint, Jest tests, the license freshness check, Kotlin unit tests, and `assembleDebug` on every PR to `main`.

**Signed APK and AAB** (`.github/workflows/release.yml`): runs daily and on demand, and uses semantic-release to publish a GitHub release whenever `main` has new commits. These **repository secrets** provide signing:

| Secret | Description |
|--------|-------------|
| `ANDROID_KEYSTORE_BASE64` | Base64 of your Play **upload** keystore file (`.jks` / `.keystore`) |
| `ANDROID_STORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

Create an upload keystore and enable [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9849410).

## iOS

This MVP targets **Google Play** (Android). `ios/` holds the React Native template project (`GlancedInit`), with no widget, and CI never builds it. An App Store build would need an iOS implementation of the required `NativeGlanced` database TurboModule as well as a macOS/Xcode workflow.
