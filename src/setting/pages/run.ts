/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Settings center download page, the parts that always show: a run card
 * (a ring with the crawl or download progress, its state, what was found,
 * the crawl buttons with manual pick), the file progress bars and the
 * mounted cache under it, which kinds of files to download with the options
 * that shape the crawl result, and the naming rule as tags. The download
 * button sits in the bar at the bottom of the center; the folded sections
 * (filters, speed and flow, download queue, log, crawl caches) are built
 * in download.ts. */

import { crawlProgress } from '../../crawl/CrawlProgress'
import { downloadStates } from '../../download/DownloadStates'
import { progressBar } from '../../download/ProgressBar'
import { EVT } from '../../EVT'
import { fileName } from '../../filename/FileName'
import { detectPage } from '../../kemono/pages'
import { lang } from '../../Language'
import { LangTextKey } from '../../localeTypes'
import { states } from '../../store/States'
import { store } from '../../store/Store'
import type { KemonoFileKind } from '../../store/StoreType'
import { ringProgress } from '../FloatingButton'
import { addTag, removeTag, splitRule } from '../namingTokens'
import { settings, type SettingKey } from '../Settings'
import { checkRow, section, selectRow } from './controls'
import { CrawlControls } from './crawlControls'
import { CrawlProgressView } from './crawlProgress'
import { buildManualPick } from './manualPickControls'
import { MountInfoView } from './mountInfo'
import { NAMING_TAGS, type NamingView } from './naming'
import { StatusRows } from './status'

/** Set a text element to a lang key, kept in sync on language change */
function setText(node: HTMLElement, key: LangTextKey, args: string[] = []) {
  if (args.length === 0) {
    delete node.dataset.xztextargs
    node.dataset.xztext = key
  } else {
    delete node.dataset.xztext
    node.dataset.xztextargs = [key, ...args].join(',')
  }
  node.textContent = lang.transl(key, ...args)
}

/** Set text that may hold commas (names), so it is not kept in
 * data-xztextargs; the caller sets it again on language change */
function setPlain(node: HTMLElement, text: string): void {
  delete node.dataset.xztext
  delete node.dataset.xztextargs
  node.textContent = text
}

function div(className: string, textKey?: LangTextKey): HTMLDivElement {
  const node = document.createElement('div')
  node.className = className
  if (textKey) setText(node, textKey)
  return node
}

/** A section whose heading has a short hint after the title */
function hintedSection(
  host: HTMLDivElement,
  titleKey: LangTextKey,
  hintKey: LangTextKey
): HTMLDivElement {
  const body = section(host, titleKey, { fixed: true })
  const head = body.previousElementSibling as HTMLElement
  const hint = document.createElement('small')
  hint.className = 'pwpSC-secHint'
  setText(hint, hintKey)
  head.firstElementChild?.after(hint)
  return body
}

/** The file kinds the home page can switch, with their settings */
const FILE_TYPES: Array<{
  kind: KemonoFileKind
  key: SettingKey
  label: LangTextKey
}> = [
  { kind: 'image', key: 'downImageFiles', label: '_hm_typeImage' },
  { kind: 'video', key: 'downVideoFiles', label: '_hm_typeVideo' },
  { kind: 'other', key: 'downOtherFiles', label: '_hm_typeOther' },
  { kind: 'cover', key: 'downloadCover', label: '_hm_typeCover' },
]

/** Tags offered under the naming rule ("/" starts a new folder) */
const NAMING_ADD = [
  '{creator}',
  '{title}',
  '{date}',
  '{post_id}',
  '{index}',
  '{file_name}',
  '/',
]

/** The hover description of a tag, or of "/" (a new folder) */
function tagDesc(tag: string): LangTextKey | undefined {
  if (tag === '/') return '_nt_folder'
  return NAMING_TAGS.find((t) => t.token === tag)?.descKey
}

type RunState =
  | 'idle'
  | 'crawling'
  | 'crawlPaused'
  | 'crawled'
  | 'downloading'
  | 'dlPaused'
  | 'done'

const STATE_TEXT: Record<RunState, LangTextKey> = {
  idle: '_hm_stIdle',
  crawling: '_hm_stCrawling',
  crawlPaused: '_hm_stCrawlPaused',
  crawled: '_hm_stCrawled',
  downloading: '_hm_stDownloading',
  dlPaused: '_hm_stDlPaused',
  done: '_hm_stDone',
}

