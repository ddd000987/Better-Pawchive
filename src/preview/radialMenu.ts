/*
 * license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt
 * derived from: PixStash src/lib/radial/radialMenu.ts (MIT, ddd000987)
 * changes: one post or image per menu (no wheel switching between
 *          targets); the inner ring holds favorite / download / more /
 *          remove, and the favorite slice opens the outer ring of favorite
 *          folders; texts come from lang.transl; the folder check mark
 *          uses the saved folder instead of a multi-folder membership set;
 *          a third ring picks a rating with the folder.
 */

import { lang } from '../Language'
import {
  buildInnerSlices,
  buildOuterCells,
  CELL_DEG,
  DEAD_ZONE,
  hitTest,
  INNER_OUTER,
  MENU_RADIUS,
  MOVE_THRESHOLD,
  openRadius,
  OUTER_INNER,
  OUTER_OUTER,
  outerCellAngles,
  placeMenu,
  RATING_DEG,
  RATING_INNER,
  RATING_OUTER,
  ratingCellAngles,
  RATINGS,
  VIEWPORT_MARGIN,
  type InnerKind,
  type InnerSlice,
  type OuterCell,
  type Point,
  type RadialFolder,
  type RadialHighlight,
} from './radialGeometry'
import { RADIAL_THEME_CSS } from './radialTheme'

export type RadialChoice =
  /** `rating` is set when the pointer went on to the rating ring */
  | { kind: 'folder'; folderId: string; label: string; rating?: number }
  | { kind: 'newFolder'; name: string }
  | { kind: 'download' }
  | { kind: 'more' }
  | { kind: 'remove' }

export interface RadialMenuOptions {
  center: Point
  /** Folders in display order; the unsorted folder already has its label */
  folders: RadialFolder[]
  /** Folder the post is saved in, or null when it is not a favorite */
  savedFolderId: string | null
  canDownload: boolean
  /** Caption while the target is not a favorite yet (default: the post) */
  unsavedCaption?: string
  /** Label for the remove slice (default: _rm_remove) */
  removeLabel?: string
  /** Current rating of the target (marked on the rating ring) */
  savedRating?: number | null
  onChoose: (choice: RadialChoice) => void
  onClose?: () => void
}

