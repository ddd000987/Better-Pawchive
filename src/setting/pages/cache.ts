/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* 設定中心：抓取頁下方的抓取快取區塊（自動掛載開關、快取列表、掛載／卸載／重新命名／加入佇列／刪除） */
/* Also exports caches to a JSON file and imports them back. */

import {
  MAX_ENTRIES,
  crawlCache,
  parseCacheFile,
} from '../../download/CrawlCache'
import { downloadQueue } from '../../download/DownloadQueue'
import { lang } from '../../Language'
import { hasOriginalFiles } from '../../preview/previewAssets'
import { log } from '../../Log'
import { LangTextKey } from '../../localeTypes'
import { states } from '../../store/States'
import { toast } from '../../Toast'
import { fileNamePart, pickJsonFile, saveJsonFile } from '../../utils/jsonFile'
import { btnRow, checkRow, tipCard } from './controls'
import type { CenterContext } from './context'

export class CacheView {
  private cacheList!: HTMLDivElement

  constructor(private readonly ctx: CenterContext) {}

  public build(host: HTMLDivElement): void {
    // Built into a tab of the records section on the download page
    const body = host
    tipCard(body, '_cacheTip')
    checkRow(body, 'autoMountCache', '_f_autoMountCache')
    btnRow(body, [
      { labelKey: '_cacheImport', onClick: () => this.importFile() },
      { labelKey: '_cacheExportAll', onClick: () => void this.exportFile() },
    ])
    this.cacheList = document.createElement('div')
    body.appendChild(this.cacheList)
    this.render()
  }

  /** 重繪快取列表（快取異動／切換語言時呼叫） */
  public render(): void {
    if (!this.cacheList) {
      return
    }
    this.cacheList.innerHTML = ''
    const entries = crawlCache.list()
    if (entries.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'pwpSC-row pwpSC-status'
      empty.dataset.xztext = '_cacheEmpty'
      empty.textContent = lang.transl('_cacheEmpty')
      this.cacheList.appendChild(empty)
      this.ctx.reapplySearch()
      return
    }
    // 下載中（含暫停）／抓取中不能換掛載目標
    const locked = states.busy || states.hasDownloadTask
    for (const e of entries) {
      const mountedHere = crawlCache.isMounted(e.id)
      const card = document.createElement('div')
      card.className =
        'pwpSC-row pwpSC-cacheCard' + (mountedHere ? ' mounted' : '')
      const head = document.createElement('div')
      head.className = 'pwpSC-cacheTitle'
      head.textContent = e.incomplete
        ? `${e.title} ${lang.transl('_cacheIncompleteTag')}`
        : e.title
      const meta = document.createElement('div')
      meta.className = 'pwpSC-row pwpSC-status'
      meta.textContent = lang.transl(
        '_cacheMeta',
        `${e.service}@${e.host}`,
        String(e.postCount),
        String(e.fileCount),
        new Date(e.createdAt).toLocaleString()
      )
      const row = document.createElement('div')
      row.className = 'pwpSC-row pwpSC-btnRow'
      const mkBtn = (
        labelKey: LangTextKey,
        onClick: () => void
      ): HTMLButtonElement => {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.dataset.xztext = labelKey
        btn.textContent = lang.transl(labelKey)
        btn.addEventListener('click', onClick)
        return btn
      }
      const mountBtn = mkBtn(
        mountedHere ? '_mountedLabel' : '_mount',
        () => void crawlCache.mount(e.id)
      )
      // Kemono crawls point at original files that are gone
      const usable = hasOriginalFiles(e.host)
      if (mountedHere) {
        mountBtn.disabled = true
      } else if (!usable) {
        mountBtn.disabled = true
        mountBtn.title = lang.transl('_kemonoNoDownload')
      } else if (locked) {
        mountBtn.disabled = true
        mountBtn.title = lang.transl('_mountBusy')
      }
      const delBtn = mkBtn('_cacheDelete', () => {
        if (!window.confirm(lang.transl('_cacheDeleteConfirm', e.title))) {
          return
        }
        void crawlCache.remove(e.id)
      })
      // 掛載中的快取在下載任務期間不能刪
      if (mountedHere && locked) {
        delBtn.disabled = true
        delBtn.title = lang.transl('_cacheDeleteMountedBusy')
      }
      row.append(mountBtn)
      if (mountedHere) {
        const unmountBtn = mkBtn('_unmount', () => void crawlCache.unmount())
        if (locked) {
          unmountBtn.disabled = true
          unmountBtn.title = lang.transl('_unmountBusy')
        }
        row.append(unmountBtn)
      }
      let queueBtn: HTMLButtonElement
      if (downloadQueue.has(e.id)) {
        queueBtn = mkBtn('_queueQueued', () => {})
        queueBtn.disabled = true
      } else {
        queueBtn = mkBtn('_queueAdd', () => void downloadQueue.add(e.id))
        if (!usable) {
          queueBtn.disabled = true
          queueBtn.title = lang.transl('_kemonoNoDownload')
        }
      }
      row.append(
        mkBtn('_cacheRename', () => this.promptRenameCache(e.id, e.title)),
        queueBtn,
        mkBtn('_cacheExport', () => void this.exportFile(e.id, e.title)),
        delBtn
      )
      card.append(head, meta, row)
      this.cacheList.appendChild(card)
    }
    this.ctx.reapplySearch()
  }

  private promptRenameCache(id: string, oldTitle: string): void {
    const name = window.prompt(lang.transl('_cacheRenamePrompt'), oldTitle)
    if (name === null) {
      return
    }
    if (!name.trim()) {
      toast.error(lang.transl('_cacheRenameEmpty'))
      return
    }
    void crawlCache.rename(id, name)
  }

  /** Save one entry (or every entry) to a JSON file */
  private async exportFile(id?: string, title?: string): Promise<void> {
    if (crawlCache.list().length === 0) {
      toast.show(lang.transl('_cacheEmpty'))
      return
    }
    const file = await crawlCache.exportFile(
      id === undefined ? undefined : [id]
    )
    if (file.entries.length === 0) {
      toast.error(lang.transl('_cacheEntryMissing'))
      return
    }
    const name = (title !== undefined && fileNamePart(title)) || 'all'
    saveJsonFile(`pawchive-cache-${name}-${Date.now()}.json`, file)
    toast.show(lang.transl('_cacheExported', String(file.entries.length)))
  }

  /** Load the entries of a cache file the user picks */
  private importFile(): void {
    pickJsonFile((text) => {
      void (async () => {
        let entries
        try {
          entries = parseCacheFile(text)
        } catch {
          toast.error(lang.transl('_cacheImportFailed'))
          return
        }
        const { added, duplicates, overflow } =
          await crawlCache.importEntries(entries)
        const msg = lang.transl('_cacheImported', String(added.length))
        toast.success(msg)
        log.success(msg)
        if (duplicates > 0) {
          toast.show(lang.transl('_cacheImportDuplicates', String(duplicates)))
        }
        if (overflow > 0) {
          toast.warning(lang.transl('_cacheFull', String(MAX_ENTRIES)))
        }
      })()
    })
  }
}
