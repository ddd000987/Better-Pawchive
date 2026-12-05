/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* 設定中心：下載頁的「命名細節」折疊區（規則輸入、預覽、使用說明、範例、可用標籤），
 * plus the unsafe-character warning shown under the naming tags */

import { fileName } from '../../filename/FileName'
import { lang } from '../../Language'
import { LangTextKey } from '../../localeTypes'
import { addTag } from '../namingTokens'
import { settings } from '../Settings'
import { store } from '../../store/Store'
import { toast } from '../../Toast'
import { copyFallback, helpItem, inputRow } from './controls'

/** 命名標籤一覽：token → 說明文案 key（與 FileName.buildSchema 對齊） */
export const NAMING_TAGS: Array<{ token: string; descKey: LangTextKey }> = [
  { token: '{service}', descKey: '_nt_service' },
  { token: '{creator}', descKey: '_nt_creator' },
  { token: '{creator_alias}', descKey: '_nt_creator_alias' },
  { token: '{creator_id}', descKey: '_nt_creator_id' },
  { token: '{post_id}', descKey: '_nt_post_id' },
  { token: '{title}', descKey: '_nt_title' },
  { token: '{date}', descKey: '_nt_date' },
  { token: '{year}', descKey: '_nt_year' },
  { token: '{month}', descKey: '_nt_month' },
  { token: '{day}', descKey: '_nt_day' },
  { token: '{index}', descKey: '_nt_index' },
  { token: '{file_name}', descKey: '_nt_file_name' },
  { token: '{ext}', descKey: '_nt_ext' },
  { token: '{kind}', descKey: '_nt_kind' },
]

/** 命名規則範例：規則字面值＋說明文案 key */
const NAMING_EXAMPLES: Array<{ rule: string; descKey: LangTextKey }> = [
  {
    rule: 'pawchive/{service}/{creator}-{creator_id}/{post_id}-{title}/{index}-{file_name}.{ext}',
    descKey: '_namingEx1',
  },
  {
    rule: 'pawchive/{creator}/{year}-{month}/[{date}_]{post_id}/{index}.{ext}',
    descKey: '_namingEx2',
  },
  {
    rule: 'pawchive/{creator}/{post_id}_{index}.{ext}',
    descKey: '_namingEx3',
  },
  {
    rule: 'pawchive/{creator}/{kind}/{post_id}-{index}-{file_name}.{ext}',
    descKey: '_namingEx4',
  },
  {
    rule: 'pawchive/{creator}/[{date} ]{title}/{file_name}.{ext}',
    descKey: '_namingEx5',
  },
]

/** A small heading inside the naming details section */
function subHead(host: HTMLDivElement, key: LangTextKey): void {
  const head = document.createElement('div')
  head.className = 'pwpSC-subHead'
  head.dataset.xztext = key
  head.textContent = lang.transl(key)
  host.appendChild(head)
}

export class NamingView {
  private namingPreview!: HTMLDivElement
  private namingWarn?: HTMLDivElement

