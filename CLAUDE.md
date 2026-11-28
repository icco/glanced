# CLAUDE.md

Glanced: React Native Android app and home screen widget for Analog-style task cards, syncing through glanced-api.

## Commands

- `pnpm install` (pnpm 12, hoisted `node_modules`, see `pnpm-workspace.yaml`); `patches/` is applied by patch-package on postinstall
- `pnpm test` (Jest), `pnpm lint` (ESLint 10, `eslint.config.mjs`)
- `pnpm start` (Metro), `pnpm android`
- `cd android && ./gradlew :app:testDebugUnitTest` for Kotlin tests
- After changing dependencies: `pnpm licenses:js` and `cd android && ./gradlew :app:exportLibraryDefinitions`; CI fails when `src/about/` is stale

## Architecture

- `src/cards/`: card and line model and repository; `src/db/`: SQL access through the `NativeGlanced` TurboModule (`specs/NativeGlanced.ts`)
- `src/sync/`: glanced-api client and sync; `src/reminders/`: daily notifications via expo-notifications
- `android/app/src/main/java/com/timeclimbers/glanced/`: SQLite `glanced.db` (`GlancedDb.kt`, schema `assets/schema.sql`), widget, and midnight rollover
- Tests live in `__tests__/` and `android/app/src/test/`

## Releases

`.github/workflows/release.yml` runs semantic-release daily; it sets the version, updates CHANGELOG.md, and attaches a signed APK and AAB. Never commit keystores or signing credentials.
