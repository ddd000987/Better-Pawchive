import { describe, expect, it } from 'vitest'
import {
  buildTemplate,
  CUSTOM_LOCALE_FORMAT,
  CUSTOM_LOCALE_STORAGE_KEY,
  loadCustomLocale,
  parseCustomLocale,
  removeCustomLocale,
  sanitizeLocaleText,
  saveCustomLocale,
  type CustomLocale,
} from '../src/customLocale'
import { texts as enTexts } from '../src/locales/en'
import { locales } from '../src/locales'

describe('sanitizeLocaleText', () => {
  it('keeps exact allowed tags (case-insensitive, no attributes)', () => {
    const input =
      '<b>bold</b> <i>italic</i> <strong>strong</strong> <em>em</em> <code>code</code> <br><br/><br /> <B>UP</B> <BR />'
    expect(sanitizeLocaleText(input)).toBe(input)
  })

  it('neutralizes disallowed tags, attributes, and lone angle brackets', () => {
    expect(sanitizeLocaleText('<img src=x onerror=alert(1)>')).toBe(
      '\u2039img src=x onerror=alert(1)\u203a'
    )
    expect(sanitizeLocaleText('<b onclick=x>hi</b>')).toBe(
      '\u2039b onclick=x\u203ahi</b>'
    )
    expect(sanitizeLocaleText('<script>alert(1)</script>')).toBe(
      '\u2039script\u203aalert(1)\u2039/script\u203a'
    )
    expect(sanitizeLocaleText('</div>')).toBe('\u2039/div\u203a')
    expect(sanitizeLocaleText('a < b and c > d')).toBe(
      'a \u2039 b and c \u203a d'
    )
  })

  it('keeps ampersands and newlines, and strips other control characters', () => {
    expect(sanitizeLocaleText('A &amp; B\nline 2\x00\x07\r\t\x1f\x7f')).toBe(
      'A &amp; B\nline 2'
    )
  })
})

describe('parseCustomLocale', () => {
  const validPack = (overrides: Record<string, unknown> = {}) =>
    JSON.stringify({
      format: 1,
      meta: { name: 'Klingon', htmlLang: 'tlh' },
      texts: {
        _startCrawl: 'Start!',
        _crawlComplete: 'Done: {} / {}',
      },
      ...overrides,
    })

  it('returns error "size" when input exceeds 1 MiB', () => {
    const huge = 'a'.repeat(1024 * 1024 + 1)
    expect(parseCustomLocale(huge)).toEqual({ ok: false, error: 'size' })
  })

  it('returns error "json" for invalid JSON or non-object root', () => {
    expect(parseCustomLocale('{bad')).toEqual({ ok: false, error: 'json' })
    expect(parseCustomLocale('null')).toEqual({ ok: false, error: 'json' })
    expect(parseCustomLocale('[]')).toEqual({ ok: false, error: 'json' })
    expect(parseCustomLocale('"str"')).toEqual({ ok: false, error: 'json' })
  })

  it('returns error "format" when format is not 1', () => {
    expect(parseCustomLocale(validPack({ format: 2 }))).toEqual({
      ok: false,
      error: 'format',
    })
    expect(parseCustomLocale(validPack({ format: '1' }))).toEqual({
      ok: false,
      error: 'format',
    })
  })

  it('returns error "meta" when meta or meta.name is invalid or empty after sanitize', () => {
    expect(parseCustomLocale(validPack({ meta: null }))).toEqual({
      ok: false,
      error: 'meta',
    })
    expect(parseCustomLocale(validPack({ meta: { name: 123 } }))).toEqual({
      ok: false,
      error: 'meta',
    })
    expect(parseCustomLocale(validPack({ meta: { name: '  <>  ' } }))).toEqual({
      ok: false,
      error: 'meta',
    })
  })

  it('returns error "texts" when texts is not a plain object', () => {
    expect(parseCustomLocale(validPack({ texts: null }))).toEqual({
      ok: false,
      error: 'texts',
    })
    expect(parseCustomLocale(validPack({ texts: [] }))).toEqual({
      ok: false,
      error: 'texts',
    })
  })

  it('sanitizes and caps meta.name, validates htmlLang, and ignores extra top-level fields', () => {
    const longName = `  <b>${'x'.repeat(60)}</b>  `
    const res = parseCustomLocale(
      validPack({
        _readme: 'ignored',
        app: 'Better Pawchive',
        version: '1.0.0',
        meta: { name: longName, htmlLang: 'not a tag!' },
      })
    )
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.locale.format).toBe(CUSTOM_LOCALE_FORMAT)
    expect(res.locale.meta.name).toBe(`b${'x'.repeat(39)}`)
    expect(res.locale.meta.name.length).toBe(40)
    expect(res.locale.meta.htmlLang).toBe('und')
  })

  it('counts and drops unknown keys, reports placeholder mismatches, and sanitizes values', () => {
    const totalEn = Object.keys(enTexts).length
    const res = parseCustomLocale(
      validPack({
        texts: {
          _startCrawl: '<b>Go</b><script>x</script>',
          _crawlComplete: 'Only one {}',
          _unknownOne: 'foo',
          _unknownTwo: 'bar',
          _stopCrawl: '',
          _pauseCrawl: 'x'.repeat(4001),
        },
      })
    )
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.locale.texts._startCrawl).toBe(
      '<b>Go</b>\u2039script\u203ax\u2039/script\u203a'
    )
    expect(res.locale.texts._stopCrawl).toBeUndefined()
    expect(res.locale.texts._pauseCrawl).toBeUndefined()
    expect('_unknownOne' in res.locale.texts).toBe(false)
    expect(res.stats.translated).toBe(2)
    expect(res.stats.missing).toBe(totalEn - 2)
    expect(res.stats.unknown).toBe(2)
    expect(res.stats.placeholderMismatch).toEqual(['_crawlComplete'])
  })
})

