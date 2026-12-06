/*
 * license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt
 * derived from: PixivBatchDownloader src/ts/Language.ts (xuejianxianzun)
 * changes: one locale file per language (src/locales/); page
 *          auto language from navigator.languages, then <html lang>; settingChange
 *          payload is {key, value} (not PBD's {name, value}). Missing
 *          translations fall back to English, then to the key itself.
 */

import {
  CUSTOM_LOCALE_STORAGE_KEY,
  type CustomLocale,
  loadCustomLocale,
} from './customLocale'
import { EVT } from './EVT'
import type { LangTextKey, LocaleTexts } from './localeTypes'
import { langCodes, locales, LangCode } from './locales'
import { settings } from './setting/Settings'

/** 下載器可用的顯示語言 */
type LangTypes = LangCode

/** 頁面語言標記（Kemono/Pawchive 的 html lang，多為 en） */
type PageLangTypes = LangCode

/** Language used when nothing else matches, and for missing translations */
const fallbackLang: LangCode = 'en'

// i18n
class Lang {
  constructor() {
    this.pageLangType = this.getPageLangType()
    this.type = this.pageLangTypeToLangType()
    this.bindEvents()
    void loadCustomLocale().then((l) => {
      if (!this.customLocaleTouched && l) {
        this.setCustomLocale(l)
      }
    })
  }

  /** 目前生效的介面語言（設定為 auto 時跟瀏覽器語言） */
  public type: LangCode | 'custom' = 'en'

  /** 使用者匯入的自訂語言包（未載入或未設定為 null） */
  public customLocale: CustomLocale | null = null

  /** 使用者最後請求的語言設定（保留 'custom' 以便語言包非同步載入後自動切換） */
  private requestedUserLang = 'auto'

  /** 避免建構期的非同步載入覆寫之後的 setCustomLocale 呼叫 */
  private customLocaleTouched = false

  /** auto 對應的語言（瀏覽器語言優先，其次網頁 lang）。不會動態變化 */
  public pageLangType: PageLangTypes = 'en'

  public readonly langTypes: readonly LangTypes[] = langCodes

  /** The language's name in itself, for the language menu */
  public langName(code: LangTypes): string {
    return locales[code].meta.name
  }

  public hasCustom(): boolean {
    return this.customLocale !== null
  }

  public customName(): string | null {
    return this.customLocale?.meta.name ?? null
  }

  public setCustomLocale(l: CustomLocale | null) {
    this.customLocaleTouched = true
    const changed = this.customLocale !== l
    this.customLocale = l
    this.applyResolvedLang(changed)
  }

  /** 將頁面語言轉為下載器支援的語言 */
  private pageLangTypeToLangType(): LangTypes {
    return this.pageLangType as LangTypes
  }

  /** 外部（設定面板）在 userSetLang 寫入後呼叫，套用新語言 */
  public applyUserLang(value: string) {
    this.requestedUserLang = value
    this.applyResolvedLang(false)
  }

  private resolveUserLang(value: string): LangCode | 'custom' {
    if (value === 'custom') {
      return this.customLocale ? 'custom' : this.pageLangTypeToLangType()
    }
    if (value === 'auto' || !this.isLangType(value)) {
      return this.pageLangTypeToLangType()
    }
    return value
  }

  private applyResolvedLang(forceCustomRefresh: boolean) {
    const next = this.resolveUserLang(this.requestedUserLang)
    if (next !== this.type || (forceCustomRefresh && next === 'custom')) {
      this.type = next
      this.elList.forEach((el) => {
        this.handleMark(el)
      })
      EVT.fire('langChange')
    }
  }

  private isLangType(value: string): value is LangTypes {
    return (this.langTypes as readonly string[]).includes(value)
  }

