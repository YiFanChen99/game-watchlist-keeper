---
name: record-waitlist-sale
description: Append the sale cuts of an IsThereAnyDeal Waitlist notification to the 特賣 column of the STEAM worksheet, previewing before writing. Use when the user gives an isthereanydeal.com/waitlist/notification/ URL, or asks to record this sale's discounts in the sheet.
---

用 `packages/waitlist-sale-recorder`。格式、對列方式與略過原因見它的 README。

1. 確認根目錄 `.env.local` 的 `ITAD_API_KEY`、`SHEET_API_TOKEN` 都有值（只檢查有沒有值，不印出來）；缺的請使用者填。
2. 在 repo 根目錄預覽：`pnpm --filter @watchlist/waitlist-sale-recorder record <通知網址>`。
3. 把預覽交給使用者看：要寫幾款、略過的款和原因，特別點出 Sheet 名稱跟通知不同的列。不要自己決定寫入。
4. 使用者說可以之後，同一個指令加 `--apply`。中途失敗就回報錯誤；修好後直接重跑，已寫的款會略過（本機的 `applied-sales.log`）。
5. 回報寫了幾款。「STEAM 沒有這款」和「對不到 AppID」的款需要使用者自己處理，列給他們看。
