# 2026 Photo Recap — 50-Photo Editor

A standalone rebuild of [edit-itskiosk.com](https://edit-itskiosk.com/) that supports **2–50 photos** instead of 2–15.

## Tech stack
Plain HTML + CSS + vanilla JavaScript, Canvas 2D rendering, a browser-side QuickTime Photo-JPEG MOV muxer (`quicktime.js`), and a vendored HEIC decoder (`vendor/heic-to-1.6.7.js`). No build step, framework, or backend required.

## Run
Open `index.html` directly in a browser for JPEG/PNG/WebP photos. To also support HEIC conversion via ES module import, serve the folder over HTTP, e.g.:

```bash
npx serve .
```

## What changed from the original
- **Capacity raised from 15 to 50 photos**, with 50 deterministic default inset anchor positions.
- **Timeline pacing preserved**: minimum duration scales from 1.0 s (2 photos) → 8.0 s (15 photos) → 28.0 s (50 photos), maximum ≈ 62.8 s.
- **Scrollable photo strip/grid**, `x / 50 photos loaded` counter, drag-and-drop file upload, drag-to-reorder slots, an **Order #** box to jump a selected photo to any position (1–50), and "Clear all photos".
- **50-photo export stays practical**: nested inset rendering capped at 6 visible levels (deeper ones are sub-pixel), adaptive frame rate (24 / 16 / 12 fps by duration), optional Compact 1280 × 960 export size, progress + cancel button, and yielding between frames.
- Removed the original's analytics calls (`/api/usage/*`) and newsletter/email download gate so export works offline with no backend.

## Files
| File | Purpose |
| --- | --- |
| `index.html` | Layout, styles, and controls |
| `editor.js` | Photo import, timeline, stop-motion renderer, positioning, and export flow |
| `quicktime.js` | QuickTime `.mov` (Photo-JPEG) atom writer |
| `vendor/heic-to-1.6.7.js` | HEIC/HEIF decoding |
| `logo.png`, `*.ttf`, `2026-photo-recap-brand.jpg` | Brand assets and fonts from the reference site |
