// Local HTTPS mock server for pawchive.pw, img.pawchive.pw, and file.pawchive.pw.
// Serves JSON API endpoints, generated PNG assets, and clean server-rendered HTML pages.

import fs from 'node:fs/promises'
import https from 'node:https'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import selfsigned from 'selfsigned'
import {
  assetByPath,
  creators,
  getCreator,
  getPost,
  postsOf,
  toPostApiResponse,
  toPostsApiItem,
  toProfileApi,
} from './data/dataset.mjs'
import { ASSET_CACHE_DIR, ensureAssets } from './gen-assets.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CERT_DIR = path.join(__dirname, '.cache', 'cert')
const KEY_PATH = path.join(CERT_DIR, 'pawchive-demo.key.pem')
const CERT_PATH = path.join(CERT_DIR, 'pawchive-demo.cert.pem')
const PAGE_SIZE = 50

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Generate or load a cached self-signed TLS cert covering pawchive.pw and *.pawchive.pw */
async function ensureCert() {
  try {
    const [key, cert] = await Promise.all([
      fs.readFile(KEY_PATH, 'utf8'),
      fs.readFile(CERT_PATH, 'utf8'),
    ])
    if (key && cert) return { key, cert }
  } catch {
    // Not cached yet; generate below
  }

  await fs.mkdir(CERT_DIR, { recursive: true })
  const pems = await selfsigned.generate(
    [{ name: 'commonName', value: 'pawchive.pw' }],
    {
      algorithm: 'sha256',
      keySize: 2048,
      notAfterDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      extensions: [
        { name: 'basicConstraints', cA: false },
        {
          name: 'keyUsage',
          digitalSignature: true,
          keyEncipherment: true,
        },
        {
          name: 'extKeyUsage',
          serverAuth: true,
        },
        {
          name: 'subjectAltName',
          altNames: [
            { type: 2, value: 'pawchive.pw' },
            { type: 2, value: '*.pawchive.pw' },
            { type: 2, value: 'img.pawchive.pw' },
            { type: 2, value: 'file.pawchive.pw' },
            { type: 7, ip: '127.0.0.1' },
          ],
        },
      ],
    }
  )

  await Promise.all([
    fs.writeFile(KEY_PATH, pems.private, 'utf8'),
    fs.writeFile(CERT_PATH, pems.cert, 'utf8'),
  ])
  return { key: pems.private, cert: pems.cert }
}

