// Generates synthetic placeholder PNG artwork, thumbnails, avatars, and banners
// from procedural SVGs using sharp. Output goes to tools/screenshots/.cache/assets/.

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { artSpecs, creators } from './data/dataset.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ASSET_CACHE_DIR = path.join(__dirname, '.cache', 'assets')
const FULL_DIR = path.join(ASSET_CACHE_DIR, 'full')
const THUMB_DIR = path.join(ASSET_CACHE_DIR, 'thumb')
const ICONS_DIR = path.join(ASSET_CACHE_DIR, 'icons')
const BANNERS_DIR = path.join(ASSET_CACHE_DIR, 'banners')
const MANIFEST_PATH = path.join(ASSET_CACHE_DIR, '.manifest.json')
const CACHE_VERSION = 2

function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Build an abstract geometric SVG for a given art spec */
function buildArtSvg(spec) {
  const rng = mulberry32(spec.seed)
  // Mix of landscape, square, and portrait aspect ratios for natural gallery rhythm
  const dims = [
    [960, 720],
    [800, 960],
    [960, 640],
    [840, 840],
  ]
  const [w, h] = dims[spec.variantIndex % dims.length]
  const [c0, c1, c2, c3, c4] = spec.palette
  const angle = Math.round(rng() * 360)

  const shapes = []

  // Soft layered horizon wave
  const waveY = Math.round(h * (0.55 + rng() * 0.2))
  const cp1y = Math.round(waveY - h * (0.1 + rng() * 0.14))
  const cp2y = Math.round(waveY + h * (0.06 + rng() * 0.12))
  shapes.push(
    `<path d="M 0 ${waveY} C ${Math.round(w * 0.33)} ${cp1y}, ${Math.round(w * 0.66)} ${cp2y}, ${w} ${waveY - 24} L ${w} ${h} L 0 ${h} Z" fill="${c2}" fill-opacity="0.45"/>`
  )

  // Translucent circles and rings
  const circleCount = 3 + Math.floor(rng() * 4)
  for (let i = 0; i < circleCount; i++) {
    const cx = Math.round(w * (0.12 + rng() * 0.76))
    const cy = Math.round(h * (0.14 + rng() * 0.68))
    const r = Math.round(Math.min(w, h) * (0.08 + rng() * 0.2))
    const color = [c0, c1, c2, c3][i % 4]
    if (i % 3 === 2) {
      shapes.push(
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${Math.round(6 + rng() * 10)}" stroke-opacity="0.55"/>`
      )
    } else {
      shapes.push(
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" fill-opacity="${(0.28 + rng() * 0.35).toFixed(2)}"/>`
      )
    }
  }

  // Rounded geometric accents
  const rectCount = 2 + Math.floor(rng() * 3)
  for (let i = 0; i < rectCount; i++) {
    const rw = Math.round(w * (0.12 + rng() * 0.24))
    const rh = Math.round(h * (0.08 + rng() * 0.2))
    const rx = Math.round(w * (0.08 + rng() * 0.65))
    const ry = Math.round(h * (0.1 + rng() * 0.65))
    const rot = Math.round((rng() - 0.5) * 36)
    const color = [c1, c2, c3, c4][i % 4]
    shapes.push(
      `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="${Math.round(Math.min(rw, rh) * 0.22)}" fill="${color}" fill-opacity="0.24" transform="rotate(${rot} ${rx + rw / 2} ${ry + rh / 2})"/>`
    )
  }

  // Subtle decorative grid dots
  const dotColor = c4
  const dotGroup = []
  const startX = Math.round(w * 0.08)
  const startY = Math.round(h * 0.08)
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 3; gy++) {
      dotGroup.push(
        `<circle cx="${startX + gx * 22}" cy="${startY + gy * 22}" r="3" fill="${dotColor}" fill-opacity="0.22"/>`
      )
    }
  }

  const label = escapeXml(spec.label)
  const studio = escapeXml(spec.creatorName)

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" gradientTransform="rotate(${angle})">
      <stop offset="0%" stop-color="${c0}"/>
      <stop offset="55%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  ${shapes.join('\n  ')}
  ${dotGroup.join('\n  ')}
  <g transform="translate(${w - 220}, ${h - 68})">
    <rect width="196" height="44" rx="10" fill="${c4}" fill-opacity="0.68"/>
    <text x="16" y="21" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="600" fill="#ffffff">${label}</text>
    <text x="16" y="36" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#e2e8f0">${studio}</text>
  </g>
</svg>`

  return { svg, width: w, height: h }
}

/** Build a 160x160 monogram/identicon avatar SVG for a creator */
function buildAvatarSvg(creator) {
  const [c0, c1, c2, c3, c4] = creator.palette
  const mono = escapeXml(creator.monogram)
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <linearGradient id="avbg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c3}"/>
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="28" fill="url(#avbg)"/>
  <circle cx="34" cy="34" r="40" fill="${c0}" fill-opacity="0.32"/>
  <circle cx="132" cy="134" r="46" fill="${c2}" fill-opacity="0.38"/>
  <circle cx="80" cy="80" r="52" fill="${c4}" fill-opacity="0.22"/>
  <text x="80" y="96" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="52" font-weight="700" fill="#ffffff" letter-spacing="2">${mono}</text>
</svg>`
}

