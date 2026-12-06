// Automated README screenshot generator for Better Pawchive.
// Captures all 9 documentation screenshots for en and zh-TW against the local
// fake Pawchive environment at 1280x800 (deviceScaleFactor 1), saving WebP
// images (quality 82) into docs/images/<name>.<lang>.webp.
//
// Usage:
//   npm run screenshots
//   npm run screenshots -- --lang en
//   npm run screenshots -- --lang zh-TW --only watch,favorites,preview

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { creators, postsOf } from './data/dataset.mjs'
import { startDemo } from './launch.mjs'
import { seedDemo } from './seed.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..', '..')
const OUT_DIR = path.join(REPO_ROOT, 'docs', 'images')
const CACHE_DIR = path.join(__dirname, '.cache')
const DOWNLOADS_DIR = path.join(CACHE_DIR, 'downloads')

const VIEWPORT = { width: 1280, height: 800 }
const WEBP_QUALITY = 82
const TIMEZONE_ID = 'Asia/Taipei'
const LOCALE_FOR_LANG = {
  en: 'en-US',
  'zh-TW': 'zh-TW',
}
const ALL_LANGS = ['en', 'zh-TW']
const ALL_SHOTS = [
  'watch',
  'favorites',
  'creator-preview',
  'preview',
  'fav-menu',
  'crawl',
  'naming',
  'settings',
  'download',
]

// Tidepool Press: seeded with ~33% downloaded posts & smallest post count (21 posts)
const TARGET_CREATOR =
  creators.find((c) => c.id === '648204') || creators[0]

function parseCliArgs(argv) {
  let langs = [...ALL_LANGS]
  let shots = [...ALL_SHOTS]

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--lang' && argv[i + 1]) {
      langs = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (arg.startsWith('--lang=')) {
      langs = arg
        .slice('--lang='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (arg === '--only' && argv[i + 1]) {
      shots = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (arg.startsWith('--only=')) {
      shots = arg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }
  }

  for (const l of langs) {
    if (!ALL_LANGS.includes(l)) {
      throw new Error(
        `Invalid --lang "${l}". Supported: ${ALL_LANGS.join(', ')}`
      )
    }
  }
  for (const s of shots) {
    if (!ALL_SHOTS.includes(s)) {
      throw new Error(
        `Invalid --only "${s}". Supported: ${ALL_SHOTS.join(', ')}`
      )
    }
  }

  return { langs, shots: new Set(shots) }
}

/** Hide text caret and blur focus so screenshots are deterministic */
async function hideCaretAndBlur(page) {
  await page.evaluate(() => {
    const styleId = '__pwp_shoot_no_caret'
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style')
      style.id = styleId
      style.textContent = '* { caret-color: transparent !important; }'
      document.head.appendChild(style)
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })
}

/** Wait for all visible <img> elements in document (and optional root) to load */
async function waitForImages(page, selector = 'img', timeout = 12000) {
  await page.waitForFunction(
    (sel) => {
      const imgs = Array.from(document.querySelectorAll(sel))
      if (imgs.length === 0) return false
      return imgs.every((img) => {
        const style = window.getComputedStyle(img)
        if (style.display === 'none' || style.visibility === 'hidden') {
          return true
        }
        return img.complete && img.naturalWidth > 0
      })
    },
    selector,
    { timeout }
  )
}

/** Wait for fonts and a couple of paint frames + optional settle delay */
async function settle(page, extraMs = 250) {
  await page.evaluate(async () => {
    await document.fonts?.ready
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r))
    )
  })
  if (extraMs > 0) {
    await page.waitForTimeout(extraMs)
  }
}

/** Capture current viewport as 1280x800 WebP */
async function saveShot(page, name, lang, { blur = true } = {}) {
  if (blur) {
    await hideCaretAndBlur(page)
  }
  await settle(page, 120)
  const pngBuf = await page.screenshot({ type: 'png', fullPage: false })
  await fs.mkdir(OUT_DIR, { recursive: true })
  const outPath = path.join(OUT_DIR, `${name}.${lang}.webp`)
  await sharp(pngBuf).webp({ quality: WEBP_QUALITY }).toFile(outPath)
  const meta = await sharp(outPath).metadata()
  console.log(
    `[shoot:${lang}] saved ${path.relative(REPO_ROOT, outPath)} (${meta.width}x${meta.height})`
  )
  return outPath
}