/** What the run card shows now */
function runState(): RunState {
  if (states.hasDownloadTask) {
    return states.downloadPaused ? 'dlPaused' : 'downloading'
  }
  if (states.busy) return states.crawlPaused ? 'crawlPaused' : 'crawling'
  if (store.result.length === 0) return 'idle'
  const total = downloadStates.states.length
  return total > 0 && downloadStates.downloadedCount() >= total
    ? 'done'
    : 'crawled'
}

interface RunViews {
  status: StatusRows
  crawlControls: CrawlControls
  crawlProgress: CrawlProgressView
  mountInfo: MountInfoView
  naming: NamingView
  /** Open the naming details dialog; focus returns to opener on close */
  openNamingDetails: (opener: HTMLElement) => void
  /** Called after an option that changes file names is set */
  onOptionChange: () => void
  /** Builds what goes between the file kinds and the naming (the filters) */
  betweenSetup: () => void
}

interface RunParts {
  root: HTMLDivElement
  ring: HTMLDivElement
  pct: HTMLSpanElement
  state: HTMLSpanElement
  title: HTMLDivElement
  context: HTMLDivElement
  crawlStatus: HTMLDivElement
  types: Map<KemonoFileKind, { btn: HTMLButtonElement; n: HTMLSpanElement }>
  tokens: HTMLDivElement
  preview: HTMLElement
}

export class RunView {
  /** Run card, file kinds and naming */
  private run?: RunParts
  private frame = 0
  /** The page holding the run card; carries the run state for the CSS */
  private page?: HTMLDivElement

  public build(host: HTMLDivElement, views: RunViews): void {
    this.page = host
    this.run = this.buildRun(host, views)

    EVT.on(EVT.list.pageSwitch, () => this.refresh())
    EVT.on(EVT.list.langChange, () => this.refresh())
    for (const ev of [
      EVT.list.crawlStart,
      EVT.list.crawlComplete,
      EVT.list.crawlEmpty,
      EVT.list.stopCrawl,
      EVT.list.crawlPause,
      EVT.list.crawlResume,
      EVT.list.crawlProgress,
      EVT.list.addResult,
      EVT.list.resultChange,
      EVT.list.mountChange,
      EVT.list.downloadStart,
      EVT.list.downloadPause,
      EVT.list.downloadStop,
      EVT.list.downloadSuccess,
      EVT.list.skipDownload,
      EVT.list.downloadComplete,
    ]) {
      EVT.on(ev, () => this.scheduleRun())
    }
    downloadStates.onChange(() => this.scheduleRun())
    EVT.on(EVT.list.settingChange, ((ev: Event) => {
      const { key } = (ev as CustomEvent).detail.data as { key: string }
      if (
        key === 'namingRule' ||
        key === 'noCoverFile' ||
        FILE_TYPES.some((t) => t.key === key)
      ) {
        this.scheduleRun()
      }
    }) as EventListener)
    this.refresh()
  }