  private bindEvents() {
    // 存檔載入完成後套用使用者語言（早於面板建立，無閃爍問題由各面板自理）
    EVT.on(
      EVT.list.settingInitialized,
      () => {
        this.applyUserLang(settings.get('userSetLang'))
      },
      { once: true }
    )
    EVT.on(EVT.list.settingChange, (ev: CustomEventInit) => {
      const data = ev.detail.data as { key: string; value: unknown }
      if (data.key !== 'userSetLang') {
        return
      }
      this.applyUserLang(String(data.value))
    })
    if (typeof chrome !== 'undefined' && chrome?.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !(CUSTOM_LOCALE_STORAGE_KEY in changes)) {
          return
        }
        const change = changes[CUSTOM_LOCALE_STORAGE_KEY]
        if (change.newValue === undefined || change.newValue === null) {
          this.setCustomLocale(null)
        } else {
          void loadCustomLocale().then((l) => this.setCustomLocale(l))
        }
      })
    }
  }

  // 「自動」要用的語言：先看瀏覽器語言，再看網頁 <html lang>。
  // Kemono 的 lang 是空字串、Pawchive 是 en，只看網頁會讓「自動」永遠是英文
  private getPageLangType(): PageLangTypes {
    const browser =
      typeof navigator !== 'undefined'
        ? [...(navigator.languages ?? []), navigator.language]
        : []
    for (const tag of browser) {
      if (tag) {
        return this.langTagToType(tag)
      }
    }
    return this.langTagToType(document.documentElement.lang)
  }

  /** BCP 47 語言標記 → 介面語言（each locale's meta.match; see LocaleMeta） */
  private langTagToType(tag: string): PageLangTypes {
    const subtags = tag.toLowerCase().split(/[-_]/)
    let best: LangTypes = fallbackLang
    let bestScore = 0
    for (const code of this.langTypes) {
      for (const pattern of locales[code].meta.match) {
        const [primary, ...rest] = pattern.split('-')
        const hit =
          subtags[0] === primary && rest.every((p) => subtags.includes(p))
        if (hit && rest.length + 1 > bestScore) {
          best = code
          bestScore = rest.length + 1
        }
      }
    }
    return best
  }

  /** BCP 47 tag of the current UI language, for the `lang` attribute of the
   * extension's own pages (screen readers pick the voice and fonts by it) */
  public htmlLang(): string {
    if (this.type === 'custom') {
      return (
        this.customLocale?.meta.htmlLang ?? locales[fallbackLang].meta.htmlLang
      )
    }
    return locales[this.type].meta.htmlLang
  }

  // translate
  public transl(name: LangTextKey, ...args: string[]) {
    const fallback: LocaleTexts = locales[fallbackLang].texts
    if (name in fallback === false) {
      console.warn(`LangText not found: ${name}`)
      return name
    }
    const texts: LocaleTexts =
      this.type === 'custom'
        ? (this.customLocale?.texts ?? fallback)
        : locales[this.type].texts
    // 缺翻譯回退英文，再回退 key 本身
    const content = texts[name] || fallback[name] || name
    // One pass with a replacer function: "$" sequences in an argument stay
    // literal, and a "{}" inside an argument is not taken by the next one.
    let i = 0
    return content.replace(/\{\}/g, (m) => (i < args.length ? args[i++] : m))
  }

  // 保存註冊的元素
  // 在註冊的元素裡設置特殊的標記，讓本模組可以動態更新其文本
  private elList: HTMLElement[] = []

  public register(el: HTMLElement) {
    // 同一容器重建後可能再次註冊：避免重複堆疊
    if (!this.elList.includes(el)) {
      this.elList.push(el)
    }
    // 清掉已從文件移除的舊節點，避免註冊表只增不減
    this.elList = this.elList.filter(
      (item) => item === el || item.isConnected !== false
    )
    this.handleMark(el)
  }

  // 查找元素上的標記，設置其文本和屬性
  private handleMark(wrap: HTMLElement) {
    // 設置 innerHTML
    const textEl = wrap.querySelectorAll(
      '*[data-xztext]'
    ) as NodeListOf<HTMLElement>
    for (const el of textEl) {
      // 因為有些文本中含有 html 標籤，所以這裡需要使用 innerHTML 而不是 textContent
      el.innerHTML = this.transl(el.dataset.xztext! as LangTextKey)
    }
    // 元素自身存在 xztext 標記的情況
    const text = wrap.dataset.xztext
    if (text) {
      wrap.innerHTML = this.transl(text as LangTextKey)
    }

    // 設置帶參數的 innerHTML
    const textArgsEl = wrap.querySelectorAll(
      '*[data-xztextargs]'
    ) as NodeListOf<HTMLElement>
    textArgsEl.forEach((el) => this.handleTextArgs(el))
    // 元素自身存在 xztextargs 標記的情況
    const textargs = wrap.dataset.xztextargs
    if (textargs) {
      this.handleTextArgs(wrap)
    }

    // 設置 tip
    const tipEl = wrap.querySelectorAll(
      '*[data-xztip]'
    ) as NodeListOf<HTMLElement>
    for (const el of tipEl) {
      el.dataset.tip = this.transl(el.dataset.xztip! as LangTextKey)
    }
    // 元素自身存在 xztip 標記的情況
    const tip = wrap.dataset.xztip
    if (tip) {
      wrap.dataset.tip = this.transl(tip as LangTextKey)
    }

    // 設置 placeholder
    const placeholderEl = wrap.querySelectorAll(
      '*[data-xzplaceholder]'
    ) as NodeListOf<HTMLElement>
    for (const el of placeholderEl) {
      el.setAttribute(
        'placeholder',
        this.transl(el.dataset.xzplaceholder! as LangTextKey)
      )
    }

    // 設置 title
    const titleEl = wrap.querySelectorAll(
      '*[data-xztitle]'
    ) as NodeListOf<HTMLElement>
    for (const el of titleEl) {
      el.setAttribute('title', this.transl(el.dataset.xztitle! as LangTextKey))
    }
    // 元素自身存在 title 標記的情況
    const title = wrap.dataset.xztitle
    if (title) {
      wrap.setAttribute('title', this.transl(title as LangTextKey))
    }
  }

  private handleTextArgs(el: HTMLElement) {
    const args = el.dataset.xztextargs!.split(',')
    const first = args.shift()
    el.innerHTML = this.transl(first as LangTextKey, ...args)
  }

  // 需要更新已註冊元素的文本時調用此方法
  public updateText(el: HTMLElement, ...args: string[]) {
    // 清空文本的情況
    if (args === undefined || args[0] === '') {
      delete el.dataset.xztext
      delete el.dataset.xztextargs
      el.innerHTML = ''
      return
    }
    // 設置文本
    if (args.length === 1) {
      // 無參數文本
      el.dataset.xztext = args[0]
      el.innerHTML = this.transl(args[0] as LangTextKey)
      delete el.dataset.xztextargs
    } else {
      // 有參數文本
      el.dataset.xztextargs = args.join(',')
      const first = args.shift()
      el.innerHTML = this.transl(first as LangTextKey, ...args)
      delete el.dataset.xztext
    }
  }
}

const lang = new Lang()

export { lang, LangTypes }