const SHARED_CSS = `
:root {
  --bg: #f6f7f9;
  --surface: #ffffff;
  --border: #e2e8f0;
  --text: #0f172a;
  --muted: #64748b;
  --accent: #2563eb;
  --accent-soft: #eff6ff;
  --radius: 12px;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}
a { color: inherit; text-decoration: none; }
.site-nav {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 14px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 10;
}
.site-brand {
  font-weight: 700;
  font-size: 18px;
  letter-spacing: -0.02em;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.site-badge {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 2px 8px;
  border-radius: 999px;
}
.container {
  max-width: 1180px;
  margin: 0 auto;
  padding: 28px 24px 48px;
}
.page-heading {
  margin: 0 0 6px;
  font-size: 26px;
  letter-spacing: -0.02em;
}
.page-sub {
  margin: 0 0 24px;
  color: var(--muted);
  font-size: 14px;
}
.creator-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 18px;
}
.user-card {
  display: flex;
  align-items: center;
  gap: 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.user-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.06);
}
.user-card__icon {
  width: 68px;
  height: 68px;
  border-radius: 16px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border);
}
.user-card__meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.user-card__name {
  font-weight: 700;
  font-size: 16px;
  color: var(--text);
}
.user-card__service {
  display: inline-block;
  width: fit-content;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  background: var(--bg);
  border: 1px solid var(--border);
  padding: 1px 7px;
  border-radius: 6px;
}
.user-card__bio {
  font-size: 13px;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.user-header {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  margin-bottom: 24px;
}
.user-header__banner {
  height: 150px;
  background-size: cover;
  background-position: center;
}
.user-header__inner {
  padding: 18px 24px 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
}
.user-header__avatar {
  width: 80px;
  height: 80px;
  border-radius: 18px;
  border: 3px solid var(--surface);
  margin-top: -46px;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.1);
}
.user-header__info {
  flex: 1;
  min-width: 220px;
}
.user-header__name {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
}
.user-header__bio {
  margin: 4px 0 0;
  font-size: 14px;
  color: var(--muted);
}
.user-header__actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.demo-pill {
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 8px;
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--muted);
}
.search-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 18px;
}
.search-bar input {
  flex: 1;
  max-width: 340px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 14px;
  background: var(--surface);
}
.search-bar button {
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  font-weight: 600;
  cursor: pointer;
}
.post-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}
.post-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.post-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.06);
}
.post-card > a {
  display: block;
  position: relative;
}
.post-card__thumb {
  aspect-ratio: 4 / 3;
  background: #e2e8f0;
  overflow: hidden;
}
.post-card__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.post-card__info {
  padding: 12px 14px;
}
.post-card__title {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.post-card__meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted);
}
.pagination {
  margin-top: 24px;
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
}
.pagination a, .pagination span {
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 13px;
}
.pagination .is-current {
  background: var(--accent);
  color: #ffffff;
  border-color: var(--accent);
}
.post-shell {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 24px 28px;
}
.post-author {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  color: var(--muted);
  font-size: 14px;
}
.post-author img {
  width: 34px;
  height: 34px;
  border-radius: 9px;
}
.post__user-name {
  font-weight: 600;
  color: var(--text);
}
.post__title {
  margin: 0 0 8px;
  font-size: 26px;
  letter-spacing: -0.02em;
}
.post-meta-row {
  display: flex;
  gap: 12px;
  color: var(--muted);
  font-size: 13px;
  margin-bottom: 14px;
}
.post__actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}
.post__body {
  border-top: 1px solid var(--border);
  padding-top: 18px;
}
.post__content {
  margin-bottom: 22px;
  color: #334155;
  font-size: 15px;
}
.post__files {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}
.post__thumbnail figure {
  margin: 0;
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--bg);
}
.post__thumbnail a.fileThumb {
  display: block;
}
.post__thumbnail img {
  width: 100%;
  height: auto;
  display: block;
}
.post__attachments {
  margin: 24px 0 0;
  padding: 16px 20px;
  list-style: none;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 10px;
}
.post__attachments li {
  margin: 4px 0;
  font-size: 14px;
}
.post__attachments a {
  color: var(--accent);
  font-weight: 500;
}
.site-footer {
  text-align: center;
  color: var(--muted);
  font-size: 13px;
  padding: 24px;
  border-top: 1px solid var(--border);
  margin-top: 32px;
}
`