export interface RadialMenuController {
  move: (point: Point) => void
  release: (point: Point | null) => void
  close: () => void
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const SVG_PAD = 12
const SVG_HALF = MENU_RADIUS + SVG_PAD
const SVG_SIZE = SVG_HALF * 2
// Each slice is drawn this far inside its hit area and then stroked with its
// own color at twice this width, which rounds the corners and leaves a gap.
const SLICE_ROUND = 3
const SLICE_INSET = SLICE_ROUND + 1.5
// How far the highlighted slice moves outward.
const SLICE_POP = 3

const ICON_PATHS = {
  bookmark: 'M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1z',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  trash:
    'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  plus: 'M12 5v14M5 12h14',
  close: 'M17 7 7 17M7 7l10 10',
} as const
type IconName = keyof typeof ICON_PATHS

const RADIAL_STYLES = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  pointer-events: none;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

${RADIAL_THEME_CSS}

* {
  box-sizing: border-box;
}

.backdrop {
  position: fixed;
  inset: 0;
  pointer-events: none;
}

.backdrop.sticky {
  pointer-events: auto;
}

.wheel {
  position: fixed;
  width: ${SVG_SIZE}px;
  height: ${SVG_SIZE}px;
  pointer-events: none;
  user-select: none;
  overflow: visible;
  filter: var(--wheel-shadow);
  transform-origin: 50% 50%;
  animation: wheel-in 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.seg {
  --f: var(--surface);
  --ink: var(--text);
}

.seg.expanded,
.seg.rated {
  --f: var(--brand-tint);
  --ink: var(--brand-ink);
}

.seg.member,
.seg.action {
  --ink: var(--brand-ink);
}

.seg.remove {
  --ink: var(--text-2);
}

.seg.disabled {
  --f: var(--surface-muted);
  --ink: var(--text-disabled);
}

.seg.enter {
  animation: seg-in 160ms ease-out both;
}

.seg.rating-fill {
  --f: var(--brand);
  --ink: var(--on-brand);
}

.seg.active {
  --f: var(--brand);
  --ink: var(--on-brand);
  transform: translate(var(--dx), var(--dy));
  animation: seg-pop 140ms ease-out;
}

.seg.active.soft {
  --f: var(--brand-tint-strong);
  --ink: var(--brand-ink);
}

.seg.remove.active {
  --f: var(--danger);
  --ink: var(--on-brand);
}

.slice {
  fill: var(--f);
  stroke: var(--f);
  stroke-width: ${SLICE_ROUND * 2};
  stroke-linejoin: round;
}

.seg.active .slice {
  animation: slice-fill 140ms ease-out;
}

.label {
  fill: var(--ink);
  font-size: 11.5px;
  font-weight: 500;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}

.seg.active .label,
.seg.rating-fill .label,
.seg.member .label,
.seg.action .label,
.seg.expanded .label {
  font-weight: 600;
}

.icon {
  color: var(--ink);
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
  overflow: visible;
}

.icon.dots {
  stroke-width: 3.2;
}

.dot,
.check {
  fill: var(--brand);
  pointer-events: none;
}

.seg.active:not(.soft) .dot,
.seg.active .check {
  fill: var(--on-brand);
}

.check {
  font-size: 11px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
}

.center-circle {
  fill: var(--surface);
}

.center-icon {
  color: var(--text-disabled);
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}

.caption {
  position: fixed;
  max-width: 280px;
  padding: 7px 14px;
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
  box-shadow: var(--panel-shadow);
  font-size: 12px;
  line-height: 1.45;
  pointer-events: none;
  user-select: none;
  text-align: center;
  animation: fade-in 160ms ease-out;
}

.caption-target {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.caption-entry {
  color: var(--brand-ink);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new-folder-box {
  position: fixed;
  width: 240px;
  padding: 12px;
  border-radius: 14px;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
  box-shadow: var(--panel-shadow);
  display: flex;
  flex-direction: column;
  gap: 10px;
  pointer-events: auto;
  font-size: 13px;
  animation: fade-in 160ms ease-out;
}

.new-folder-title {
  font-weight: 600;
  font-size: 12px;
  color: var(--text-2);
}

.new-folder-input {
  width: 100%;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  outline: none;
}

.new-folder-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px var(--brand-tint);
}

.new-folder-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.btn {
  cursor: pointer;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
}

.btn:hover {
  filter: brightness(0.96);
}

.btn:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.btn-primary {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-brand);
}

.btn-primary:hover {
  background: var(--brand-press);
  filter: none;
}

@keyframes wheel-in {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

@keyframes seg-in {
  from {
    opacity: 0;
  }
}

@keyframes seg-pop {
  from {
    transform: none;
  }
}

@keyframes slice-fill {
  from {
    fill: var(--surface);
    stroke: var(--surface);
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wheel,
  .seg,
  .seg .slice,
  .caption,
  .new-folder-box {
    animation: none !important;
  }
}
`

let activeClose: (() => void) | null = null

export function isRadialMenuOpen(): boolean {
  return activeClose !== null
}

function polar(cx: number, cy: number, r: number, deg: number): Point {
  const rad = ((deg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function sectorPath(
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  startDeg: number,
  endDeg: number,
  inset = 0
): string {
  // Shrink by a fixed pixel distance on every side, so neighbouring slices
  // keep an even gap at both radii.
  const r1 = rIn + inset
  const r2 = rOut - inset
  const mid = (startDeg + endDeg) / 2
  const outerPad = ((inset / r2) * 180) / Math.PI
  const innerPad = ((inset / r1) * 180) / Math.PI
  const s2 = Math.min(startDeg + outerPad, mid)
  const e2 = Math.max(endDeg - outerPad, mid)
  const s1 = Math.min(startDeg + innerPad, mid)
  const e1 = Math.max(endDeg - innerPad, mid)
  const p1 = polar(cx, cy, r2, s2)
  const p2 = polar(cx, cy, r2, e2)
  const p3 = polar(cx, cy, r1, e1)
  const p4 = polar(cx, cy, r1, s1)
  const outerLarge = e2 - s2 > 180 ? 1 : 0
  const innerLarge = e1 - s1 > 180 ? 1 : 0
  return (
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} ` +
    `A ${r2} ${r2} 0 ${outerLarge} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} ` +
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} ` +
    `A ${r1} ${r1} 0 ${innerLarge} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`
  )
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, typeof value === 'number' ? value.toFixed(2) : value)
  }
  return el
}

function iconEl(
  name: IconName,
  x: number,
  y: number,
  size: number,
  className = 'icon'
): SVGSVGElement {
  const el = svgEl('svg', {
    viewBox: '0 0 24 24',
    x: x - size / 2,
    y: y - size / 2,
    width: size,
    height: size,
    class: name === 'dots' ? `${className} dots` : className,
  })
  el.appendChild(svgEl('path', { d: ICON_PATHS[name] }))
  return el
}

function truncateLabel(text: string, maxChars: number): string {
  const chars = Array.from(text)
  if (chars.length <= maxChars) return text
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join('')}…`
}

function sliceLabel(slice: InnerSlice, removeLabel?: string): string {
  switch (slice.kind) {
    case 'favorite':
      return lang.transl('_rm_favorite')
    case 'download':
      return lang.transl('_rm_download')
    case 'more':
      return lang.transl('_rm_more')
    case 'remove':
      return removeLabel ?? lang.transl('_rm_remove')
  }
}

function sliceIcon(slice: InnerSlice): IconName {
  switch (slice.kind) {
    case 'favorite':
      return 'bookmark'
    case 'download':
      return 'download'
    case 'more':
      return 'dots'
    case 'remove':
      return 'trash'
  }
}

function cellLabel(cell: OuterCell): string {
  switch (cell.kind) {
    case 'folder':
      return cell.name
    case 'new':
      return lang.transl('_rm_new')
    case 'more':
      return lang.transl('_rm_more')
  }
}

export function openRadialMenu(opts: RadialMenuOptions): RadialMenuController {
  if (activeClose) activeClose()

  const openPoint = { x: opts.center.x, y: opts.center.y }
  const outerCells = buildOuterCells(opts.folders)
  const { center, startAngle } = placeMenu(
    openPoint,
    {
      width: window.innerWidth,
      height: window.innerHeight,
    },
    outerCells
  )
  // Options that cannot be used are left out; the rest share the ring
  const hidden = new Set<InnerKind>()
  if (!opts.canDownload) hidden.add('download')
  if (opts.savedFolderId === null) hidden.add('remove')
  const innerSlices = buildInnerSlices(hidden, startAngle)
  const disabled = new Set<InnerKind>()

  let closed = false
  let moved = false
  let sticky = false
  let newFolderOpen = false
  let expanded = false
  /** Folder cell whose rating ring is open */
  let ratingCell: number | null = null
  /** Folder cell locked while the pointer stays past OUTER_OUTER */
  let lockedCell: number | null = null
  let highlight: RadialHighlight = { kind: 'none' }

  const host = document.createElement('div')
  host.setAttribute('data-pwp-radial-host', '')
  const shadow = host.attachShadow({ mode: 'closed' })

  const style = document.createElement('style')
  style.textContent = RADIAL_STYLES
  shadow.appendChild(style)

  const backdrop = document.createElement('div')
  backdrop.className = 'backdrop'
  shadow.appendChild(backdrop)

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', 'wheel')
  svg.setAttribute('viewBox', `0 0 ${SVG_SIZE} ${SVG_SIZE}`)
  svg.style.left = `${Math.round(center.x - SVG_HALF)}px`
  svg.style.top = `${Math.round(center.y - SVG_HALF)}px`
  shadow.appendChild(svg)

  const caption = document.createElement('div')
  caption.className = 'caption'
  caption.lang = lang.htmlLang()
  shadow.appendChild(caption)

  let newFolderBox: HTMLDivElement | null = null
  let newFolderInput: HTMLInputElement | null = null

  const savedFolderName = (): string | null => {
    if (opts.savedFolderId === null) return null
    const f = opts.folders.find((x) => x.id === opts.savedFolderId)
    return f ? f.name : null
  }

  // Outermost ring drawn by the last render, so the caption hugs the menu.
  let drawnRadius = INNER_OUTER

  const positionCaption = () => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const rect = caption.getBoundingClientRect()
    const width = rect.width || 180
    const height = rect.height || 36
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(center.x - width / 2, vw - width - VIEWPORT_MARGIN)
    )
    const belowTop = center.y + drawnRadius + 6
    const aboveTop = center.y - drawnRadius - height - 6
    const fitsBelow = belowTop + height <= vh - VIEWPORT_MARGIN
    const fitsAbove = aboveTop >= VIEWPORT_MARGIN
    const preferAbove = startAngle === 180
    let top: number
    if (preferAbove ? fitsAbove : fitsBelow) {
      top = preferAbove ? aboveTop : belowTop
    } else if (preferAbove ? fitsBelow : fitsAbove) {
      top = preferAbove ? belowTop : aboveTop
    } else {
      top = Math.max(
        VIEWPORT_MARGIN,
        Math.min(center.y - height / 2, vh - height - VIEWPORT_MARGIN)
      )
    }
    caption.style.left = `${Math.round(left)}px`
    caption.style.top = `${Math.round(top)}px`
  }

