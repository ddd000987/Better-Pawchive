/*
 * license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt
 * derived from: PixStash src/lib/radial/radialGeometry.ts (MIT, ddd000987)
 * changes: the inner ring holds fixed actions (favorite, download, more,
 *          remove) instead of folder categories; the one "favorite" slice
 *          opens the outer ring of favorite folders (flat, no categories);
 *          a folder cell opens a third ring of ratings (1-5 stars) and
 *          locks onto that folder while the pointer stays past OUTER_OUTER;
 *          flicking past the outer rings keeps selecting by angle.
 */

export const DEAD_ZONE = 30
export const INNER_OUTER = 95
export const OUTER_INNER = 99
export const OUTER_OUTER = 175
export const RATING_INNER = 179
export const RATING_OUTER = 229
/** Outermost radius of the whole menu */
export const MENU_RADIUS = RATING_OUTER
export const CELL_DEG = 28
export const RATING_DEG = 18
export const RATINGS = [1, 2, 3, 4, 5] as const
export const MOVE_THRESHOLD = 8
export const MAX_OUTER_CELLS = 10
export const VIEWPORT_MARGIN = 8
/** Hold time before the menu opens on a press that does not move */
export const HOLD_MS = 150

export interface Point {
  x: number
  y: number
}

export interface Viewport {
  width: number
  height: number
}

export interface RadialFolder {
  id: string
  name: string
}

export type InnerKind = 'favorite' | 'download' | 'more' | 'remove'

export interface InnerSlice {
  kind: InnerKind
  index: number
  angle: number
  span: number
}

export type OuterCell =
  | { kind: 'folder'; folderId: string; name: string }
  | { kind: 'new' }
  | { kind: 'more' }

export type RadialHighlight =
  | { kind: 'none' }
  | { kind: 'inner'; sliceIndex: number }
  | { kind: 'outer'; cellIndex: number }
  /** A rating on the ring of the folder cell `cellIndex` */
  | { kind: 'rating'; cellIndex: number; rating: number }

export interface HitTestState {
  center: Point
  innerSlices: InnerSlice[]
  outerCells: OuterCell[]
  /** Whether the outer (folder) ring is open */
  expanded: boolean
  /** Inner slices that cannot be chosen right now */
  disabled: ReadonlySet<InnerKind>
  /** Outer (folder) cell whose rating ring is open, or null */
  ratingCell?: number | null
  /** Folder cell locked while the pointer remains past OUTER_OUTER, or null */
  lockedCell?: number | null
}

export interface HitTestResult {
  highlight: RadialHighlight
  expanded: boolean
  ratingCell: number | null
  lockedCell: number | null
}

/** Normalizes an angle in degrees to [0, 360). */
export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360
}

/** Signed shortest angular difference from `a` to `b` in [-180, 180). */
export function angleDiff(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180
}

/** Clockwise angle in degrees from 12 o'clock, from `center` to `point`. */
export function pointAngle(center: Point, point: Point): number {
  const dx = point.x - center.x
  const dy = point.y - center.y
  return normalizeAngle((Math.atan2(dx, -dy) * 180) / Math.PI)
}

/** Inner ring, clockwise from `startAngle`: favorite, download, more, remove.
 * Kinds in `hidden` are left out and the others share the ring evenly
 * (favorite stays at `startAngle`). */
export function buildInnerSlices(
  hidden: ReadonlySet<InnerKind> = new Set(),
  startAngle = 0
): InnerSlice[] {
  const all: InnerKind[] = ['favorite', 'download', 'more', 'remove']
  const kinds = all.filter((k) => !hidden.has(k))
  const span = 360 / kinds.length
  return kinds.map((kind, index) => ({
    kind,
    index,
    angle: normalizeAngle(startAngle + index * span),
    span,
  }))
}

/**
 * Outer-ring cells: folders + new, or when there are more than 9 folders,
 * the first 8 folders + new + more (max 10 cells).
 */
export function buildOuterCells(folders: RadialFolder[]): OuterCell[] {
  const toCell = (f: RadialFolder): OuterCell => ({
    kind: 'folder',
    folderId: f.id,
    name: f.name,
  })
  if (folders.length > MAX_OUTER_CELLS - 1) {
    return [
      ...folders.slice(0, MAX_OUTER_CELLS - 2).map(toCell),
      { kind: 'new' },
      { kind: 'more' },
    ]
  }
  return [...folders.map(toCell), { kind: 'new' }]
}

/** Center angles (clockwise from 12 o'clock) for `cellCount` outer cells. */
export function outerCellAngles(
  sliceAngle: number,
  cellCount: number
): number[] {
  const angles: number[] = []
  const half = (cellCount - 1) / 2
  for (let i = 0; i < cellCount; i++) {
    angles.push(normalizeAngle(sliceAngle + (i - half) * CELL_DEG))
  }
  return angles
}

