/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* 設定中心：幫助分頁 */

import { EVT } from '../../EVT'
import { detectPage } from '../../kemono/pages'
import { lang } from '../../Language'
import { LangTextKey } from '../../localeTypes'
import { hasOriginalFiles } from '../../preview/previewAssets'
import { hotkeyText, hotkeyTextSettings } from '../hotkeyText'
import { helpItem, section, setHelpText } from './controls'

export type HelpNavTarget = 'download' | 'preview' | 'common'
type HelpAction = HelpNavTarget | 'watch'
type StartVariant = 'creator' | 'post' | 'other' | 'kemono'

export interface HelpNav {
  goTo(page: HelpNavTarget): void
}

const ACTION_LABELS: Record<HelpAction, LangTextKey> = {
  download: '_help_act_download',
  preview: '_help_act_preview',
  common: '_help_act_common',
  watch: '_help_act_watch',
}

const START_VARIANTS: Record<
  StartVariant,
  { intro: LangTextKey; steps: LangTextKey[]; action: HelpAction }
> = {
  creator: {
    intro: '_help_start_creator_intro',
    steps: [
      '_help_start_creator_1',
      '_help_start_creator_2',
      '_help_start_creator_3',
    ],
    action: 'download',
  },
  post: {
    intro: '_help_start_post_intro',
    steps: ['_help_start_post_1', '_help_start_post_2', '_help_start_post_3'],
    action: 'download',
  },
  other: {
    intro: '_help_start_other_intro',
    steps: [
      '_help_start_other_1',
      '_help_start_other_2',
      '_help_start_other_3',
    ],
    action: 'watch',
  },
  kemono: {
    intro: '_help_start_kemono_intro',
    steps: [
      '_help_start_kemono_1',
      '_help_start_kemono_2',
      '_help_start_kemono_3',
    ],
    action: 'watch',
  },
}

interface TaskSectionDef {
  titleKey: LangTextKey
  steps: LangTextKey[]
  pawchiveOnly?: boolean
  action: HelpAction
}

const TASK_SECTIONS: TaskSectionDef[] = [
  {
    titleKey: '_help_t_creator_title',
    steps: [
      '_help_t_creator_1',
      '_help_t_creator_2',
      '_help_t_creator_3',
      '_help_t_creator_4',
      '_help_t_creator_5',
    ],
    pawchiveOnly: true,
    action: 'download',
  },
  {
    titleKey: '_help_t_pick_title',
    steps: ['_help_t_pick_1', '_help_t_pick_2', '_help_t_pick_3'],
    pawchiveOnly: true,
    action: 'download',
  },
  {
    titleKey: '_help_t_quick_title',
    steps: ['_help_t_quick_1', '_help_t_quick_2', '_help_t_quick_3'],
    pawchiveOnly: true,
    action: 'preview',
  },
  {
    titleKey: '_help_t_watch_title',
    steps: ['_help_t_watch_1', '_help_t_watch_2', '_help_t_watch_3'],
    action: 'watch',
  },
  {
    titleKey: '_help_t_fav_title',
    steps: ['_help_t_fav_1', '_help_t_fav_2', '_help_t_fav_3', '_help_t_fav_4'],
    action: 'watch',
  },
  {
    titleKey: '_help_t_queue_title',
    steps: ['_help_t_queue_1', '_help_t_queue_2', '_help_t_queue_3'],
    pawchiveOnly: true,
    action: 'download',
  },
  {
    titleKey: '_help_t_backup_title',
    steps: ['_help_t_backup_1', '_help_t_backup_2', '_help_t_backup_3'],
    action: 'common',
  },
]

interface RefSectionDef {
  titleKey: LangTextKey
  items: LangTextKey[]
  pawchiveOnly?: boolean
}

const REF_SECTIONS: RefSectionDef[] = [
  {
    titleKey: '_help_hotkey_title',
    items: ['_help_hotkey_1', '_help_hotkey_2'],
  },
  {
    titleKey: '_help_ref_dl_title',
    items: [
      '_help_ref_dl_1',
      '_help_ref_dl_2',
      '_help_ref_dl_3',
      '_help_ref_dl_4',
      '_help_ref_dl_5',
    ],
    pawchiveOnly: true,
  },
  {
    titleKey: '_help_ref_cache_title',
    items: [
      '_help_ref_cache_1',
      '_help_ref_cache_2',
      '_help_ref_cache_3',
      '_help_ref_cache_4',
    ],
    pawchiveOnly: true,
  },
  {
    titleKey: '_help_trouble_title',
    items: [
      '_help_trouble_1',
      '_help_trouble_2',
      '_help_trouble_3',
      '_help_trouble_4',
      '_help_trouble_5',
      '_help_trouble_6',
    ],
  },
]