/** Build a 1200x320 creator banner SVG */
function buildBannerSvg(creator) {
  const [c0, c1, c2, c3] = creator.palette
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="320" viewBox="0 0 1200 320">
  <defs>
    <linearGradient id="bn" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c0}"/>
      <stop offset="50%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c3}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="320" fill="url(#bn)"/>
  <circle cx="220" cy="280" r="190" fill="${c2}" fill-opacity="0.3"/>
  <circle cx="980" cy="60" r="220" fill="${c0}" fill-opacity="0.25"/>
  <path d="M 0 230 C 320 150, 760 300, 1200 190 L 1200 320 L 0 320 Z" fill="${c3}" fill-opacity="0.22"/>
</svg>`
}

async function isCacheValid() {
  try {
    const raw = await fs.readFile(MANIFEST_PATH, 'utf8')
    const meta = JSON.parse(raw)
    if (
      meta.version !== CACHE_VERSION ||
      meta.artCount !== artSpecs.length ||
      meta.creatorCount !== creators.length
    ) {
      return false
    }
    // Spot-check one file of each category
    await fs.access(path.join(FULL_DIR, `${artSpecs[0].assetId}.png`))
    await fs.access(path.join(THUMB_DIR, `${artSpecs[0].assetId}.png`))
    await fs.access(path.join(ICONS_DIR, `${creators[0].id}.png`))
    await fs.access(path.join(BANNERS_DIR, `${creators[0].id}.png`))
    return true
  } catch {
    return false
  }
}

/**
 * Generate all synthetic PNG assets into tools/screenshots/.cache/assets/.
 * Skips regeneration if the cache manifest is already up to date unless force=true.
 */
export async function ensureAssets({ force = false, silent = false } = {}) {
  if (!force && (await isCacheValid())) {
    return { generated: false, dir: ASSET_CACHE_DIR }
  }

  await Promise.all([
    fs.mkdir(FULL_DIR, { recursive: true }),
    fs.mkdir(THUMB_DIR, { recursive: true }),
    fs.mkdir(ICONS_DIR, { recursive: true }),
    fs.mkdir(BANNERS_DIR, { recursive: true }),
  ])

  if (!silent) {
    console.log(
      `[demo] Generating ${artSpecs.length} artwork variants + ${creators.length} creator avatars/banners...`
    )
  }

  // Generate artwork full + thumbnail PNGs in small concurrent batches
  const batchSize = 8
  for (let i = 0; i < artSpecs.length; i += batchSize) {
    const batch = artSpecs.slice(i, i + batchSize)
    await Promise.all(
      batch.map(async (spec) => {
        const { svg } = buildArtSvg(spec)
        const svgBuf = Buffer.from(svg, 'utf8')
        const fullPath = path.join(FULL_DIR, `${spec.assetId}.png`)
        const thumbPath = path.join(THUMB_DIR, `${spec.assetId}.png`)
        await sharp(svgBuf).png({ compressionLevel: 6 }).toFile(fullPath)
        await sharp(svgBuf)
          .resize({ width: 420, withoutEnlargement: true })
          .png({ compressionLevel: 6 })
          .toFile(thumbPath)
      })
    )
  }

  // Generate creator avatars and banners
  await Promise.all(
    creators.map(async (creator) => {
      const avatarBuf = Buffer.from(buildAvatarSvg(creator), 'utf8')
      const bannerBuf = Buffer.from(buildBannerSvg(creator), 'utf8')
      await sharp(avatarBuf)
        .png({ compressionLevel: 6 })
        .toFile(path.join(ICONS_DIR, `${creator.id}.png`))
      await sharp(bannerBuf)
        .png({ compressionLevel: 6 })
        .toFile(path.join(BANNERS_DIR, `${creator.id}.png`))
    })
  )

  await fs.writeFile(
    MANIFEST_PATH,
    JSON.stringify(
      {
        version: CACHE_VERSION,
        artCount: artSpecs.length,
        creatorCount: creators.length,
      },
      null,
      2
    ),
    'utf8'
  )

  if (!silent) {
    console.log(`[demo] Assets ready in ${ASSET_CACHE_DIR}`)
  }
  return { generated: true, dir: ASSET_CACHE_DIR }
}

// Allow running directly: node tools/screenshots/gen-assets.mjs [--force]
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isDirectRun) {
  const force = process.argv.includes('--force')
  ensureAssets({ force }).catch((err) => {
    console.error('[demo] Failed to generate assets:', err)
    process.exitCode = 1
  })
}
