// Headless smoke test for the local fake Pawchive environment + Better Pawchive extension.
// Verifies for both 'en' and 'zh-TW':
//   - Fresh profile -> seedDemo -> watch.html shows 3 custom folders, 7 creator cards,
//     unread badges, favorites posts & images, and matching UI language strings
//   - Saves watch page screenshots to tools/screenshots/.cache/check/
//   - Creator page shows followed state (.is-watched), hover preview, crawl completion,
//     and downloaded marks (.pwp-downloaded) on seeded downloaded posts
//   - Home page branding & post page overlays + consistent image counts
//   - No console errors or uncaught page errors from the extension

import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { creators, postsOf } from './data/dataset.mjs'
import { startDemo } from './launch.mjs'
import { seedDemo } from './seed.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CHECK_DIR = path.join(__dirname, '.cache', 'check')

const LOCALE_EXPECTATIONS = {
  en: {
    subtitle: 'Watchlist',
    allCreators: 'All creators',
  },
  'zh-TW': {
    subtitle: '關注清單',
    allCreators: '所有創作者',
  },
}

async function runForLanguage(language, { runExtraSiteChecks = false } = {}) {
  const profileDir = path.join(
    __dirname,
    '.cache',
    `smoke-profile-${language.toLowerCase()}`
  )
  const demo = await startDemo({
    headless: true,
    cleanProfile: true,
    profileDir,
    silent: true,
  })

  const consoleErrors = []
  const pageErrors = []

  const attachErrorListeners = (p) => {
    p.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })
    p.on('pageerror', (err) => {
      pageErrors.push(err.message)
    })
  }

  try {
    console.log(
      `[smoke:${language}] Server on port ${demo.port}, extensionId=${demo.extensionId}`
    )

    // 1. Seed fresh profile
    await seedDemo({
      context: demo.context,
      extensionId: demo.extensionId,
      language,
    })

    // 2. Open watch.html and assert folders, cards, unread badges, language, favorites
    const watchPage = await demo.context.newPage()
    attachErrorListeners(watchPage)
    await watchPage.goto(`chrome-extension://${demo.extensionId}/watch.html`, {
      waitUntil: 'networkidle',
    })
    await watchPage.locator('.w-card').first().waitFor({
      state: 'visible',
      timeout: 10000,
    })

    // Assert UI language matches src/locales
    const expected = LOCALE_EXPECTATIONS[language]
    const brandSub = (
      await watchPage.locator('.w-brand-sub').textContent()
    )?.trim()
    const viewTitle = (
      await watchPage.locator('.w-view-title').textContent()
    )?.trim()
    assert.equal(
      brandSub,
      expected.subtitle,
      `[${language}] Expected subtitle "${expected.subtitle}", got "${brandSub}"`
    )
    assert.equal(
      viewTitle,
      expected.allCreators,
      `[${language}] Expected view title "${expected.allCreators}", got "${viewTitle}"`
    )

    // Assert 3 custom folders shown (excluding unsorted)
    const customFolderCount = await watchPage
      .locator(
        '.w-nav-section-creators .w-folder-row:not([data-folder-id="unsorted"])'
      )
      .count()
    assert.equal(
      customFolderCount,
      3,
      `[${language}] Expected 3 custom folders, got ${customFolderCount}`
    )

    // Assert 7 creator cards
    const cardCount = await watchPage.locator('.w-card').count()
    assert.equal(
      cardCount,
      creators.length,
      `[${language}] Expected ${creators.length} creator cards, got ${cardCount}`
    )

    // Assert unread badges visible
    const unreadBadgeCount = await watchPage.locator('.w-unread-badge').count()
    assert.ok(
      unreadBadgeCount >= 3,
      `[${language}] Expected unread badges visible (>=3), got ${unreadBadgeCount}`
    )

    // Wait for cover/avatar images to finish loading before taking screenshot
    await watchPage.waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll('img'))
        return imgs.length > 0 && imgs.every((img) => img.complete)
      },
      null,
      { timeout: 10000 }
    )

    await fs.mkdir(CHECK_DIR, { recursive: true })
    const screenshotPath = path.join(CHECK_DIR, `watch-${language}.png`)
    await watchPage.screenshot({ path: screenshotPath, fullPage: false })
    console.log(
      `[smoke:${language}] Watch page OK (${customFolderCount} custom folders, ${cardCount} cards, ${unreadBadgeCount} unread badges, lang="${brandSub}"/"${viewTitle}", screenshot=${screenshotPath})`
    )

    // Favorites tab: posts
    await watchPage.evaluate(() => {
      location.hash = '#/posts'
    })
    await watchPage.locator('.w-fv-post-card').first().waitFor({
      state: 'visible',
      timeout: 10000,
    })
    const favPostCount = await watchPage.locator('.w-fv-post-card').count()
    assert.ok(
      favPostCount >= 10,
      `[${language}] Expected favorite posts listed (>=10), got ${favPostCount}`
    )

    // Favorites tab: images
    await watchPage.evaluate(() => {
      location.hash = '#/images'
    })
    await watchPage.locator('.w-fv-img-tile').first().waitFor({
      state: 'visible',
      timeout: 10000,
    })
    const favImgCount = await watchPage.locator('.w-fv-img-tile').count()
    assert.ok(
      favImgCount >= 8,
      `[${language}] Expected favorite images listed (>=8), got ${favImgCount}`
    )
    console.log(
      `[smoke:${language}] Favorites OK (${favPostCount} posts, ${favImgCount} images)`
    )

    // Disable autoStartDownload before crawl test so headless run doesn't trigger file downloads
    await watchPage.evaluate(async () => {
      const res = await chrome.storage.local.get('pawchiveProSettings')
      const prev =
        res?.pawchiveProSettings && typeof res.pawchiveProSettings === 'object'
          ? res.pawchiveProSettings
          : {}
      await chrome.storage.local.set({
        pawchiveProSettings: { ...prev, autoStartDownload: false },
      })
    })
    await watchPage.close()

    // 3. Mock site checks
    const page = demo.context.pages()[0] || (await demo.context.newPage())
    attachErrorListeners(page)

    if (runExtraSiteChecks) {
      await page.goto('https://pawchive.pw/', { waitUntil: 'networkidle' })
      const homeRoots = await page.locator('[data-pwp-root]').count()
      assert.ok(
        homeRoots > 0,
        `Expected [data-pwp-root] on home page, got ${homeRoots}`
      )
      const creatorCards = await page.locator('.user-card').count()
      assert.equal(
        creatorCards,
        creators.length,
        'Expected all fake creators on home page'
      )
      const brandText = (
        await page.locator('.site-brand span').first().textContent()
      )?.trim()
      assert.equal(brandText, 'Demo Archive', `Unexpected brand: ${brandText}`)
      const footerText = (
        await page.locator('.site-footer').textContent()
      )?.trim()
      assert.equal(footerText, 'Demo data — not a real site')
      console.log(
        `[smoke:${language}] Home page OK (${creatorCards} creators, brand="${brandText}", ${homeRoots} roots)`
      )
    }

    // 4. Creator page (Tidepool Press — seeded with ~33% downloaded posts & smallest post count)
    const targetCreator =
      creators.find((c) => c.id === '648204') || creators[0]
    const creatorUrl = `https://pawchive.pw/${targetCreator.service}/user/${targetCreator.id}`
    await page.goto(creatorUrl, { waitUntil: 'networkidle' })

    const watchBtn = page.locator('.pwpWatchBtn')
    await watchBtn.waitFor({ state: 'visible', timeout: 10000 })
    const isFollowed = await watchBtn.evaluate((el) =>
      el.classList.contains('is-watched')
    )
    assert.ok(
      isFollowed,
      `[${language}] Expected .pwpWatchBtn to have .is-watched for seeded creator`
    )

    if (runExtraSiteChecks) {
      // Hover preview check
      const firstCard = page.locator('.post-card a[href*="/post/"]').first()
      await firstCard.waitFor({ state: 'visible', timeout: 5000 })
      const box = await firstCard.boundingBox()
      assert.ok(box, 'First post card has bounding box')
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
        steps: 5,
      })
      const previewImg = page.locator('#previewWorkWrap img')
      await previewImg.waitFor({ state: 'visible', timeout: 8000 })
      await page.waitForFunction(
        () => {
          const img = document.querySelector('#previewWorkWrap img')
          return Boolean(img && img.complete && img.naturalWidth > 0)
        },
        null,
        { timeout: 8000 }
      )
      await page.keyboard.press('Escape')
      console.log(`[smoke:${language}] Hover preview OK`)
    }

    // Trigger crawl so ShowBorderOnDownloadedWorks marks already-downloaded cards
    await page.keyboard.press('Alt+x')
    const startCrawlBtn = page.locator('[data-xztext="_startCrawl"]').first()
    await startCrawlBtn.waitFor({ state: 'visible', timeout: 5000 })
    await startCrawlBtn.click()
    await page.waitForFunction(
      () =>
        document.querySelectorAll('a[data-postkey].pwp-downloaded').length >= 5,
      null,
      { timeout: 30000 }
    )
    const downloadedMarkCount = await page
      .locator('a[data-postkey].pwp-downloaded')
      .count()
    console.log(
      `[smoke:${language}] Creator page OK (followed=true, ${downloadedMarkCount} cards marked .pwp-downloaded)`
    )

    if (runExtraSiteChecks) {
      // 5. Post page (creator 0 newest post: verify overlays + consistent image counts)
      const creator0 = creators[0]
      const newestPost = postsOf(creator0.service, creator0.id)[0]
      const postUrl = `https://pawchive.pw/${newestPost.service}/user/${newestPost.user}/post/${newestPost.id}`
      await page.goto(postUrl, { waitUntil: 'networkidle' })

      const postFavBtn = page.locator('.pwpPostFavBtn')
      await postFavBtn.waitFor({ state: 'visible', timeout: 10000 })
      const imgFavBtns = page.locator('.post__files .pwpImgFavBtn')
      await imgFavBtns.first().waitFor({ state: 'visible', timeout: 10000 })
      const imgFavCount = await imgFavBtns.count()
      assert.ok(imgFavCount > 0, 'Expected image favorite overlays on post page')

      const metaText = (
        await page.locator('.post-meta-row').textContent()
      )?.trim()
      const contentText = (
        await page.locator('.post__content').textContent()
      )?.trim()
      const headerMatch = /(\d+)\s+images?/.exec(metaText || '')
      const bodyMatch = /(\d+)\s+preview image\(s\)/.exec(contentText || '')
      assert.ok(headerMatch && bodyMatch, 'Expected image counts in header and body')
      assert.equal(
        headerMatch[1],
        bodyMatch[1],
        `Post image count mismatch: header=${headerMatch[1]} vs body=${bodyMatch[1]}`
      )
      console.log(
        `[smoke:${language}] Post page OK (postFavBtn + ${imgFavCount} image overlays, count=${headerMatch[1]})`
      )
    }

    assert.equal(
      pageErrors.length,
      0,
      `[${language}] Unexpected page errors: ${pageErrors.join('; ')}`
    )
    assert.equal(
      consoleErrors.length,
      0,
      `[${language}] Unexpected console errors: ${consoleErrors.join('; ')}`
    )
    console.log(`[smoke:${language}] PASSED (0 console/page errors)`)
  } finally {
    await demo.close()
  }
}

async function run() {
  await runForLanguage('en', { runExtraSiteChecks: true })
  await runForLanguage('zh-TW', { runExtraSiteChecks: false })
  console.log('[smoke] ALL CHECKS PASSED (en + zh-TW)')
}

run().catch((err) => {
  console.error('[smoke] FAILED:', err)
  process.exitCode = 1
})
