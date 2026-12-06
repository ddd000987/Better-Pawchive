# Fake Pawchive Demo Environment

Local self-contained mock of `pawchive.pw`, `img.pawchive.pw`, and `file.pawchive.pw` for developing and capturing README screenshots of **Better Pawchive** without using any real sites or copyrighted artwork.

## Prerequisites

1. Build the extension into `dist/`:
   ```bash
   npm run build
   ```
2. Install Playwright's Chromium binary (only needed once):
   ```bash
   npx playwright install chromium
   ```

## Usage

### Interactive demo browser

```bash
npm run demo
```

Optional CLI flags (pass after `--` with npm):

```bash
npm run demo -- --lang zh-TW   # Seed with Traditional Chinese UI (default: en)
npm run demo -- --no-seed      # Skip automatic seeding on a fresh profile
```

This will:
1. Generate synthetic PNG artwork, thumbnails, avatars, and banners into `tools/screenshots/.cache/assets/` (skipped if already cached).
2. Start a local HTTPS server on `127.0.0.1:443` with a cached self-signed certificate.
3. Launch Chromium via Playwright with `dist/` loaded and `pawchive.pw` / `*.pawchive.pw` mapped to `127.0.0.1`.
4. On a fresh profile (unless `--no-seed` is given), seed the extension with demo watchlist folders, all 7 creators, tracking/unread badges, favorites, snapshots, download history, crawl cache, and UI language.
5. Open `https://pawchive.pw/` and stay open until you close the browser or press `Ctrl+C`.

### Regenerate synthetic assets

```bash
node tools/screenshots/gen-assets.mjs --force
```

### Automated README screenshots

```bash
npm run screenshots
```

Optional CLI flags (pass after `--` with npm):

```bash
npm run screenshots -- --lang en                    # Only English (default: en,zh-TW)
npm run screenshots -- --lang zh-TW                 # Only Traditional Chinese
npm run screenshots -- --only watch,favorites       # Capture specific shots only
```

Supported shot names: `watch`, `favorites`, `creator-preview`, `preview`, `fav-menu`, `crawl`, `naming`, `settings`, `download`.

For each language, `shoot.mjs` starts a fresh profile, seeds the demo dataset, captures each shot at `1280×800` (`deviceScaleFactor: 1`), and writes WebP files (quality 82) to `docs/images/<name>.<lang>.webp`. The `download` shot temporarily enables `file.pawchive.pw` response throttling (`slowFiles`) and routes downloads to `tools/screenshots/.cache/downloads/` (cleaned up on exit).

### Run headless smoke verification

```bash
node tools/screenshots/smoke.mjs
```

### Reuse in screenshot scripts

```js
import { startDemo } from './launch.mjs'
import { seedDemo } from './seed.mjs'

const demo = await startDemo({ headless: true, cleanProfile: true })
try {
  await seedDemo({ context: demo.context, extensionId: demo.extensionId, language: 'en' })
  const page = await demo.context.newPage()
  await page.goto(`chrome-extension://${demo.extensionId}/watch.html`)
} finally {
  await demo.close()
}
```

## Structure

- `data/dataset.mjs` — Deterministic seeded dataset (7 fake creators, 21–44 posts each, 24 art variants per creator, canonical `/xx/yy/<hash>.<ext>` paths).
- `gen-assets.mjs` — Procedural SVG-to-PNG generator using `sharp`.
- `server.mjs` — Local HTTPS server routing `pawchive.pw`, `img.pawchive.pw`, and `file.pawchive.pw`, with optional `slowFiles` response throttling for `file.pawchive.pw`.
- `seed.mjs` — Deterministic demo seed builder (`buildWatchlistExport`, `buildDownloadHistory`, `buildCrawlCache`) and Playwright applier (`seedDemo`).
- `launch.mjs` — Playwright launcher exporting `startDemo({ headless, cleanProfile, viewport, deviceScaleFactor, downloadsPath, slowFiles })` and CLI entry for `npm run demo`.
- `shoot.mjs` — Automated README screenshot generator (`npm run screenshots`) outputting `docs/images/<name>.<lang>.webp`.
- `smoke.mjs` — Headless verification script asserting seeding, watch page, favorites, language switching (`en` & `zh-TW`), downloaded marks, and extension injection.
- `.cache/` — Gitignored generated images, seed JSONs, TLS cert, verification screenshots, and Chromium profile.
