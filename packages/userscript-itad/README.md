# Ekko ITAD Waitlist Rule Writer

從 Sheet 的連結打開 IsThereAnyDeal（ITAD）的遊戲頁時，把這款遊戲在 Waitlist 的專屬規則改成連結帶的價格上限和折扣（TWD）、勾選 `Use default shop selection`，並按 Save，不在 Waitlist 的會先加進去；或把這款移出 Waitlist。改好、加入或移除的 3 秒後關閉分頁。ITAD 的公開 API 改不了通知規則，所以操作的是頁面上的規則編輯框和 `Wait` 按鈕。

## Installation

1. 安裝 [Tampermonkey](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)。
2. 打開 <https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/itad/Script.user.js>，按 `Install`。

這支不讀 Sheet、不發請求，所以不用輸入 token。

## Sheet 的連結

改規則的連結是 `https://isthereanydeal.com/steam/app/<AppID>/#ekko-rule=<價格>,<折扣>`，例如 `…/steam/app/2589500/#ekko-rule=161,35`；移出 Waitlist 的連結是 `…/steam/app/<AppID>/#ekko-remove`。ITAD 把 `/steam/app/<AppID>/` 轉到遊戲頁時，hash 會跟著留下來。

- **價格**：目標價四捨五入到整數，單位 TWD。
- **折扣**：AnyDeal 減 5 再四捨五入到整數，最小 0。

連結在 Sheet 的 ADLink 欄（M），每列是 `=ITAD_LINK(B2, L2, U2)`（名稱、AnyDeal、目標價）。`ITAD_LINK` 是 Sheet 的已命名函式：

```
=LAMBDA(game, any_deal, target_price, LET(
  app_id, IFERROR(REGEXEXTRACT(FORMULATEXT(game), "/app/(\d+)"), ""),
  url, "https://isthereanydeal.com/steam/app/" & app_id & "/",
  IF(app_id = "", "",
    IF(any_deal = "!", HYPERLINK(url & "#ekko-remove", "remove"),
      IF(AND(ISNUMBER(any_deal), ISNUMBER(target_price)),
        HYPERLINK(url & "#ekko-rule=" & ROUND(target_price) & "," & MAX(0, ROUND(any_deal - 5)), "rule"),
        HYPERLINK(url, "page"))))))
```

- AppID 從名稱欄的 HYPERLINK 用 `FORMULATEXT` 取出來；名稱不是 HYPERLINK 時這格留空。
- AnyDeal 是 `!` 時，顯示 `remove`，點了會把這款移出 Waitlist。要移出時先在 L 填 `!`、點 `remove`，移除後再清掉 L。
- AnyDeal 不是數字（例如 `已有`）或目標價是空的時，顯示 `page`，只連到遊戲頁，這支腳本在那裡什麼都不做。
- 選取這格按 `Alt+Enter`，或點格子上跳出的網址，就會開新分頁。

## Usage

網址的 hash 是 `#ekko-rule=<價格>,<折扣>` 或 `#ekko-remove` 才動作，其他 ITAD 頁面什麼都不做。

### 改規則（`#ekko-rule=`）

1. 讀出價格和折扣；格式不對（價格不大於 0、折扣不是 0–100 的整數）就顯示錯誤。
2. 先把網址的 hash 拿掉，所以重新整理頁面，或中途失敗後，都不會再套一次。要重試就從 Sheet 再點一次。
3. 等頁面載入使用者的 Waitlist（最多 15 秒），看這款在不在裡面，不在就改走下一節「加入 Waitlist」。在的話，等 `Wait` 按鈕旁邊出現這款的專屬規則（最多 15 秒）。server 先畫的頁面沒有使用者的 Waitlist，`Wait` 的 active 和規則都是載入後才補上的。
4. 點規則開編輯框，讀它的價格、折扣、幣別和 `Use default shop selection`。價格和折扣已經是這個值、幣別是 TWD、也勾了 `Use default shop selection` 時，不存直接關掉，只顯示「規則已經是 …」。頁面上的規則文字不論幣別都顯示 `$`，所以一律開編輯框看。
5. 幣別不是 TWD 時先換成 TWD：點幣別按鈕，在幣別選單點 TWD，按 Select。不論原本是哪個幣別，數字都直接當成 TWD，不換算。
6. 填價格和 Price Cut，沒勾 `Use default shop selection` 的話勾起來，等折扣的滑桿移到新的折扣、規則自己的商店選擇（`Select shops`）消失，再按 Save。勾選框也跟折扣一樣，勾下去要過一下才生效。編輯框收到 `input` 事件後，價格立刻生效，折扣要過一下（實測約 50 毫秒）才生效，馬上按 Save 會存成舊的折扣。
7. 等編輯框關閉、規則顯示成新的值，再顯示「已把規則改成 ≤161、35%（原本 ≤188、5%）」；原本不是 TWD 時寫成 `≤2 USD、90%`，原本沒勾 `Use default shop selection` 時加上 `、指定商店`。
8. 3 秒後關閉這個分頁。瀏覽器只讓腳本關掉 history 只有一筆的分頁（例如在同一個分頁點過別的頁面再來就關不掉），所以腳本要了 `@grant window.close`，Tampermonkey 因此不論 history 都能關。

