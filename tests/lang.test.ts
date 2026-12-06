import { describe, expect, it } from 'vitest'
import type { CustomLocale } from '../src/customLocale'
import { EVT } from '../src/EVT'
import { lang } from '../src/Language'
import { langCodes, locales } from '../src/locales'
import type { LocaleTexts } from '../src/localeTypes'

describe('lang', () => {
  it('預設跟頁面（測試 stub html lang=en）', () => {
    expect(lang.type).toBe('en')
    expect(lang.transl('_startCrawl')).toBe('Start crawling')
  })

  it('{} 佔位符依序替換', () => {
    expect(lang.transl('_crawlComplete', '3', '10')).toBe(
      'Crawl complete: 3 posts / 10 files'
    )
  })

  it('keeps "$" sequences in arguments literal', () => {
    expect(lang.transl('_crawlComplete', 'a$&b', '$$')).toBe(
      'Crawl complete: a$&b posts / $$ files'
    )
  })

  it('does not let a later argument fill a "{}" inside an earlier one', () => {
    expect(lang.transl('_crawlComplete', '{}', '10')).toBe(
      'Crawl complete: {} posts / 10 files'
    )
  })

  it('切換語言後取對應文案', () => {
    lang.applyUserLang('zh-tw')
    expect(lang.transl('_startCrawl')).toBe('開始抓取')
    expect(lang.transl('_crawlComplete', '3', '10')).toBe(
      '抓取完成：3篇 / 10檔'
    )
    lang.applyUserLang('en')
  })

  it('缺 key 回傳 key 本身（不拋錯）', () => {
    expect(lang.transl('_notExistKey' as never)).toBe('_notExistKey')
  })

  it('瀏覽器語言標記對應介面語言', () => {
    const toType = (tag: string) => (lang as any).langTagToType(tag)
    expect(toType('zh-TW')).toBe('zh-tw')
    expect(toType('zh-HK')).toBe('zh-tw')
    expect(toType('zh-Hant-TW')).toBe('zh-tw')
    expect(toType('zh-CN')).toBe('zh-cn')
    expect(toType('zh')).toBe('zh-cn')
    expect(toType('ja-JP')).toBe('ja')
    expect(toType('fr-FR')).toBe('en')
    expect(toType('')).toBe('en')
    // Same as before the per-locale match lists: a Chinese tag with a
    // traditional script or region anywhere is Traditional Chinese
    expect(toType('zh-Hans-HK')).toBe('zh-tw')
    expect(toType('zh-yue-HK')).toBe('zh-tw')
    expect(toType('zh-Hans-CN')).toBe('zh-cn')
    expect(toType('zh_TW')).toBe('zh-tw')
    expect(toType('jav')).toBe('en')
    expect(toType('EN-gb')).toBe('en')
  })

  it('takes the html lang and the menu name from the locale file', () => {
    lang.applyUserLang('zh-tw')
    expect(lang.htmlLang()).toBe('zh-TW')
    lang.applyUserLang('zh-cn')
    expect(lang.htmlLang()).toBe('zh-CN')
    lang.applyUserLang('en')
    expect(lang.htmlLang()).toBe('en')
    expect(lang.langName('ja')).toBe('日本語')
    expect([...lang.langTypes].sort()).toEqual(['en', 'ja', 'zh-cn', 'zh-tw'])
  })

  it('非法語言值回退頁面語言（不炸）', () => {
    lang.applyUserLang('ru')
    expect(lang.type).toBe('en')
    expect(lang.transl('_startCrawl')).toBe('Start crawling')
  })

  it('every locale has the same {} placeholders as English', () => {
    const en: LocaleTexts = locales.en.texts
    const count = (t: string) => t.split('{}').length - 1
    for (const code of langCodes) {
      const texts: LocaleTexts = locales[code].texts
      for (const [key, text] of Object.entries(texts)) {
        expect(count(text!), `${code} ${key}`).toBe(
          count(en[key as keyof LocaleTexts]!)
        )
      }
    }
  })

  it('uses custom locale when set and falls back to English for missing keys', () => {
    const pack1: CustomLocale = {
      format: 1,
      meta: { name: 'Pirate', htmlLang: 'en-x-pirate' },
      texts: { _startCrawl: 'Set sail!' },
    }
    const pack2: CustomLocale = {
      format: 1,
      meta: { name: 'Pirate v2', htmlLang: 'en' },
      texts: { _startCrawl: 'Hoist anchor!' },
    }

    let changes = 0
    const onChange = () => {
      changes++
    }
    EVT.on(EVT.list.langChange, onChange)

    try {
      // 'custom' with no pack loaded behaves like auto (en in test stub)
      lang.setCustomLocale(null)
      lang.applyUserLang('custom')
      expect(lang.hasCustom()).toBe(false)
      expect(lang.customName()).toBeNull()
      expect(lang.type).toBe('en')
      expect(lang.transl('_startCrawl')).toBe('Start crawling')

      // When pack arrives later, remembered 'custom' activates it
      lang.setCustomLocale(pack1)
      expect(lang.hasCustom()).toBe(true)
      expect(lang.customName()).toBe('Pirate')
      expect(lang.type).toBe('custom')
      expect(lang.htmlLang()).toBe('en-x-pirate')
      expect(lang.transl('_startCrawl')).toBe('Set sail!')
      // Missing key falls back to English
      expect(lang.transl('_crawlComplete', '2', '5')).toBe(
        'Crawl complete: 2 posts / 5 files'
      )
      expect(changes).toBe(1)

      // Updating the custom pack while type stays 'custom' still fires langChange
      lang.setCustomLocale(pack2)
      expect(lang.type).toBe('custom')
      expect(lang.customName()).toBe('Pirate v2')
      expect(lang.transl('_startCrawl')).toBe('Hoist anchor!')
      expect(changes).toBe(2)

      // Removing the pack while on 'custom' falls back to auto
      lang.setCustomLocale(null)
      expect(lang.hasCustom()).toBe(false)
      expect(lang.type).toBe('en')
      expect(lang.transl('_startCrawl')).toBe('Start crawling')
      expect(changes).toBe(3)
    } finally {
      lang.setCustomLocale(null)
      lang.applyUserLang('en')
    }
  })
})