function renderPage({ title, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%232563eb'/><text x='16' y='22' text-anchor='middle' font-family='sans-serif' font-size='18' font-weight='700' fill='white'>D</text></svg>">
  <title>${escapeHtml(title)} — Demo Archive</title>
  <style>${SHARED_CSS}</style>
</head>
<body>
  <header class="site-nav">
    <a class="site-brand" href="/">
      <span>Demo Archive</span>
      <span class="site-badge">Local Demo</span>
    </a>
    <nav>
      <a class="demo-pill" href="/">All Creators</a>
    </nav>
  </header>
  <main class="container">
    ${body}
  </main>
  <footer class="site-footer">Demo data — not a real site</footer>
</body>
</html>`
}

function renderHomePage() {
  const cards = creators
    .map(
      (c) => `
      <a class="user-card" href="/${escapeHtml(c.service)}/user/${escapeHtml(c.id)}">
        <img class="user-card__icon" src="https://pawchive.pw/icons/${escapeHtml(c.service)}/${escapeHtml(c.id)}" alt="${escapeHtml(c.name)}">
        <div class="user-card__meta">
          <span class="user-card__name">${escapeHtml(c.name)}</span>
          <span class="user-card__service">${escapeHtml(c.service)} · ${c.postCount} posts</span>
          <span class="user-card__bio">${escapeHtml(c.bio)}</span>
        </div>
      </a>`
    )
    .join('\n')

  return renderPage({
    title: 'Creators',
    body: `
      <h1 class="page-heading">Demo Creators</h1>
      <p class="page-sub">Synthetic creator directory for testing Better Pawchive previews, watchlist, and batch downloads.</p>
      <section class="creator-grid">${cards}</section>
    `,
  })
}

function renderCreatorPage(creator, allPosts, { offset, query }) {
  const filtered = query
    ? allPosts.filter((p) =>
        p.title.toLowerCase().includes(query.toLowerCase())
      )
    : allPosts
  const pagePosts = filtered.slice(offset, offset + PAGE_SIZE)

  const cards = pagePosts
    .map((p) => {
      const coverSrc = p.file?.path
        ? `https://img.pawchive.pw/thumbnail/data${p.file.path}`
        : ''
      const dateStr = p.published.slice(0, 10)
      const imgCount =
        (p.file?.path ? 1 : 0) +
        p.attachments.filter((a) => a.path.endsWith('.png')).length
      return `
        <article class="post-card">
          <a href="/${escapeHtml(p.service)}/user/${escapeHtml(p.user)}/post/${escapeHtml(p.id)}">
            <div class="post-card__thumb">
              <img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(p.title)}" loading="lazy">
            </div>
            <div class="post-card__info">
              <h3 class="post-card__title">${escapeHtml(p.title)}</h3>
              <div class="post-card__meta">
                <time>${escapeHtml(dateStr)}</time>
                <span>${imgCount} imgs</span>
              </div>
            </div>
          </a>
        </article>`
    })
    .join('\n')

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1
  const qParam = query ? `&q=${encodeURIComponent(query)}` : ''
  const pageLinks = []
  for (let pg = 1; pg <= totalPages; pg++) {
    const o = (pg - 1) * PAGE_SIZE
    if (pg === currentPage) {
      pageLinks.push(`<span class="is-current">${pg}</span>`)
    } else {
      pageLinks.push(`<a href="?o=${o}${qParam}">${pg}</a>`)
    }
  }
  const nextOffset = offset + PAGE_SIZE
  const nextLink =
    nextOffset < filtered.length
      ? `<a href="?o=${nextOffset}${qParam}">Next →</a>`
      : ''

  return renderPage({
    title: creator.name,
    body: `
      <section class="user-header">
        <div class="user-header__banner" style="background-image:url('https://pawchive.pw/banners/${escapeHtml(creator.service)}/${escapeHtml(creator.id)}')"></div>
        <div class="user-header__inner">
          <img class="user-header__avatar" src="https://pawchive.pw/icons/${escapeHtml(creator.service)}/${escapeHtml(creator.id)}" alt="${escapeHtml(creator.name)}">
          <div class="user-header__info">
            <h1 class="user-header__name">${escapeHtml(creator.name)}</h1>
            <p class="user-header__bio">${escapeHtml(creator.bio)}</p>
          </div>
          <div class="user-header__actions">
            <span class="demo-pill">${escapeHtml(creator.service)}</span>
            <span class="demo-pill">${filtered.length} posts</span>
          </div>
        </div>
      </section>
      <form class="search-bar" method="get">
        <input type="search" name="q" value="${escapeHtml(query)}" placeholder="Filter posts by title...">
        <button type="submit">Filter</button>
      </form>
      <section class="post-grid">${cards}</section>
      <nav class="pagination" aria-label="Pagination">
        ${pageLinks.join('\n')}
        ${nextLink}
      </nav>
    `,
  })
}

