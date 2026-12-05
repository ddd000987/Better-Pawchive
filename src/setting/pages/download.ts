/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Settings center download page: crawling, downloading and naming in one
 * place, in the order they are used. The run card and the file kinds
 * (run.ts), the filters (folded, right under the kinds, since both decide
 * what is crawled), the naming tags (run.ts), then folded sections for
 * speed and flow options (with a short summary after the title, and the
 * skip-already-downloaded mode with its folder block), the
 * download queue, the crawl caches and, last, the log (it unfolds by
 * itself on a new error). "More naming settings"
 * opens the naming details in a dialog over the settings center. */

import { EVT } from '../../EVT'
import { CRAWL_SERVICES } from '../../kemono/pages'
import { lang } from '../../Language'
import { log, type LogEntry } from '../../Log'
import { LangTextKey } from '../../localeTypes'
import { defaultSettings, settings, type SettingKey } from '../Settings'
import {
  btnRow,
  checkRow,
  inputRow,
  section,
  selectRow,
  setFold,
} from './controls'
import type { CenterContext } from './context'
import { CacheView } from './cache'
import { CrawlControls } from './crawlControls'
import { CrawlProgressView } from './crawlProgress'
import type { FolderStatusView } from './folderStatus'
import { LogView } from './log'
import { MountInfoView } from './mountInfo'
import { NamingView } from './naming'
import { QueueView } from './queue'
import { RunView } from './run'
import { StatusRows } from './status'

/** Filters counted in the filter section's summary */
const FILTER_KEYS: SettingKey[] = [
  'filterTitle',
  'filterDateFrom',
  'filterDateTo',
  'filterMinFiles',
  'filterMaxFiles',
  'skipPendingPosts',
  'filterServices',
  'filterPostIdFrom',
  'filterPostIdTo',
  'filterMaxSizeMiB',
]

/** How many filters differ from their defaults */
function filterSummary(): string {
  const on = FILTER_KEYS.filter(
    (k) => settings.get(k) !== defaultSettings[k]
  ).length
  return on === 0
    ? lang.transl('_foldNoFilter')
    : lang.transl('_foldFilterOn', String(on))
}

function optionsSummary(): string {
  return lang.transl(
    '_foldOptions',
    String(settings.get('downloadThread')),
    String(settings.get('downloadInterval'))
  )
}

/** Put every filter back to its default */
function resetFilters(): void {
  for (const k of FILTER_KEYS) settings.set(k, defaultSettings[k] as never)
}

/** A small heading over a group of rows in a section (hidden while
 * searching, when only the matching rows show) */
function groupHead(host: HTMLDivElement, key: LangTextKey): void {
  const head = document.createElement('div')
  head.className = 'pwpSC-groupHead'
  head.dataset.xztext = key
  head.textContent = lang.transl(key)
  host.appendChild(head)
}

/** Service names as shown on the chips */
const SERVICE_LABEL: Record<string, string> = {
  fanbox: 'Pixiv Fanbox',
  patreon: 'Patreon',
  subscribestar: 'SubscribeStar',
}

/** The service filter as toggle chips. */
function serviceChips(host: HTMLDivElement, onChange: () => void): void {
  const row = document.createElement('div')
  row.className = 'pwpSC-row pwpSC-field pwpSC-services'
  row.dataset.key = 'filterServices'
  row.dataset.desc = '_d_filterServices'
  const name = document.createElement('span')
  name.dataset.xztext = '_f_filterServices'
  name.textContent = lang.transl('_f_filterServices')
  const chips = document.createElement('div')
  chips.className = 'pwpSC-chips'
  const picked = () =>
    settings
      .get('filterServices')
      .split(',')
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean)
  const btns = new Map<string, HTMLButtonElement>()
  for (const svc of [...CRAWL_SERVICES].sort()) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'pwpSC-chip'
    btn.textContent = SERVICE_LABEL[svc] ?? svc
    btn.addEventListener('click', () => {
      const now = picked()
      const next = now.includes(svc)
        ? now.filter((v) => v !== svc)
        : [...now, svc]
      settings.set('filterServices', next.join(','))
      onChange()
    })
    chips.appendChild(btn)
    btns.set(svc, btn)
  }
  const refresh = () => {
    const now = picked()
    for (const [svc, btn] of btns) {
      btn.setAttribute('aria-pressed', String(now.includes(svc)))
    }
  }
  EVT.on(EVT.list.settingChange, ((ev: Event) => {
    const { key } = (ev as CustomEvent).detail.data as { key: string }
    if (key === 'filterServices') refresh()
  }) as EventListener)
  refresh()
  row.append(name, chips)
  host.appendChild(row)
}

