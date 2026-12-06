// Deterministic demo seed builder & Playwright applier for Better Pawchive.
// Generates watchlist/favorites export, download history, crawl cache, and
// creator snapshots based on data/dataset.mjs, writes them to .cache/seed/,
// and applies them to a Playwright Chromium profile with the extension loaded.

import fsSync from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { creators, postsOf } from './data/dataset.mjs'
import { ASSET_CACHE_DIR, ensureAssets } from './gen-assets.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const SEED_CACHE_DIR = path.join(__dirname, '.cache', 'seed')

// Constant reference date (2026-12-01T12:00:00Z) so generated output is deterministic
const BASE_TIME = Date.UTC(2026, 11, 1, 12, 0, 0)
const HOUR = 3600 * 1000
const DAY = 24 * HOUR

const SITE = 'pawchive'
const HOST = 'pawchive.pw'

// Tiny valid 1x1 PNG fallback used only if buildWatchlistExport() is called before ensureAssets()
const FALLBACK_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0ioAAAAASUVORK5CYII='

/** Normalize CLI/user language input (e.g. 'zh-TW' -> 'zh-tw') to extension LangCode */
export function normalizeLanguage(language = 'en') {
  const raw = String(language || 'en').trim().toLowerCase()
  if (raw === 'zh-tw' || raw === 'zh_tw') return 'zh-tw'
  if (raw === 'zh-cn' || raw === 'zh_cn') return 'zh-cn'
  if (raw === 'ja' || raw === 'jp') return 'ja'
  return 'en'
}

/** FNV-1a 32-bit hash matching src/download/DownloadRecord.ts */
function fnv1a(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function shortHash(text) {
  return fnv1a(text).toString(36)
}

/** Minimal HTML-to-text matching src/kemono/expand.ts */
function toText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim()
}

