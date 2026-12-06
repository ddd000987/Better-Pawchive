# Better Pawchive

[English](README.md) | 繁體中文

Chrome / Edge（Manifest V3）擴充功能，用來預覽與批次下載 Kemono 系網站的貼文附件：

- **Pawchive**（`pawchive.pw`）：完整支援。
- **Kemono**（`kemono.cr`）：只支援預覽和關注列表——網站已不再提供原始檔案。

## 功能

- **懸停預覽**：滑鼠停在縮圖上看大圖（用滾輪切換，也可以開成獨立視窗）；停在創作者頭像上可以看最新貼文。
- **批次抓取**：一鍵抓取創作者的全部貼文，可依標題、日期、檔案類型等條件篩選，也可以手動挑選。
- **穩定下載**：可暫停、調整並行數，失敗自動重試，已有的檔案會略過。
- **自訂檔名**：用 `{creator}`、`{post_id}`、`{title}` 等標記組合下載路徑。
- **快取與記錄**：抓取結果可以之後再下載，也能把多筆快取排進佇列；快取和下載記錄可以匯出、匯入。
- **關注列表**：用資料夾整理關注的創作者，可自訂名稱、備註和封面，有新作品時會提醒。可以收藏作品和單張圖片（☆ 按鈕，長按有更多選項），評分、加標籤，全部在獨立的關注頁管理。
- **快捷鍵**與**四種介面語言**（简体中文、繁體中文、English、日本語）。

<p align="center">
  <img src="docs/images/watch.zh-TW.webp" alt="關注頁：依資料夾整理的創作者，附未讀數、評分與標籤" width="49%">
  <img src="docs/images/preview.zh-TW.webp" alt="懸停預覽：在創作者頁上直接看貼文大圖" width="49%">
</p>

<details>
<summary>更多截圖</summary>

<p align="center">
  <img src="docs/images/creator-preview.zh-TW.webp" alt="創作者預覽：停在頭像上看最新貼文" width="49%">
  <img src="docs/images/fav-menu.zh-TW.webp" alt="收藏選單：長按星號選資料夾或其他動作" width="49%">
  <img src="docs/images/favorites.zh-TW.webp" alt="收藏作品：附評分、標籤與備註" width="49%">
  <img src="docs/images/crawl.zh-TW.webp" alt="抓取：抓取後的檔案類型統計與篩選條件" width="49%">
  <img src="docs/images/download.zh-TW.webp" alt="下載：整體與單一檔案進度" width="49%">
  <img src="docs/images/naming.zh-TW.webp" alt="命名：命名規則、範例與可用標籤" width="49%">
  <img src="docs/images/settings.zh-TW.webp" alt="通用設定：介面語言、語言包與快捷鍵" width="49%">
</p>

截圖使用本機示範網站，資料和圖片都是程式產生的（見 [tools/screenshots](tools/screenshots/README.md)）。

</details>

## 翻譯介面

1. 打開「**通用**」設定頁，按「**匯出語言範本（英文）**」下載 JSON 檔案；想從繁體中文開始翻的話，按「**匯出語言範本（繁體中文）**」。
2. 翻譯 `texts` 裡的值，保留鍵名與 `{}` 佔位符不變。允許的 HTML 標籤：`b`、`i`、`strong`、`em`、`code`、`br`。
3. 按「**匯入語言檔**」套用；缺少翻譯的文案會顯示英文。
4. 擴充功能更新後，再匯出一次範本即可取得新增的鍵（已翻譯的文案會保留）。

## 安裝

沒有上架商店。

1. 從 [Releases](../../releases) 下載 zip 解壓縮（或用 Node.js 20 以上自行建置：`npm ci && npm run build`，產出在 `dist/`）。
2. 打開 `chrome://extensions`（或 `edge://extensions`），開啟「開發人員模式」，按「載入未封裝項目」，選擇解壓縮的資料夾（或 `dist/`）。
3. 打開 Pawchive 的創作者頁，按右下角的按鈕（或 Alt+X）。

## 隱私

Better Pawchive 不收集任何資料：沒有分析追蹤，也沒有遠端伺服器；設定與記錄只存在你的瀏覽器裡。詳見 [PRIVACY.md](PRIVACY.md)。

## 開發

見 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 免責聲明

Better Pawchive 是獨立專案，與 Kemono、Pawchive 及任何創作者平台無關。請用於個人收藏，並尊重創作者與所用網站的條款。

## 授權與致謝

**GPL-3.0-or-later**（見 [LICENSE](LICENSE)）。本專案衍生自兩個 GPL-3.0-or-later 專案，移植的檔案保留原本的授權標頭：

- [**PixivBatchDownloader**](https://github.com/xuejianxianzun/PixivBatchDownloader)（v19.4.1），作者 xuejianxianzun — 擴充功能架構（MV3 外殼、事件匯流排、下載流程、檔名引擎、設定／多語言）。
- **Kemono-Downloader**（v1.11.3）— Kemono 系網站知識（API 端點、資源網址規則、頁面判斷）。