右下角的訊息框，「規則已經是 …」的 1 分鐘後消失，失敗的保留到點掉，這兩種都不關分頁。

不改、只顯示原因的情況（編輯框開了的話，不存直接關掉）：

- 沒登入，或 ITAD 沒載入使用者的 Waitlist。
- 已經在 Waitlist，但沒有專屬規則（文字以 `specific` 開頭的那條），只套用預設分類的規則：分類的規則也套用在其他遊戲上。這時也不自動建立專屬規則，只有新加入的才建立。
- 專屬規則超過一條。
- 價格上限不是「Price less than」（例如 3 month store low）。
- 點了規則或幣別 15 秒內沒出現編輯框或幣別選單、幣別選單裡選不到 TWD、填了折扣或勾了 `Use default shop selection` 15 秒內編輯框沒接受、按 Save 後 10 秒內沒關閉，或規則沒變成新的值。

### 加入 Waitlist（`#ekko-rule=`，不在 Waitlist 時）

1. 確認 ITAD 已載入使用者的資料（瀏覽器的 resource timing 裡有成功的 `/user/data/`），再等 2 秒 `Wait` 還不是 active，才當作不在 Waitlist。載入前每款看起來都不在，那時點 `Wait` 會重新加入已經在的遊戲，把分類改回預設。
2. 點 `Wait`。接下來跳出什麼看 ITAD 的 Waitlist 設定，有出現才處理：`Select category` 直接按 Confirm，用 ITAD 選好的預設分類；`Rule Selection` 按 `Create game rule`。
3. 在新規則的編輯框選「Price less than」，其餘跟改規則一樣填價格、折扣、幣別、`Use default shop selection`，按 Save。ITAD 會自己套用這條規則並關閉 `Rule Selection`。
4. 等 `Wait` 變成 active、出現這條專屬規則，顯示「已加入 Waitlist，規則是 ≤64、72%。」，3 秒後關閉分頁。

中途失敗時，把開著的框都按 X 關掉：在 `Select category` 或 `Rule Selection` 按 X，ITAD 會把這款再移出 Waitlist。訊息會寫有沒有加入，保留到點掉。ITAD 設定成加入時不問規則的話，這款會加入但沒有專屬規則，訊息會說明。

### 移出 Waitlist（`#ekko-remove`）

1. 先把網址的 hash 拿掉，理由同上。
2. 等 `Wait` 按鈕變成 active（最多 15 秒）。15 秒內沒變成 active 就當作不在 Waitlist，顯示「這款不在 Waitlist，沒有移除。」，1 分鐘後消失，不關分頁；找不到 `Wait` 按鈕（沒登入）時顯示錯誤。
3. 點 `Wait`，等確認框 `Remove from Waitlist?` 出現，跟規則一樣每 2 秒再點一次（最多 15 秒）；`Wait` 只在 active 時點，沒 active 時點會變成加入 Waitlist。萬一點出好幾個確認框，多的按 Cancel。
4. 記下專屬規則，按 Confirm。專屬規則會跟著一起刪掉。
5. 等確認框關閉、`Wait` 不再是 active（最多 10 秒），顯示「已從 Waitlist 移除（原本規則 ≤$57、75%）」，3 秒後關閉分頁。規則照頁面上的文字寫，不論幣別都是 `$`；沒有專屬規則時寫「原本沒有專屬規則」，不是「Price less than」的規則寫原文。點錯的話照這段訊息手動加回去。