  private buildRun(host: HTMLDivElement, views: RunViews): RunParts {
    // The run card sits in a section with no heading, so search still finds
    // its buttons
    const body = section(host, '_secDownload')
    body.parentElement!.classList.add('pwpSC-noHead')

    const root = div('pwpSC-run')
    const ring = div('pwpSC-runRing')
    const pct = document.createElement('span')
    ring.appendChild(pct)
    const info = div('pwpSC-runInfo')
    const state = document.createElement('span')
    state.className = 'pwpSC-runState'
    const stateText = document.createElement('span')
    state.append(document.createElement('i'), stateText)
    const title = div('pwpSC-runTitle')
    const context = div('pwpSC-runText')
    // What was found (posts, files, left to download), once crawled
    const crawlStatus = views.status.createCrawl()
    crawlStatus.classList.add('pwpSC-runText', 'pwpSC-runCounts')
    info.append(state, title, context, crawlStatus)
    views.crawlControls.build(info)
    // Manual pick: a toggle next to the crawl buttons, its picked row below
    buildManualPick(info.lastElementChild as HTMLElement, info)
    views.crawlProgress.build(info)
    root.append(ring, info)
    body.appendChild(root)

    // The per-file progress bars (shown only while downloading) and the
    // mounted cache (shown only when one is mounted)
    const progressHost = div('pwpSC-row')
    progressHost.dataset.key = '_downloadProgress'
    body.appendChild(progressHost)
    progressBar.attach(progressHost)
    views.mountInfo.build(body)

    // Shown only while a crawl runs, when the parts below are locked
    const lockNote = div('pwpSC-lockNote', '_hm_lockNote')
    host.appendChild(lockNote)

    // Which kinds of files to download, with how many of each were found
    const typesBody = hintedSection(host, '_hm_typesTitle', '_hm_typesHint')
    typesBody.parentElement!.classList.add('pwpSC-setup')
    const typesRow = div('pwpSC-row pwpSC-types')
    typesRow.dataset.key = '_hm_typesTitle'
    const types: RunParts['types'] = new Map()
    for (const t of FILE_TYPES) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'pwpSC-type'
      btn.dataset.kind = t.kind
      const icon = document.createElement('span')
      icon.className = 'pwpSC-typeIcon'
      const label = document.createElement('span')
      setText(label, t.label)
      const n = document.createElement('span')
      n.className = 'pwpSC-typeN'
      btn.append(icon, label, n)
      btn.addEventListener('click', () => {
        if (btn.getAttribute('aria-disabled') === 'true') return
        settings.set(t.key, !settings.get(t.key) as never)
      })
      typesRow.appendChild(btn)
      types.set(t.kind, { btn, n })
    }
    typesBody.appendChild(typesRow)

    // Options that change which files a crawl finds
    const extrasHead = div('pwpSC-groupHead', '_grpExtras')
    typesBody.appendChild(extrasHead)
    checkRow(typesBody, 'downloadOriginalImage', '_f_downloadOriginalImage')
    selectRow(
      typesBody,
      'textContent',
      '_f_textContent',
      ['txt', 'html', 'none'],
      views.onOptionChange,
      (v) => (v === 'none' ? lang.transl('_textContentNone') : v)
    )
    checkRow(typesBody, 'noCoverFile', '_f_noCoverFile')

    views.betweenSetup()

    // Naming rule as tags
    const namingBody = hintedSection(host, '_hm_namingTitle', '_hm_namingHint')
    namingBody.parentElement!.classList.add('pwpSC-setup')
    const tokens = div('pwpSC-row pwpSC-tokens')
    tokens.dataset.key = '_hm_namingTitle'
    tokens.addEventListener('click', (ev) => {
      const btn = (ev.target as Element).closest<HTMLElement>('[data-at]')
      if (!btn) return
      const rule = settings.get('namingRule')
      settings.set('namingRule', removeTag(rule, Number(btn.dataset.at)))
    })
    const add = div('pwpSC-row pwpSC-addTags')
    add.dataset.key = '_hm_namingHint'
    const addGrid = div('pwpSC-addTagGrid')
    for (const tag of NAMING_ADD) {
      const cell = div('pwpSC-addTagCell')
      const btn = document.createElement('button')
      btn.type = 'button'
      if (tag === '/') setText(btn, '_hm_addFolder')
      else btn.textContent = `+ ${tag}`
      btn.addEventListener('click', () => {
        settings.set('namingRule', addTag(settings.get('namingRule'), tag))
      })
      cell.appendChild(btn)
      const desc = tagDesc(tag)
      if (desc) {
        const descEl = document.createElement('span')
        descEl.className = 'pwpSC-addTagDesc'
        setText(descEl, desc)
        cell.appendChild(descEl)
      }
      addGrid.appendChild(cell)
    }
    const more = document.createElement('button')
    more.type = 'button'
    more.className = 'pwpSC-linkBtn'
    setText(more, '_hm_namingMore')
    more.addEventListener('click', () => views.openNamingDetails(more))
    add.append(addGrid, more)
    const previewRow = div('pwpSC-row pwpSC-namePreview pwpSC-status')
    const previewLabel = document.createElement('span')
    setText(previewLabel, '_hm_namingPreviewLabel')
    const preview = document.createElement('b')
    previewRow.append(previewLabel, preview)
    namingBody.append(tokens, add, previewRow)
    // Characters a file name cannot use, shown only when the rule has some
    views.naming.buildWarning(namingBody)

