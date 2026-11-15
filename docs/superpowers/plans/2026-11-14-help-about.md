# Help and About Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Help and About screens reached from Settings, with generated open source notices.

**Architecture:** Two new screens rendered by `Shell` in `App.tsx` as sub-pages of the settings tab. Notices come from two committed JSON files: one built from the packages Metro actually bundles, one from the AboutLibraries Gradle plugin.

**Tech Stack:** React Native 0.85, TypeScript, Jest, license-checker-rseidelsohn 5, spdx-license-list 6, AboutLibraries Gradle plugin 15.3.0.

**Spec:** `docs/superpowers/specs/2026-11-14-help-about-design.md`

## Global Constraints

- Glyphs come from one exported table shared by `SignalDot` and Help.
- Version is `version` from `package.json`.
- Generated files: `src/about/licenses-js.json`, `src/about/licenses-android.json`. CI fails when either is stale.
- Copy is ASCII except the glyphs themselves. No new languages; scripts are TypeScript run by Node 25+.

## Review Focus

- A bundled package without a LICENSE file (metro-runtime today): falls back to the SPDX text for its license id. Test in Task 1.
- Android JSON with a library whose license id is missing from `licenses`: rendered with the id and no text, never a crash. Test in Task 1.
- Duplicate package names across JS and Android: both kept, sorted by name then version. Test in Task 1.
- Back navigation from Help/About returns to Settings, and tapping the Settings gear again from a sub-page also returns to Settings. Test in Task 3.
- Long license texts: About only renders a text when its row is expanded. Test in Task 3.

---

### Task 1: License data and generator

**Files:**
- Create: `scripts/licenses.ts`, `src/about/notices.ts`, `src/about/licenses-js.json`, `src/about/licenses-android.json` (placeholder `{"libraries":[],"licenses":{}}` until CI produces it)
- Modify: `package.json` (scripts `licenses:js`, devDeps), `android/build.gradle`, `android/app/build.gradle`
- Test: `__tests__/about/notices.test.ts`

**Interfaces:**
- Produces: `interface Notice { name: string; version: string; license: string; text: string | null }`, `notices(js: JsNotice[], android: AboutLibraries): Notice[]`, `allNotices(): Notice[]` in `src/about/notices.ts`.
- `licenses-js.json` is `JsNotice[]` = `{ name, version, license, text }[]`.

- [ ] Test `noticesMergesAndSorts`: JS `[{name:'react',...}]` plus Android library `androidx.core:core` with license `Apache-2.0` present in `licenses` gives both, sorted case-insensitively by name then version, Android text = `licenses['Apache-2.0'].content`.
- [ ] Test `noticesMissingAndroidLicense`: a library whose license id is absent yields `text: null`, `license` = the id.
- [ ] Implement `src/about/notices.ts`.
- [ ] `scripts/licenses.ts`: run `react-native bundle --platform android --dev false` into a temp dir with a source map, collect the innermost `node_modules/<pkg>` dir of each source, run license-checker `init` with `start` = repo root, `production`, `excludePrivatePackages`, and keep only those dirs; empty text falls back to `spdx-license-list/full`. Write sorted, pretty JSON. npm script `licenses:js`.
- [ ] Gradle: classpath `com.mikepenz.aboutlibraries.plugin:aboutlibraries-plugin:15.3.0` with `gradlePluginPortal()`; apply `com.mikepenz.aboutlibraries.plugin` in app; `export { outputFile = file("../../src/about/licenses-android.json"); variant = "release"; prettyPrint = true; excludeFields.addAll("Library.description", "developers", "funding", "organization", "scm") }`.
- [ ] Run `npx jest __tests__/about` and `npm run licenses:js`; commit.

### Task 2: CI freshness check

**Files:** Modify `.github/workflows/ci.yml`.

- [ ] After unit tests: `npm run licenses:js`. After Setup Gradle: `./gradlew :app:exportLibraryDefinitions --no-daemon`. Then `git diff --exit-code src/about`. On failure, upload `src/about/*.json` with `actions/upload-artifact` pinned to the SHA of its latest release.
- [ ] Push; take the Android JSON from the artifact and commit it.

### Task 3: Screens and navigation

**Files:**
- Create: `src/screens/HelpScreen.tsx`, `src/screens/AboutScreen.tsx`
- Modify: `src/ui/SignalDot.tsx` (export `glyphs`, add `signalLabels`), `src/screens/SettingsScreen.tsx` (prop `onOpen: (page: 'help' | 'about') => void`, rows `settings-help`, `settings-about`), `App.tsx` (state `page: 'help' | 'about' | null`, header back `page-back` reading `‹ Settings`)
- Test: `__tests__/ui/helpAbout.test.tsx`

- [ ] Test `helpOpensFromSettings`: press `tab-settings`, `settings-help`; text contains every value of `glyphs` and "Long-press"; press `page-back`; `settings-help` present.
- [ ] Test `aboutShowsVersion`: `settings-about`; text contains `Version ${pkg.version}` and `@babel/runtime`; no license text until `notice-@babel/runtime` is pressed, then text contains "Sebastian McKenzie".
- [ ] Test `gearLeavesSubpage`: open About, press `tab-settings`, `settings-about` present.
- [ ] Implement; run `npx jest __tests__/ui/helpAbout.test.tsx` and `npm run lint`; commit.
- [ ] README Usage line about Help and About; commit.