function extensionOf(nameOrPath) {
  const m = /\.([a-z0-9]{1,8})(?:$|[?#])/i.exec(String(nameOrPath || ''))
  return m ? m[1].toLowerCase() : 'bin'
}

function fileKindOf(file, isCover) {
  const ext = extensionOf(file.name || file.path)
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp'].includes(ext)) {
    return isCover ? 'cover' : 'image'
  }
  if (['mp4', 'webm', 'mov', 'mkv'].includes(ext)) return 'video'
  return 'other'
}

function loadGeneratedPngDataUrl(assetId) {
  const thumbPath = path.join(ASSET_CACHE_DIR, 'thumb', `${assetId}.png`)
  try {
    const buf = fsSync.readFileSync(thumbPath)
    return `data:image/png;base64,${buf.toString('base64')}`
  } catch {
    return FALLBACK_PNG_DATA_URL
  }
}

/**
 * Build an ExportPayload (type: 'pawchivePro-watchlist', version: 2)
 * covering all 7 fake creators across 3 custom folders + unsorted,
 * tracking/unread states, covers, previews, ~12 favorite posts, and ~10 favorite images.
 */
export function buildWatchlistExport() {
  const folders = [
    { id: 'unsorted', name: '', order: 0, createdAt: 0 },
    { id: 'f_illustration', name: 'Illustration', order: 1, createdAt: BASE_TIME - 40 * DAY },
    { id: 'f_comics', name: 'Comics', order: 2, createdAt: BASE_TIME - 38 * DAY },
    { id: 'f_archive', name: 'Archive', order: 3, createdAt: BASE_TIME - 35 * DAY },
  ]

  // Assign each of the 7 creators to folders, metadata, covers, previews, and tracking
  const creatorSpecs = [
    {
      idx: 0, // Aurora Studio
      folderId: 'f_illustration',
      alias: 'Aurora Landscapes',
      note: 'Great atmospheric lighting and color key studies.',
      rating: 5,
      tags: ['landscape', 'lighting', 'palette'],
      coverKind: 'post',
      coverPostIdx: 1,
      previewPostIndices: [0, 2, 4, 6],
      tracking: { enabled: true, unreadCount: 3, overflow: false, checkedHoursAgo: 1 },
      addedDaysAgo: 32,
    },
    {
      idx: 1, // Pixel Fox
      folderId: 'f_comics',
      alias: 'Pixel Fox Iso',
      note: 'Cozy isometric rooms and tileset packs.',
      rating: 5,
      tags: ['isometric', 'pixel', 'interiors'],
      coverKind: 'post',
      coverPostIdx: 2,
      previewPostIndices: [0, 1, 3, 5],
      tracking: { enabled: true, unreadCount: 5, overflow: false, checkedHoursAgo: 2 },
      addedDaysAgo: 28,
    },
    {
      idx: 2, // Mossy Lantern
      folderId: 'f_illustration',
      note: 'Botanical architecture and woodland moods.',
      rating: 4,
      tags: ['botanical', 'environment', 'landscape'],
      coverKind: 'upload',
      uploadId: 'cover_demo_mossy_01',
      uploadAssetId: 'art-315490-05',
      previewPostIndices: [0, 2, 3],
      tracking: { enabled: true, unreadCount: 2, overflow: false, checkedHoursAgo: 3 },
      addedDaysAgo: 24,
    },
    {
      idx: 3, // Velvet Horizon
      folderId: 'f_archive',
      alias: 'Velvet Geo',
      rating: 4,
      tags: ['minimal', 'geometry', 'pastel'],
      previewPostIndices: [1, 3, 5],
      tracking: { enabled: false },
      addedDaysAgo: 20,
    },
    {
      idx: 4, // Copper Kettle
      folderId: 'f_comics',
      note: 'Warm still-life references and ceramic glazes.',
      rating: 4,
      tags: ['still-life', 'textures'],
      tracking: { enabled: true, unreadCount: 1, overflow: false, checkedHoursAgo: 4 },
      addedDaysAgo: 16,
    },
    {
      idx: 5, // Tidepool Press
      folderId: 'f_archive',
      rating: 3,
      tags: ['coastal', 'printmaking', 'palette'],
      tracking: { enabled: false },
      addedDaysAgo: 12,
    },
    {
      idx: 6, // Paper Crane Lab
      folderId: 'unsorted',
      alias: 'Paper Crane',
      note: 'Origami shadow studies — sort into Illustration later.',
      rating: 5,
      tags: ['origami', 'geometry', 'lighting'],
      tracking: { enabled: false },
      addedDaysAgo: 6,
    },
  ]

  const watchCreators = {}
  const covers = {}

  for (const spec of creatorSpecs) {
    const creator = creators[spec.idx]
    const posts = postsOf(creator.service, creator.id)
    const key = `${SITE}/${creator.service}/${creator.id}`

    const entry = {
      key,
      site: SITE,
      service: creator.service,
      creatorId: creator.id,
      name: creator.name,
      folderId: spec.folderId,
      addedAt: BASE_TIME - spec.addedDaysAgo * DAY,
    }

    if (spec.alias) entry.alias = spec.alias
    if (spec.note) entry.note = spec.note
    if (spec.rating) entry.rating = spec.rating
    if (spec.tags) entry.tags = spec.tags

    if (spec.coverKind === 'post') {
      const coverPost = posts[spec.coverPostIdx] || posts[0]
      if (coverPost?.file?.path) {
        entry.cover = { kind: 'post', path: coverPost.file.path }
      }
    } else if (spec.coverKind === 'upload') {
      entry.cover = { kind: 'upload', id: spec.uploadId }
      covers[spec.uploadId] = loadGeneratedPngDataUrl(spec.uploadAssetId)
    }

    if (spec.previewPostIndices?.length) {
      entry.previews = spec.previewPostIndices
        .map((pIdx) => posts[pIdx]?.file?.path)
        .filter(Boolean)
        .map((p) => ({ kind: 'post', path: p }))
    }

    if (spec.tracking?.enabled) {
      const n = spec.tracking.unreadCount
      const unread = posts.slice(0, n).map((p) => ({
        id: p.id,
        title: p.title,
        published: p.published,
        ...(p.file?.path ? { coverPath: p.file.path } : {}),
      }))
      const baselinePost = posts[n] || posts[posts.length - 1]
      const seenIds = posts.slice(n, n + 30).map((p) => p.id)
      entry.tracking = {
        enabled: true,
        since: BASE_TIME - (spec.addedDaysAgo - 1) * DAY,
        baselinePublished: baselinePost?.published || '',
        seenIds,
        unread,
        overflow: Boolean(spec.tracking.overflow),
        lastCheckedAt: BASE_TIME - spec.tracking.checkedHoursAgo * HOUR,
      }
    }

    watchCreators[key] = entry
  }

  // Favorite posts (~12 across folders, with ratings, tags, and a couple of notes)
  const favPostFolders = [
    { id: 'unsorted', name: '', order: 0, createdAt: 0 },
    { id: 'fp_studies', name: 'Color Studies', order: 1, createdAt: BASE_TIME - 30 * DAY },
    { id: 'fp_picks', name: 'Top Picks', order: 2, createdAt: BASE_TIME - 25 * DAY },
  ]

  const favPostSpecs = [
    { cIdx: 0, pIdx: 0, folderId: 'fp_picks', rating: 5, tags: ['lighting', 'landscape'], note: 'Reference for dusk sky tones.' },
    { cIdx: 0, pIdx: 3, folderId: 'fp_studies', rating: 4, tags: ['palette'] },
    { cIdx: 1, pIdx: 0, folderId: 'fp_picks', rating: 5, tags: ['isometric', 'interiors'], note: 'Warm shop window layout.' },
    { cIdx: 1, pIdx: 4, folderId: 'fp_studies', rating: 4, tags: ['pixel'] },
    { cIdx: 2, pIdx: 0, folderId: 'fp_picks', rating: 5, tags: ['botanical', 'environment'] },
    { cIdx: 2, pIdx: 5, folderId: 'unsorted', rating: 3, tags: ['landscape'] },
    { cIdx: 3, pIdx: 1, folderId: 'fp_studies', rating: 4, tags: ['geometry', 'pastel'] },
    { cIdx: 3, pIdx: 6, folderId: 'unsorted', rating: 4, tags: ['minimal'] },
    { cIdx: 4, pIdx: 0, folderId: 'fp_picks', rating: 5, tags: ['still-life', 'textures'], note: 'Great ceramic glaze highlights.' },
    { cIdx: 5, pIdx: 0, folderId: 'fp_studies', rating: 4, tags: ['coastal', 'printmaking'] },
    { cIdx: 5, pIdx: 2, folderId: 'unsorted', rating: 3, tags: ['palette'] },
    { cIdx: 6, pIdx: 0, folderId: 'fp_picks', rating: 5, tags: ['origami', 'lighting'] },
  ]

  const favPostItems = {}
  favPostSpecs.forEach((spec, idx) => {
    const creator = creators[spec.cIdx]
    const post = postsOf(creator.service, creator.id)[spec.pIdx]
    if (!post) return
    const key = `${SITE}/${creator.service}/${creator.id}/${post.id}`
    favPostItems[key] = {
      key,
      site: SITE,
      service: creator.service,
      creatorId: creator.id,
      postId: post.id,
      title: post.title,
      published: post.published,
      ...(post.file?.path ? { coverPath: post.file.path } : {}),
      creatorName: creator.name,
      folderId: spec.folderId,
      addedAt: BASE_TIME - (idx + 1) * DAY,
      ...(spec.rating ? { rating: spec.rating } : {}),
      ...(spec.tags ? { tags: spec.tags } : {}),
      ...(spec.note ? { note: spec.note } : {}),
    }
  })

  // Favorite images (~10 across folders, with ratings, tags, and a couple of notes)
  const favImageFolders = [
    { id: 'unsorted', name: '', order: 0, createdAt: 0 },
    { id: 'fi_refs', name: 'References', order: 1, createdAt: BASE_TIME - 28 * DAY },
    { id: 'fi_wallpapers', name: 'Wallpapers', order: 2, createdAt: BASE_TIME - 22 * DAY },
  ]

  const favImageSpecs = [
    { cIdx: 0, pIdx: 0, attIdx: 0, folderId: 'fi_wallpapers', rating: 5, tags: ['landscape', 'lighting'], note: 'Clean dusk gradient.' },
    { cIdx: 0, pIdx: 2, attIdx: 0, folderId: 'fi_refs', rating: 4, tags: ['palette'] },
    { cIdx: 1, pIdx: 0, attIdx: 0, folderId: 'fi_refs', rating: 5, tags: ['isometric', 'interiors'] },
    { cIdx: 1, pIdx: 1, attIdx: 0, folderId: 'fi_wallpapers', rating: 4, tags: ['pixel'] },
    { cIdx: 2, pIdx: 0, attIdx: 0, folderId: 'fi_wallpapers', rating: 5, tags: ['botanical'] },
    { cIdx: 3, pIdx: 0, attIdx: 0, folderId: 'fi_refs', rating: 4, tags: ['geometry', 'pastel'], note: 'Balanced poster grid.' },
    { cIdx: 4, pIdx: 0, attIdx: 0, folderId: 'fi_refs', rating: 4, tags: ['still-life', 'textures'] },
    { cIdx: 5, pIdx: 0, attIdx: 0, folderId: 'unsorted', rating: 3, tags: ['coastal'] },
    { cIdx: 6, pIdx: 0, attIdx: 0, folderId: 'fi_wallpapers', rating: 5, tags: ['origami', 'lighting'] },
    { cIdx: 6, pIdx: 1, attIdx: 0, folderId: 'unsorted', rating: 4, tags: ['geometry'] },
  ]

  const favImageItems = {}
  favImageSpecs.forEach((spec, idx) => {
    const creator = creators[spec.cIdx]
    const post = postsOf(creator.service, creator.id)[spec.pIdx]
    if (!post) return
    const pngAttachments = post.attachments.filter((a) => a.path.endsWith('.png'))
    const file = pngAttachments[spec.attIdx] || post.file
    if (!file?.path) return
    const key = `${SITE}${file.path}`
    favImageItems[key] = {
      key,
      site: SITE,
      path: file.path,
      fileName: file.name,
      service: creator.service,
      creatorId: creator.id,
      postId: post.id,
      postTitle: post.title,
      creatorName: creator.name,
      folderId: spec.folderId,
      addedAt: BASE_TIME - (idx + 1) * 18 * HOUR,
      ...(spec.rating ? { rating: spec.rating } : {}),
      ...(spec.tags ? { tags: spec.tags } : {}),
      ...(spec.note ? { note: spec.note } : {}),
    }
  })

  return {
    type: 'pawchivePro-watchlist',
    version: 2,
    exportedAt: new Date(BASE_TIME).toISOString(),
    data: {
      version: 1,
      folders,
      creators: watchCreators,
      hosts: { pawchive: HOST },
    },
    favPosts: {
      version: 1,
      folders: favPostFolders,
      items: favPostItems,
    },
    favImages: {
      version: 1,
      folders: favImageFolders,
      items: favImageItems,
    },
    covers,
  }
}

/**
 * Build creator snapshots (storage keys `pawchiveProWatchSnap:${creatorKey}`)
 * so the watch page shows post dates and fallback covers immediately without network fetches.
 */
export function buildSnapshots() {
  const out = {}
  for (const creator of creators) {
    const key = `${SITE}/${creator.service}/${creator.id}`
    const posts = postsOf(creator.service, creator.id).slice(0, 50)
    out[`pawchiveProWatchSnap:${key}`] = {
      key,
      fetchedAt: BASE_TIME - HOUR,
      posts: posts.map((p) => ({
        id: p.id,
        title: p.title,
        published: p.published,
        ...(p.file?.path ? { coverPath: p.file.path } : {}),
      })),
    }
  }
  return out
}

/** Expand a dataset post into Result items matching default extension settings (textContent='txt', noCoverFile=false) */
function expandDatasetPost(creator, post) {
  const postKey = `${post.service}/${post.user}/${post.id}`
  const files = []

  if (post.content) {
    files.push({
      kind: 'text',
      fileName: 'content.txt',
      ext: 'txt',
      fileUrl: '',
      previewOnly: false,
      textData: toText(post.content),
      rawPath: null,
    })
  }

  const seen = new Set()
  for (const att of post.attachments) {
    if (!att?.path || seen.has(att.path)) continue
    seen.add(att.path)
    const fname = att.name || att.path.split('/').pop() || 'file'
    files.push({
      kind: fileKindOf(att, false),
      fileName: fname,
      ext: extensionOf(fname) || extensionOf(att.path),
      fileUrl: `https://file.${HOST}/data${att.path}?f=${encodeURIComponent(fname)}`,
      previewOnly: false,
      textData: '',
      rawPath: att.path,
    })
  }

  if (post.file?.path && !seen.has(post.file.path)) {
    const fname = post.file.name || post.file.path.split('/').pop() || 'cover.png'
    files.push({
      kind: fileKindOf(post.file, true),
      fileName: fname,
      ext: extensionOf(fname) || extensionOf(post.file.path),
      fileUrl: `https://file.${HOST}/data${post.file.path}?f=${encodeURIComponent(fname)}`,
      previewOnly: false,
      textData: '',
      rawPath: post.file.path,
    })
  }

  const fileCount = files.filter((f) => f.kind !== 'text').length
  const results = files.map((f, i) => ({
    id: `${postKey}#${i}`,
    postKey,
    service: post.service,
    creator: creator.name,
    creatorId: creator.id,
    postId: post.id,
    title: post.title,
    published: post.published,
    fileCount,
    pending: false,
    fileUrl: f.fileUrl,
    fileName: f.fileName,
    ext: f.ext,
    kind: f.kind,
    previewOnly: f.previewOnly,
    textData: f.textData,
    fileIndex: i,
    _rawPath: f.rawPath,
  }))

  const meta = results[0]
    ? { ...results[0], id: postKey }
    : {
        id: postKey,
        postKey,
        service: post.service,
        creator: creator.name,
        creatorId: creator.id,
        postId: post.id,
        title: post.title,
        published: post.published,
        fileCount: 0,
        pending: false,
        fileUrl: '',
        fileName: '',
        ext: '',
        kind: 'other',
        previewOnly: false,
        textData: '',
        fileIndex: 0,
      }

  return { postKey, results, meta }
}

/**
 * Build download history records (flat RecordItem[] format accepted by DownloadRecord import).
 * Marks ~30% of posts of 2 creators (Aurora Studio & Tidepool Press) as downloaded.
 */
export function buildDownloadHistory() {
  const targets = [
    // Tidepool Press (21 posts -> 7 posts, 33%)
    { creatorId: '648204', indices: [0, 1, 3, 5, 7, 10, 13] },
    // Aurora Studio (38 posts -> 11 posts, 29%)
    { creatorId: '104201', indices: [0, 2, 4, 6, 9, 12, 15, 18, 22, 26, 30] },
  ]

  const records = []
  for (const target of targets) {
    const creator = creators.find((c) => c.id === target.creatorId)
    if (!creator) continue
    const posts = postsOf(creator.service, creator.id)
    for (const pIdx of target.indices) {
      const post = posts[pIdx]
      if (!post) continue
      const { results } = expandDatasetPost(creator, post)
      for (const r of results) {
        const idxStr = String(r.fileIndex).padStart(2, '0')
        const n = `pawchive/${r.service}/${r.creator}-${r.creatorId}/${r.postId}-${r.title}/${idxStr}-${r.fileName}`
        records.push({
          id: r.id,
          n,
          d: r.published,
          s: 'txt|0',
          p: r.kind === 'text' ? '#text' : shortHash(r._rawPath),
        })
      }
    }
  }
  return records
}

/**
 * Build a CrawlCache export file (format: 'pawchive-cache', version: 1)
 * containing 1 complete crawl cache entry for Tidepool Press.
 */
export function buildCrawlCache() {
  const creator = creators.find((c) => c.id === '648204') || creators[0]
  const posts = postsOf(creator.service, creator.id)
  const results = []
  const metas = []

  for (const post of posts) {
    const expanded = expandDatasetPost(creator, post)
    const cleanMeta = { ...expanded.meta }
    delete cleanMeta._rawPath
    metas.push(cleanMeta)
    for (const r of expanded.results) {
      const clean = { ...r }
      delete clean._rawPath
      results.push(clean)
    }
  }

  return {
    format: 'pawchive-cache',
    version: 1,
    exportedAt: BASE_TIME,
    entries: [
      {
        id: 'demo-cache-tidepool-648204',
        title: creator.name,
        service: creator.service,
        creatorId: creator.id,
        creator: creator.name,
        host: HOST,
        postCount: metas.length,
        fileCount: results.length,
        createdAt: BASE_TIME - 2 * HOUR,
        results,
        metas,
      },
    ],
  }
}

/** Write all generated seed JSON files to tools/screenshots/.cache/seed/ */
export async function writeSeedFiles() {
  await ensureAssets({ silent: true })
  await fs.mkdir(SEED_CACHE_DIR, { recursive: true })

  const watchlist = buildWatchlistExport()
  const history = buildDownloadHistory()
  const crawlCache = buildCrawlCache()

  const watchlistPath = path.join(SEED_CACHE_DIR, 'watchlist.json')
  const historyPath = path.join(SEED_CACHE_DIR, 'download-history.json')
  const cachePath = path.join(SEED_CACHE_DIR, 'crawl-cache.json')

  await Promise.all([
    fs.writeFile(watchlistPath, JSON.stringify(watchlist, null, 2), 'utf8'),
    fs.writeFile(historyPath, JSON.stringify(history, null, 2), 'utf8'),
    fs.writeFile(cachePath, JSON.stringify(crawlCache, null, 2), 'utf8'),
  ])

  return { watchlistPath, historyPath, cachePath, watchlist, history, crawlCache }
}

/**
 * Seed a fresh Chromium profile with demo watchlist, favorites, uploaded cover,
 * snapshots, download history, crawl cache, and UI language.
 *
 * Uses the real extension UI import flows for watchlist, download history, and
 * crawl cache, and writes snapshots/settings/scan state via chrome.storage.local.
 *
 * @param {object} options
 * @param {import('playwright').BrowserContext} options.context
 * @param {string} options.extensionId
 * @param {string} [options.language='en'] 'en' | 'zh-TW' (or 'zh-tw', 'zh-cn', 'ja')
 */
export async function seedDemo({ context, extensionId, language = 'en' }) {
  const langCode = normalizeLanguage(language)
  const { watchlistPath, historyPath, cachePath } = await writeSeedFiles()
  const snapMap = buildSnapshots()

  // 1. Open watch.html and import watchlist + favorites + uploaded cover via real UI
  const watchPage = await context.newPage()
  try {
    await watchPage.goto(`chrome-extension://${extensionId}/watch.html`, {
      waitUntil: 'domcontentloaded',
    })
    await watchPage.locator('.w-sidebar-footer button').waitFor({
      state: 'visible',
      timeout: 10000,
    })

    // Auto-accept the import replacement confirmation dialog
    watchPage.once('dialog', (dialog) => {
      void dialog.accept()
    })

    await watchPage.locator('.w-sidebar-footer button').click()
    const importBtn = watchPage.locator(
      '.w-set-actions button:has([data-icon="upload"])'
    )
    await importBtn.waitFor({ state: 'visible', timeout: 5000 })

    const [watchChooser] = await Promise.all([
      watchPage.waitForEvent('filechooser', { timeout: 10000 }),
      importBtn.click(),
    ])
    await watchChooser.setFiles(watchlistPath)

    // Wait for all 7 creators to render after import completes
    await watchPage.waitForFunction(
      (expected) => document.querySelectorAll('.w-card').length === expected,
      creators.length,
      { timeout: 15000 }
    )

    // 2. Write creator snapshots, language setting, and recent auto-scan timestamp
    //    (prevents WatchNotice auto-scan popup during screenshots)
    await watchPage.evaluate(
      async ({ snapshots, userSetLang, scanNow }) => {
        const res = await chrome.storage.local.get('pawchiveProSettings')
        const prev =
          res?.pawchiveProSettings && typeof res.pawchiveProSettings === 'object'
            ? res.pawchiveProSettings
            : {}
        await chrome.storage.local.set({
          ...snapshots,
          'pawchiveProWatchScan:pawchive': { lastScanAt: scanNow },
          pawchiveProSettings: {
            ...prev,
            schemaVersion: 2,
            userSetLang,
          },
        })
      },
      { snapshots: snapMap, userSetLang: langCode, scanNow: Date.now() }
    )
  } finally {
    await watchPage.close().catch(() => {})
  }

  // 3. Import download history and crawl cache via the real SettingsCenter UI on pawchive.pw
  const sitePage = await context.newPage()
  try {
    await sitePage.goto('https://pawchive.pw/', { waitUntil: 'domcontentloaded' })
    await sitePage.locator('#pwpSettingsCenter').waitFor({
      state: 'attached',
      timeout: 10000,
    })

    // Open SettingsCenter
    await sitePage.keyboard.press('Alt+x')
    await sitePage.locator('#pwpSettingsCenter').waitFor({
      state: 'visible',
      timeout: 5000,
    })

    // 3a. Import download history (Common tab)
    await sitePage.locator('.pwpSC-navBtn[data-page="common"]').click()
    const importRecordBtn = sitePage.locator('button[data-xztext="_importRecord"]')
    await importRecordBtn.waitFor({ state: 'visible', timeout: 5000 })
    const [recChooser] = await Promise.all([
      sitePage.waitForEvent('filechooser', { timeout: 10000 }),
      importRecordBtn.click(),
    ])
    await recChooser.setFiles(historyPath)

    // 3b. Import crawl cache (Download tab -> Cache section)
    await sitePage.locator('.pwpSC-navBtn[data-page="download"]').click()
    const cacheImportBtn = sitePage.locator('button[data-xztext="_cacheImport"]')
    if (!(await cacheImportBtn.isVisible())) {
      await sitePage.locator('[data-xztext="_secCache"]').click()
    }
    await cacheImportBtn.waitFor({ state: 'visible', timeout: 5000 })
    const [cacheChooser] = await Promise.all([
      sitePage.waitForEvent('filechooser', { timeout: 10000 }),
      cacheImportBtn.click(),
    ])
    await cacheChooser.setFiles(cachePath)

    // Wait for debounced chrome.storage.local writes (200ms) to flush
    await sitePage.waitForTimeout(600)
  } finally {
    await sitePage.close().catch(() => {})
  }

  return {
    language: langCode,
    watchlistPath,
    historyPath,
    cachePath,
  }
}