確認框沒出現、裡面找不到 Confirm（會按 Cancel），或 Confirm 後還在 Waitlist 時，顯示原因，訊息保留到點掉，不關分頁。

### 怎麼找到頁面上的元素

ITAD 是 Svelte 寫的，class 帶建置雜湊（`svelte-a5co1a`），每次 ITAD 改版都可能變，所以只用沒有雜湊的 class（`wait`、`active`、`rule`、`item`、`is-selected`、`modal-close`、`primary`、`cancel`）、元素種類和英文標籤找：

- 規則：`button.rule`，文字像 `specific ≤$188 price less than $188.00 cut at least 5% shop any`，沒設折扣時沒有 `cut` 那段。價格的 `$` 是 ITAD 顯示的符號，實際幣別看編輯框。
- 編輯框：開著的 `dialog`，專屬規則的有 `.box.specific`。價格是文字以「Price less than」開頭的 `label` 裡的 radio、輸入框和幣別按鈕；折扣是標題「Price Cut」的 `h3` 下一個元素裡的輸入框，同一處有 `style` 帶 `left: 35%` 的滑桿元素，位置跟著編輯框收下的折扣；Save 是 `footer` 裡文字是 `Save` 的按鈕。
- 幣別選單：另一個開著的 `dialog`，`h2` 是 `Currency`。每個幣別是一顆 `button.item`，代碼在 `.code`（`TWD`），選中的有 `is-selected`；點一下只是選中，要再按 `footer` 裡的 `Select` 才會套用並關閉。上面的篩選框不用：常用的 13 個和全部 143 個幣別的按鈕一開始就都在頁面上，直接點就好。
- 商店：`.shops` 裡文字是 `Use default shop selection` 的 `label` 裡的勾選框。沒勾時，下面多一塊規則自己的商店選擇，裡面有 `Select shops` 按鈕。頁面上的規則文字不論勾不勾都可能顯示 `shop any`，要看編輯框。
- 加入時的框：都是開著的 `dialog`。分類的 `h2` 是 `Select category`，選中的分類是 `button.item.is-selected`；規則的 `header .subtitle` 是 `Rule Selection`，載入完才有 `Create game rule` 按鈕。
- 移除的確認框：開著的 `dialog`，`h2` 是 `Remove from Waitlist?`；Confirm 是 `button.primary`、Cancel 是 `button.cancel`。它是頁面自己的 `dialog`，不是 `window.confirm`，分頁在背景也開得出來；關閉後整個 `dialog` 從 DOM 移除。
- 填值時設 `value`，再送 `input`、`change`、`blur`，Svelte 讀的是 `input` 事件。

頁面先由 server 畫好，Svelte 稍後才接上點擊處理，剛載入時點規則沒有反應；幣別選單剛開時點幣別也可能沒反應。所以每 2 秒再點一次，直到編輯框出現或幣別被選中；萬一點出好幾個編輯框，多的不存直接關掉。中途失敗時，開著的幣別選單和編輯框都不存直接關掉。

編輯框要等 `requestAnimationFrame`，分頁在背景時不會跑，所以要在前景的分頁才開得出來。從 Sheet 點連結開的分頁本來就在前景。

## Development

在 monorepo 根目錄執行：

```sh
pnpm --filter @watchlist/userscript-itad check   # tsc --noEmit + ESLint
pnpm --filter @watchlist/userscript-itad test    # vitest + happy-dom
pnpm --filter @watchlist/userscript-itad build   # 產出 dist/Script.user.js
```

`test/fixtures/` 是 2026-12 從 ITAD 頁面擷取的：Whisper of the House 的規則（`rule-container.html`）和它的編輯框（`rule-dialog.html`），Dragon Age: Origins 的編輯框點幣別開出的幣別選單（`currency-dialog.html`，全部幣別那組只留 AED），以及 Lost in Play 點 `Wait` 開出的移除確認框（`remove-dialog.html`）。加入時的 `category-dialog.html` 和 `rule-selection-dialog.html` 不是擷取的，是照 ITAD 前端程式裡的範本組的。都拿掉了 `open`，圖示的 SVG 內容已清空。欄位的值是 property、不在 HTML 裡，由測試填入；`Wait` 按鈕是測試手寫的。

`dist/` 不進版控。push 到 `main` 後由根目錄的 `.github/workflows/pages.yml` 發佈到 GitHub Pages 的 `/itad/`。版本號照根目錄的 `version-bump` skill 調整。