    return {
      root,
      ring,
      pct,
      state: stateText,
      title,
      context,
      crawlStatus,
      types,
      tokens,
      preview,
    }
  }

  public refresh(): void {
    this.refreshRun()
  }

  /** Coalesce progress events into one update per frame */
  private scheduleRun(): void {
    if (this.frame || !this.run) return
    this.frame = window.requestAnimationFrame(() => {
      this.frame = 0
      this.refreshRun()
    })
  }

  private refreshRun(): void {
    const run = this.run
    if (!run) return
    const now = runState()
    run.root.dataset.state = now
    // The CSS dims the file kinds and naming while a crawl runs
    if (this.page) this.page.dataset.run = now
    setText(run.state, STATE_TEXT[now])

    // Ring: crawl progress, then download progress
    let progress = 0
    if (now === 'crawling' || now === 'crawlPaused') {
      progress = ringProgress(crawlProgress.scanned, crawlProgress.total) ?? 0
    } else if (now === 'downloading' || now === 'dlPaused') {
      progress =
        ringProgress(
          downloadStates.downloadedCount(),
          downloadStates.states.length
        ) ?? 0
    } else if (now !== 'idle') {
      progress = 1
    }
    run.ring.style.setProperty('--pwp-p', String(progress))
    run.pct.textContent = `${Math.floor(progress * 100)}%`

    // Title: whose posts, once known
    const creator = store.resultMeta[0]?.creator
    if (creator && store.resultMeta.every((m) => m.creator === creator)) {
      setPlain(run.title, lang.transl('_hm_runTitle', creator))
    } else {
      setText(run.title, '_hm_step1Title')
    }

    // Before a crawl: what this page is; after: what was found
    const page = detectPage()
    setText(
      run.context,
      page.kind === 'creator'
        ? '_hm_ctxCreator'
        : page.kind === 'post'
          ? '_hm_ctxPost'
          : '_hm_ctxOther'
    )
    run.context.classList.toggle('is-unsupported', page.kind === 'other')
    run.context.hidden = now !== 'idle'
    run.crawlStatus.hidden = now === 'idle'

    const fmt = (n: number) => n.toLocaleString(lang.htmlLang())

    const counts = new Map<KemonoFileKind, number>()
    for (const r of store.result) {
      counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1)
    }
    // Covers dropped while crawling: the cover toggle has nothing to act on
    const coverDropped = settings.get('noCoverFile')
    for (const t of FILE_TYPES) {
      const { btn, n } = run.types.get(t.kind)!
      const off = t.kind === 'cover' && coverDropped
      btn.setAttribute('aria-pressed', String(!off && settings.get(t.key)))
      btn.setAttribute('aria-disabled', String(off))
      btn.title = off ? lang.transl('_hm_coverDropped') : ''
      const count = counts.get(t.kind) ?? 0
      n.textContent = count > 0 ? fmt(count) : ''
    }

    this.renderTokens(run.tokens)
    const first = store.result[0]
    let sample = lang.transl('_namingNoPreview')
    if (first) {
      try {
        sample = fileName.createFileName(first)
      } catch {
        sample = String(first.id)
      }
    }
    run.preview.textContent = sample
  }

  /** The naming rule as tag chips (each with a remove button) and text */
  private renderTokens(host: HTMLDivElement): void {
    host.replaceChildren()
    for (const part of splitRule(settings.get('namingRule'))) {
      if (part.kind === 'text') {
        const text = document.createElement('span')
        text.className = 'pwpSC-tokText'
        text.textContent = part.value
        host.appendChild(text)
        continue
      }
      const chip = document.createElement('span')
      chip.className = 'pwpSC-tok'
      chip.textContent = part.value
      const desc = tagDesc(part.value)
      if (desc) chip.dataset.desc = desc
      // The extension tag stays, at the end: a file needs one
      if (part.value !== '{ext}') {
        const x = document.createElement('button')
        x.type = 'button'
        x.dataset.at = String(part.start)
        x.textContent = '×'
        x.setAttribute('aria-label', lang.transl('_hm_removeTag', part.value))
        chip.appendChild(x)
      }
      host.appendChild(chip)
    }
  }
}