  const highlightedEntryName = (): string => {
    if (highlight.kind === 'inner') {
      const slice = innerSlices[highlight.sliceIndex]
      return slice ? sliceLabel(slice, opts.removeLabel) : ''
    }
    if (highlight.kind === 'outer') {
      const cell = outerCells[highlight.cellIndex]
      return cell ? cellLabel(cell) : ''
    }
    if (highlight.kind === 'rating') {
      const cell = outerCells[highlight.cellIndex]
      const stars = '★'.repeat(highlight.rating)
      return cell ? `${cellLabel(cell)} · ${stars}` : stars
    }
    return ''
  }

  const renderCaption = () => {
    caption.textContent = ''
    const targetEl = document.createElement('div')
    targetEl.className = 'caption-target'
    const saved = savedFolderName()
    targetEl.textContent =
      saved === null
        ? `☆ ${opts.unsavedCaption ?? lang.transl('_fs_favPost')}`
        : `★ ${saved}`
    caption.appendChild(targetEl)

    const entryName = highlightedEntryName()
    if (entryName) {
      const entryEl = document.createElement('div')
      entryEl.className = 'caption-entry'
      entryEl.textContent = entryName
      caption.appendChild(entryEl)
    }
    positionCaption()
  }

  // What the previous render showed, so newly revealed rings fade in once
  // instead of on every highlight change.
  let renderedExpanded = false
  let renderedRatingCell: number | null = null

