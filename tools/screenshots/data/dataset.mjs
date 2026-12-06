// Deterministic seeded fake dataset for the local Pawchive demo environment.
// All creator names, post titles, text, and asset references are synthetic.

import crypto from 'node:crypto'

/** Mulberry32 deterministic PRNG */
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

/** Deterministic canonical Pawchive data path: /xx/yy/<16-hex>.<ext> */
function makeDataPath(seedKey, ext) {
  const hash = crypto
    .createHash('sha256')
    .update(seedKey)
    .digest('hex')
    .slice(0, 16)
  return `/${hash.slice(0, 2)}/${hash.slice(2, 4)}/${hash}.${ext}`
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

/** Format a UTC timestamp as YYYY-MM-DDTHH:MM:SS */
function formatIsoDate(ms) {
  const d = new Date(ms)
  return (
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`
  )
}

const CREATOR_SEEDS = [
  {
    id: '104201',
    service: 'patreon',
    name: 'Aurora Studio',
    monogram: 'AS',
    bio: 'Soft atmospheric landscapes, lighting studies, and seasonal palette packs.',
    palette: ['#e0f2fe', '#7dd3fc', '#38bdf8', '#0284c7', '#0f172a'],
    postCount: 38,
    themes: [
      'Twilight Ridge Study',
      'Morning Mist Over Pine Valley',
      'Solstice Sky Palette Pack',
      'Glasshouse Botanicals',
      'Winter Harbor Reflections',
      'Cloudline Color Keys',
      'Northern Horizon Sketchbook',
      'Lantern Pier at Dusk',
    ],
  },
  {
    id: '208315',
    service: 'fanbox',
    name: 'Pixel Fox',
    monogram: 'PF',
    bio: 'Cozy isometric interiors, pixel-inspired tilesets, and retro color experiments.',
    palette: ['#ffedd5', '#fdba74', '#fb923c', '#ea580c', '#431407'],
    postCount: 44,
    themes: [
      'Cozy Tea Shop Isometric',
      'Autumn Alleyway Tileset',
      'Rooftop Greenhouse Diorama',
      'Night Market Lantern Props',
      'Bookshop Corner Study',
      'Station Platform Sprites',
      'Warm Amber Lighting Set',
      'Bakery Window Vignette',
    ],
  },
  {
    id: '315490',
    service: 'subscribestar',
    name: 'Mossy Lantern',
    monogram: 'ML',
    bio: 'Forest architecture, botanical motifs, and storybook environment concepts.',
    palette: ['#dcfce7', '#86efac', '#4ade80', '#16a34a', '#14532d'],
    postCount: 29,
    themes: [
      'Fern Hollow Bridge Concept',
      'Old Mill Courtyard Study',
      'Rainy Canopy Silhouettes',
      'Stone Archway Flora Pack',
      'Mossy Steps Composition',
      'Woodland Shrine Moodboard',
      'Spring Creek Water Studies',
      'Sunbeam Clearing Sketch',
    ],
  },
  {
    id: '429108',
    service: 'patreon',
    name: 'Velvet Horizon',
    monogram: 'VH',
    bio: 'Abstract geometric posters, pastel gradients, and minimalist shape studies.',
    palette: ['#f3e8ff', '#d8b4fe', '#c084fc', '#9333ea', '#3b0764'],
    postCount: 34,
    themes: [
      'Lilac Dusk Geometry',
      'Floating Arches Composition',
      'Orbital Balance Poster',
      'Soft Violet Gradient Study',
      'Prism Courtyard Series',
      'Quiet Horizon Minimal',
      'Echoing Rings Variant',
      'Moonlit Terrace Shapes',
    ],
  },
  {
    id: '537622',
    service: 'fanbox',
    name: 'Copper Kettle',
    monogram: 'CK',
    bio: 'Warm tabletop still-lifes, ceramic texture brushes, and illustrated recipes.',
    palette: ['#fef3c7', '#fcd34d', '#f59e0b', '#b45309', '#451a03'],
    postCount: 24,
    themes: [
      'Morning Pour-Over Still Life',
      'Stoneware Glaze Swatches',
      'Spiced Pear Tart Card',
      'Kitchen Shelf Props',
      'Honeycomb Texture Sheet',
      'Brass Teapot Highlights',
      'Linen Tablecloth Studies',
      'Pantry Jar Collection',
    ],
  },
  {
    id: '648204',
    service: 'subscribestar',
    name: 'Tidepool Press',
    monogram: 'TP',
    bio: 'Coastal printmaking, sea-glass colorways, and calm ocean abstracts.',
    palette: ['#ccfbf1', '#5eead4', '#14b8a6', '#0f766e', '#134e4a'],
    postCount: 21,
    themes: [
      'Low Tide Pool Patterns',
      'Sea Glass Linocut Series',
      'Driftwood Cove Print',
      'Lighthouse Fog Study',
      'Kelp Ribbon Motifs',
      'Harbor Buoy Colorways',
      'Salt Air Horizon',
      'Pebble Shore Grid',
    ],
  },
  {
    id: '751930',
    service: 'patreon',
    name: 'Paper Crane Lab',
    monogram: 'PC',
    bio: 'Origami-inspired paper craft, folded light studies, and vector patterns.',
    palette: ['#ffe4e6', '#fda4af', '#fb7185', '#e11d48', '#4c0519'],
    postCount: 41,
    themes: [
      'Folded Crane Shadow Study',
      'Blossom Paper Cutout',
      'Origami Tessellation Sheet',
      'Coral Fan Pattern Pack',
      'Layered Cardstock Relief',
      'Geometric Mobile Concept',
      'Washi Texture Samples',
      'Festival Garland Icons',
    ],
  },
]

const BODY_SNIPPETS = [
  'Thank you for supporting this demo studio! This sample post includes high-resolution geometric previews and color study variations.',
  'Here is a fresh batch of synthetic placeholder illustrations created for testing gallery browsing, previews, and batch downloads.',
  'Sharing this week’s color exploration and layered variations. All visuals are procedurally generated SVG-to-PNG demo assets.',
  'A compact set of abstract studies with alternate palettes and composition crops. Feedback is always welcome!',
  'Wrapping up this mini series with a few extra sample frames and a clean archive bundle for testing non-image attachments.',
]

const VARIANTS_PER_CREATOR = 24

// Build deterministic art specs (one per creator x variant)
const artSpecs = []
for (let cIdx = 0; cIdx < CREATOR_SEEDS.length; cIdx++) {
  const c = CREATOR_SEEDS[cIdx]
  for (let v = 0; v < VARIANTS_PER_CREATOR; v++) {
    artSpecs.push({
      assetId: `art-${c.id}-${pad2(v + 1)}`,
      creatorId: c.id,
      creatorName: c.name,
      palette: c.palette,
      variantIndex: v,
      label: `Sample ${pad2(v + 1)}`,
      seed: (cIdx + 1) * 1000 + v * 37 + 13,
    })
  }
}

const rng = mulberry32(20260401)

// Spread post timestamps across 2025-01-15 to 2026-10-15
const DATE_START = Date.UTC(2025, 0, 15, 8, 0, 0)
const DATE_END = Date.UTC(2026, 9, 15, 20, 0, 0)

const creators = []
const postsByCreatorId = new Map()
const postsByKey = new Map()
const assetByPath = new Map()

for (let cIdx = 0; cIdx < CREATOR_SEEDS.length; cIdx++) {
  const seed = CREATOR_SEEDS[cIdx]
  const creatorPosts = []

  // Generate sorted timestamps (newest first)
  const timestamps = []
  for (let i = 0; i < seed.postCount; i++) {
    const frac = (i + rng() * 0.65) / seed.postCount
    const ts = Math.round(DATE_END - frac * (DATE_END - DATE_START))
    timestamps.push(ts)
  }
  timestamps.sort((a, b) => b - a)

  for (let i = 0; i < seed.postCount; i++) {
    const postNumber = seed.postCount - i
    const postId = String(900000 + cIdx * 10000 + postNumber)
    const published = formatIsoDate(timestamps[i])
    const added = formatIsoDate(timestamps[i] + 3600 * 1000)
    const theme = seed.themes[i % seed.themes.length]
    const edition = Math.floor(i / seed.themes.length) + 1
    const title = edition > 1 ? `${theme} — Vol. ${edition}` : theme

    // Cover image (always present); stride 7 is coprime with 24 so no variant
    // repeats within 24 consecutive posts
    const coverVariant = (i * 7 + cIdx * 5) % VARIANTS_PER_CREATOR
    const coverAssetId = `art-${seed.id}-${pad2(coverVariant + 1)}`
    const coverPath = makeDataPath(`cover:${seed.id}:${postId}`, 'png')
    const coverName = `cover_${postId}.png`
    const coverFile = { name: coverName, path: coverPath }
    assetByPath.set(coverPath, {
      assetId: coverAssetId,
      ext: 'png',
      name: coverName,
      creatorId: seed.id,
    })

    // 1 to 8 image attachments
    const imgCount = 1 + Math.floor(rng() * 8)
    const attachments = []
    for (let j = 0; j < imgCount; j++) {
      const variant = (coverVariant + j + 1) % VARIANTS_PER_CREATOR
      const assetId = `art-${seed.id}-${pad2(variant + 1)}`
      const imgPath = makeDataPath(`img:${seed.id}:${postId}:${j}`, 'png')
      const imgName = `sample_${postId}_${pad2(j + 1)}.png`
      attachments.push({ name: imgName, path: imgPath })
      assetByPath.set(imgPath, {
        assetId,
        ext: 'png',
        name: imgName,
        creatorId: seed.id,
      })
    }

    // Add a .zip or .psd attachment on a few posts (~20%)
    if (i % 5 === 1) {
      const ext = i % 10 === 1 ? 'zip' : 'psd'
      const bundlePath = makeDataPath(`extra:${seed.id}:${postId}`, ext)
      const bundleName = `pack_${postId}.${ext}`
      attachments.push({ name: bundleName, path: bundlePath })
      assetByPath.set(bundlePath, {
        assetId: null,
        ext,
        name: bundleName,
        creatorId: seed.id,
      })
    }

    const totalImages = (coverFile?.path ? 1 : 0) + imgCount
    const snippet = BODY_SNIPPETS[(cIdx + i) % BODY_SNIPPETS.length]
    const content = `<p>${snippet}</p><p>Included in this demo post: ${totalImages} preview image(s) from ${seed.name}.</p>`

    const post = {
      id: postId,
      user: seed.id,
      service: seed.service,
      title,
      substring: snippet,
      content,
      embed: {},
      shared_file: false,
      added,
      published,
      edited: published,
      file: coverFile,
      attachments,
      has_full: true,
      preview_state: null,
      origin: null,
    }

    creatorPosts.push(post)
    postsByKey.set(`${seed.service}/${seed.id}/${postId}`, post)
  }

  const creator = {
    id: seed.id,
    public_id: null,
    service: seed.service,
    name: seed.name,
    monogram: seed.monogram,
    bio: seed.bio,
    palette: seed.palette,
    indexed: formatIsoDate(DATE_START),
    updated: creatorPosts[0]?.published ?? formatIsoDate(DATE_END),
    relation_id: null,
    postCount: creatorPosts.length,
  }

  creators.push(creator)
  postsByCreatorId.set(seed.id, creatorPosts)
}

/** Look up a creator by (service, id) or by (id) alone */
function getCreator(serviceOrId, maybeId) {
  if (maybeId !== undefined) {
    return (
      creators.find((c) => c.service === serviceOrId && c.id === maybeId) ??
      null
    )
  }
  return creators.find((c) => c.id === serviceOrId) ?? null
}

/** Return all posts for a creator (newest first). Accepts (creatorId) or (service, creatorId). */
function postsOf(serviceOrId, maybeId) {
  if (maybeId !== undefined) {
    const creator = getCreator(serviceOrId, maybeId)
    return creator ? (postsByCreatorId.get(creator.id) ?? []) : []
  }
  return postsByCreatorId.get(serviceOrId) ?? []
}

/** Look up a single post by (service, creatorId, postId) */
function getPost(service, creatorId, postId) {
  return postsByKey.get(`${service}/${creatorId}/${postId}`) ?? null
}

/** Convert a creator record to the Pawchive ProfileApiResponse JSON shape */
function toProfileApi(creator) {
  return {
    id: creator.id,
    public_id: creator.public_id,
    service: creator.service,
    name: creator.name,
    indexed: creator.indexed,
    updated: creator.updated,
    relation_id: creator.relation_id,
  }
}

/** Convert a post record to the Pawchive PostsApiItem JSON shape */
function toPostsApiItem(post) {
  return {
    id: post.id,
    user: post.user,
    service: post.service,
    title: post.title,
    substring: post.substring,
    published: post.published,
    file: post.file,
    attachments: post.attachments,
    has_full: post.has_full,
    preview_state: post.preview_state,
    origin: post.origin,
  }
}

/** Convert a post record to the canonical PostApiResponse JSON shape */
function toPostApiResponse(post) {
  return {
    post: {
      id: post.id,
      user: post.user,
      service: post.service,
      title: post.title,
      content: post.content,
      embed: post.embed,
      shared_file: post.shared_file,
      added: post.added,
      published: post.published,
      edited: post.edited,
      file: post.file,
      attachments: post.attachments,
      has_full: post.has_full,
      preview_state: post.preview_state,
      origin: post.origin,
    },
    attachments: post.attachments,
    previews: [],
  }
}

export {
  creators,
  artSpecs,
  assetByPath,
  getCreator,
  postsOf,
  getPost,
  toProfileApi,
  toPostsApiItem,
  toPostApiResponse,
}
