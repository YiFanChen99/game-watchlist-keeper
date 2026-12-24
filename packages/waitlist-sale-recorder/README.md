# @watchlist/waitlist-sale-recorder

把一張 IsThereAnyDeal（ITAD）Waitlist 通知的折扣，接到 `STEAM` 工作表每款遊戲的「特賣」後面。大約半年跑一次（Steam 大型特賣之後）。

## 用法

在 repo 根目錄的 `.env.local` 填好 `ITAD_API_KEY` 和 `SHEET_API_TOKEN`，然後在 monorepo 根目錄執行：

```sh
pnpm --filter @watchlist/waitlist-sale-recorder record <通知網址>           # 預覽，不寫入
pnpm --filter @watchlist/waitlist-sale-recorder record <通知網址> --apply   # 寫入
```

通知網址是 ITAD 信裡「View as a Web Page」的連結，形如 `https://isthereanydeal.com/waitlist/notification/<id>/`，不用登入就打得開。

預覽會列出每款要寫的列：`第 N 列 名稱：「舊值」→「新值」`（Sheet 的名稱跟通知不同時，括號裡附上 Sheet 的名稱），以及略過的款和原因。確認沒問題再加 `--apply` 跑一次；`--apply` 會重新讀一次再寫，所以預覽之後手動改過的格子也不會被蓋掉。

## 寫什麼

- 每款接上 `Steam 的折扣, !其他商店最低價那家的折扣`，例如 Dome Keeper 是 `90, !92`。
  - 只有 Steam 時只寫 Steam 的折扣，例如 `70`；沒有 Steam 時只寫其他商店的，例如 `!66`。
  - 其他商店有好幾家時，比的是價格不是折扣；價格相同時取通知上先列的那家。即使比 Steam 貴也照寫。
- 格子原本有值時用 `, ` 接在後面，例如 `60` → `60, 90, !92`；空白時直接寫。
- 折扣數字照通知頁上的。通知頁的價格是 ITAD 帳號設定的地區，不一定是台灣，各區的折扣比例通常相同，但不保證。

## 怎麼對到 Sheet 的列

1. 通知頁跟通知信是同一份 HTML。每款遊戲是一個連到 ITAD 遊戲頁的 `<h2>`，前面的 banner 圖網址 `assets.isthereanydeal.com/<ITAD game id>/banner600.jpg` 帶著 ITAD 的 game id，後面每家商店一列：折扣、價格、商店名稱（`src/notification.ts`）。
2. 用 ITAD API 的 `lookup/shop/61/id/v1` 一次把所有 game id 換成 Steam id（`src/steamAppIds.ts`）。web app 的 `update` 只寫白名單裡的欄（`@watchlist/game-record-writer` 的 `updatableColumns`），特賣為此加進白名單。ITAD 只記了 package（`sub/<id>`）的遊戲（例如 长梦），再用 Steam 的 `packagedetails` 換成 package 裡的第一個 app。
3. 用 web app 的 `row` 以 AppID 讀名稱和特賣（同時 4 款），ITAD 給了好幾個 app 時依序試，用第一個在 Sheet 有列的（Wander Hero 排第一的 1741400 是已經下架的舊商店頁，Sheet 連的是 3101770）；`--apply` 時再用 `update` 一款一款寫回讀到的那一列；那一列的名稱已經不連到這個 AppID 時（例如中間插入了列），web app 會拒絕，整個停下（`src/plan.ts`）。

不用比名稱，所以不會對錯款。

## 略過

| 原因 | 什麼時候 |
|---|---|
| 頁面上沒有 ITAD id | 這款沒有 banner，或 banner 連到別款 |
| ITAD 對不到 Steam AppID | ITAD 沒記 Steam 的 id，或 package 裡沒有 app |
| 頁面上沒有折扣 | 讀不到任何一家商店的折扣 |
| STEAM 沒有這款 | `STEAM` 沒有連到 ITAD 給的任何一個 AppID 的列，例如已經搬到「歷史」 |
| 這張通知已經寫過 | 本機的 `applied-sales.log` 記著這張通知寫過這款 |

## 不重複寫

每寫完一款，就在本 package 的 `applied-sales.log`（不進版控）加一行：通知 id、AppID、時間、寫上的折扣。同一張通知再跑一次時，記過的款會略過，所以中途失敗後直接重跑就好，不會接兩次。這份紀錄只在跑的那台電腦上。

## Development

```sh
pnpm --filter @watchlist/waitlist-sale-recorder check   # tsc --noEmit + ESLint
pnpm --filter @watchlist/waitlist-sale-recorder test    # vitest
```

`record` 先用 esbuild 把 `src/cli.ts` 打包成 `dist/cli.mjs`（不進版控）再用 Node 執行，因為各 package 直接匯出 TypeScript 原始碼。`test/fixtures/notification-games.html` 是一張真的通知頁裡的 4 款遊戲（只有 Steam、多家商店、沒有 Steam、名稱有 HTML entity），拿掉了 style 屬性，沒有頁首頁尾（頁尾的取消訂閱連結帶個人 token）。
