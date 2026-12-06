# Better Pawchive

English | [繁體中文](README.zh-TW.md)

A Chrome / Edge (Manifest V3) extension for previewing and batch-downloading post attachments on Kemono-family sites:

- **Pawchive** (`pawchive.pw`): fully supported.
- **Kemono** (`kemono.cr`): previews and watchlist only — the site no longer serves original files.

## Features

- **Hover preview**: hover a thumbnail to see full images (mouse wheel to switch, or open one in its own window); hover a creator's avatar to see their latest posts.
- **Batch crawl**: crawl all of a creator's posts in one click, filtered by title, date, file type and more, or pick posts by hand.
- **Reliable downloads**: pause, adjust concurrency, retry failures automatically, and skip files you already have.
- **Custom file names**: build download paths from tags such as `{creator}`, `{post_id}` and `{title}`.
- **Cache and history**: reuse crawl results later, queue several caches, and export / import caches and history.
- **Watchlist**: follow creators in folders with custom names, notes and covers, and get notified of new posts. Favorite posts and single images (☆ button; hold it for more options), rate and tag them, and manage everything on a full-page watch page.
- **Hotkeys** and **four UI languages** (简体中文, 繁體中文, English, 日本語).

<p align="center">
  <img src="docs/images/watch.en.webp" alt="Watch page: followed creators in folders, with unread counts, ratings and tags" width="49%">
  <img src="docs/images/preview.en.webp" alt="Hover preview: full image of a post shown over the creator page" width="49%">
</p>

<details>
<summary>More screenshots</summary>

<p align="center">
  <img src="docs/images/creator-preview.en.webp" alt="Creator preview: hover an avatar to see the latest posts" width="49%">
  <img src="docs/images/fav-menu.en.webp" alt="Favorite menu: hold the star button to pick a folder or other actions" width="49%">
  <img src="docs/images/favorites.en.webp" alt="Favorites: saved posts with ratings, tags and notes" width="49%">
  <img src="docs/images/crawl.en.webp" alt="Crawl: file type counts and filters after a crawl" width="49%">
  <img src="docs/images/download.en.webp" alt="Download: overall and per-file progress" width="49%">
  <img src="docs/images/naming.en.webp" alt="Naming: naming rule, examples and available tags" width="49%">
  <img src="docs/images/settings.en.webp" alt="General settings: interface language, language packs and hotkeys" width="49%">
</p>

The screenshots use a local demo site with generated data and images (see [tools/screenshots](tools/screenshots/README.md)).

</details>

## Translate the interface

1. Open **General** settings and click **Export language template (English)** to download a JSON file. To start from the Traditional Chinese texts instead, click **Export language template (Traditional Chinese)**.
2. Translate the values inside `texts`, keeping the keys and `{}` placeholders unchanged. Allowed HTML tags: `b`, `i`, `strong`, `em`, `code`, `br`.
3. Click **Import language file** to apply it. Any missing texts fall back to English.
4. After an extension update, export the template again to get new keys — your already-translated texts are kept.

## Install

There is no store listing.

1. Download the zip from [Releases](../../releases) and unzip it (or build it yourself with Node.js 20+: `npm ci && npm run build`, output in `dist/`).
2. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked**, and select the unzipped folder (or `dist/`).
3. Open a creator page on Pawchive and click the button in the bottom-right corner (or press Alt+X).

## Privacy

Better Pawchive collects nothing: no analytics, no remote server; settings and history stay in your browser. See [PRIVACY.md](PRIVACY.md).

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Disclaimer

Better Pawchive is an independent project, not affiliated with Kemono, Pawchive, or any creator platform. Use it for personal archiving, and respect creators and the terms of the sites you use.

## License and credits

**GPL-3.0-or-later** (see [LICENSE](LICENSE)). Derived from two GPL-3.0-or-later projects; ported files keep their original license headers:

- [**PixivBatchDownloader**](https://github.com/xuejianxianzun/PixivBatchDownloader) (v19.4.1) by xuejianxianzun — extension architecture (MV3 shell, event bus, download pipeline, filename engine, settings / i18n).
- **Kemono-Downloader** (v1.11.3) — Kemono-family site knowledge (API endpoints, asset URL rules, page detection).
