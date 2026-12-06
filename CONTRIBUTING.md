# Contributing

## Commands

Requires Node.js 20+. Run `npm ci` first.

| Command | Description |
|---|---|
| `npm run build` | Production build: webpack (minified, no source maps) + less + copy static files into `dist/` |
| `npm run build:dev` | Development build: keeps source maps and prints debug output |
| `npm run check` | Type check + lint + format check + unit tests (what CI runs) |
| `npm test` | Run the vitest unit tests |
| `npm run make-icons` | Regenerate the icons in `src/icons/` |
| `npm run demo` | Open Chromium with the built extension on a local demo site (fake creators, generated images, seeded watchlist); see `tools/screenshots/README.md` |
| `npm run screenshots` | Regenerate the README screenshots in `docs/images/` from the demo site (run `npm run build` first) |

After changing the code, run `npm run build` again and click reload on the extension card in `chrome://extensions`.

Debug output is off in production builds. To turn it on, run `localStorage.setItem('pawchiveProDebug', '1')` in the page's DevTools console and reload.

## Layout

- `src/content.ts`: content script entry. `src/background.ts`: service worker (calls `chrome.downloads`).
- `src/crawl/`: crawl engine. `src/download/`: download pipeline, cache, history, local file check.
- `src/kemono/`: site API and URL rules. `src/preview/`: hover preview.
- `src/folder/` + `src/folder.ts`: the local-folder check. The folder is picked in an extension page (`folder.html`) and checked by the service worker; the content script only sends messages.
- `src/setting/`: settings and the settings panel (`pages/` has one module per panel page).
- `src/locales/`: UI strings, one file per language. To add a language, add `src/locales/<code>.ts` and run `npm run locales`.
- `src/EVT.ts`: internal event bus. It uses a private `EventTarget`, so page scripts cannot see or fire its events.

## Where site changes are most likely to break things

Each of these is kept in a single place:

- Button mount points `.user-header__actions` and `.post__actions`: `MOUNT` in `src/kemono/pages.ts`.
- CORS / Referer header rules: `src/declarative_net_request_rules.json`.
