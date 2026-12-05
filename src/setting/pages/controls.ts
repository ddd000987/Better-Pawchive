/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* 設定中心：通用 DOM 控件（分區、提示卡、開關、輸入、下拉、按鈕列、說明條目） */

import { EVT } from '../../EVT'
import { lang } from '../../Language'
import { LangTextKey } from '../../localeTypes'
import { settings, SettingKey } from '../Settings'

/** chrome.storage.local key holding which folded sections are open */
const FOLD_STORE_KEY = 'pwpSCFolds'

/** Folded sections by id, opened or closed again from the saved state */
const folds = new Map<string, HTMLElement>()
/** Optional callbacks invoked when a folded section is opened */
const foldOpenHooks = new Map<string, () => void>()
let foldState: Record<string, boolean> = {}

function loadFoldState(): void {
  try {
    chrome.storage.local.get(FOLD_STORE_KEY, (data) => {
      if (chrome.runtime.lastError) return
      const saved = data?.[FOLD_STORE_KEY]
      if (!saved || typeof saved !== 'object') return
      foldState = saved as Record<string, boolean>
      for (const [id, sec] of folds) {
        const open = foldState[id] === true
        sec.classList.toggle('collapsed', !open)
        if (open) foldOpenHooks.get(id)?.()
      }
    })
  } catch {
    // The extension context is gone: folds keep their defaults
  }
}
loadFoldState()

function saveFoldState(id: string, open: boolean): void {
  foldState = { ...foldState, [id]: open }
  try {
    void chrome.storage.local.set({ [FOLD_STORE_KEY]: foldState })
  } catch {
    // The extension context is gone: the state lasts until the page reloads
  }
}

/** Open or close a folded section and remember it */
export function setFold(sec: HTMLElement, open: boolean): void {
  const wasCollapsed = sec.classList.contains('collapsed')
  sec.classList.toggle('collapsed', !open)
  const id = sec.dataset.fold
  if (id) {
    saveFoldState(id, open)
    if (open && wasCollapsed) foldOpenHooks.get(id)?.()
  }
}

/** Summaries shown after the title of folded sections */
const summaries: Array<{ el: HTMLElement; text: () => string }> = []

/** Recompute every section summary (after a setting or the language changes) */
export function refreshSummaries(): void {
  for (const { el, text } of summaries) el.textContent = text()
}

EVT.on(EVT.list.settingChange, refreshSummaries)
EVT.on(EVT.list.langChange, refreshSummaries)

/** 可折疊分區：回傳內容容器（head 點擊收合）。With fold, the section starts
 * folded and its open state is remembered under that id; summary is a short
 * text shown after the title, such as how many filters are on. A fixed
 * section always stays open and its title does nothing on click. */
export function section(
  host: HTMLDivElement,
  titleKey: LangTextKey,
  opts: {
    fold?: string
    summary?: () => string
    fixed?: boolean
    onOpen?: () => void
  } = {}
): HTMLDivElement {
  const sec = document.createElement('div')
  sec.className = 'pwpSC-section'
  const head = document.createElement('div')
  head.className = 'pwpSC-secHead'
  const title = document.createElement('span')
  title.dataset.xztext = titleKey
  title.textContent = lang.transl(titleKey)
  const chev = document.createElement('span')
  chev.className = 'pwpSC-chev'
  chev.textContent = '∧'
  head.append(title)
  if (opts.summary) {
    const sum = document.createElement('small')
    sum.className = 'pwpSC-secSum'
    sum.textContent = opts.summary()
    summaries.push({ el: sum, text: opts.summary })
    head.append(sum)
  }
  if (!opts.fixed) head.append(chev)
  if (opts.fixed) sec.classList.add('pwpSC-fixed')
  if (opts.fold) {
    sec.dataset.fold = opts.fold
    sec.classList.add('pwpSC-fold')
    sec.classList.toggle('collapsed', foldState[opts.fold] !== true)
    folds.set(opts.fold, sec)
    if (opts.onOpen) foldOpenHooks.set(opts.fold, opts.onOpen)
    head.setAttribute('role', 'button')
    head.tabIndex = 0
    head.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return
      ev.preventDefault()
      setFold(sec, sec.classList.contains('collapsed'))
    })
  }
  head.addEventListener('click', () => {
    if (opts.fixed) return
    if (opts.fold) setFold(sec, sec.classList.contains('collapsed'))
    else sec.classList.toggle('collapsed')
  })
  const body = document.createElement('div')
  body.className = 'pwpSC-secBody'
  sec.append(head, body)
  host.appendChild(sec)
  return body
}

/** 藍色提示卡 */
export function tipCard(host: HTMLDivElement, textKey: LangTextKey): void {
  const tip = document.createElement('div')
  tip.className = 'pwpSC-tip'
  tip.dataset.xztext = textKey
  tip.textContent = lang.transl(textKey)
  host.appendChild(tip)
}