function findInnerSliceIndex(slices: InnerSlice[], angle: number): number {
  const count = slices.length
  if (count === 0) return -1
  const span = 360 / count
  const offset = normalizeAngle(angle - slices[0].angle)
  return Math.floor((offset + span / 2) / span) % count
}

/** Center angles of the rating cells around a folder cell at `cellAngle` */
export function ratingCellAngles(cellAngle: number): number[] {
  const half = (RATINGS.length - 1) / 2
  return RATINGS.map((_, i) =>
    normalizeAngle(cellAngle + (i - half) * RATING_DEG)
  )
}

function findRating(cellAngle: number, angle: number): number | null {
  const angles = ratingCellAngles(cellAngle)
  let bestIndex = -1
  let bestAbs = RATING_DEG / 2
  for (let i = 0; i < angles.length; i++) {
    const abs = Math.abs(angleDiff(angles[i], angle))
    if (abs <= bestAbs) {
      bestAbs = abs
      bestIndex = i
    }
  }
  return bestIndex >= 0 ? RATINGS[bestIndex] : null
}

function findOuterCellIndex(
  sliceAngle: number,
  cellCount: number,
  angle: number
): number {
  const angles = outerCellAngles(sliceAngle, cellCount)
  let bestIndex = -1
  let bestAbs = CELL_DEG / 2
  for (let i = 0; i < angles.length; i++) {
    const abs = Math.abs(angleDiff(angles[i], angle))
    if (abs <= bestAbs) {
      bestAbs = abs
      bestIndex = i
    }
  }
  return bestIndex
}

function favoriteSlice(slices: InnerSlice[]): InnerSlice | undefined {
  return slices.find((s) => s.kind === 'favorite')
}

/**
 * Which entry is highlighted, whether the folder ring is open, which folder's
 * rating ring is open, and which folder cell is locked for a pointer position.
 * Resting on the favorite slice opens the folder ring; once open it stays open
 * while the pointer is beyond the inner ring. Past OUTER_OUTER, a folder cell
 * locks its rating arc until the pointer returns within OUTER_OUTER. Going past
 * the outer rings keeps selecting by angle (flick-through).
 */
export function hitTest(state: HitTestState, point: Point): HitTestResult {
  const none: RadialHighlight = { kind: 'none' }
  const prevLocked = state.lockedCell ?? null
  const dist = Math.hypot(point.x - state.center.x, point.y - state.center.y)
  if (dist < DEAD_ZONE || state.innerSlices.length === 0) {
    return {
      highlight: none,
      expanded: false,
      ratingCell: null,
      lockedCell: null,
    }
  }

  const angle = pointAngle(state.center, point)
  const sliceIndex = findInnerSliceIndex(state.innerSlices, angle)
  const slice = state.innerSlices[sliceIndex]
  const fav = favoriteSlice(state.innerSlices)
  const cellAngles = fav
    ? outerCellAngles(fav.angle, state.outerCells.length)
    : []

  if (dist <= INNER_OUTER) {
    if (!slice || state.disabled.has(slice.kind)) {
      return {
        highlight: none,
        expanded: false,
        ratingCell: null,
        lockedCell: null,
      }
    }
    return {
      highlight: { kind: 'inner', sliceIndex },
      expanded: slice.kind === 'favorite',
      ratingCell: null,
      lockedCell: null,
    }
  }

  const beyondOuter = dist > OUTER_OUTER

  // Past OUTER_OUTER: keep the locked folder cell until back within OUTER_OUTER
  if (beyondOuter && prevLocked !== null && fav) {
    const locked = state.outerCells[prevLocked]
    if (locked && locked.kind === 'folder') {
      const rating = findRating(cellAngles[prevLocked] ?? 0, angle)
      return {
        highlight:
          rating === null
            ? none
            : { kind: 'rating', cellIndex: prevLocked, rating },
        expanded: true,
        ratingCell: prevLocked,
        lockedCell: prevLocked,
      }
    }
  }

  // Beyond the inner ring: keep the folder ring open, or flick straight out
  // through the favorite slice
  const expanded =
    state.expanded ||
    (!!slice && !state.disabled.has(slice.kind) && slice.kind === 'favorite')
  if (!expanded || !fav) {
    // Flick-through on a non-favorite inner slice stays selected by angle
    if (!slice || state.disabled.has(slice.kind)) {
      return {
        highlight: none,
        expanded: false,
        ratingCell: null,
        lockedCell: null,
      }
    }
    return {
      highlight: { kind: 'inner', sliceIndex },
      expanded: false,
      ratingCell: null,
      lockedCell: null,
    }
  }

  const cellIndex = findOuterCellIndex(
    fav.angle,
    state.outerCells.length,
    angle
  )
  if (cellIndex < 0) {
    return { highlight: none, expanded, ratingCell: null, lockedCell: null }
  }
  const cell = state.outerCells[cellIndex]
  if (beyondOuter && cell?.kind === 'folder') {
    const rating = findRating(cellAngles[cellIndex] ?? 0, angle)
    return {
      highlight: rating === null ? none : { kind: 'rating', cellIndex, rating },
      expanded,
      ratingCell: cellIndex,
      lockedCell: cellIndex,
    }
  }
  return {
    highlight: { kind: 'outer', cellIndex },
    expanded,
    // A folder opens its ratings; "new" and "more" close them
    ratingCell: cell?.kind === 'folder' ? cellIndex : null,
    lockedCell: null,
  }
}

