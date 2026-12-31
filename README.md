# MrVicks · 2026 Photo Recap

A standalone stop-motion photo recap editor by **MrVicks** — supports **2–50 photos**, all processing in the browser.

## Tech stack
Plain HTML + CSS + vanilla JavaScript, Canvas 2D rendering, a browser-side QuickTime Photo-JPEG MOV muxer (`quicktime.js`), and a vendored HEIC decoder (`vendor/heic-to-1.6.7.js`). No build step, framework, or backend required.

## Run
Open `index.html` directly in a browser for JPEG/PNG/WebP photos. To also support HEIC conversion via ES module import, serve the folder over HTTP, e.g.:

```bash
npx serve .
```

## Features
- **2–50 photos** with 50 deterministic inset anchor positions.
- **Timeline pacing:** 1.0 s at 2 photos → 8.0 s at 15 photos → 28.0 s minimum / 62.8 s maximum at 50 photos.
- **Photo management:** scrollable grid (horizontal strip on mobile), `x / 50 photos loaded` counter, drag-and-drop upload, drag-to-reorder slots, an **Order #** box to jump a selected photo to any position (1–50), replace, remove, and clear all.
- **Draggable inset positioning** with Horizontal/Vertical sliders for where each photo lands.
- **Practical 50-photo export:** nested inset drawing capped at 6 visible levels, adaptive frame rate (24 / 16 / 12 fps by duration), optional Compact 1280 × 960 export size, progress + cancel button, and yielding between frames. Downloads as `mrvicks-photo-recap-<size>.mov`.
- **Private by design:** no analytics, no upload endpoint, no email gate — photos never leave the device.

## Files
| File | Purpose |
| --- | --- |
| `index.html` | MrVicks layout, styles, and controls |
| `editor.js` | Photo import, timeline, stop-motion renderer, positioning, and export flow |
| `quicktime.js` | QuickTime `.mov` (Photo-JPEG) atom writer |
| `vendor/heic-to-1.6.7.js` | HEIC/HEIF decoding |
| `*.ttf` | Local fonts (PT Mono, Schoolbell, Alte Haas Grotesk) |
