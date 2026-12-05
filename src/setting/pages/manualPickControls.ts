/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Settings center: manual pick controls on the download page. The mode
 * switch is a toggle button next to the crawl buttons; how many posts are
 * picked, save to cache and clear show in their own row only while the mode
 * is on or something is picked. The mode is per tab and not a saved setting,
 * so it is not a checkRow. */

import { manualPick } from '../../crawl/ManualPick'
import { EVT } from '../../EVT'
import { lang } from '../../Language'
import type { LangTextKey } from '../../localeTypes'

/** Append the mode toggle to toggleRow and the picked row to actionsHost */
export function buildManualPick(
  toggleRow: HTMLElement,
  actionsHost: HTMLElement
): void {
  // Mode switch (hover shows what manual pick does)
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'pwpSC-pickToggle'
  toggle.dataset.xztext = '_hm_pickToggle'
  toggle.dataset.desc = '_d_manualPick'
  toggle.textContent = lang.transl('_hm_pickToggle')
  toggle.addEventListener('click', () =>
    manualPick.setActive(!manualPick.active)
  )
  toggleRow.appendChild(toggle)

  // Picked count + buttons
  const actions = document.createElement('div')
  actions.className = 'pwpSC-row pwpSC-btnRow pwpSC-pickActions'
  actions.dataset.key = '_f_manualPick'
  const count = document.createElement('span')
  const mk = (labelKey: LangTextKey, onClick: () => void) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.xztext = labelKey
    btn.textContent = lang.transl(labelKey)
    btn.addEventListener('click', onClick)
    return btn
  }
  const save = mk('_pickSave', () => void manualPick.save())
  const clear = mk('_pickClear', () => manualPick.clear())
  actions.append(count, save, clear)
  actionsHost.appendChild(actions)

  const refresh = () => {
    toggle.setAttribute('aria-pressed', String(manualPick.active))
    const n = manualPick.count
    actions.hidden = !(manualPick.active || n > 0)
    count.textContent = lang.transl('_pickCount', String(n))
    save.disabled = !manualPick.canSave
    clear.disabled = n === 0
  }
  EVT.on(EVT.list.manualPickChange, refresh)
  EVT.on(EVT.list.langChange, refresh)
  refresh()
}
