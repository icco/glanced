# Help and About screens

## Intent

Users should be able to look up what every symbol and button in the app and widget means, and see which version they run plus the open source notices the APK is required to carry.

## Goals

- Help screen: explains every symbol and control.
  - Line dots: ○ to do, ◐ in progress, ● done, → delegated, » moved (migrated, struck through).
  - Empty-line numbers, tap to edit, tap a dot to cycle, long-press menu (delegated, move, delete).
  - Today rating dots (tap to rate 0-3), carry-over sheet, bottom tabs, gear.
  - Widget: tabs, dots, line tap, +.
- About screen: app version, then the license list (name, version, license, full text on tap).
- Both reached from Settings as rows ("Help", "About"), with a "‹ Settings" back header like the archive's.

## Non-goals

- No in-app search, no links to external docs, no iOS.

## Approaches

- Entry point: one combined screen behind a ? button, two screens linked from Settings, or ? for Help plus About in Settings. The user picked two screens from Settings.
- Licenses: generated for all bundled JS and Android libraries, generated JS only, or a hand-kept list of direct dependencies. The user picked fully generated, since transitive JS packages ship in the bundle and AndroidX, Hermes, and OkHttp ship in the APK.

## Design

- Version: `version` from `package.json`. semantic-release bumps it before `assembleRelease`, so the bundle matches the release.
- JS notices: `license-checker-rseidelsohn --production` (well-known, maintained) over production npm deps, written to `src/about/licenses-js.json` with name, version, license id, and license text.
- Android notices: AboutLibraries Gradle plugin `com.mikepenz.aboutlibraries.plugin` 15.3.0, `exportLibraryDefinitions` for the release variant, written to `src/about/licenses-android.json`, offline mode so builds never hit the network.
- Both files are committed and imported by the About screen, merged and sorted by name. An npm script `licenses` regenerates both; CI runs it and fails on `git diff --exit-code`.
- Help content is static TSX using the same glyph table as `SignalDot`, so the two cannot drift.
- Tests: Settings rows open Help and About, back returns to Settings, About shows the version, Help lists every `Signal` glyph.

## Left to the builder

- Exact copy and layout within the existing theme tokens.
- Trimming fields in the generated JSON to keep the bundle small.
