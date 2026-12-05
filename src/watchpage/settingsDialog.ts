/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Watch page settings dialog (the ⚙ in the sidebar): hover previews,
 * tracking and data (export / import). The site menu's settings
 * center keeps the site's own settings; the watchlist's live here. */

import { lang } from '../Language'
import type { LangTextKey } from '../localeTypes'
import { settings, type SettingKey } from '../setting/Settings'
import { totalUnread } from '../watch/watchData'
import { watchStore } from '../watch/watchStore'
import { el } from './dom'
import { trapFocus } from './favEditor'
import { navIcon, type NavIcon } from './sidebar'

export interface SettingsDialogOptions {
  onExport: () => void
  onImport: () => void
  onClose: () => void
}

export interface SettingsDialogHandle {
  destroy: () => void
}

type BoolKey = Extract<
  SettingKey,
  | 'watchPreviewPosts'
  | 'watchPreviewImages'
  | 'watchPreviewOriginal'
  | 'watchScanEnabled'
  | 'watchNotice'
>

type NumberKey = Extract<
  SettingKey,
  'watchPreviewWait' | 'watchScanIntervalHours'
>

interface RowHandle {
  row: HTMLElement
  input: HTMLInputElement
}

function setRowDisabled(target: RowHandle, disabled: boolean): void {
  target.row.classList.toggle('is-disabled', disabled)
  target.input.disabled = disabled
}

function group(
  body: HTMLElement,
  titleKey: LangTextKey,
  icon: NavIcon
): HTMLElement {
  const sec = el('section', 'w-set-group')
  const heading = el('h3', 'w-set-group-title')
  heading.append(navIcon(icon), document.createTextNode(lang.transl(titleKey)))
  const card = el('div', 'w-set-card')
  sec.append(heading, card)
  body.appendChild(sec)
  return card
}

/** Label text with the setting's explanation under it */
function labelBlock(labelKey: LangTextKey, descKey?: LangTextKey): HTMLElement {
  const wrap = el('span', 'w-set-text')
  wrap.appendChild(el('span', 'w-set-label', lang.transl(labelKey)))
  if (descKey) wrap.appendChild(el('span', 'w-set-desc', lang.transl(descKey)))
  return wrap
}

function checkRow(
  host: HTMLElement,
  key: BoolKey,
  labelKey: LangTextKey,
  onChange?: () => void
): RowHandle {
  const row = el('label', 'w-set-row w-set-row-switch')
  const box = el('input', 'w-set-switch')
  box.type = 'checkbox'
  box.setAttribute('role', 'switch')
  box.checked = settings.get(key)
  box.addEventListener('change', () => {
    settings.set(key, box.checked)
    onChange?.()
  })
  row.append(labelBlock(labelKey, `_d_${key}` as LangTextKey), box)
  host.appendChild(row)
  return { row, input: box }
}

function numberRow(
  host: HTMLElement,
  key: NumberKey,
  labelKey: LangTextKey,
  unitKey: LangTextKey,
  attrs: { min: string; max: string; step: string }
): RowHandle {
  const row = el('label', 'w-set-row w-set-row-field')
  const field = el('span', 'w-set-field')
  const input = el('input', 'w-input w-set-number')
  input.type = 'number'
  input.min = attrs.min
  input.max = attrs.max
  input.step = attrs.step
  input.value = String(settings.get(key))
  input.addEventListener('change', () => {
    settings.set(key, Number(input.value))
    // Show the cleaned value (out of range is clamped, NaN falls back)
    input.value = String(settings.get(key))
  })
  field.append(input, el('span', 'w-set-unit', lang.transl(unitKey)))
  row.append(labelBlock(labelKey, `_d_${key}` as LangTextKey), field)
  host.appendChild(row)
  return { row, input }
}

