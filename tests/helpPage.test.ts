import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EVT } from '../src/EVT'
import { lang } from '../src/Language'
import { buildHelp, type HelpNavTarget } from '../src/setting/pages/help'

class FakeClassList {
  private set = new Set<string>()
  setFromString(s: string): void {
    this.set = new Set(s.split(/\s+/).filter(Boolean))
  }
  add(...names: string[]): void {
    for (const n of names) this.set.add(n)
  }
  remove(...names: string[]): void {
    for (const n of names) this.set.delete(n)
  }
  toggle(name: string, force?: boolean): boolean {
    const next = force === undefined ? !this.set.has(name) : force
    if (next) this.set.add(name)
    else this.set.delete(name)
    return next
  }
  contains(name: string): boolean {
    return this.set.has(name)
  }
  toString(): string {
    return [...this.set].join(' ')
  }
}

class FakeElement {
  tagName: string
  dataset: Record<string, string> = {}
  classList = new FakeClassList()
  children: FakeElement[] = []
  parentElement: FakeElement | null = null
  hidden = false
  type = ''
  private _text = ''
  private listeners = new Map<string, Array<() => void>>()

  constructor(tag: string) {
    this.tagName = tag.toUpperCase()
  }

  get className(): string {
    return this.classList.toString()
  }
  set className(v: string) {
    this.classList.setFromString(v)
  }

  get textContent(): string {
    return this._text
  }
  set textContent(v: string) {
    this._text = v
    if (v === '') {
      for (const c of this.children) c.parentElement = null
      this.children = []
    }
  }

  appendChild(child: FakeElement): FakeElement {
    child.parentElement = this
    this.children.push(child)
    return child
  }
  append(...nodes: FakeElement[]): void {
    for (const n of nodes) this.appendChild(n)
  }
  addEventListener(type: string, fn: () => void): void {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }
  click(): void {
    for (const fn of this.listeners.get('click') ?? []) fn()
  }
  findAll(pred: (el: FakeElement) => boolean): FakeElement[] {
    const out: FakeElement[] = []
    for (const c of this.children) {
      if (pred(c)) out.push(c)
      out.push(...c.findAll(pred))
    }
    return out
  }
}

const origCreateElement = document.createElement

beforeEach(() => {
  ;(document as any).createElement = (tag: string) => new FakeElement(tag)
  ;(globalThis as any).location = {
    host: 'pawchive.pw',
    pathname: '/patreon/user/123',
  }
  lang.applyUserLang('en')
})

afterEach(() => {
  ;(document as any).createElement = origCreateElement
  ;(globalThis as any).location = { host: 'pawchive.pw', pathname: '/' }
  lang.applyUserLang('en')
})

describe('buildHelp', () => {
  it('shows the creator start card on a Pawchive creator page and wires actions', () => {
    const host = new FakeElement('div')
    const goTo = vi.fn<(p: HelpNavTarget) => void>()
    buildHelp(host as unknown as HTMLDivElement, { goTo })

    const startSec = host.children[0]
    expect(startSec.classList.contains('pwpSC-fixed')).toBe(true)
    expect(startSec.classList.contains('collapsed')).toBe(false)

    const startBody = startSec.children[1]
    const intro = startBody.children[0]
    expect(intro.dataset.key).toBe('_help_start_creator_intro')
    expect(intro.classList.contains('pwpSC-row')).toBe(true)

    const ol = startBody.children[1]
    expect(ol.tagName).toBe('OL')
    expect(ol.classList.contains('pwpSC-helpSteps')).toBe(true)
    expect(ol.children.map((li) => li.dataset.key)).toEqual([
      '_help_start_creator_1',
      '_help_start_creator_2',
      '_help_start_creator_3',
    ])

    const btn = startBody.findAll((el) => el.tagName === 'BUTTON')[0]
    expect(btn.dataset.xztext).toBe('_help_act_download')
    btn.click()
    expect(goTo).toHaveBeenCalledWith('download')

    // Non-start sections start collapsed and visible on Pawchive
    for (const sec of host.children.slice(1)) {
      expect(sec.classList.contains('collapsed')).toBe(true)
      expect(sec.hidden).toBe(false)
    }

    // Re-renders on pageSwitch
    ;(globalThis as any).location.pathname = '/patreon/user/123/post/456'
    EVT.fire(EVT.list.pageSwitch)
    expect(startBody.children[0].dataset.key).toBe('_help_start_post_intro')

    // Other page routes action to watch_open
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage')
    ;(globalThis as any).location.pathname = '/'
    EVT.fire(EVT.list.pageSwitch)
    expect(startBody.children[0].dataset.key).toBe('_help_start_other_intro')
    startBody.findAll((el) => el.tagName === 'BUTTON')[0].click()
    expect(sendSpy).toHaveBeenCalledWith({ msg: 'watch_open' })
  })

  it('shows the kemono start card and hides Pawchive-only sections when hasOriginalFiles() is false', () => {
    ;(globalThis as any).location = {
      host: 'kemono.cr',
      pathname: '/patreon/user/123',
    }
    const host = new FakeElement('div')
    buildHelp(host as unknown as HTMLDivElement, { goTo: vi.fn() })

    const startBody = host.children[0].children[1]
    expect(startBody.children[0].dataset.key).toBe('_help_start_kemono_intro')

    const hiddenTitles = host.children
      .filter((sec) => sec.hidden)
      .map((sec) => sec.children[0].children[0].dataset.xztext)
    expect(hiddenTitles).toEqual([
      '_help_t_creator_title',
      '_help_t_pick_title',
      '_help_t_quick_title',
      '_help_t_queue_title',
      '_help_ref_dl_title',
      '_help_ref_cache_title',
    ])

    const visibleTitles = host.children
      .filter((sec) => !sec.hidden)
      .map((sec) => sec.children[0].children[0].dataset.xztext)
    expect(visibleTitles).toEqual([
      '_help_start_title',
      '_help_t_watch_title',
      '_help_t_fav_title',
      '_help_t_backup_title',
      '_help_hotkey_title',
      '_help_trouble_title',
    ])
  })
})
