// Starts the local mock Pawchive HTTPS server and launches Chromium via Playwright
// with the built Better Pawchive extension loaded from dist/.

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { ensureAssets } from './gen-assets.mjs'
import { seedDemo } from './seed.mjs'
import { startServer } from './server.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..', '..')
const DIST_DIR = path.join(REPO_ROOT, 'dist')
const CACHE_DIR = path.join(__dirname, '.cache')
const DEFAULT_PROFILE_DIR = path.join(CACHE_DIR, 'profile')

/** Extract Chrome extension ID from a chrome-extension://<id>/... URL */
function parseExtensionId(url) {
  const match = /^chrome-extension:\/\/([a-z]{32})\//i.exec(url || '')
  return match ? match[1] : null
}

/**
 * Start the mock Pawchive server and launch a Playwright Chromium persistent context
 * with the Better Pawchive extension loaded.
 *
 * @param {object} [options]
 * @param {boolean} [options.headless=false] Run Chromium in headless mode (uses full Chromium with extension support)
 * @param {boolean} [options.cleanProfile=false] Wipe profile directory before launching
 * @param {string} [options.profileDir] Custom persistent profile directory
 * @param {boolean} [options.silent=false] Suppress startup logs
 * @param {{ width: number, height: number }} [options.viewport] Browser viewport size
 * @param {number} [options.deviceScaleFactor=1] Device scale factor
 * @param {string} [options.locale] Browser locale (e.g. 'en-US' or 'zh-TW')
 * @param {string} [options.timezoneId] Fixed IANA timezone (e.g. 'Asia/Taipei')
 * @param {string} [options.downloadsPath] Directory for browser/extension downloads
 * @param {boolean | number | { chunkCount?: number, chunkDelayMs?: number } | null} [options.slowFiles] Optional throttling for file.pawchive.pw responses
 * @returns {Promise<{ context: import('playwright').BrowserContext, extensionId: string, port: number, setSlowFiles: (next: any) => void, close: () => Promise<void> }>}
 */
