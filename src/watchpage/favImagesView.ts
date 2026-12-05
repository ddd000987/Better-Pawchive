/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Masonry wall view for favorite images. */

import { lang } from '../Language'
import type { FavImage } from '../watch/collectTypes'
import { thumbUrl } from '../watch/watchKey'
import { watchStore } from '../watch/watchStore'
import { MIME_FAV_IMAGE, el } from './dom'
import { attachImagePreview, hideHoverPreview } from './hoverPreview'
import {
  DEFAULT_RATIO,
  knownRatio,
  rememberRatio,
  setTileRatio,
  unwatchMasonry,
  watchMasonry,
} from './masonry'
import { renderStars } from './stars'
import { renderTagChips } from './tagInput'

export interface FavImagesCallbacks {
  /** `from` is the clicked tile's thumbnail, used for the opening animation */
  onOpenLightbox: (key: string, from: HTMLImageElement | null) => void
  onToggleSelect: (key: string, shiftKey: boolean) => void
  /** Right-click on a tile; `shown` is the tile's loaded thumbnail */
  onContextMenu: (
    key: string,
    at: { x: number; y: number },
    shown: HTMLImageElement | null
  ) => void
}

export interface FavImagesRenderParams {
  images: FavImage[]
  totalCount: number
  hasQuery: boolean
  selectMode: boolean
  selected: Set<string>
  callbacks: FavImagesCallbacks
}

export function renderFavImagesView(
  root: HTMLElement,
  params: FavImagesRenderParams
): void {
  const { images, totalCount, hasQuery, selectMode, selected, callbacks } =
    params

  hideHoverPreview()
  unwatchMasonry()
  root.replaceChildren()

  if (images.length === 0) {
    const empty = el('div', 'w-empty')
    if (totalCount === 0) {
      empty.appendChild(
        el('p', 'w-empty-text', lang.transl('_fv_emptyImagesAll'))
      )
      empty.appendChild(
        el('p', 'w-empty-hint', lang.transl('_fv_emptyImagesHint'))
      )
    } else if (hasQuery) {
      empty.appendChild(el('p', 'w-empty-text', lang.transl('_w_emptySearch')))
    } else {
      empty.appendChild(el('p', 'w-empty-text', lang.transl('_fv_emptyFolder')))
      empty.appendChild(
        el('p', 'w-empty-hint', lang.transl('_fv_emptyImagesHint'))
      )
    }
    root.appendChild(empty)
    return
  }

  const grid = el('div', 'w-fv-img-grid')

  for (const image of images) {
    const host = watchStore.hostFor(image.site)
    const isSelected = selected.has(image.key)
    const label = image.postTitle || image.fileName || image.path

    const tile = el('article', 'w-fv-img-tile')
    const ratio = knownRatio(image.key) ?? DEFAULT_RATIO
    tile.dataset.ratio = String(ratio)
    tile.style.setProperty('--ar', String(ratio))
    if (selectMode) tile.classList.add('is-select-mode')
    if (isSelected) tile.classList.add('is-selected')
    tile.tabIndex = 0
    tile.setAttribute('role', 'button')
    tile.setAttribute('aria-label', label)
    if (selectMode) {
      tile.setAttribute('aria-pressed', String(isSelected))
    }

    tile.draggable = true
    tile.addEventListener('dragstart', (ev) => {
      tile.classList.add('is-dragging')
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = 'move'
        ev.dataTransfer.setData(MIME_FAV_IMAGE, image.key)
      }
    })
    tile.addEventListener('dragend', () => {
      tile.classList.remove('is-dragging')
    })

    const activate = (shiftKey: boolean): void => {
      if (selectMode) {
        callbacks.onToggleSelect(image.key, shiftKey)
      } else {
        callbacks.onOpenLightbox(
          image.key,
          tile.querySelector<HTMLImageElement>('img.is-loaded')
        )
      }
    }

    tile.addEventListener('click', (ev) => {
      activate(ev.shiftKey)
    })
    tile.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault()
        activate(ev.shiftKey)
      }
    })
    tile.addEventListener('contextmenu', (ev) => {
      ev.preventDefault()
      // The menu key and Shift+F10 fire this too, without a pointer position
      const r = tile.getBoundingClientRect()
      const fromKeyboard = ev.clientX === 0 && ev.clientY === 0
      callbacks.onContextMenu(
        image.key,
        fromKeyboard
          ? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
          : { x: ev.clientX, y: ev.clientY },
        tile.querySelector('img')
      )
    })
    if (!selectMode) attachImagePreview(tile, host, image.path)

    const thumb = el('img', 'w-fv-img-thumb')
    thumb.loading = 'lazy'
    thumb.decoding = 'async'
    thumb.alt = ''
    thumb.addEventListener('load', () => {
      thumb.classList.add('is-loaded')
      if (thumb.naturalWidth > 0) {
        const real = thumb.naturalHeight / thumb.naturalWidth
        rememberRatio(image.key, real)
        if (Math.abs(real - Number(tile.dataset.ratio)) > 0.01) {
          setTileRatio(grid, tile, real)
        }
      }
    })
    thumb.addEventListener('error', () => {
      thumb.remove()
    })
    thumb.src = thumbUrl(host, image.path)
    tile.appendChild(thumb)

    const overlay = el('div', 'w-fv-img-overlay')
    overlay.appendChild(el('div', 'w-fv-img-caption', label))
    if (image.creatorName) {
      overlay.appendChild(el('div', 'w-fv-img-sub', image.creatorName))
    }
    if (image.rating !== undefined) {
      overlay.appendChild(renderStars(image.rating, { size: 'sm' }))
    }
    if (image.tags && image.tags.length > 0) {
      overlay.appendChild(renderTagChips(image.tags, { max: 2 }))
    }
    tile.appendChild(overlay)

    if (selectMode) {
      const check = el(
        'span',
        isSelected ? 'w-check is-checked' : 'w-check',
        isSelected ? '✓' : ''
      )
      check.setAttribute('aria-hidden', 'true')
      tile.appendChild(check)
    }

    grid.appendChild(tile)
  }

  root.appendChild(grid)
  watchMasonry(grid)
}