  const render = () => {
    svg.textContent = ''
    drawnRadius = INNER_OUTER
    const cx = SVG_HALF
    const cy = SVG_HALF

    // One group per slice: state classes set colors through CSS variables,
    // and --dx/--dy push the highlighted slice outward.
    const segment = (classes: string[], angle: number): SVGGElement => {
      const pop = polar(0, 0, SLICE_POP, angle)
      const g = svgEl('g', { class: ['seg', ...classes].join(' ') })
      g.style.setProperty('--dx', `${pop.x.toFixed(2)}px`)
      g.style.setProperty('--dy', `${pop.y.toFixed(2)}px`)
      svg.appendChild(g)
      return g
    }

    const labelEl = (x: number, y: number, text: string): SVGTextElement => {
      const el = svgEl('text', { x, y, class: 'label' })
      el.textContent = text
      return el
    }

    const fillSegment = (
      g: SVGGElement,
      pos: Point,
      text: string,
      icon?: IconName,
      iconSize = 15
    ) => {
      if (icon) {
        g.appendChild(iconEl(icon, pos.x, pos.y - 8, iconSize))
        g.appendChild(labelEl(pos.x, pos.y + 8, text))
      } else {
        g.appendChild(labelEl(pos.x, pos.y, text))
      }
    }

    for (const slice of innerSlices) {
      const isDisabled = disabled.has(slice.kind)
      const isActive =
        highlight.kind === 'inner' && highlight.sliceIndex === slice.index
      const isExpanded = slice.kind === 'favorite' && expanded

      const classes: string[] = []
      if (slice.kind === 'remove') classes.push('remove')
      if (slice.kind === 'more') classes.push('action')
      if (isDisabled) classes.push('disabled')
      else if (isActive) {
        classes.push('active')
        // Pointing at favorite only opens its folders; keep it soft.
        if (slice.kind === 'favorite') classes.push('soft')
      } else if (isExpanded) classes.push('expanded')

      const g = segment(classes, slice.angle)
      g.appendChild(
        svgEl('path', {
          class: 'slice',
          d: sectorPath(
            cx,
            cy,
            DEAD_ZONE,
            INNER_OUTER,
            slice.angle - slice.span / 2,
            slice.angle + slice.span / 2,
            SLICE_INSET
          ),
        })
      )

      const labelPos = polar(cx, cy, (DEAD_ZONE + INNER_OUTER) / 2, slice.angle)
      fillSegment(
        g,
        labelPos,
        truncateLabel(sliceLabel(slice, opts.removeLabel), 8),
        sliceIcon(slice),
        15
      )

      // Saved indicator on the favorite slice
      if (slice.kind === 'favorite' && opts.savedFolderId !== null) {
        const dotPos = polar(cx, cy, INNER_OUTER - 12, slice.angle)
        g.appendChild(
          svgEl('circle', { class: 'dot', cx: dotPos.x, cy: dotPos.y, r: 3 })
        )
      }
    }

    const fav = innerSlices.find((s) => s.kind === 'favorite')
    const outerEnter = expanded && !renderedExpanded
    let currentRatingCell: number | null = null

    if (expanded && fav) {
      const angles = outerCellAngles(fav.angle, outerCells.length)
      if (outerCells.length > 0) drawnRadius = OUTER_OUTER

      outerCells.forEach((cell, cellIndex) => {
        const cellAngle = angles[cellIndex]
        const isActive =
          highlight.kind === 'outer' && highlight.cellIndex === cellIndex
        const isLocked = lockedCell !== null && lockedCell === cellIndex
        const isMember =
          cell.kind === 'folder' && cell.folderId === opts.savedFolderId

        const classes: string[] = []
        if (cell.kind === 'new' || cell.kind === 'more') {
          classes.push('action')
        }
        if (isMember) classes.push('member')
        if (isActive) classes.push('active')
        else if (isLocked) classes.push('expanded')
        if (outerEnter) classes.push('enter')

        const g = segment(classes, cellAngle)
        g.appendChild(
          svgEl('path', {
            class: 'slice',
            d: sectorPath(
              cx,
              cy,
              OUTER_INNER,
              OUTER_OUTER,
              cellAngle - CELL_DEG / 2,
              cellAngle + CELL_DEG / 2,
              SLICE_INSET
            ),
          })
        )

        const labelPos = polar(
          cx,
          cy,
          (OUTER_INNER + OUTER_OUTER) / 2,
          cellAngle
        )
        const icon: IconName | undefined =
          cell.kind === 'new'
            ? 'plus'
            : cell.kind === 'more'
              ? 'dots'
              : undefined
        fillSegment(g, labelPos, truncateLabel(cellLabel(cell), 9), icon, 14)

        if (isMember) {
          const checkPos = polar(cx, cy, OUTER_OUTER - 13, cellAngle)
          const check = svgEl('text', {
            class: 'check',
            x: checkPos.x,
            y: checkPos.y,
          })
          check.textContent = '✓'
          g.appendChild(check)
        }
      })

      const hostCell = ratingCell !== null ? outerCells[ratingCell] : undefined
      if (ratingCell !== null && hostCell?.kind === 'folder') {
        drawnRadius = RATING_OUTER
        currentRatingCell = ratingCell
        const ratingEnter = currentRatingCell !== renderedRatingCell
        const cellAngle = angles[ratingCell]
        const ratingAngles = ratingCellAngles(cellAngle ?? 0)
        const hoveredRating =
          highlight.kind === 'rating' && highlight.cellIndex === ratingCell
            ? highlight.rating
            : 0
        const savedRating = opts.savedRating ?? 0

        RATINGS.forEach((rating, i) => {
          const a = ratingAngles[i]
          const classes: string[] = []
          if (hoveredRating > 0) {
            if (rating === hoveredRating) classes.push('active')
            else if (rating < hoveredRating) classes.push('rating-fill')
          } else if (rating <= savedRating) {
            classes.push('rated')
          }
          if (ratingEnter) classes.push('enter')

          const g = segment(classes, a)
          g.appendChild(
            svgEl('path', {
              class: 'slice',
              d: sectorPath(
                cx,
                cy,
                RATING_INNER,
                RATING_OUTER,
                a - RATING_DEG / 2,
                a + RATING_DEG / 2,
                SLICE_INSET
              ),
            })
          )

          const labelPos = polar(cx, cy, (RATING_INNER + RATING_OUTER) / 2, a)
          // Stars stacked as rows of at most 3 would not fit: show "N★"
          g.appendChild(labelEl(labelPos.x, labelPos.y, `${rating}★`))
        })
      }
    }

    renderedExpanded = expanded
    renderedRatingCell = currentRatingCell

    // Center dead zone: releasing here cancels.
    svg.appendChild(
      svgEl('circle', {
        class: 'center-circle',
        cx,
        cy,
        r: DEAD_ZONE - SLICE_INSET,
      })
    )
    svg.appendChild(iconEl('close', cx, cy, 16, 'center-icon'))

    renderCaption()
  }