export async function startDemo({
  headless = false,
  cleanProfile = false,
  profileDir = DEFAULT_PROFILE_DIR,
  silent = false,
  viewport = { width: 1440, height: 900 },
  deviceScaleFactor = 1,
  locale,
  timezoneId,
  downloadsPath,
  slowFiles = null,
} = {}) {
  // Verify dist/ has been built
  try {
    await fs.access(path.join(DIST_DIR, 'manifest.json'))
  } catch {
    throw new Error(
      `Extension build not found at ${DIST_DIR}. Run "npm run build" first.`
    )
  }

  // Generate placeholder assets if the cache is missing
  await ensureAssets({ silent })

  // Listen on 127.0.0.1:443 so https://pawchive.pw/ works without a port suffix
  let srv
  try {
    srv = await startServer({ port: 443, host: '127.0.0.1', silent, slowFiles })
  } catch (err) {
    throw new Error(
      `Failed to bind mock HTTPS server on 127.0.0.1:443 (${err.code || err.message}). ` +
        'Ensure port 443 is free on localhost.'
    )
  }

  if (cleanProfile) {
    await fs.rm(profileDir, { recursive: true, force: true })
  }
  await fs.mkdir(profileDir, { recursive: true })

  if (downloadsPath) {
    await fs.mkdir(downloadsPath, { recursive: true })
    const defaultDir = path.join(profileDir, 'Default')
    await fs.mkdir(defaultDir, { recursive: true })
    const prefsPath = path.join(defaultDir, 'Preferences')
    let prefs = {}
    try {
      prefs = JSON.parse(await fs.readFile(prefsPath, 'utf8'))
    } catch {
      prefs = {}
    }
    prefs.download = {
      ...(prefs.download || {}),
      default_directory: path.resolve(downloadsPath),
      prompt_for_download: false,
      directory_upgrade: true,
    }
    prefs.savefile = {
      ...(prefs.savefile || {}),
      default_directory: path.resolve(downloadsPath),
    }
    await fs.writeFile(prefsPath, JSON.stringify(prefs), 'utf8')
  }

  const hostRules =
    srv.port === 443
      ? 'MAP pawchive.pw 127.0.0.1, MAP *.pawchive.pw 127.0.0.1'
      : `MAP pawchive.pw 127.0.0.1:${srv.port}, MAP *.pawchive.pw 127.0.0.1:${srv.port}`

  const args = [
    `--disable-extensions-except=${DIST_DIR}`,
    `--load-extension=${DIST_DIR}`,
    `--host-resolver-rules=${hostRules}`,
    '--ignore-certificate-errors',
    '--no-first-run',
    '--no-default-browser-check',
    ...(locale ? [`--lang=${locale}`, `--accept-lang=${locale}`] : []),
  ]

  let context
  try {
    context = await chromium.launchPersistentContext(profileDir, {
      channel: 'chromium',
      headless,
      ignoreHTTPSErrors: true,
      viewport,
      deviceScaleFactor,
      ...(locale ? { locale } : {}),
      ...(timezoneId ? { timezoneId } : {}),
      args,
    })
  } catch (err) {
    await srv.close().catch(() => {})
    throw err
  }

  // Override Playwright's default Browser.setDownloadBehavior('allowAndName')
  // which renames downloads to random UUIDs; 'allow' preserves real filenames
  // while still writing strictly inside downloadsPath.
  if (downloadsPath) {
    const firstPage = context.pages()[0] || (await context.newPage())
    const cdp = await context.newCDPSession(firstPage)
    await cdp.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: path.resolve(downloadsPath),
      eventsEnabled: false,
    })
    await cdp.detach().catch(() => {})
  }

  // Resolve extension ID from the MV3 background service worker
  let worker = context.serviceWorkers()[0]
  if (!worker) {
    worker = await context.waitForEvent('serviceworker', { timeout: 15000 })
  }
  const extensionId = parseExtensionId(worker.url())
  if (!extensionId) {
    await context.close().catch(() => {})
    await srv.close().catch(() => {})
    throw new Error(`Could not determine extension ID from worker URL: ${worker.url()}`)
  }

  let closed = false
  async function close() {
    if (closed) return
    closed = true
    await context.close().catch(() => {})
    await srv.close().catch(() => {})
  }

  return {
    context,
    extensionId,
    port: srv.port,
    setSlowFiles: srv.setSlowFiles,
    close,
  }
}

// CLI entry point: npm run demo [-- --no-seed] [-- --lang zh-TW]
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

function parseCliArgs(argv) {
  let noSeed = false
  let lang = 'en'
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--no-seed') {
      noSeed = true
    } else if (arg === '--lang' && argv[i + 1]) {
      lang = argv[++i]
    } else if (arg.startsWith('--lang=')) {
      lang = arg.slice('--lang='.length)
    }
  }
  return { noSeed, lang }
}

async function isProfileFresh(profileDir) {
  try {
    await fs.access(path.join(profileDir, 'Default'))
    return false
  } catch {
    return true
  }
}

if (isDirectRun) {
  const { noSeed, lang } = parseCliArgs(process.argv.slice(2))
  const freshProfile = await isProfileFresh(DEFAULT_PROFILE_DIR)
  const demo = await startDemo({ headless: false })
  console.log(`[demo] Mock Pawchive server running on https://127.0.0.1:${demo.port}`)
  console.log(`[demo] Extension loaded: ${demo.extensionId}`)

  if (freshProfile && !noSeed) {
    console.log(`[demo] Fresh profile detected — seeding demo data (lang=${lang})...`)
    await seedDemo({
      context: demo.context,
      extensionId: demo.extensionId,
      language: lang,
    })
    console.log('[demo] Demo data seeded.')
  }

  console.log('[demo] Opening https://pawchive.pw/ — close the browser window or press Ctrl+C to exit.')

  const page = demo.context.pages()[0] || (await demo.context.newPage())
  await page.goto('https://pawchive.pw/', { waitUntil: 'domcontentloaded' })

  const shutdown = async () => {
    await demo.close()
    process.exit(0)
  }

  demo.context.on('close', () => {
    void demo.close().then(() => process.exit(0))
  })
  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}