/** 布林開關列（懸停半秒顯示 _d_＋鍵名的介紹） */
export function checkRow(
  host: HTMLDivElement,
  key: SettingKey,
  labelKey: LangTextKey
): void {
  const row = document.createElement('label')
  row.className = 'pwpSC-row'
  row.dataset.key = key
  row.dataset.desc = `_d_${key}`
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.setAttribute('role', 'switch')
  box.dataset.skey = key
  box.checked = settings.get(key) as boolean
  box.addEventListener('change', () => {
    settings.set(key, box.checked as never)
  })
  const text = document.createElement('span')
  text.dataset.xztext = labelKey
  text.textContent = lang.transl(labelKey)
  row.append(box, text)
  host.appendChild(row)
}

/** 文字／數字／日期輸入列（懸停半秒顯示 _d_＋鍵名的介紹；onChange 在寫入後呼叫） */
export function inputRow(
  host: HTMLDivElement,
  key: SettingKey,
  labelKey: LangTextKey,
  type: string,
  onChange?: () => void,
  attrs?: { min?: string; max?: string; step?: string }
): HTMLLabelElement {
  const row = document.createElement('label')
  row.className = 'pwpSC-row pwpSC-field'
  row.dataset.key = key
  row.dataset.desc = `_d_${key}`
  const name = document.createElement('span')
  name.dataset.xztext = labelKey
  name.textContent = lang.transl(labelKey)
  const input = document.createElement('input')
  input.type = type
  input.dataset.skey = key
  if (attrs?.min !== undefined) input.min = attrs.min
  if (attrs?.max !== undefined) input.max = attrs.max
  if (attrs?.step !== undefined) input.step = attrs.step
  input.value = String(settings.get(key))
  input.addEventListener('change', () => {
    const v = type === 'number' ? Number(input.value) : input.value
    settings.set(key, v as never)
    // 回顯清洗後的值（NaN／越界會回預設或夾取）
    input.value = String(settings.get(key))
    onChange?.()
  })
  row.append(name, input)
  host.appendChild(row)
  return row
}

/** 下拉選單列（選項固定字串；labelMap 可覆寫顯示文字；懸停半秒顯示介紹；onChange 在寫入後呼叫） */
export function selectRow(
  host: HTMLDivElement,
  key: SettingKey,
  labelKey: LangTextKey,
  options: string[],
  onChange?: () => void,
  labelMap?: (v: string) => string
): void {
  const row = document.createElement('label')
  row.className = 'pwpSC-row pwpSC-field'
  row.dataset.key = key
  row.dataset.desc = `_d_${key}`
  const name = document.createElement('span')
  name.dataset.xztext = labelKey
  name.textContent = lang.transl(labelKey)
  const select = document.createElement('select')
  select.dataset.skey = key
  for (const v of options) {
    const opt = document.createElement('option')
    opt.value = v
    opt.textContent = labelMap ? labelMap(v) : v
    select.appendChild(opt)
  }
  if (labelMap) {
    // Option labels come from labelMap (not from data-xztext marks), so they
    // are rebuilt here when the UI language changes.
    EVT.on(EVT.list.langChange, () => {
      for (const opt of Array.from(select.options)) {
        opt.textContent = labelMap(opt.value)
      }
    })
  }
  select.value = String(settings.get(key))
  select.addEventListener('change', () => {
    settings.set(key, select.value as never)
    onChange?.()
  })
  row.append(name, select)
  host.appendChild(row)
}

/** 按鈕列 */
export function btnRow(
  host: HTMLDivElement,
  btns: Array<{ labelKey: LangTextKey; onClick: () => void; key?: string }>
): void {
  const row = document.createElement('div')
  row.className = 'pwpSC-row pwpSC-btnRow'
  if (btns.length === 1 && btns[0].key) row.dataset.key = btns[0].key
  for (const b of btns) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.xztext = b.labelKey
    btn.textContent = lang.transl(b.labelKey)
    btn.addEventListener('click', b.onClick)
    row.appendChild(btn)
  }
  host.appendChild(row)
}

/** Point a help paragraph at a lang key, with optional {} arguments. The
 * arguments go into data-xztextargs so a language switch keeps them (a plain
 * data-xztext would re-render the text with the {} left in). Arguments must
 * not contain commas. */
export function setHelpText(
  p: HTMLElement,
  key: LangTextKey,
  args: string[] = []
): void {
  if (args.length === 0) {
    delete p.dataset.xztextargs
    p.dataset.xztext = key
  } else {
    delete p.dataset.xztext
    p.dataset.xztextargs = [key, ...args].join(',')
  }
  p.textContent = lang.transl(key, ...args)
}

/** 說明文字條目（帶 data-key，才能被面板搜尋找到）；回傳段落供動態更新 */
export function helpItem(
  body: HTMLDivElement,
  key: LangTextKey,
  args: string[] = []
): HTMLParagraphElement {
  const p = document.createElement('p')
  p.className = 'pwpSC-row pwpSC-helpItem'
  p.dataset.key = key
  setHelpText(p, key, args)
  body.appendChild(p)
  return p
}

/** Clipboard API 不可用時的 textarea 複製方案（失敗會丟錯） */
export function copyFallback(text: string): void {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) throw new Error('copy failed')
}
