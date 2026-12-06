/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Custom language pack: sanitization, validation, template generation, and storage */

import type { LangTextKey, LocaleTexts } from './localeTypes'
import { locales, type LangCode } from './locales'
import { texts as enTexts } from './locales/en'

export const CUSTOM_LOCALE_STORAGE_KEY = 'pawchiveProCustomLocale'
export const CUSTOM_LOCALE_FORMAT = 1

export interface CustomLocale {
  format: 1
  meta: { name: string; htmlLang: string }
  texts: LocaleTexts
}

export interface CustomLocaleStats {
  translated: number
  missing: number
  unknown: number
  placeholderMismatch: string[]
}

export type ParseResult =
  | { ok: true; locale: CustomLocale; stats: CustomLocaleStats }
  | { ok: false; error: 'size' | 'json' | 'format' | 'meta' | 'texts' }

const MAX_BYTES = 1024 * 1024
const MAX_NAME_LEN = 40
const MAX_VALUE_LEN = 4000
const HTML_LANG_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/

// Strip C0/C1 control characters except \n (U+000A)
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g

// Allowed tags (exact, case-insensitive, no attributes) or any other < / >
const ALLOWED_TAG_OR_ANGLE_RE =
  /<(?:\/?(?:b|i|strong|em|code)|br(?: ?\/)?)>|[<>]/gi

const enKeys = Object.keys(enTexts) as LangTextKey[]
const hasOwn = Object.prototype.hasOwnProperty

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function countPlaceholders(s: string): number {
  return s.split('{}').length - 1
}

export function sanitizeLocaleText(s: string): string {
  return s
    .replace(CONTROL_CHARS_RE, '')
    .replace(ALLOWED_TAG_OR_ANGLE_RE, (m) =>
      m === '<' ? '\u2039' : m === '>' ? '\u203a' : m
    )
}

function validateCustomLocale(raw: unknown): ParseResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'json' }
  }
  if (raw.format !== CUSTOM_LOCALE_FORMAT) {
    return { ok: false, error: 'format' }
  }
  if (!isPlainObject(raw.meta) || typeof raw.meta.name !== 'string') {
    return { ok: false, error: 'meta' }
  }
  const name = raw.meta.name
    .replace(CONTROL_CHARS_RE, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, MAX_NAME_LEN)
    .trim()
  if (!name) {
    return { ok: false, error: 'meta' }
  }
  const htmlLang =
    typeof raw.meta.htmlLang === 'string' &&
    HTML_LANG_RE.test(raw.meta.htmlLang)
      ? raw.meta.htmlLang
      : 'und'

  if (!isPlainObject(raw.texts)) {
    return { ok: false, error: 'texts' }
  }

  const texts: LocaleTexts = {}
  let translated = 0
  let unknown = 0
  const placeholderMismatch: string[] = []

  for (const [key, val] of Object.entries(raw.texts)) {
    if (!hasOwn.call(enTexts, key)) {
      unknown++
      continue
    }
    if (
      typeof val !== 'string' ||
      val.length === 0 ||
      val.length > MAX_VALUE_LEN
    ) {
      continue
    }
    const sanitized = sanitizeLocaleText(val)
    if (sanitized.length === 0) {
      continue
    }
    const k = key as LangTextKey
    texts[k] = sanitized
    translated++
    if (countPlaceholders(sanitized) !== countPlaceholders(enTexts[k])) {
      placeholderMismatch.push(k)
    }
  }

  return {
    ok: true,
    locale: {
      format: CUSTOM_LOCALE_FORMAT,
      meta: { name, htmlLang },
      texts,
    },
    stats: {
      translated,
      missing: enKeys.length - translated,
      unknown,
      placeholderMismatch,
    },
  }
}

export function parseCustomLocale(text: string): ParseResult {
  if (
    text.length > MAX_BYTES ||
    new TextEncoder().encode(text).byteLength > MAX_BYTES
  ) {
    return { ok: false, error: 'size' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'json' }
  }
  return validateCustomLocale(parsed)
}

/** A template of every key, in en.ts order. Each value comes from the
 * current custom pack, else from the built-in `base` language, else English. */
export function buildTemplate(
  version: string,
  current?: CustomLocale | null,
  base: LangCode = 'en'
): object {
  const baseTexts: LocaleTexts = locales[base].texts
  const texts: Record<string, string> = {}
  for (const key of enKeys) {
    const val = current?.texts[key]
    texts[key] =
      typeof val === 'string' && val.length > 0
        ? val
        : baseTexts[key] || enTexts[key]
  }
  return {
    _readme:
      'Translate the values in "texts" and keep the keys unchanged. "{}" is a placeholder filled in order and must be kept. Allowed HTML tags: b, i, strong, em, code, br (no attributes). Missing or empty values fall back to English. Import this file on the General settings page.',
    format: CUSTOM_LOCALE_FORMAT,
    app: 'Better Pawchive',
    version,
    meta: current
      ? { name: current.meta.name, htmlLang: current.meta.htmlLang }
      : {
          name: locales[base].meta.name,
          htmlLang: locales[base].meta.htmlLang,
        },
    texts,
  }
}

function getLocalStorage(): chrome.storage.LocalStorageArea | null {
  return typeof chrome !== 'undefined' && chrome?.storage?.local
    ? chrome.storage.local
    : null
}

export async function loadCustomLocale(): Promise<CustomLocale | null> {
  const storage = getLocalStorage()
  if (!storage) {
    return null
  }
  try {
    const data = await storage.get(CUSTOM_LOCALE_STORAGE_KEY)
    const raw = data?.[CUSTOM_LOCALE_STORAGE_KEY]
    if (raw === undefined || raw === null) {
      return null
    }
    const res = validateCustomLocale(raw)
    return res.ok ? res.locale : null
  } catch {
    return null
  }
}

export async function saveCustomLocale(l: CustomLocale): Promise<void> {
  const storage = getLocalStorage()
  if (!storage) {
    return
  }
  await storage.set({ [CUSTOM_LOCALE_STORAGE_KEY]: l })
}

export async function removeCustomLocale(): Promise<void> {
  const storage = getLocalStorage()
  if (!storage) {
    return
  }
  await storage.remove(CUSTOM_LOCALE_STORAGE_KEY)
}
