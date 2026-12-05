/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Masonry wall for favorite images. Items stay in reading order (left to
 * right, row by row) on a CSS grid with tiny rows; each tile spans as many
 * rows as its image's height needs. Image shapes are remembered so a wall
 * opens in its final layout instead of jumping as thumbnails arrive. */

/** Grid row height in px; must match `grid-auto-rows` of `.w-fv-img-grid`. */
export const ROW_UNIT = 4
/** Shape (height / width) used until an image's real shape is known. */
export const DEFAULT_RATIO = 1.25

const RATIO_KEY = 'pawchiveProThumbRatios'
const MAX_RATIOS = 4000

/** Keep extreme panoramas and long strips from breaking the wall. */
export function clampRatio(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return DEFAULT_RATIO
  return Math.min(2.4, Math.max(0.42, ratio))
}

/** Number of grid rows a tile of `width` px and shape `ratio` occupies,
 * including the gap below it. */
export function rowSpan(width: number, ratio: number, gap: number): number {
  return Math.max(1, Math.ceil((width * ratio + gap) / ROW_UNIT))
}

let ratios: Map<string, number> | null = null
let saveTimer = 0

function store(): Map<string, number> {
  if (ratios) return ratios
  ratios = new Map()
  try {
    const raw = window.localStorage.getItem(RATIO_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'number') ratios.set(k, clampRatio(v))
      }
    }
  } catch {
    // Unreadable or blocked storage: start empty
  }
  return ratios
}

function scheduleSave(): void {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    const map = store()
    while (map.size > MAX_RATIOS) {
      const oldest = map.keys().next().value
      if (oldest === undefined) break
      map.delete(oldest)
    }
    try {
      window.localStorage.setItem(
        RATIO_KEY,
        JSON.stringify(Object.fromEntries(map))
      )
    } catch {
      // Ignore storage errors
    }
  }, 800)
}

export function knownRatio(key: string): number | undefined {
  return store().get(key)
}

export function rememberRatio(key: string, ratio: number): void {
  const map = store()
  const value = Math.round(clampRatio(ratio) * 1000) / 1000
  if (map.get(key) === value) return
  map.delete(key)
  map.set(key, value)
  scheduleSave()
}

function gapOf(grid: HTMLElement): number {
  const v = parseFloat(getComputedStyle(grid).getPropertyValue('--gap'))
  return Number.isFinite(v) ? v : 14
}

function tileRatio(tile: HTMLElement): number {
  return clampRatio(Number(tile.dataset.ratio))
}

/** Set every tile's row span from the current column width. */
export function layoutMasonry(grid: HTMLElement): void {
  const first = grid.firstElementChild as HTMLElement | null
  if (!first) return
  const width = first.getBoundingClientRect().width
  if (width <= 0) return
  const gap = gapOf(grid)
  for (const child of Array.from(grid.children)) {
    const tile = child as HTMLElement
    tile.style.gridRowEnd = `span ${rowSpan(width, tileRatio(tile), gap)}`
  }
}

/** Give a tile its shape and row span. */
export function setTileRatio(
  grid: HTMLElement,
  tile: HTMLElement,
  ratio: number
): void {
  const r = clampRatio(ratio)
  tile.dataset.ratio = String(r)
  tile.style.setProperty('--ar', String(r))
  const width = tile.getBoundingClientRect().width
  if (width > 0) {
    tile.style.gridRowEnd = `span ${rowSpan(width, r, gapOf(grid))}`
  }
}

let observer: ResizeObserver | null = null

/** Re-lay out the wall whenever its column width changes (window resize,
 * sidebar toggle, density change). Only one wall is watched at a time. */
export function watchMasonry(grid: HTMLElement): void {
  observer?.disconnect()
  observer = new ResizeObserver(() => layoutMasonry(grid))
  const first = grid.firstElementChild
  if (first) observer.observe(first)
  layoutMasonry(grid)
}

export function unwatchMasonry(): void {
  observer?.disconnect()
  observer = null
}