function currentStartVariant(): StartVariant {
  if (!hasOriginalFiles()) return 'kemono'
  return detectPage().kind
}

function helpSteps(
  body: HTMLDivElement,
  keys: LangTextKey[]
): HTMLOListElement {
  const ol = document.createElement('ol')
  ol.className = 'pwpSC-helpSteps'
  for (const k of keys) {
    const li = document.createElement('li')
    li.className = 'pwpSC-row pwpSC-helpItem'
    li.dataset.key = k
    setHelpText(li, k)
    ol.appendChild(li)
  }
  body.appendChild(ol)
  return ol
}

function helpAction(
  body: HTMLDivElement,
  labelKey: LangTextKey,
  onClick: () => void
): HTMLDivElement {
  const row = document.createElement('div')
  row.className = 'pwpSC-row pwpSC-btnRow pwpSC-helpAction'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.dataset.xztext = labelKey
  btn.textContent = lang.transl(labelKey)
  btn.addEventListener('click', onClick)
  row.appendChild(btn)
  body.appendChild(row)
  return row
}

function runAction(action: HelpAction, nav: HelpNav): void {
  if (action === 'watch') {
    void chrome.runtime.sendMessage({ msg: 'watch_open' })
    return
  }
  nav.goTo(action)
}

export function buildHelp(host: HTMLDivElement, nav: HelpNav): void {
  const originals = hasOriginalFiles()

  // 1. Start card (always open, adapts to current page / site)
  const startBody = section(host, '_help_start_title', { fixed: true })
  const renderStart = () => {
    startBody.textContent = ''
    const variant = START_VARIANTS[currentStartVariant()]
    const intro = helpItem(startBody, variant.intro)
    intro.classList.add('pwpSC-helpIntro')
    helpSteps(startBody, variant.steps)
    helpAction(startBody, ACTION_LABELS[variant.action], () =>
      runAction(variant.action, nav)
    )
  }
  renderStart()
  EVT.on(EVT.list.pageSwitch, renderStart)
  EVT.on(EVT.list.langChange, renderStart)

  // 2. Task sections (collapsed by default)
  for (const def of TASK_SECTIONS) {
    const body = section(host, def.titleKey)
    const sec = body.parentElement
    sec?.classList.add('collapsed')
    if (def.pawchiveOnly && !originals && sec) sec.hidden = true
    helpSteps(body, def.steps)
    helpAction(body, ACTION_LABELS[def.action], () =>
      runAction(def.action, nav)
    )
  }

  // 3. Reference sections (collapsed by default, hotkey section first)
  const hotkeyItems: Array<[HTMLElement, LangTextKey]> = []
  for (const def of REF_SECTIONS) {
    const body = section(host, def.titleKey)
    const sec = body.parentElement
    sec?.classList.add('collapsed')
    if (def.pawchiveOnly && !originals && sec) sec.hidden = true
    for (const k of def.items) {
      const p = helpItem(body, k)
      if (hotkeyText(k) !== undefined) hotkeyItems.push([p, k])
    }
  }

  if (hotkeyItems.length === 0) return
  const renderHotkeys = () => {
    for (const [p, k] of hotkeyItems) {
      // Built here, not by lang's data-xztext marks: the text is made of
      // several translated pieces
      delete p.dataset.xztext
      delete p.dataset.xztextargs
      p.textContent = hotkeyText(k) ?? ''
    }
  }
  renderHotkeys()
  // Follow rebinding (or reset) of the hotkeys, including settings import and
  // other tabs, and the UI language
  EVT.on(EVT.list.settingChange, (ev) => {
    const key = (ev.detail?.data as { key?: string } | undefined)?.key
    if (key && hotkeyTextSettings.includes(key)) renderHotkeys()
  })
  EVT.on(EVT.list.langChange, renderHotkeys)
}