export function openSettingsDialog(
  opts: SettingsDialogOptions
): SettingsDialogHandle {
  const prevFocus = document.activeElement as HTMLElement | null

  const backdrop = el('div', 'w-modal-backdrop')
  const modal = el('div', 'w-modal w-set-modal')
  modal.setAttribute('role', 'dialog')
  modal.setAttribute('aria-modal', 'true')
  modal.setAttribute('aria-label', lang.transl('_wset_title'))

  const header = el('div', 'w-modal-header')
  const title = el('h2', 'w-modal-title w-set-title')
  title.append(
    navIcon('gear'),
    document.createTextNode(lang.transl('_wset_title'))
  )
  header.appendChild(title)
  const closeBtn = el('button', 'w-icon-btn', '×')
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', lang.transl('_fv_close'))
  closeBtn.title = lang.transl('_fv_close')
  header.appendChild(closeBtn)
  modal.appendChild(header)

  const body = el('div', 'w-modal-body w-set-body')

  // Hover previews
  const preview = group(body, '_wset_secPreview', 'image')
  const syncPreviewDeps = (): void => {
    const off = !postsRow.input.checked && !imagesRow.input.checked
    setRowDisabled(originalRow, off)
    setRowDisabled(waitRow, off)
  }
  const postsRow = checkRow(
    preview,
    'watchPreviewPosts',
    '_wset_previewPosts',
    syncPreviewDeps
  )
  const imagesRow = checkRow(
    preview,
    'watchPreviewImages',
    '_wset_previewImages',
    syncPreviewDeps
  )
  const originalRow = checkRow(
    preview,
    'watchPreviewOriginal',
    '_wset_previewOriginal'
  )
  const waitRow = numberRow(
    preview,
    'watchPreviewWait',
    '_wset_previewWait',
    '_wset_unitMs',
    {
      min: '0',
      max: '2000',
      step: '50',
    }
  )
  syncPreviewDeps()

  // Tracking
  const tracking = group(body, '_wt_secTracking', 'eye')
  const data = watchStore.data
  const tracked = Object.values(data.creators).filter(
    (c) => c.tracking?.enabled
  ).length
  const unread = totalUnread(data)
  const chips = el('div', 'w-set-chips')
  chips.appendChild(
    el('span', 'w-set-chip', lang.transl('_wt_trackingCount', String(tracked)))
  )
  chips.appendChild(
    el(
      'span',
      unread > 0 ? 'w-set-chip is-accent' : 'w-set-chip',
      lang.transl('_wt_unreadCount', String(unread))
    )
  )
  tracking.appendChild(chips)
  const syncTrackingDeps = (): void => {
    const off = !scanRow.input.checked
    setRowDisabled(intervalRow, off)
    setRowDisabled(noticeRow, off)
  }
  const scanRow = checkRow(
    tracking,
    'watchScanEnabled',
    '_wt_scanEnabled',
    syncTrackingDeps
  )
  const intervalRow = numberRow(
    tracking,
    'watchScanIntervalHours',
    '_wt_scanIntervalHours',
    '_wset_unitHours',
    {
      min: '1',
      max: '168',
      step: '1',
    }
  )
  const noticeRow = checkRow(tracking, 'watchNotice', '_wt_noticeEnabled')
  syncTrackingDeps()

  // Data
  const dataCard = group(body, '_wset_secData', 'folder')
  const dataWrap = el('div', 'w-set-data')
  dataWrap.appendChild(
    el('p', 'w-set-desc w-set-desc-block', lang.transl('_wset_dataDesc'))
  )
  const dataBtns = el('div', 'w-set-actions')
  const exportBtn = el('button', 'w-btn')
  exportBtn.type = 'button'
  exportBtn.append(
    navIcon('download'),
    document.createTextNode(lang.transl('_w_export'))
  )
  exportBtn.addEventListener('click', () => opts.onExport())
  const importBtn = el('button', 'w-btn')
  importBtn.type = 'button'
  importBtn.append(
    navIcon('upload'),
    document.createTextNode(lang.transl('_w_import'))
  )
  importBtn.addEventListener('click', () => {
    close(true)
    opts.onImport()
  })
  dataBtns.append(exportBtn, importBtn)
  dataWrap.appendChild(dataBtns)
  dataCard.appendChild(dataWrap)

  modal.appendChild(body)
  backdrop.appendChild(modal)

  let closed = false
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') {
      // An open <select> uses Esc to close its own list
      if ((ev.target as HTMLElement | null)?.tagName === 'SELECT') return
      ev.preventDefault()
      close(true)
      return
    }
    trapFocus(modal, ev)
  }
  const close = (notify: boolean): void => {
    if (closed) return
    closed = true
    document.removeEventListener('keydown', onKeyDown)
    backdrop.remove()
    if (prevFocus && prevFocus.isConnected) prevFocus.focus()
    if (notify) opts.onClose()
  }

  closeBtn.addEventListener('click', () => close(true))
  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) close(true)
  })
  document.addEventListener('keydown', onKeyDown)
  document.body.appendChild(backdrop)
  closeBtn.focus()

  return { destroy: () => close(false) }
}