/** A row that lays two fields side by side (they stack on narrow panels) */
function pair(host: HTMLDivElement): HTMLDivElement {
  const row = document.createElement('div')
  row.className = 'pwpSC-pair'
  host.appendChild(row)
  return row
}

export interface DownloadPageViews {
  status: StatusRows
  crawlControls: CrawlControls
  crawlProgress: CrawlProgressView
  mountInfo: MountInfoView
  run: RunView
  naming: NamingView
  queue: QueueView
  logView: LogView
  cache: CacheView
  folderStatus: FolderStatusView
}

export function buildDownloadPage(
  host: HTMLDivElement,
  ctx: CenterContext,
  views: DownloadPageViews
): void {
  const onChange = () => ctx.refreshNamingPreview()
  const namingDialog = new NamingDialog(host, views.naming)

  const buildFilters = () => {
    // Filters, applied while crawling (the file kinds are just above)
    const filter = section(host, '_secFilter', {
      fold: 'filter',
      summary: filterSummary,
    })
    groupHead(filter, '_grpContent')
    inputRow(filter, 'filterTitle', '_f_filterTitle', 'text', onChange)
    serviceChips(filter, onChange)
    checkRow(filter, 'skipPendingPosts', '_f_skipPendingPosts')
    groupHead(filter, '_grpRange')
    const dates = pair(filter)
    inputRow(dates, 'filterDateFrom', '_f_filterDateFrom', 'date', onChange)
    inputRow(dates, 'filterDateTo', '_f_filterDateTo', 'date', onChange)
    const ids = pair(filter)
    inputRow(ids, 'filterPostIdFrom', '_f_filterPostIdFrom', 'text', onChange)
    inputRow(ids, 'filterPostIdTo', '_f_filterPostIdTo', 'text', onChange)
    groupHead(filter, '_grpSize')
    const counts = pair(filter)
    inputRow(counts, 'filterMinFiles', '_f_filterMinFiles', 'number', onChange)
    inputRow(counts, 'filterMaxFiles', '_f_filterMaxFiles', 'number', onChange)
    inputRow(
      filter,
      'filterMaxSizeMiB',
      '_f_filterMaxSizeMiB',
      'number',
      onChange
    )
    btnRow(filter, [
      {
        labelKey: '_filterReset',
        key: '_filterReset',
        onClick: () => {
          resetFilters()
          onChange()
        },
      },
    ])
  }

  views.run.build(host, {
    status: views.status,
    crawlControls: views.crawlControls,
    crawlProgress: views.crawlProgress,
    mountInfo: views.mountInfo,
    naming: views.naming,
    openNamingDetails: (opener) => namingDialog.open(opener),
    onOptionChange: onChange,
    betweenSetup: buildFilters,
  })

  // Speed and flow
  const opts = section(host, '_secSpeedFlow', {
    fold: 'dlOptions',
    summary: optionsSummary,
  })
  groupHead(opts, '_grpSpeed')
  inputRow(opts, 'downloadThread', '_f_downloadThread', 'number', onChange)
  inputRow(opts, 'downloadInterval', '_f_downloadInterval', 'number', onChange)
  inputRow(opts, 'crawlInterval', '_f_crawlInterval', 'number', onChange, {
    min: '0',
    max: '10',
    step: '0.1',
  })
  groupHead(opts, '_grpFlow')
  checkRow(opts, 'autoStartDownload', '_f_autoStartDownload')
  checkRow(opts, 'setFileDownloadOrder', '_f_setFileDownloadOrder')
  selectRow(
    opts,
    'skipDownloaded',
    '_f_skipDownloaded',
    ['none', 'record', 'folder', 'both'],
    () => {
      // The folder block shows only for the folder modes; refresh its status
      views.folderStatus.syncVisibility()
      void views.folderStatus.refresh()
    },
    (v) => lang.transl(`_skip_${v}` as LangTextKey)
  )
  views.folderStatus.build(opts)

  // Download queue, crawl caches and, last, the log as folded sections
  const queueBody = section(host, '_secQueue', { fold: 'queue' })
  views.queue.build(queueBody)

  const cacheBody = section(host, '_secCache', { fold: 'cache' })
  views.cache.build(cacheBody)

  const logBody = section(host, '_secLog', {
    fold: 'log',
    onOpen: () => views.logView.scrollToBottom(),
  })
  views.logView.build(logBody)
  if (!logBody.parentElement?.classList.contains('collapsed')) {
    views.logView.scrollToBottom()
  }
  autoOpenLogOnError(logBody.parentElement as HTMLElement)

  // The mounted cache card links to the caches section
  views.mountInfo.openCaches = () => {
    const sec = cacheBody.parentElement as HTMLElement
    setFold(sec, true)
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  views.mountInfo.refresh()
}

/** Unfold the log when a new error is logged. Once per crawl or download
 * run, so folding it again while errors keep coming sticks. */
function autoOpenLogOnError(sec: HTMLElement): void {
  let opened = false
  let seen: LogEntry | undefined
  let seenCount = 0
  const rearm = () => {
    opened = false
  }
  EVT.on(EVT.list.crawlStart, rearm)
  EVT.on(EVT.list.downloadStart, rearm)
  EVT.on(EVT.list.logAdd, () => {
    const entries = log.entries()
    const last = entries[entries.length - 1]
    // An entry merged with a repeat comes back with a higher count
    const isNew = last !== seen || last?.count !== seenCount
    seen = last
    seenCount = last?.count ?? 0
    if (!isNew || last?.level !== 'error' || opened) return
    opened = true
    if (sec.classList.contains('collapsed')) setFold(sec, true)
  })
}

/** "More naming settings": the rule as text, help, examples and every tag,
 * in a dialog over the settings center. Esc, the × button or a click
 * outside closes it. */
class NamingDialog {
  private readonly root: HTMLDivElement
  private readonly closeBtn: HTMLButtonElement
  private opener: HTMLElement | null = null

  constructor(page: HTMLDivElement, naming: NamingView) {
    // Inside the center, so its styles and theme apply and it covers it
    const center = page.closest<HTMLElement>('#pwpSettingsCenter') ?? page
    this.root = document.createElement('div')
    this.root.className = 'pwpSC-dlg'
    this.root.hidden = true
    this.root.addEventListener('click', (ev) => {
      if (ev.target === this.root) this.close()
    })
    const panel = document.createElement('div')
    panel.className = 'pwpSC-dlgPanel'
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')
    const head = document.createElement('div')
    head.className = 'pwpSC-dlgHead'
    const title = document.createElement('span')
    title.id = 'pwpSCNamingDlgTitle'
    title.dataset.xztext = '_hm_namingMore'
    title.textContent = lang.transl('_hm_namingMore')
    panel.setAttribute('aria-labelledby', title.id)
    this.closeBtn = document.createElement('button')
    this.closeBtn.type = 'button'
    this.closeBtn.className = 'pwpSC-dlgClose'
    this.closeBtn.textContent = '×'
    this.closeBtn.dataset.xztitle = '_close'
    this.closeBtn.title = lang.transl('_close')
    this.closeBtn.addEventListener('click', () => this.close())
    head.append(title, this.closeBtn)
    const body = document.createElement('div')
    body.className = 'pwpSC-dlgBody'
    naming.build(body)
    panel.append(head, body)
    this.root.appendChild(panel)
    center.appendChild(this.root)
    // Capture phase, ahead of the settings center, which closes on Esc and
    // skips keys already handled
    window.addEventListener(
      'keydown',
      (ev) => {
        if (this.root.hidden || ev.key !== 'Escape') return
        if ((ev.target as HTMLElement | null)?.tagName === 'SELECT') return
        ev.preventDefault()
        this.close()
      },
      true
    )
  }

  public open(opener?: HTMLElement): void {
    this.opener = opener ?? null
    this.root.hidden = false
    this.closeBtn.focus()
  }

  public close(): void {
    if (this.root.hidden) return
    this.root.hidden = true
    this.opener?.focus()
    this.opener = null
  }
}