  /** Build into the "more naming options" dialog: the rule as text, its
   * preview, examples, every tag (click to add) and a short help */
  public build(body: HTMLDivElement): void {
    const onChange = () => this.refresh()
    inputRow(
      body,
      'namingRule',
      '_f_namingRule',
      'text',
      onChange
    ).classList.add('pwpSC-namingRuleRow')
    this.namingPreview = document.createElement('div')
    this.namingPreview.className = 'pwpSC-row pwpSC-status'
    body.appendChild(this.namingPreview)
    this.refresh()

    // 規則範例：規則用 code 顯示，按鈕套用或複製整條規則
    subHead(body, '_namingExamplesTitle')
    for (const { rule, descKey } of NAMING_EXAMPLES) {
      const row = document.createElement('div')
      row.className = 'pwpSC-row pwpSC-exRow'
      row.dataset.key = descKey
      const code = document.createElement('code')
      code.textContent = rule
      const desc = document.createElement('span')
      desc.className = 'pwpSC-exDesc'
      desc.dataset.xztext = descKey
      desc.textContent = lang.transl(descKey)
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.dataset.xztext = '_copy'
      btn.textContent = lang.transl('_copy')
      btn.addEventListener('click', () => void this.copyText(rule))
      const use = document.createElement('button')
      use.type = 'button'
      use.dataset.xztext = '_namingApply'
      use.textContent = lang.transl('_namingApply')
      use.addEventListener('click', () => {
        settings.set('namingRule', rule)
        this.refresh()
        toast.success(lang.transl('_namingApplied'))
      })
      row.append(code, desc, use, btn)
      body.appendChild(row)
    }

    // 可用標籤：點一下加入規則（同下載頁的標記按鈕）；{ext} 固定在最後，只列出說明
    subHead(body, '_namingTagsTitle')
    const grid = document.createElement('div')
    grid.className = 'pwpSC-row pwpSC-tagGrid'
    grid.dataset.key = '_namingTagsTitle'
    for (const { token, descKey } of NAMING_TAGS) {
      const row = document.createElement('div')
      row.className = 'pwpSC-row pwpSC-tagRow'
      row.dataset.key = token
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = token
      if (token === '{ext}') {
        btn.disabled = true
      } else {
        btn.addEventListener('click', () => {
          settings.set('namingRule', addTag(settings.get('namingRule'), token))
          this.refresh()
          toast.success(lang.transl('_tagAdded', token))
        })
      }
      const desc = document.createElement('span')
      desc.dataset.xztext = descKey
      desc.textContent = lang.transl(descKey)
      row.append(btn, desc)
      grid.appendChild(row)
    }
    body.appendChild(grid)

    // 使用說明：放最後，小字
    subHead(body, '_namingHelpTitle')
    for (let i = 1; i <= 3; i++) {
      helpItem(body, `_namingHelp${i}` as LangTextKey).classList.add(
        'pwpSC-namingNote'
      )
    }
  }

  /** The unsafe-character warning, shown under the naming tags */
  public buildWarning(host: HTMLDivElement): void {
    this.namingWarn = document.createElement('div')
    this.namingWarn.className = 'pwpSC-row pwpSC-status pwpSC-nameWarn'
    this.namingWarn.hidden = true
    host.appendChild(this.namingWarn)
    this.refreshWarning()
  }

  /** 命名規則預覽（有抓取結果時顯示第一條的檔名；頁面未建好時不動作） */
  public refresh(): void {
    this.refreshWarning()
    if (!this.namingPreview) return
    const first = store.result[0]
    if (!first) {
      this.namingPreview.textContent = lang.transl('_namingNoPreview')
      return
    }
    try {
      const sample = fileName.createFileName(first)
      this.namingPreview.textContent = lang.transl('_namingPreview', sample)
    } catch {
      this.namingPreview.textContent = String(first.id)
    }
  }

  /** Warn when a rule holds characters that file names cannot use (they are
   * replaced with full-width ones when saving, so the name differs from the rule) */
  private refreshWarning(): void {
    if (!this.namingWarn) return
    const chars = new Set<string>()
    const rule = settings.get('namingRule')
    for (const ch of fileName.findUnsafeRuleChars(rule)) {
      const code = ch.charCodeAt(0)
      chars.add(
        code < 0x20 || code === 0x7f
          ? `U+${code.toString(16).toUpperCase().padStart(4, '0')}`
          : ch
      )
    }
    this.namingWarn.hidden = chars.size === 0
    this.namingWarn.textContent =
      chars.size === 0
        ? ''
        : lang.transl('_namingUnsafeChars', [...chars].join(' '))
  }

  /** 複製範例規則（Clipboard API 優先，失敗退回 textarea 方案） */
  private async copyText(tag: string): Promise<void> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(tag)
      } else {
        copyFallback(tag)
      }
      toast.success(lang.transl('_tagCopied', tag))
    } catch {
      try {
        copyFallback(tag)
        toast.success(lang.transl('_tagCopied', tag))
      } catch {
        toast.error(lang.transl('_tagCopyFail'))
      }
    }
  }
}
