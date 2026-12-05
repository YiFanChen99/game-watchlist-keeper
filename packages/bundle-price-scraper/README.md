# @watchlist/bundle-price-scraper

給一個商店的 bundle 頁網址，抓它的分級價格，算成每款的台幣價格，跟商店頁面上顯示的一樣。

## Features

- `isBundleUrl(url)`：`fetchBundleTiers` 讀不讀得了這個網址。
- `fetchBundleTiers(url, fetchText)`：bundle 的每一級 `{ minimumItems, pricePerItem }`，款數少的（最便宜就能買的那一級）在前，至少一級。不支援的網址直接 reject，不發請求。
- `formatBundleTier(tier)`：`2+ 款，每款 NT$247.91`，價格固定顯示到小數 2 位。
- `bundleStoreHosts`：可能支援的商店網域。呼叫端可以先用它挑出候選連結（例如 `a[href*="fanatical.com"]`），再問 `isBundleUrl`。

| 商店 | 支援 | 網址 |
| --- | --- | --- |
| Fanatical | pick-and-mix（Build your own bundle） | `/<語言>/pick-and-mix/<slug>`，語言可省略 |

**未支援**：
- Fanatical 固定分級的一般 bundle（`/<語言>/bundle/<slug>`），`isBundleUrl` 回 false。
- 其他商店，例如 Humble Bundle。遇到再加。

## Usage

### 前提

- 不直接發網路請求，`fetchText` 由呼叫端注入（userscript 用 `GM_xmlhttpRequest`，測試用 fixtures）。
- 價格一律是台幣。Fanatical 把訪客選的幣別存在它自己網站的 localStorage（`displayCurrency`），其他網站的腳本讀不到。

### Fanatical pick-and-mix

頁面是前端渲染的，HTML 裡沒有價格，所以讀頁面也在讀的兩支 API（同時送出）：

- `GET https://www.fanatical.com/api/all/en`：每一頁都會讀的目錄（約 200KB，Cloudflare 有快取）。`pickandmix` 列出進行中的 pick-and-mix bundle，用 `slug` 找到這個 bundle 的 `tiers: [{ quantity, price: { USD, EUR, GBP, CAD, AUD, RUB, JPY } }]`。`price` 是**整級的總價**，單位是分，沒有 TWD。已結束的 bundle 不在目錄裡，`fetchBundleTiers` 會 reject「找不到這個 bundle（可能已結束）」。
- `GET https://www.fanatical.com/api/payment/get-conversion-rate/TWD`：`{ from: "USD", to: "TWD", rate }`。

頁面的算法：先把 USD 總價除以款數、四捨五入到美分，再乘上匯率、四捨五入到分。例如 2 款 USD 14.99 → 7.50 × 33.0548 → NT$247.91。不先四捨五入的話會是 247.75，跟頁面對不上。實測 2026-12-05 Prestige Collection XL 的三級（247.91 / 239.65 / 231.38）都跟頁面一致。

不用 bundle 頁自己讀的 `/api/pick-and-mix/<slug>/en`：不是從 Fanatical 頁面發出的請求，它一律回 `403 Request blocked`，curl 和 Tampermonkey 的 `GM_xmlhttpRequest` 都一樣。分級資料跟目錄裡的完全相同。目錄和匯率這兩支用 curl 直接打就是 200。

### 使用者

- `userscript-itad-mail`：在 ITAD 的 bundle 信裡顯示最低一級的每款價格。

## Development

在 monorepo 根目錄：

```sh
pnpm --filter @watchlist/bundle-price-scraper test    # vitest，跑 test/fixtures 的離線資料
```

`test/fixtures/` 的 JSON 是 2026-12-05 的 API 回應。目錄那份只留 `pickandmix` 的 29 個 bundle 和用得到的欄位，原本約 200KB。