describe('buildTemplate', () => {
  it('includes every en key in order and overlays current pack', () => {
    const enKeys = Object.keys(enTexts)
    const fresh = buildTemplate('1.3.0') as {
      _readme: string
      format: number
      app: string
      version: string
      meta: { name: string; htmlLang: string }
      texts: Record<string, string>
    }
    expect(fresh.format).toBe(1)
    expect(fresh.app).toBe('Better Pawchive')
    expect(fresh.version).toBe('1.3.0')
    expect(fresh.meta).toEqual({ name: 'English', htmlLang: 'en' })
    expect(fresh._readme).toContain('{}')
    expect(Object.keys(fresh.texts)).toEqual(enKeys)
    expect(fresh.texts._startCrawl).toBe(enTexts._startCrawl)

    const current: CustomLocale = {
      format: 1,
      meta: { name: 'Pirate', htmlLang: 'en-x-pirate' },
      texts: { _startCrawl: 'Set sail' },
    }
    const overlaid = buildTemplate('1.3.0', current) as typeof fresh
    expect(overlaid.meta).toEqual({ name: 'Pirate', htmlLang: 'en-x-pirate' })
    expect(Object.keys(overlaid.texts)).toEqual(enKeys)
    expect(overlaid.texts._startCrawl).toBe('Set sail')
    expect(overlaid.texts._crawlComplete).toBe(enTexts._crawlComplete)
  })

  it('uses a built-in base language, still overlaid by the current pack', () => {
    const zh = buildTemplate('1.3.0', null, 'zh-tw') as {
      meta: { name: string; htmlLang: string }
      texts: Record<string, string>
    }
    expect(zh.meta).toEqual({
      name: locales['zh-tw'].meta.name,
      htmlLang: locales['zh-tw'].meta.htmlLang,
    })
    expect(Object.keys(zh.texts)).toEqual(Object.keys(enTexts))
    expect(zh.texts._startCrawl).toBe('開始抓取')
    const current = {
      format: 1 as const,
      meta: { name: 'Pirate', htmlLang: 'en-x-pirate' },
      texts: { _startCrawl: 'Set sail' },
    }
    const overlaid = buildTemplate('1.3.0', current, 'zh-tw') as typeof zh
    expect(overlaid.texts._startCrawl).toBe('Set sail')
    expect(overlaid.texts._crawlComplete).toBe(
      locales['zh-tw'].texts._crawlComplete
    )
  })
})

describe('customLocale storage', () => {
  it('saves, loads (with re-validation), and removes from chrome.storage.local', async () => {
    const store: Record<string, unknown> = {}
    const origStorage = chrome.storage
    ;(chrome as any).storage = {
      local: {
        get: async (key: string) => ({ [key]: store[key] }),
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items)
        },
        remove: async (key: string) => {
          delete store[key]
        },
      },
    }
    try {
      const pack: CustomLocale = {
        format: 1,
        meta: { name: 'Test', htmlLang: 'fr' },
        texts: { _startCrawl: 'Demarrer' },
      }
      await saveCustomLocale(pack)
      expect(await loadCustomLocale()).toEqual(pack)

      // Corrupted stored data should be rejected by re-validation
      store[CUSTOM_LOCALE_STORAGE_KEY] = { format: 999 }
      expect(await loadCustomLocale()).toBeNull()

      await removeCustomLocale()
      expect(store[CUSTOM_LOCALE_STORAGE_KEY]).toBeUndefined()
      expect(await loadCustomLocale()).toBeNull()
    } finally {
      ;(chrome as any).storage = origStorage
    }
  })

  it('handles missing chrome.storage gracefully', async () => {
    const origStorage = chrome.storage
    ;(chrome as any).storage = undefined
    try {
      expect(await loadCustomLocale()).toBeNull()
      await expect(
        saveCustomLocale({
          format: 1,
          meta: { name: 'X', htmlLang: 'und' },
          texts: {},
        })
      ).resolves.toBeUndefined()
      await expect(removeCustomLocale()).resolves.toBeUndefined()
    } finally {
      ;(chrome as any).storage = origStorage
    }
  })
})