/** Outer radius of the outermost ring that is open */
export function openRadius(
  expanded: boolean,
  ratingCell: number | null
): number {
  if (ratingCell !== null) return RATING_OUTER
  return expanded ? OUTER_OUTER : INNER_OUTER
}

export interface MenuExtent {
  up: number
  down: number
  left: number
  right: number
}

export interface MenuPlacement {
  center: Point
  startAngle: 0 | 180
}

function includePoint(extent: MenuExtent, r: number, deg: number): void {
  const rad = (deg * Math.PI) / 180
  const dx = r * Math.sin(rad)
  const dy = -r * Math.cos(rad)
  if (-dy > extent.up) extent.up = -dy
  if (dy > extent.down) extent.down = dy
  if (-dx > extent.left) extent.left = -dx
  if (dx > extent.right) extent.right = dx
}

function includeArc(
  extent: MenuExtent,
  r: number,
  startDeg: number,
  endDeg: number
): void {
  includePoint(extent, r, startDeg)
  includePoint(extent, r, endDeg)
  const firstAxis = Math.ceil(startDeg / 90) * 90
  for (let a = firstAxis; a < endDeg; a += 90) {
    includePoint(extent, r, a)
  }
}

/**
 * Furthest distance from the center the drawn menu can reach in each direction:
 * inner ring all around, outer cells to OUTER_OUTER, and rating arcs of folder
 * cells to RATING_OUTER.
 */
export function menuExtent(
  startAngle: number,
  outerCells: readonly OuterCell[]
): MenuExtent {
  const extent: MenuExtent = {
    up: INNER_OUTER,
    down: INNER_OUTER,
    left: INNER_OUTER,
    right: INNER_OUTER,
  }
  const cellAngles = outerCellAngles(startAngle, outerCells.length)
  for (let i = 0; i < outerCells.length; i++) {
    const cellAngle = cellAngles[i]
    includeArc(
      extent,
      OUTER_OUTER,
      cellAngle - CELL_DEG / 2,
      cellAngle + CELL_DEG / 2
    )
    if (outerCells[i].kind === 'folder') {
      for (const a of ratingCellAngles(cellAngle)) {
        includeArc(extent, RATING_OUTER, a - RATING_DEG / 2, a + RATING_DEG / 2)
      }
    }
  }
  return extent
}

function clampAxis(
  coord: number,
  size: number,
  lowExtent: number,
  highExtent: number
): number {
  const min = lowExtent + VIEWPORT_MARGIN
  const max = size - highExtent - VIEWPORT_MARGIN
  if (min > max) return size / 2
  return Math.min(max, Math.max(min, coord))
}

/**
 * Chooses menu orientation (0° favorite-up by default, 180° favorite-down when
 * near the top and flipping reduces the vertical shift) and clamps the center
 * so the drawn menu plus margin fits inside the viewport.
 */
export function placeMenu(
  point: Point,
  viewport: Viewport,
  outerCells: readonly OuterCell[]
): MenuPlacement {
  const ext0 = menuExtent(0, outerCells)
  const y0 = clampAxis(point.y, viewport.height, ext0.up, ext0.down)

  const ext180 = menuExtent(180, outerCells)
  const y180 = clampAxis(point.y, viewport.height, ext180.up, ext180.down)

  const flipped =
    point.y - ext0.up < VIEWPORT_MARGIN &&
    Math.abs(y180 - point.y) < Math.abs(y0 - point.y)

  const ext = flipped ? ext180 : ext0
  const x = clampAxis(point.x, viewport.width, ext.left, ext.right)
  const y = flipped ? y180 : y0
  return { center: { x, y }, startAngle: flipped ? 180 : 0 }
}
