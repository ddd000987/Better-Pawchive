/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* The floating button that opens the settings center. A ring around it shows
 * crawl or download progress, so the progress is visible while the center
 * is closed. */

import { crawlProgress } from '../crawl/CrawlProgress'
import { downloadStates } from '../download/DownloadStates'
import { EVT } from '../EVT'
import { lang } from '../Language'

const SVG_NS = 'http://www.w3.org/2000/svg'
const RADIUS = 26
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

type RingMode = 'idle' | 'crawl' | 'download'

/** Progress of the current task as 0..1, or null when unknown */
export function ringProgress(
  done: number,
  total: number | null
): number | null {
  if (total === null || total <= 0) return null
  return Math.min(1, Math.max(0, done / total))
}

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  return node
}

function pawIcon(): SVGSVGElement {
  const icon = svg('svg', {
    class: 'pwpFab-paw',
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
  })
  const pads: [string, string, string, string][] = [
    ['12', '16.2', '5.2', '4.4'],
    ['5.2', '10.4', '2.1', '2.6'],
    ['9.3', '6.2', '2.1', '2.7'],
    ['14.7', '6.2', '2.1', '2.7'],
    ['18.8', '10.4', '2.1', '2.6'],
  ]
  for (const [cx, cy, rx, ry] of pads) {
    icon.appendChild(svg('ellipse', { cx, cy, rx, ry }))
  }
  return icon
}

export class FloatingButton {
  public readonly element: HTMLButtonElement
  private readonly ringVal: SVGCircleElement
  private readonly label: HTMLSpanElement
  private mode: RingMode = 'idle'
  private frame = 0

  constructor(onClick: () => void) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.id = 'pwpPanelBtn'
    btn.dataset.xztitle = '_fab_title'
    btn.title = lang.transl('_fab_title')

    const ring = svg('svg', {
      class: 'pwpFab-ring',
      viewBox: '0 0 56 56',
      'aria-hidden': 'true',
    })
    ring.appendChild(
      svg('circle', { class: 'pwpFab-trk', cx: '28', cy: '28', r: '26' })
    )
    this.ringVal = svg('circle', {
      class: 'pwpFab-val',
      cx: '28',
      cy: '28',
      r: '26',
      'stroke-dasharray': String(CIRCUMFERENCE),
      'stroke-dashoffset': String(CIRCUMFERENCE),
    })
    ring.appendChild(this.ringVal)

    this.label = document.createElement('span')
    this.label.className = 'pwpFab-label'
    this.label.setAttribute('aria-live', 'polite')

    btn.appendChild(ring)
    btn.appendChild(pawIcon())
    btn.appendChild(this.label)
    btn.addEventListener('click', onClick)
    this.element = btn

    EVT.on(EVT.list.crawlProgress, () => this.schedule())
    for (const ev of [
      EVT.list.crawlStart,
      EVT.list.crawlPause,
      EVT.list.crawlResume,
      EVT.list.crawlComplete,
      EVT.list.crawlEmpty,
      EVT.list.stopCrawl,
    ]) {
      EVT.on(ev, () => this.setMode(crawlProgress.active ? 'crawl' : 'idle'))
    }
    EVT.on(EVT.list.downloadStart, () => this.setMode('download'))
    for (const ev of [
      EVT.list.downloadPause,
      EVT.list.downloadStop,
      EVT.list.downloadComplete,
    ]) {
      EVT.on(ev, () => this.setMode('idle'))
    }
    downloadStates.onChange(() => {
      if (this.mode === 'download') this.schedule()
    })
  }

  private setMode(mode: RingMode): void {
    this.mode = mode
    this.schedule()
  }

  /** Coalesce bursts of progress events into one paint per frame */
  private schedule(): void {
    if (this.frame) return
    this.frame = window.requestAnimationFrame(() => {
      this.frame = 0
      this.render()
    })
  }

  private render(): void {
    const btn = this.element
    let progress: number | null = null
    let text = ''
    if (this.mode === 'crawl') {
      progress = ringProgress(crawlProgress.scanned, crawlProgress.total)
      const shown =
        progress === null ? String(crawlProgress.scanned) : pct(progress)
      text = lang.transl('_fab_crawling', shown)
      btn.classList.toggle('is-paused', crawlProgress.phase === 'paused')
    } else if (this.mode === 'download') {
      const total = downloadStates.states.length
      progress = ringProgress(downloadStates.downloadedCount(), total)
      text = lang.transl(
        '_fab_downloading',
        progress === null ? '' : pct(progress)
      )
      btn.classList.remove('is-paused')
    } else {
      btn.classList.remove('is-paused')
    }
    btn.classList.toggle('is-busy', this.mode !== 'idle')
    btn.classList.toggle(
      'is-indeterminate',
      this.mode !== 'idle' && progress === null
    )
    const offset =
      this.mode === 'idle'
        ? CIRCUMFERENCE
        : CIRCUMFERENCE * (1 - (progress ?? 0.25))
    this.ringVal.setAttribute('stroke-dashoffset', String(offset))
    this.label.textContent = text
  }
}

function pct(progress: number): string {
  return `${Math.floor(progress * 100)}%`
}