function renderPostPage(creator, post) {
  const imageItems = []
  if (post.file?.path && post.file.path.endsWith('.png')) {
    imageItems.push(post.file)
  }
  for (const att of post.attachments) {
    if (att.path.endsWith('.png')) imageItems.push(att)
  }
  const otherAttachments = post.attachments.filter(
    (att) => !att.path.endsWith('.png')
  )

  const filesHtml = imageItems
    .map((item) => {
      const fname = encodeURIComponent(item.name || 'sample.png')
      const fullUrl = `https://file.pawchive.pw/data${item.path}?f=${fname}`
      const thumbUrl = `https://img.pawchive.pw/thumbnail/data${item.path}`
      return `
        <div class="post__thumbnail">
          <figure>
            <a class="fileThumb" href="${escapeHtml(fullUrl)}">
              <img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(item.name || post.title)}">
            </a>
          </figure>
        </div>`
    })
    .join('\n')

  const otherHtml =
    otherAttachments.length > 0
      ? `<ul class="post__attachments">
          ${otherAttachments
            .map((att) => {
              const fname = encodeURIComponent(att.name || 'bundle.zip')
              const href = `https://file.pawchive.pw/data${att.path}?f=${fname}`
              return `<li>Attachment: <a href="${escapeHtml(href)}">${escapeHtml(att.name)}</a></li>`
            })
            .join('\n')}
        </ul>`
      : ''

  return renderPage({
    title: post.title,
    body: `
      <article class="post-shell">
        <a class="post-author" href="/${escapeHtml(creator.service)}/user/${escapeHtml(creator.id)}">
          <img src="https://pawchive.pw/icons/${escapeHtml(creator.service)}/${escapeHtml(creator.id)}" alt="${escapeHtml(creator.name)}">
          <span class="post__user-name">${escapeHtml(creator.name)}</span>
          <span>· ${escapeHtml(creator.service)}</span>
        </a>
        <h1 class="post__title">${escapeHtml(post.title)}</h1>
        <div class="post-meta-row">
          <span>Published ${escapeHtml(post.published.slice(0, 10))}</span>
          <span>Post #${escapeHtml(post.id)}</span>
          <span>${imageItems.length} ${imageItems.length === 1 ? 'image' : 'images'}</span>
        </div>
        <div class="post__actions">
          <span class="demo-pill">${escapeHtml(post.service)}</span>
        </div>
        <div class="post__body">
          <div class="post__content">${post.content}</div>
          <div class="post__files">${filesHtml}</div>
          ${otherHtml}
        </div>
      </article>
    `,
  })
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache',
  })
  res.end(body)
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
  })
  res.end(html)
}

async function sendPngFile(res, filePath, slowFiles = null) {
  try {
    const buf = await fs.readFile(filePath)
    if (slowFiles) {
      await sendThrottledBuffer(res, buf, {
        'Content-Type': 'image/png',
        'Content-Length': buf.length,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      }, slowFiles)
      return
    }
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': buf.length,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600',
    })
    res.end(buf)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Asset not found')
  }
}

async function sendThrottledBuffer(res, buf, headers, slowFiles) {
  const chunkCount = Math.max(2, Number(slowFiles.chunkCount) || 8)
  const chunkDelayMs = Math.max(20, Number(slowFiles.chunkDelayMs) || 220)
  res.writeHead(200, headers)
  const chunkSize = Math.max(1, Math.ceil(buf.length / chunkCount))
  for (let offset = 0; offset < buf.length; offset += chunkSize) {
    if (res.destroyed || res.writableEnded) return
    const slice = buf.subarray(offset, Math.min(buf.length, offset + chunkSize))
    res.write(slice)
    if (offset + chunkSize < buf.length) {
      await new Promise((resolve) => setTimeout(resolve, chunkDelayMs))
    }
  }
  if (!res.destroyed && !res.writableEnded) {
    res.end()
  }
}

async function handleRequest(req, res, getSlowFiles) {
  const rawHost = String(req.headers.host || 'pawchive.pw')
  const host = rawHost.split(':')[0].toLowerCase()
  const url = new URL(req.url || '/', `https://${rawHost}`)
  const pathname = url.pathname

  // Preflight CORS support
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': '*',
    })
    res.end()
    return
  }

  // Favicon fallback (avoid 404 console noise)
  if (pathname === '/favicon.ico') {
    res.writeHead(204)
    res.end()
    return
  }

  // 1. Thumbnail subdomain: img.pawchive.pw/thumbnail/data/{xx}/{yy}/{hash}.png
  if (host === 'img.pawchive.pw' || pathname.startsWith('/thumbnail/data/')) {
    const thumbMatch = pathname.match(/^\/thumbnail\/data(\/.+)$/)
    if (thumbMatch) {
      const meta = assetByPath.get(thumbMatch[1])
      if (meta?.assetId) {
        await sendPngFile(
          res,
          path.join(ASSET_CACHE_DIR, 'thumb', `${meta.assetId}.png`)
        )
        return
      }
      res.writeHead(404)
      res.end('Thumbnail not found')
      return
    }
  }

  // 2. Original file subdomain: file.pawchive.pw/data/{xx}/{yy}/{hash}.{ext}
  if (host === 'file.pawchive.pw' || pathname.startsWith('/data/')) {
    const fileMatch = pathname.match(/^\/data(\/.+)$/)
    if (fileMatch) {
      const meta = assetByPath.get(fileMatch[1])
      if (!meta) {
        res.writeHead(404)
        res.end('File not found')
        return
      }
      const slowFiles = getSlowFiles ? getSlowFiles() : null
      if (meta.ext === 'png' && meta.assetId) {
        await sendPngFile(
          res,
          path.join(ASSET_CACHE_DIR, 'full', `${meta.assetId}.png`),
          slowFiles
        )
        return
      }
      // Synthetic placeholder payload for .zip / .psd demo attachments
      const payload = Buffer.from(
        `Demo placeholder file (${meta.name}) — not a real archive.\n`,
        'utf8'
      )
      const headers = {
        'Content-Type': 'application/octet-stream',
        'Content-Length': payload.length,
        'Content-Disposition': `attachment; filename="${meta.name}"`,
        'Access-Control-Allow-Origin': '*',
        ...(slowFiles ? { 'Cache-Control': 'no-store' } : {}),
      }
      if (slowFiles) {
        await sendThrottledBuffer(res, payload, headers, slowFiles)
      } else {
        res.writeHead(200, headers)
        res.end(payload)
      }
      return
    }
  }

  // 3. Creator icons and banners (served on pawchive.pw and img.pawchive.pw)
  const iconMatch = pathname.match(/^\/icons\/([^/]+)\/([^/]+)\/?$/)
  if (iconMatch) {
    const creator = getCreator(iconMatch[1], iconMatch[2])
    if (creator) {
      await sendPngFile(
        res,
        path.join(ASSET_CACHE_DIR, 'icons', `${creator.id}.png`)
      )
      return
    }
    res.writeHead(404)
    res.end('Icon not found')
    return
  }

  const bannerMatch = pathname.match(/^\/banners\/([^/]+)\/([^/]+)\/?$/)
  if (bannerMatch) {
    const creator = getCreator(bannerMatch[1], bannerMatch[2])
    if (creator) {
      await sendPngFile(
        res,
        path.join(ASSET_CACHE_DIR, 'banners', `${creator.id}.png`)
      )
      return
    }
    res.writeHead(404)
    res.end('Banner not found')
    return
  }

  // 4. JSON API endpoints on pawchive.pw
  const profileApiMatch = pathname.match(
    /^\/api\/v1\/([^/]+)\/user\/([^/]+)\/profile\/?$/
  )
  if (profileApiMatch) {
    const creator = getCreator(profileApiMatch[1], profileApiMatch[2])
    if (!creator) {
      sendJson(res, 404, { error: 'Creator not found' })
      return
    }
    sendJson(res, 200, toProfileApi(creator))
    return
  }

  const postsApiMatch = pathname.match(
    /^\/api\/v1\/([^/]+)\/user\/([^/]+)\/posts\/?$/
  )
  if (postsApiMatch) {
    const creator = getCreator(postsApiMatch[1], postsApiMatch[2])
    if (!creator) {
      sendJson(res, 404, { error: 'Creator not found' })
      return
    }
    const offset = Math.max(0, Number.parseInt(url.searchParams.get('o') || '0', 10) || 0)
    const query = (url.searchParams.get('q') || '').trim().toLowerCase()
    let list = postsOf(creator.service, creator.id)
    if (query) {
      list = list.filter((p) => p.title.toLowerCase().includes(query))
    }
    const slice = list.slice(offset, offset + PAGE_SIZE).map(toPostsApiItem)
    sendJson(res, 200, slice)
    return
  }

  const postApiMatch = pathname.match(
    /^\/api\/v1\/([^/]+)\/user\/([^/]+)\/post\/([^/]+)\/?$/
  )
  if (postApiMatch) {
    const post = getPost(postApiMatch[1], postApiMatch[2], postApiMatch[3])
    if (!post) {
      sendJson(res, 404, { error: 'Post not found' })
      return
    }
    sendJson(res, 200, toPostApiResponse(post))
    return
  }

  // 5. HTML pages on pawchive.pw
  if (pathname === '/' || pathname === '') {
    sendHtml(res, 200, renderHomePage())
    return
  }

  const postPageMatch = pathname.match(
    /^\/([^/]+)\/user\/([^/]+)\/post\/([^/]+)\/?$/
  )
  if (postPageMatch) {
    const creator = getCreator(postPageMatch[1], postPageMatch[2])
    const post = getPost(postPageMatch[1], postPageMatch[2], postPageMatch[3])
    if (creator && post) {
      sendHtml(res, 200, renderPostPage(creator, post))
      return
    }
    sendHtml(res, 404, renderPage({ title: 'Not Found', body: '<h1>Post not found</h1>' }))
    return
  }

  const creatorPageMatch = pathname.match(/^\/([^/]+)\/user\/([^/]+)\/?$/)
  if (creatorPageMatch) {
    const creator = getCreator(creatorPageMatch[1], creatorPageMatch[2])
    if (creator) {
      const offset = Math.max(0, Number.parseInt(url.searchParams.get('o') || '0', 10) || 0)
      const query = (url.searchParams.get('q') || '').trim()
      sendHtml(
        res,
        200,
        renderCreatorPage(creator, postsOf(creator.service, creator.id), {
          offset,
          query,
        })
      )
      return
    }
    sendHtml(res, 404, renderPage({ title: 'Not Found', body: '<h1>Creator not found</h1>' }))
    return
  }

  sendHtml(res, 404, renderPage({ title: 'Not Found', body: '<h1>Page not found</h1>' }))
}

