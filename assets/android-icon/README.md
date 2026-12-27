# Glanced Android icon

A paper task card with one done, one in progress, and one to do line, drawn with the app's own signal dots (● ◐ ○) in card cream `#FAF8F3` on ink `#2B2B2B`. [glanced-web](https://github.com/icco/glanced-web) uses the same artwork for its favicon.

![Launcher shapes and themed variants](preview.png)

## Assets

- `foreground.svg` and `monochrome.svg`: editable 108 × 108 adaptive-layer sources.
- `notification.svg`: editable 24 × 24 status bar glyph; it becomes `drawable/ic_notification.xml`, the default notification icon in `AndroidManifest.xml`.
- `foreground.png` and `monochrome.png`: transparent 1024 × 1024 layer exports.
- `icon.svg`: square, full-bleed artwork, framed to match the adaptive launcher crop.
- `play-store.png`: 512 × 512 RGBA, opaque, square Google Play listing icon. Let Play apply its own rounding.
- `preview.png`: circle, rounded-square, and square masks; full color above an example wallpaper-tinted version.

Android uses vector foregrounds and a solid background on API 26+, with a dedicated monochrome layer on API 33+. Earlier versions use the generated 48/72/96/144/192px launcher and round PNGs. The artwork fits within Android's central 66dp safe circle; backgrounds fill the entire 108dp layer. In the monochrome and notification layers the dots and lines are transparent cutouts, so they remain legible when the system tints the icon; a single tint cannot show the three dot states, so those layers use plain dots. The notification glyph fills its 24dp box because Android scales the whole drawable into the status bar, which left the 108dp launcher layer too small to read.

## Regenerate

Install ImageMagick 7 and `@resvg/resvg-js-cli` (the `magick` and `resvg-js` commands must be on `PATH`), then run from the repository root:

```sh
python3 assets/android-icon/generate.py
```

The script regenerates the exports and `android/app/src/main/res` icon resources. No font files or runtime dependencies are needed. Rebuild the Android app to see the new launcher icon.
