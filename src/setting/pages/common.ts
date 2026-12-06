/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* 設定中心：通用分頁（語言、浮動按鈕、快捷鍵、設定匯出入／恢復預設、下載記錄匯出入） */

import {
  buildTemplate,
  parseCustomLocale,
  removeCustomLocale,
  saveCustomLocale,
} from '../../customLocale'
import { EVT } from '../../EVT'
import { lang, LangTypes } from '../../Language'
import type { LangTextKey } from '../../localeTypes'
import { toast } from '../../Toast'
import { pickJsonFile, saveJsonFile } from '../../utils/jsonFile'
import { HotkeyEditor } from '../HotkeyEditor'
import { settings } from '../Settings'
import { btnRow, checkRow, section, selectRow } from './controls'
import type { CenterContext } from './context'

const IMPORT_ERR_KEY: Record<
  'size' | 'json' | 'format' | 'meta' | 'texts',
  LangTextKey
> = {
  size: '_langImportErrSize',
  json: '_langImportErrJson',
  format: '_langImportErrFormat',
  meta: '_langImportErrMeta',
  texts: '_langImportErrTexts',
}

function manifestVersion(): string {
  try {
    return chrome.runtime.getManifest().version
  } catch {
    return ''
  }
}

export function buildCommon(host: HTMLDivElement, ctx: CenterContext): void {
  const onChange = () => ctx.refreshNamingPreview()
  const body = section(host, '_secSettings')
  const langLabel = (v: string): string => {
    if (v === 'auto') return lang.transl('_langAuto')
    if (v === 'custom')
      return lang.customName() ?? lang.transl('_langCustomNone')
    return lang.langName(v as LangTypes)
  }
  selectRow(
    body,
    'userSetLang',
    '_f_userSetLang',
    ['auto', ...lang.langTypes, 'custom'],
    onChange,
    // 語言用自己的名字顯示（不翻譯），看不懂目前語言的人也找得到自己的
    langLabel
  )
  // No hover description on the language row
  const langRow = body.querySelector<HTMLElement>('[data-key="userSetLang"]')
  if (langRow) delete langRow.dataset.desc
  const refreshLangSelect = () => {
    const sel = body.querySelector<HTMLSelectElement>(
      'select[data-skey="userSetLang"]'
    )
    if (!sel) return
    const customOpt = Array.from(sel.options).find((o) => o.value === 'custom')
    if (customOpt) {
      customOpt.textContent = langLabel('custom')
      customOpt.disabled = !lang.hasCustom()
    }
    sel.value = String(settings.get('userSetLang'))
  }
  refreshLangSelect()
  EVT.on(EVT.list.langChange, refreshLangSelect)

  const importLang = async (text: string): Promise<void> => {
    const res = parseCustomLocale(text)
    if (!res.ok) {
      toast.error(lang.transl(IMPORT_ERR_KEY[res.error]))
      return
    }
    const { locale, stats } = res
    await saveCustomLocale(locale)
    lang.setCustomLocale(locale)
    settings.set('userSetLang', 'custom')
    refreshLangSelect()
    toast.success(
      lang.transl(
        '_langImportDone',
        locale.meta.name,
        String(stats.translated),
        String(stats.missing)
      )
    )
    if (stats.placeholderMismatch.length > 0) {
      toast.warning(
        lang.transl(
          '_langImportPlaceholder',
          String(stats.placeholderMismatch.length),
          stats.placeholderMismatch.slice(0, 5).join(', ')
        )
      )
    }
  }

  const removeLang = async (): Promise<void> => {
    if (!lang.hasCustom()) {
      toast.warning(lang.transl('_langCustomNone'))
      return
    }
    if (!window.confirm(lang.transl('_removeCustomLangConfirm'))) return
    await removeCustomLocale()
    lang.setCustomLocale(null)
    if (settings.get('userSetLang') === 'custom') {
      settings.set('userSetLang', 'auto')
    }
    refreshLangSelect()
    toast.success(lang.transl('_removeCustomLangDone'))
  }

  btnRow(body, [
    {
      labelKey: '_exportLangTemplate',
      onClick: () =>
        saveJsonFile(
          'better-pawchive-language.json',
          buildTemplate(manifestVersion(), lang.customLocale),
          2
        ),
    },
    {
      labelKey: '_exportLangTemplateZhTw',
      onClick: () =>
        saveJsonFile(
          'better-pawchive-language.zh-TW.json',
          buildTemplate(manifestVersion(), lang.customLocale, 'zh-tw'),
          2
        ),
    },
    {
      labelKey: '_importLangFile',
      onClick: () =>
        pickJsonFile((text) => {
          void importLang(text)
        }),
    },
    {
      labelKey: '_removeCustomLang',
      onClick: () => {
        void removeLang()
      },
    },
  ])
  checkRow(body, 'showFloatingButton', '_f_showFloatingButton')
  // 快捷鍵編輯器
  const hkTitle = document.createElement('div')
  hkTitle.className = 'pwpSC-subhead'
  hkTitle.dataset.xztext = '_hotkeys'
  hkTitle.textContent = lang.transl('_hotkeys')
  body.appendChild(hkTitle)
  const hkMount = document.createElement('div')
  hkMount.className = 'pwpSC-row'
  hkMount.dataset.key = '_hotkeys'
  body.appendChild(hkMount)
  new HotkeyEditor(hkMount)
  btnRow(body, [
    {
      labelKey: '_exportSettings',
      onClick: () => EVT.fire('exportSettings'),
      key: '_exportSettings',
    },
    {
      labelKey: '_importSettings',
      onClick: () => EVT.fire('importSettings'),
    },
    {
      labelKey: '_resetSettings',
      onClick: () => {
        if (!window.confirm(lang.transl('_resetSettingsConfirm'))) return
        settings.resetAll()
        toast.success(lang.transl('_resetSettingsDone'))
      },
    },
  ])

  const recordBody = section(host, '_secRecord')
  btnRow(recordBody, [
    {
      labelKey: '_exportRecord',
      onClick: () => EVT.fire('exportDownloadRecord'),
      key: '_exportRecord',
    },
    {
      labelKey: '_importRecord',
      onClick: () => EVT.fire('importDownloadRecord'),
    },
    {
      labelKey: '_clearRecord',
      onClick: () => EVT.fire('clearDownloadRecord'),
    },
  ])
  btnRow(recordBody, [
    {
      labelKey: '_exportCSV',
      onClick: () => EVT.fire('exportCSV'),
      key: '_exportCSV',
    },
  ])
}