async function runForLanguage(lang, wantedShots) {
  const profileDir = path.join(
    CACHE_DIR,
    `shoot-profile-${lang.toLowerCase()}`
  )
  await fs.rm(DOWNLOADS_DIR, { recursive: true, force: true })
  await fs.mkdir(DOWNLOADS_DIR, { recursive: true })

  const demo = await startDemo({
    headless: true,
    cleanProfile: true,
    profileDir,
    silent: true,
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: LOCALE_FOR_LANG[lang] || 'en-US',
    timezoneId: TIMEZONE_ID,
    downloadsPath: DOWNLOADS_DIR,
  })

  const skipped = []
  const runShot = async (name, fn) => {
    if (!wantedShots.has(name)) return
    try {
      await fn()
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err)
      console.warn(`[shoot:${lang}] SKIPPED ${name}: ${reason}`)
      skipped.push({ name, reason })
    }
  }

  try {
    console.log(
      `[shoot:${lang}] Seeding fresh profile (extensionId=${demo.extensionId})...`
    )
    await seedDemo({
      context: demo.context,
      extensionId: demo.extensionId,
      language: lang,
    })

    // -----------------------------------------------------------------------
    // Watch page shots: watch, favorites
    // -----------------------------------------------------------------------
    const needWatchPage = wantedShots.has('watch') || wantedShots.has('favorites')
    const watchPage = await demo.context.newPage()
    await watchPage.setViewportSize(VIEWPORT)

    // Always disable autoStartDownload before any crawl shots
    await watchPage.goto(`chrome-extension://${demo.extensionId}/watch.html`, {
      waitUntil: 'networkidle',
    })
    await watchPage.evaluate(async () => {
      const res = await chrome.storage.local.get('pawchiveProSettings')
      const prev =
        res?.pawchiveProSettings && typeof res.pawchiveProSettings === 'object'
          ? res.pawchiveProSettings
          : {}
      await chrome.storage.local.set({
        pawchiveProSettings: {
          ...prev,
          autoStartDownload: false,
          downloadInterval: 0,
        },
      })
    })

    if (needWatchPage) {
      await watchPage.locator('.w-card').first().waitFor({
        state: 'visible',
        timeout: 10000,
      })
      await waitForImages(watchPage, '.w-card img, .w-avatar-stack-img')
      await settle(watchPage, 300)

      await runShot('watch', async () => {
        await watchPage.locator('.w-rating-filter').waitFor({
          state: 'visible',
          timeout: 5000,
        })
        await watchPage.locator('.w-unread-badge').first().waitFor({
          state: 'visible',
          timeout: 5000,
        })
        await saveShot(watchPage, 'watch', lang)
      })

      await runShot('favorites', async () => {
        await watchPage.evaluate(() => {
          location.hash = '#/posts'
        })
        await watchPage.locator('.w-fv-post-card').first().waitFor({
          state: 'visible',
          timeout: 10000,
        })
        await waitForImages(watchPage, '.w-fv-post-card img')
        await settle(watchPage, 300)
        await saveShot(watchPage, 'favorites', lang)
      })
    }
    await watchPage.close()

    // -----------------------------------------------------------------------
    // Site page shots
    // -----------------------------------------------------------------------
    const page = demo.context.pages()[0] || (await demo.context.newPage())
    await page.setViewportSize(VIEWPORT)

    // Shot 4: creator-preview on home page
    await runShot('creator-preview', async () => {
      await page.goto('https://pawchive.pw/', { waitUntil: 'networkidle' })
      await page.locator('[data-pwp-root]').first().waitFor({
        state: 'attached',
        timeout: 10000,
      })
      await waitForImages(page, '.user-card__icon')
      await settle(page, 250)

      const firstAvatar = page.locator('.user-card .user-card__icon').first()
      const box = await firstAvatar.boundingBox()
      if (!box) throw new Error('Creator avatar bounding box not found')

      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
        steps: 6,
      })
      await page.locator('.pwpCP-tile img').first().waitFor({
        state: 'visible',
        timeout: 10000,
      })
      await waitForImages(page, '.pwpCP-tile img')
      await settle(page, 300)
      await saveShot(page, 'creator-preview', lang, { blur: false })
      await page.keyboard.press('Escape')
      await page.mouse.move(10, 10)
    })

    // Creator page shots: preview, fav-menu, crawl, naming, settings, download
    const needCreatorPage = [
      'preview',
      'fav-menu',
      'crawl',
      'naming',
      'settings',
      'download',
    ].some((s) => wantedShots.has(s))

    if (needCreatorPage) {
      const creatorUrl = `https://pawchive.pw/${TARGET_CREATOR.service}/user/${TARGET_CREATOR.id}`
      await page.goto(creatorUrl, { waitUntil: 'networkidle' })
      await page.locator('.pwpWatchBtn').waitFor({
        state: 'visible',
        timeout: 10000,
      })
      await waitForImages(page, '.post-card img, .user-header__avatar')
      await settle(page, 250)

      // Crawl first (with autoStartDownload=false) so .pwp-downloaded marks and
      // store.result are populated for preview, crawl, naming, and download.
      await page.keyboard.press('Alt+x')
      const startCrawlBtn = page.locator('[data-xztext="_startCrawl"]').first()
      await startCrawlBtn.waitFor({ state: 'visible', timeout: 8000 })
      await startCrawlBtn.click()
      await page.waitForFunction(
        () => {
          const run = document.querySelector('.pwpSC-run')
          const marks = document.querySelectorAll('a[data-postkey].pwp-downloaded')
          return run?.getAttribute('data-state') === 'crawled' && marks.length >= 5
        },
        null,
        { timeout: 30000 }
      )
      await settle(page, 200)

      // Close panel for on-page shots (preview, fav-menu)
      if (wantedShots.has('preview') || wantedShots.has('fav-menu')) {
        await page.keyboard.press('Escape')
        await page.locator('#pwpSettingsCenter').waitFor({
          state: 'hidden',
          timeout: 5000,
        })
        await settle(page, 200)
      }

      // Shot 3: preview (hover preview on a multi-image post, switched to 2/N)
      await runShot('preview', async () => {
        const targetPosts = postsOf(TARGET_CREATOR.service, TARGET_CREATOR.id)
        const multiPost =
          targetPosts.find(
            (p) =>
              (p.attachments?.filter((a) => a.path.endsWith('.png')).length ||
                0) >= 2
          ) || targetPosts[0]

        const card = page
          .locator(`.post-card a[href*="/post/${multiPost.id}"]`)
          .first()
        await card.scrollIntoViewIfNeeded()
        await settle(page, 150)

        const box = await card.boundingBox()
        if (!box) throw new Error('Target post card bounding box not found')

        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
          steps: 6,
        })
        await page.locator('#previewWorkWrap img').waitFor({
          state: 'visible',
          timeout: 10000,
        })
        await waitForImages(page, '#previewWorkWrap img')

        // Wait for post detail API to populate the image counter ("1/N")
        await page.waitForFunction(
          () => {
            const wrap = document.querySelector('#previewWorkWrap')
            return Boolean(wrap && /\b1\/\d+/.test(wrap.textContent || ''))
          },
          null,
          { timeout: 8000 }
        )

        // Wait past POINTER_MOVING_MS (200ms) so wheel switches image instead of scrolling
        await page.waitForTimeout(300)
        await page.mouse.wheel(0, 120)

        await page.waitForFunction(
          () => {
            const wrap = document.querySelector('#previewWorkWrap')
            const img = wrap?.querySelector('img')
            return Boolean(
              wrap &&
                /\b2\/\d+/.test(wrap.textContent || '') &&
                img &&
                img.complete &&
                img.naturalWidth > 0
            )
          },
          null,
          { timeout: 8000 }
        )
        await settle(page, 250)
        await saveShot(page, 'preview', lang, { blur: false })
        await page.keyboard.press('Escape')
        await page.mouse.move(10, 10)
        await settle(page, 150)
      })

      // Shot 5: fav-menu (radial favorite menu opened by long-pressing ☆ on a post card)
      await runShot('fav-menu', async () => {
        // Pick a card near the middle of the viewport so the radial menu has room on all sides
        const cards = page.locator('.post-card a[href*="/post/"]')
        const count = await cards.count()
        const idx = Math.min(2, Math.max(0, count - 1))
        const card = cards.nth(idx)
        await card.scrollIntoViewIfNeeded()
        await settle(page, 150)

        const cardBox = await card.boundingBox()
        if (!cardBox) throw new Error('Card bounding box not found')

        // Hover card to reveal #pwpThumbFavBtn at its top-right corner
        await page.mouse.move(
          cardBox.x + cardBox.width - 16,
          cardBox.y + 16,
          { steps: 6 }
        )
        const favBtn = page.locator('#pwpThumbFavBtn')
        await favBtn.waitFor({ state: 'visible', timeout: 5000 })

        // Let PreviewWork open if it's going to, then press Escape once to
        // dismiss it (PreviewWork remembers dismissedKey so it stays closed
        // while we press and hold #pwpThumbFavBtn).
        await page
          .locator('#previewWorkWrap')
          .waitFor({ state: 'visible', timeout: 900 })
          .catch(() => {})
        if (
          await page
            .locator('#previewWorkWrap')
            .isVisible()
            .catch(() => false)
        ) {
          await page.keyboard.press('Escape')
          await page.locator('#previewWorkWrap').waitFor({
            state: 'hidden',
            timeout: 3000,
          })
          await page.waitForTimeout(100)
        }

        const btnBox = await favBtn.boundingBox()
        if (!btnBox) throw new Error('#pwpThumbFavBtn bounding box not found')
        const cx = btnBox.x + btnBox.width / 2
        const cy = btnBox.y + btnBox.height / 2

        await page.mouse.move(cx, cy)
        await page.mouse.down()
        // Wait past HOLD_MS (150ms) + wheel-in animation (160ms)
        await page.waitForTimeout(380)

        // Move upward onto the Favorite inner slice (12 o'clock, radius ~62px) so
        // the outer ring of favorite folders expands visibly too.
        await page.mouse.move(cx, cy - 62, { steps: 6 })
        await page.waitForTimeout(280)

        await saveShot(page, 'fav-menu', lang, { blur: false })

        // Move back to dead zone before releasing so we don't mutate favorites
        await page.mouse.move(cx, cy, { steps: 3 })
        await page.mouse.up()
        await page.keyboard.press('Escape')
        await page.mouse.move(10, 10)
        await settle(page, 150)
      })

      // Ensure Settings Center is open for panel shots
      const needPanelShots = ['crawl', 'naming', 'settings', 'download'].some(
        (s) => wantedShots.has(s)
      )
      if (needPanelShots) {
        const isOpen = await page
          .locator('#pwpSettingsCenter')
          .isVisible()
          .catch(() => false)
        if (!isOpen) {
          await page.keyboard.press('Alt+x')
          await page.locator('#pwpSettingsCenter').waitFor({
            state: 'visible',
            timeout: 5000,
          })
          await settle(page, 250)
        }
      }

      // Shot 6: crawl (download tab after finished crawl with results and filters visible)
      await runShot('crawl', async () => {
        await page
          .locator('.pwpSC-nav button:has([data-xztext="_secDownload"])')
          .click()
        await settle(page, 150)

        // Unfold the Filters section so filter options are clearly visible
        const filterSec = page.locator('.pwpSC-section[data-fold="filter"]')
        const isCollapsed = await filterSec.evaluate((el) =>
          el.classList.contains('collapsed')
        )
        if (isCollapsed) {
          await filterSec.locator('.pwpSC-secHead').click()
        }
        // Scroll so "Files to download" heading, file-type count chips, and
        // the unfolded Filter section are all cleanly visible.
        await page.evaluate(() => {
          const pages = document.querySelector('.pwpSC-pages')
          const types = document.querySelector('.pwpSC-setup')
          if (pages && types) {
            const pRect = pages.getBoundingClientRect()
            const tRect = types.getBoundingClientRect()
            pages.scrollTop += tRect.top - pRect.top - 12
          }
        })
        await settle(page, 250)
        await saveShot(page, 'crawl', lang)

        // Collapse Filters back so subsequent shots start clean
        const nowOpen = await filterSec.evaluate(
          (el) => !el.classList.contains('collapsed')
        )
        if (nowOpen) {
          await filterSec.locator('.pwpSC-secHead').click()
          await settle(page, 100)
        }
      })

      // Shot 8: naming (naming dialog showing rule, live preview, examples, and available tags)
      await runShot('naming', async () => {
        await page
          .locator('.pwpSC-nav button:has([data-xztext="_secDownload"])')
          .click()
        await settle(page, 150)

        const moreBtn = page.locator('button[data-xztext="_hm_namingMore"]')
        await moreBtn.scrollIntoViewIfNeeded()
        await moreBtn.click()
        await page.locator('.pwpSC-dlg:not([hidden])').waitFor({
          state: 'visible',
          timeout: 5000,
        })
        await page.evaluate(() => {
          const body = document.querySelector('.pwpSC-dlgBody')
          if (body) body.scrollTop = 0
        })
        await settle(page, 250)
        await saveShot(page, 'naming', lang)

        await page.locator('.pwpSC-dlgClose').click()
        await page.locator('.pwpSC-dlg').waitFor({
          state: 'hidden',
          timeout: 5000,
        })
        await settle(page, 150)
      })

      // Shot 9: settings (general settings tab showing language pack export/import buttons)
      await runShot('settings', async () => {
        await page
          .locator('.pwpSC-nav button:has([data-xztext="_sc_common"])')
          .click()
        await page.locator('[data-xztext="_exportLangTemplate"]').waitFor({
          state: 'visible',
          timeout: 5000,
        })
        await page.evaluate(() => {
          const pages = document.querySelector('.pwpSC-pages')
          if (pages) pages.scrollTop = 0
        })
        await settle(page, 250)
        await saveShot(page, 'settings', lang)
      })

      // Shot 7: download (panel download tab while a download is in progress)
      await runShot('download', async () => {
        await page
          .locator('.pwpSC-nav button:has([data-xztext="_secDownload"])')
          .click()
        await page.evaluate(() => {
          const pages = document.querySelector('.pwpSC-pages')
          if (pages) pages.scrollTop = 0
        })
        await settle(page, 150)

        // Throttle file.pawchive.pw responses ONLY for this shot.
        // Use enough chunks/delay so transient start/pre-check toasts fade out
        // while multiple per-file progress bars are still mid-progress.
        demo.setSlowFiles({ chunkCount: 16, chunkDelayMs: 320 })
        try {
          const startDlBtn = page
            .locator('[data-xztext="_startDownload"]')
            .first()
          await startDlBtn.waitFor({ state: 'visible', timeout: 5000 })
          await startDlBtn.click()

          // Wait until total progress > 0, at least 2 per-file progress bars
          // are partly filled, AND transient .pwpToast banners have faded out.
          await page.waitForFunction(
            () => {
              const wrap = document.querySelector('.progressBarWrap')
              if (!wrap || wrap.offsetParent === null) return false
              const downloaded = Number(
                wrap.querySelector('.downloaded')?.textContent?.trim() || '0'
              )
              const bars = Array.from(
                wrap.querySelectorAll('.progressBarList .progress2')
              )
              const partialCount = bars.filter((el) => {
                const w = Number.parseFloat(el.style.width || '0')
                return w >= 12 && w <= 88
              }).length
              const toastsVisible =
                document.querySelectorAll('.pwpToast').length > 0
              return downloaded >= 2 && partialCount >= 2 && !toastsVisible
            },
            null,
            { timeout: 30000 }
          )

          await saveShot(page, 'download', lang)

          // Stop download cleanly
          const stopBtn = page.locator('[data-xztext="_stopDownload"]').first()
          if (await stopBtn.isVisible().catch(() => false)) {
            await stopBtn.click()
            await page.waitForTimeout(250)
          }

          // Verify real filenames landed in tools/screenshots/.cache/downloads/
          const savedFiles = []
          const walk = async (dir) => {
            const entries = await fs
              .readdir(dir, { withFileTypes: true })
              .catch(() => [])
            for (const e of entries) {
              const full = path.join(dir, e.name)
              if (e.isDirectory()) await walk(full)
              else savedFiles.push(path.relative(DOWNLOADS_DIR, full))
            }
          }
          await walk(DOWNLOADS_DIR)
          console.log(
            `[shoot:${lang}] download folder files (${savedFiles.length}): ${savedFiles.slice(0, 5).join(', ')}`
          )
        } finally {
          demo.setSlowFiles(null)
        }
      })
    }
  } finally {
    await demo.close()
    await fs.rm(DOWNLOADS_DIR, { recursive: true, force: true }).catch(() => {})
  }

  return skipped
}

async function main() {
  const { langs, shots } = parseCliArgs(process.argv.slice(2))
  console.log(
    `[shoot] Languages: ${langs.join(', ')} | Shots: ${[...shots].join(', ')}`
  )
  const allSkipped = []
  for (const lang of langs) {
    const skipped = await runForLanguage(lang, shots)
    for (const s of skipped) {
      allSkipped.push({ lang, ...s })
    }
  }
  if (allSkipped.length > 0) {
    console.warn('[shoot] Completed with skipped shots:')
    for (const s of allSkipped) {
      console.warn(`  - ${s.name}.${s.lang}: ${s.reason}`)
    }
  } else {
    console.log('[shoot] ALL SCREENSHOTS CAPTURED SUCCESSFULLY')
  }
}

main().catch((err) => {
  console.error('[shoot] FAILED:', err)
  process.exitCode = 1
})