function normalizeSlowFiles(val) {
  if (!val) return null
  if (val === true || val === '1' || val === 'true') {
    return { chunkCount: 8, chunkDelayMs: 220 }
  }
  if (typeof val === 'object') {
    return {
      chunkCount: Math.max(2, Number(val.chunkCount) || 8),
      chunkDelayMs: Math.max(20, Number(val.chunkDelayMs) || 220),
    }
  }
  const ms = Number.parseInt(String(val), 10)
  if (Number.isFinite(ms) && ms > 0) {
    return { chunkCount: 8, chunkDelayMs: ms }
  }
  return null
}

/**
 * Start the local HTTPS mock Pawchive server.
 * Defaults to port 443 on 127.0.0.1 so Chromium can visit https://pawchive.pw/ without a port suffix.
 */
export async function startServer({
  port = 443,
  host = '127.0.0.1',
  silent = false,
  slowFiles = process.env.PAWCHIVE_SLOW_FILES || null,
} = {}) {
  await ensureAssets({ silent })
  const { key, cert } = await ensureCert()

  let currentSlowFiles = normalizeSlowFiles(slowFiles)

  const server = https.createServer({ key, cert }, (req, res) => {
    handleRequest(req, res, () => currentSlowFiles).catch((err) => {
      console.error('[demo-server] Request error:', err)
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
      }
      res.end('Internal server error')
    })
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      server.removeListener('error', reject)
      resolve()
    })
  })

  const addr = server.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : port

  return {
    server,
    port: actualPort,
    setSlowFiles(next) {
      currentSlowFiles = normalizeSlowFiles(next)
    },
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()))
      }),
  }
}

// Allow running directly: node tools/screenshots/server.mjs [port]
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isDirectRun) {
  const portArg = process.argv[2] ? Number.parseInt(process.argv[2], 10) : 443
  startServer({ port: portArg })
    .then(({ port }) => {
      console.log(`[demo-server] Listening on https://127.0.0.1:${port}`)
    })
    .catch((err) => {
      console.error('[demo-server] Failed to start:', err)
      process.exitCode = 1
    })
}
