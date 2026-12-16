# EngieStudio

小盜工作室的 App 介紹網站：https://walilacow.github.io/EngieStudio/

## 常用指令

| 指令 | 用途 |
|---|---|
| `npm ci` | 安裝套件 |
| `npm run dev` | 本機預覽 http://localhost:8347/EngieStudio/ |
| `npm run fetch` | 從 App Store 更新價格、版本與系統需求 |
| `npm run fetch -- --images` | 連 icon 和截圖一起重抓，抓完要重新核對截圖說明 |
| `npm run share` | 重做分享圖（需要 Google Chrome） |
| `npm run build` | 產生網站到 `_site` |
| `npm run check` | 檢查站內與外部連結、截圖編號、圖片說明 |

## 新增一個 App

1. 在 `src/_data/catalog.json` 加一筆，`id` 是 App Store 的 App ID。美國商店買不到的 App，`en` 用 `"card": true` 的簡短寫法。
2. 依序執行 `npm run fetch -- --images`、`npm run share`、`npm run build`、`npm run check`。

推到 `main` 會自動部署到 GitHub Pages。每週一台北時間上午 9:17 也會自動更新價格與版本並重新部署。

repo 連續 60 天沒有活動時，GitHub 會停用排程，要到 Actions 頁面重新啟用。

## 字體

標題用 WDXL Lubrifont TC，內文用粉圓體 Huninn，都採 SIL Open Font License 1.1，授權全文在 `fonts/`。建置時只保留頁面用到的字。