  const enterSticky = () => {
    if (sticky) return
    sticky = true
    backdrop.classList.add('sticky')
  }

  const submitNewFolder = () => {
    if (!newFolderOpen || !newFolderInput) return
    const name = newFolderInput.value
    close()
    opts.onChoose({ kind: 'newFolder', name })
  }

  const openNewFolderInput = () => {
    newFolderOpen = true
    enterSticky()

    const box = document.createElement('div')
    box.className = 'new-folder-box'
    box.lang = lang.htmlLang()

    const title = document.createElement('div')
    title.className = 'new-folder-title'
    title.textContent = lang.transl('_rm_newFolder')

    const input = document.createElement('input')
    input.type = 'text'
    input.className = 'new-folder-input'
    input.placeholder = lang.transl('_w_folderNamePlaceholder')

    const actions = document.createElement('div')
    actions.className = 'new-folder-actions'

    const cancelBtn = document.createElement('button')
    cancelBtn.type = 'button'
    cancelBtn.className = 'btn'
    cancelBtn.textContent = lang.transl('_w_cancel')
    cancelBtn.addEventListener('click', (ev) => {
      ev.stopPropagation()
      close()
    })

    const createBtn = document.createElement('button')
    createBtn.type = 'button'
    createBtn.className = 'btn btn-primary'
    createBtn.textContent = lang.transl('_rm_create')
    createBtn.addEventListener('click', (ev) => {
      ev.stopPropagation()
      submitNewFolder()
    })

    actions.append(cancelBtn, createBtn)
    box.append(title, input, actions)
    shadow.appendChild(box)
    newFolderBox = box
    newFolderInput = input

    const width = 220
    const height = 104
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(
        center.x - width / 2,
        window.innerWidth - width - VIEWPORT_MARGIN
      )
    )
    const top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(
        center.y - height / 2,
        window.innerHeight - height - VIEWPORT_MARGIN
      )
    )
    box.style.left = `${Math.round(left)}px`
    box.style.top = `${Math.round(top)}px`
    input.focus()
  }

  const updatePointer = (point: Point) => {
    const result = hitTest(
      {
        center,
        innerSlices,
        outerCells,
        expanded,
        disabled,
        ratingCell,
        lockedCell,
      },
      point
    )
    const changed =
      result.expanded !== expanded ||
      result.ratingCell !== ratingCell ||
      result.lockedCell !== lockedCell ||
      JSON.stringify(result.highlight) !== JSON.stringify(highlight)
    expanded = result.expanded
    ratingCell = result.ratingCell
    lockedCell = result.lockedCell
    highlight = result.highlight
    if (changed) render()
  }

  /** Choose first, then close: callers may open their own popover */
  const choose = (choice: RadialChoice) => {
    close()
    opts.onChoose(choice)
  }

  const activateHighlight = (fromStickyClick: boolean) => {
    if (highlight.kind === 'inner') {
      const slice = innerSlices[highlight.sliceIndex]
      if (!slice || disabled.has(slice.kind)) {
        close()
        return
      }
      switch (slice.kind) {
        case 'favorite':
          // Released on the slice itself: keep the folder ring open
          if (!fromStickyClick) enterSticky()
          return
        case 'download':
          choose({ kind: 'download' })
          return
        case 'more':
          choose({ kind: 'more' })
          return
        case 'remove':
          choose({ kind: 'remove' })
          return
      }
    }
    if (highlight.kind === 'outer') {
      const cell = outerCells[highlight.cellIndex]
      if (!cell) {
        close()
        return
      }
      if (cell.kind === 'folder') {
        // Released on the folder: saved without changing the rating
        choose({ kind: 'folder', folderId: cell.folderId, label: cell.name })
      } else if (cell.kind === 'more') {
        choose({ kind: 'more' })
      } else {
        openNewFolderInput()
      }
      return
    }
    if (highlight.kind === 'rating') {
      const cell = outerCells[highlight.cellIndex]
      if (cell?.kind === 'folder') {
        choose({
          kind: 'folder',
          folderId: cell.folderId,
          label: cell.name,
          rating: highlight.rating,
        })
        return
      }
    }
    // Center, a gap or outside the menu
    close()
  }

  const onBackdropMove = (ev: PointerEvent) => {
    if (closed || newFolderOpen) return
    moved = true
    updatePointer({ x: ev.clientX, y: ev.clientY })
  }

  const onBackdropClick = (ev: MouseEvent) => {
    ev.preventDefault()
    ev.stopPropagation()
    if (closed) return
    if (newFolderOpen) {
      close()
      return
    }
    const pt = { x: ev.clientX, y: ev.clientY }
    const dist = Math.hypot(pt.x - center.x, pt.y - center.y)
    if (dist < DEAD_ZONE || dist > openRadius(expanded, ratingCell)) {
      close()
      return
    }
    moved = true
    updatePointer(pt)
    activateHighlight(true)
  }

  backdrop.addEventListener('pointermove', onBackdropMove)
  backdrop.addEventListener('click', onBackdropClick)

  // While the menu is open the page must not scroll under it
  const onWheel = (ev: WheelEvent) => {
    ev.preventDefault()
    ev.stopImmediatePropagation()
  }

  const onKeyBlock = (ev: KeyboardEvent) => {
    ev.stopImmediatePropagation()
  }

  const onKeyDown = (ev: KeyboardEvent) => {
    ev.stopImmediatePropagation()
    if (ev.isComposing || ev.keyCode === 229) return
    if (ev.key === 'Escape') {
      ev.preventDefault()
      close()
      return
    }
    if (newFolderOpen && ev.key === 'Enter') {
      ev.preventDefault()
      submitNewFolder()
    }
  }

  const onBlur = () => close()
  const onVisibilityChange = () => {
    if (document.hidden) close()
  }

  const close = () => {
    if (closed) return
    closed = true
    if (activeClose === close) activeClose = null
    window.removeEventListener('wheel', onWheel, true)
    window.removeEventListener('keydown', onKeyDown, true)
    window.removeEventListener('keyup', onKeyBlock, true)
    window.removeEventListener('keypress', onKeyBlock, true)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    newFolderBox?.remove()
    host.remove()
    opts.onClose?.()
  }

  activeClose = close

  window.addEventListener('wheel', onWheel, { capture: true, passive: false })
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('keyup', onKeyBlock, true)
  window.addEventListener('keypress', onKeyBlock, true)
  window.addEventListener('blur', onBlur)
  document.addEventListener('visibilitychange', onVisibilityChange)

  // Outside <body>: htmx body swaps on Pawchive cannot take it away
  document.documentElement.appendChild(host)
  render()

  return {
    move(point) {
      if (closed || newFolderOpen) return
      if (!moved) {
        if (
          Math.hypot(point.x - openPoint.x, point.y - openPoint.y) <
          MOVE_THRESHOLD
        ) {
          return
        }
        moved = true
      }
      updatePointer(point)
    },
    release(point) {
      if (closed || newFolderOpen) return
      if (point === null) {
        close()
        return
      }
      if (!moved) {
        if (
          Math.hypot(point.x - openPoint.x, point.y - openPoint.y) >=
          MOVE_THRESHOLD
        ) {
          moved = true
        } else {
          // Held and released without moving: in the center, so cancel
          close()
          return
        }
      }
      updatePointer(point)
      activateHighlight(false)
    },
    close,
  }
}
