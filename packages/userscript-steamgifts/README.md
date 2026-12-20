# Ekko SteamGifts Helper

## Features

對 SteamGifts 特定頁面，撈出相關特定對照資料，整合填過來顯示在頁面上：

- 這款遊戲我想要的程度？
- 這款遊戲的史低價、我想要的價格？（只有期待度 4 或 5 的遊戲，按了才查）
- 區域限制涵蓋多少區域數量？

列表頁另外有篩選，依期待度、要求的帳號等級（開放時間短、有區域限制、有好幾份的會算高一點）和是否已參加，在本機隱藏抽獎。

列表頁 SteamGifts 自己的快速參加按鈕（≡ 說明、⊕ 參加、⊖ 退出），有說明的抽獎也不用先展開說明就能按 ⊕。篩選旁還有全加、全退，一次參加或退出這頁顯示中的抽獎（不含 Featured）。

列表頁也會藏起另一支 userscript SteamGifts Helper 加在標題列、用不到的 `Toggle Entered Rows` 按鈕（它沒有關掉的設定）。

標了更新年份的遊戲，年份旁另外有一個 ⭳，按下去用 Steam 的最新資料刷新 Sheet 裡這款遊戲的那一列。

遊戲先用 Steam 連結的 AppID 對 Sheet 名稱欄 HYPERLINK 的 AppID，對不到才比名稱，所以中英文名稱不同也對得到。Sheet 裡對不到的遊戲標成 `(無)`。

每個標註最後（例如 `(W4) (Y19⭳) ⟲`、`(無) ⟲`）有一個 ⟲：在 Sheet 改了這款遊戲（例如期待度）或補上它之後按一下，只重新讀這款遊戲，不用等快取過期。

## Installation

1. Install [Violentmonkey](https://addons.mozilla.org/en-us/firefox/addon/violentmonkey/) (Firefox) or [Tampermonkey](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) (Chrome) / [Tampermonkey](https://addons.opera.com/en/extensions/details/tampermonkey-beta/) (Opera).
2. Open `https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/steamgifts/Script.user.js` or click [here](https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/steamgifts/Script.user.js)（從這個網址裝，Tampermonkey 的腳本圖示才會連到這個 repo；它記的是第一次安裝的網址，之後重裝、更新都不會換）
3. Click `Install`.
4. 到[設定頁](https://yifanchen99.github.io/game-watchlist-keeper/setup.html)輸入 Sheet API 的 token（Apps Script 專案設定裡的 `API_TOKEN`）和 IsThereAnyDeal 的 API key（最低off 用），一次存進每支已安裝的腳本。沒設定的話，第一次用到時會跳出輸入框；ITAD key 取消的話最低off 不更新，下次再問。

## Usage

自動在作用頁面是列表頁（`/giveaways/search`）與單一抽獎頁（`/giveaway/`）時，標記：

- **這款遊戲我想不想要？** 撈特定的一份 Google Sheet。在點數後面附上期待度，例如 `(W3)`。如果該筆紀錄太久沒更新，再多標一個更新年份，例如 `(Y19)`。
   - 比對：抽獎的 Steam 連結有 AppID 時，先找名稱欄 HYPERLINK 連到同一個 AppID 的列；沒有 AppID（組合包的 `sub/` 連結）或找不到時，才用名稱比對（正規化、`/` 分隔的別名、去掉 `xxx Edition`，沒有完全相同的就取部分包含）。
- **區域限制涵蓋多少區域數量？** 有區域限制的抽獎，解析出區域數量，補在區域圖示旁邊。

撈取的資料有快取機制。

**🔍 查價**：對到的遊戲有 AppID、且購買/期待度是 4 或 5 時，期待度的括號裡有一個線條放大鏡（跟標註同色，不是彩色 emoji），例如 `(W4🔍)`。按下去才用 web app 的單列查詢，以 AppID 讀 Sheet 的 目標價 與最低$，在旁邊顯示 `$50, 史$90`（`$` 是想要的價格，`史$` 是史低價，跟 `userscript-itad-mail` 的順序相同；對到多款時只查 4 或 5 的那幾款，用 ` / ` 隔開），1 分鐘後或點一下就消失；錯誤訊息保留到點掉為止。價格來自 `@watchlist/price-lookup`，四捨五入成整數，空白的格子顯示 `-`，過時的史低價（最低off 有 `!`）顯示成 `史$!90`。

**⭳ 刷新**：標註裡有年份（`(Y19)`，或從沒更新過的 `(Y-)`）、遊戲的 Steam 連結有 AppID（組合包的 `sub/` 連結沒有）時，⭳ 放在年份的括號裡，例如 `(W4) (Y19⭳)`。按下去會抓 Steam 商店頁與評論，照 `@watchlist/game-record-writer` 的規則（`COLUMNS.md`）寫回 Sheet 的那一列，結果顯示在按鈕旁：

- 成功：`已更新。` 加上變動（例如 `原價 400 → 408（+8）`），1 分鐘後或點一下就消失。標註與 localStorage 的 `ekkoGames` 會跟著改成今天更新，不重抓整張表，所以年份和 ⭳ 一起消失。
- Sheet 沒有這款遊戲：只提示，不新增（新增在 Steam 商店頁用 `userscript-steam` 做）。這個訊息和錯誤訊息都保留到點掉為止。
- 最低off 取自 ITAD（SteamGifts 上沒有 SteamDB 區塊）。ITAD 拿不到時（沒有 key、失敗、沒收錄，或收錄了但沒有 Steam TW 的價格紀錄）不會更新，舊值是數字時改成 `!<舊值>`，表示可能過時，並在結果裡說明原因；ITAD 有回應但最低off 加上 `!` 時，結果裡也會說明是哪幾條（規則見 `game-record-writer` 的 COLUMNS.md「最低off」）。

**⟲ 重新讀取**：每個標註最後都有，在 Sheet 手動改了、新增或補好這款遊戲後按：

- 有 AppID：只用 web app 的單列查詢（`action=row`）抓這款遊戲那一列，照整表傾印的規則（`toDumpRow`）換掉快取裡同 AppID 的遊戲，寫回 localStorage 的 `ekkoGames`（`time` 不變）。Sheet 沒有這款遊戲時（例如已經刪掉）從快取拿掉並提示到 Steam 商店頁新增；期待度空白或 0 的列跟整表傾印一樣不標註，也會提示。
- 沒有 AppID（組合包），或只靠名稱對到（Sheet 的名稱沒有連到這個 AppID，單列查詢找不到）：略過快取重抓整張表。同時按好幾個只會抓一次。

之後重新標註頁面上所有遊戲，結果顯示在 ⟲ 旁：`已重新讀取。` 或還是對不到的原因，1 分鐘後或點一下就消失；抓取失敗的錯誤訊息保留到點掉為止。

第一次使用時，Tampermonkey 會要求允許連線到 `store.steampowered.com`。

**篩選**：列表頁「Giveaways」標題列的右邊有一格篩選，不會讓標題列變高：

- 分類 + `W1`–`W5` + `Lv1`–`Lv5`：先選分類，後面兩格跳到該分類的預設值，可以再改；改成 `—` 就不看那一項。期待度和等級兩項都要符合才留下。只要其中一項有設，最上面的 Featured 就整區隱藏，不管它們符不符合；兩項都是 `—` 時才顯示。

  | 分類 | 方向 | 預設 | 對不到 Sheet 的 `(無)` | `隱藏已入` |
  | --- | --- | --- | --- | --- |
  | `—` | 以上 | `—` `—`（不篩） | 顯示 | 不動 |
  | `高` | 以上 | `W4` `—` | 隱藏 | 不動 |
  | `中` | 以上 | `W3` `Lv2` | 顯示 | 不動 |
  | `低` | 以上 | `W2` `Lv1` | 顯示 | 不動 |
  | `退` | 以下 | `W2` `Lv2` | 顯示 | 暫時取消 |

  例如 `退 W2 Lv2` 只留期待度 W2 以下、調整後等級 Lv2 以下（含沒有等級限制）的，方便找出要退的。`退` 暫時取消 `隱藏已入`，換到別的分類或清除時如果它還是取消的，就恢復成進入 `退` 之前的狀態。期待度取對到的遊戲中最低的數字，例如 `W3/2` 算 2、`W4-已有` 算 4；等級用下面說明的調整後等級。

  **期待度越高，等級要求越低**：方向是以上、兩格都有選時，期待度比選的每高一級，調整後等級就多算 2 級，比較想要的遊戲才不會因為人多被篩掉。`Lv` 那格是期待度剛好等於 `W` 時的要求，低於 `W` 的照樣隱藏：

  | 選擇 | W2 的 | W3 的 | W4 的 | W5 的 |
  | --- | --- | --- | --- | --- |
  | `W2` `Lv1`（`低`） | Lv1 以上 | 全留 | 全留 | 全留 |
  | `W3` `Lv2`（`中`） | 隱藏 | Lv2 以上 | 全留 | 全留 |
  | `W3` `Lv3` | 隱藏 | Lv3 以上 | Lv1 以上 | 全留 |
  | `W2` `Lv5` | Lv5 以上 | Lv3 以上 | Lv1 以上 | 全留 |

  對不到 Sheet 的沒有期待度，不加。`退` 也不加。每級多算幾級是 `src/filter/presets.ts` 的 `accountLevelsPerWantLevel`。

  **調整後等級**：開放時間短、有區域限制的抽獎，參加的人也比較少；有好幾份（`(3 Copies)`）的，每一份分到的人比較少。這些跟列上的 `Level N+` 一起換算成一個等級，`Lv` 比的是這個等級。算法是把各項「每一份剩下多少人搶」的比例相乘，最後才找比例最接近的等級：

  | 等級 | 無 | Lv1 | Lv2 | Lv3 | Lv4 | Lv5 | Lv6 | Lv7 | Lv8 | Lv9 | Lv10 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 剩下的人 | 100% | 75% | 49% | 44% | 38% | 27% | 17% | 10% | 5% | 3% | 1.5% |

  時間（建立到截止的總時長，不是剩餘時間）和區域先各自當成一個等級，再查上表：

  | 總時長 | 當成 | | 開放的區域數 | 當成 |
  | --- | --- | --- | --- | --- |
  | 超過 12 小時 | 不調整 | | 241 以上 | 不調整 |
  | 12 小時內 | Lv1 | | 91–240 | Lv1 |
  | 3 小時內 | Lv3 | | 31–90 | Lv3 |
  | 70 分內 | Lv5 | | 4–30 | Lv5 |
  | | | | 1–3 | Lv7 |

  `N Copies` 不查表，比例直接用 `1 / N^0.75`；不是 `1 / N`，因為份數多也會吸引更多人參加：

  | 份數 | 2 | 3 | 4 | 5 | 10 | 20 | 50 |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | 每份剩下的人 | 59% | 44% | 35% | 30% | 18% | 11% | 5% |
  | 沒有其他限制時算 | Lv2 | Lv3 | Lv4 | Lv5 | Lv6 | Lv7 | Lv8 |

  例如 `Level 1+`、總時長 3 小時：75% × 44% = 33%，最接近 Lv4 的 38%，所以算 Lv4。跟 `Level N+` 不同時，列的最後會標虛線框的 `≈ Level 4+`，滑鼠移上去顯示用到的基準：要求等級、時間門檻（`70min`、`3H`、`12H`）、區域門檻（`Re3`、`Re30`、`Re90`、`Re240`）、份數，例如 `Lv1, 3H`、`70min, Re90`、`Lv1, 3 Copies`。比例的來源見 [ACTIVE-USERS.md](ACTIVE-USERS.md)。

  區域數是載入後另外抓的（同區域標註的數字），抓到後再算、再篩一次，所以有區域限制的列可能晚一點才出現或消失。頁面沒有開始時間，預約稍後才開始的抽獎，總時長會從建立時算起。

  **期待度標籤**：期待度比選的 `W` 高的列（沒選就是 W1 以上的），在列的最後（`≈ Level N+` 右邊）標橘色的期待度，文字跟標題的一樣，例如 `W4`、`W3/2`；滑鼠移上去顯示對到的遊戲和各自的期待度。比的是跟篩選一樣的最低數字，所以 `W3/2` 在選 `W2` 時不標。篩選比不了的列改標灰色，免得沒標籤被當成剛好在選的 `W`：對到 Sheet 但期待度沒數字的標它自己的文字（例如 `W-No`），對不到 Sheet 的標 `W?`（滑鼠移上去顯示 `對不到 Sheet`）。換條件時跟著重畫；`退` 底下會標的列本來就被藏起來了。
- ⊗：清除篩選，把分類和後面兩格都設回 `—`。
- `隱藏已入`：隱藏已參加的抽獎（SteamGifts 淡化的那幾列）。網址有搜尋字（`?q=`）時不隱藏，其他條件照樣套用。
- `已篩 N 筆`：這一頁被隱藏的列數，含 Featured（包括收合在 `Show N More` 裡的）。
- ⊕ / ⊖：全加、全退，見下面的快速參加。

分類的方向、預設值和怎麼處理 `(無)` 都在 `src/filter/presets.ts`，調整後等級的比例與門檻在 `src/filter/effectiveLevel.ts`。換頁、重新整理後會記住分類、後面兩格（含手動改的）和 `隱藏已入`（存在 Tampermonkey 的 `filterCriteria`）。在 `退` 時換頁後也一樣先取消 `隱藏已入`，離開時才恢復成進入 `退` 之前的狀態。隱藏的列不佔空間，只影響這一頁，不會改到 SteamGifts 的設定。⟲、⭳ 改了期待度後會重新篩選。

**快速參加**：列表頁每一列最右邊 SteamGifts 自己的按鈕組（≡ 說明、⊕ 參加、⊖ 退出）留在原位。有說明的抽獎，SteamGifts 會把 ⊕ 鎖成灰色、先展開說明才能按；這裡用樣式解開，直接按 ⊕ 就參加，說明想看再按 ≡。參加、退出、點數更新都是 SteamGifts 原本的行為。按下按鈕後順便關掉它的提示框：SteamGifts 一按就把按鈕藏起來，提示框原本會一直留著。

**全加、全退**：篩選的 `已篩 N 筆` 右邊有 ⊕（全加）、⊖（全退），用 SteamGifts 自己的圖示。只處理這頁篩選後顯示中的抽獎，不含最上面的 Featured（要參加就按那一列自己的 ⊕）：全加參加還沒參加的，全退退出已參加的（例如搭配 `退` 分類）。

1. 按下先預估，依頁面順序挑，停在第一筆放不下的：全加停在點數付不起的那筆，全退停在退了會超過 400 點上限的那筆（SteamGifts 的點數到 400 就不再增加，多退的點數會浪費）。從那筆起都不處理，後面比較便宜的也一樣。
2. 會處理的超過 5 筆（`src/quickEntry/bulkEntry.ts` 的 `maxUnconfirmed`）才跳出確認，5 筆以下直接執行。確認框列出筆數、點數變化、`目前 → 之後` 點數；全退還會寫停在哪一款、剩下幾筆不處理（全加付不起的不列）。按確定才執行。
3. 一筆一筆按那一列 SteamGifts 自己的 ⊕ 或 ⊖，等 SteamGifts 回應再按下一筆；每筆按之前用標題列的點數再檢查一次（點數會隨時間增加），放不下就停。SteamGifts 拒絕或 15 秒沒回應也停下。
4. 結果顯示在按鈕旁：成功幾筆、現在幾點；停下時寫出停在哪一款、原因，保留到點掉為止。之後重新篩選一次。

## Development

### Build & Deploy

原始碼是 TypeScript，`pnpm build` 用 esbuild 打包成單一支 `dist/Script.user.js`（不壓縮，因為使用者會在 Tampermonkey 裡直接讀到它）。

本 package 位於 `game-watchlist-keeper` monorepo 的 `packages/userscript-steamgifts`，在 monorepo 根目錄執行：

```sh
pnpm install
pnpm --filter @watchlist/userscript-steamgifts check   # tsc --noEmit + ESLint
pnpm --filter @watchlist/userscript-steamgifts test    # vitest + happy-dom
pnpm --filter @watchlist/userscript-steamgifts build   # 產出 dist/Script.user.js
```

SteamGifts 擋 curl，存不到真的頁面，所以測試用的頁面是 `test/pages.ts` 手寫的，只保留腳本會讀的結構。

`dist/` 不進版控。push 到 `main` 由 `.github/workflows/pages.yml` 發佈，push 到 `dev` 由 `pages-dev.yml` 發佈，兩者都呼叫 `publish.yml`，發佈到 GitHub Pages，再把同一份檔案推到 `dist` 分支。`@downloadURL` 指向 `dist` 分支的 raw 網址（`https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/steamgifts/Script.user.js`），Tampermonkey 才會把來源連到這個 repo；Pages 上的舊網址留給還沒更新過的安裝。版本號照根目錄的 `version-bump` skill 調整。

metadata block 的唯一來源是 `scripts/metadata.mjs`，build 時產生。省略 `@updateURL`，讓 Tampermonkey 直接用 `@downloadURL` 做更新檢查，所以不需要額外維護 `.meta.js`。

#### 開發版（dev）

推上 `dev` 分支後，會自動發佈一份測試用的腳本到：

`https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/dev/steamgifts/Script.user.js`

- 安裝：在 Tampermonkey 從這個網址安裝一次，之後每次推上 `dev` 都會自動更新。
- `@name` 是 `Ekko SteamGifts Helper (dev)`，`@namespace` 多一個 `/dev`，與正式版並存，不會互相覆蓋。`@namespace` 不是真的網址，所以另外用 `@homepageURL` 指向 `dev` 分支上的這個資料夾，Tampermonkey 的 🏠 才不會連到不存在的頁面。
- `@version` 是 `3.6.0.MMDDTHHmm`（台北時間的建置時間，例如 `3.6.0.1211T1010`），只代表建置時間，不對應 commit。
- `@match` 與正式版相同，測試時先停用正式版，否則兩支會同時在頁面上執行。
- GM 儲存與正式版分開。設定頁的值會寫進**所有**已安裝的 userscript，包括正式版，所以 dev 版和正式版共用同一組 token。
- 發佈流程在 `main` 的 `.github/workflows/publish.yml`。推 `dev` 時會同時發佈 `main` 與 `dev`；推 `main` 時只發佈 `main`，dev 網址會消失，直到下次推 `dev`。

本機只想 build、不發佈時：

```sh
pnpm --filter @watchlist/userscript-steamgifts build:dev   # 產出 dist-dev/Script.user.js，不發佈
```

### Architecture

`src/main.ts` 是進入點，依網址判斷是列表頁（`/giveaways/search`）或單一頁（`/giveaway/`），再呼叫對應的 modifier。

一個網站一支腳本，裡面依意圖分成功能資料夾，彼此不 import，由 `main.ts` 接起來（列表頁先改快速參加、標註、再篩選；⟲、⭳ 重新標註後再篩一次）。根目錄的 `eslint.config.js` 用 `no-restricted-imports` 擋住違反方向的 import：

- `src/page/`：SteamGifts 頁面的共用約定。`giveawayRows.ts` 讀出每一列的 `GiveawayRow`，各功能共用的列表頁 selector 都放這裡（只有一個功能用到的，例如快速參加的按鈕組，放在那個功能裡）；`wantLevel.ts` 是期待度寫在列上的 `data-ekko-want`（給期待度標籤的文字與對到的遊戲另寫在 `data-ekko-want-text`、`data-ekko-want-tooltip`）、`regionCount.ts` 是區域數寫在列上的 `data-ekko-regions`，都是標註寫、篩選讀。`hideOtherScriptsButtons.ts` 用樣式藏起別的 userscript 加在標題列的按鈕（目前只有 SteamGifts Helper 的 `Toggle Entered Rows`），在抓 Sheet 之前就注入，按鈕才不會先閃一下。不依賴任何功能。
- `src/annotate/`：標註（期待度、年份、🔍、⭳、⟲、區域數量）。
- `src/filter/`：篩選（條件、隱藏、面板、存取 `filterCriteria`）。
- `src/quickEntry/`：快速參加。`quickEntry.ts` 解鎖 ⊕、關掉按過的按鈕的提示框，跟 `hideOtherScriptsButtons` 一樣在抓 Sheet 之前執行。`bulkEntry.ts` 是全加、全退：`planBulkEntry()` 依點數與 400 點上限挑出要處理的列，停在第一筆放不下的（純函式），按鈕由 `main.ts` 放進篩選面板，並傳入篩選後顯示中的列。
- 根目錄的 `tampermonkey.ts`、`widgets.ts`：各功能共用的基礎設施。

#### `src/tampermonkey.ts` — 請求與 token

- `fetchText` / `postText`：用 `GM_xmlhttpRequest` 實作，注入給 library。
- `withSheetApi()`：web app 需要 token。第一次使用時跳出輸入框，存進 Tampermonkey 的 `sheetApiToken`；token 被拒絕時會清掉並再問一次。
- `itadApiKey`：ITAD 的 API key，第一次按 ⭳ 時跳出輸入框，存進 `itadApiKey`；ITAD 拒絕時清掉，下次再問。

#### `src/annotate/sheetFetcher.ts` — 取資料

負責透過 `@watchlist/sheet-api` 從 Apps Script web app（`packages/apps-script`）取得 sheet 內容，並使用快取。

- `fetchData()`：實際發出請求，回應直接存進 localStorage 的 `ekkoGames`，並附上 `time` 時戳。
- `getOrFetchData()`：對外的入口。快取未過期就直接沿用，否則重新抓取。回傳 `{ time, games, labelMap }`。
- `refetchGame()`：⟲ 用的單列重抓，讀名稱、更新日、購買/期待度、AnyDeal 四欄，轉成跟整表傾印一樣的一筆。
- `markUpdated()`：刷新後把快取裡同名（`B` 等於名稱格）的遊戲的 `G` 改成今天，`time` 不變，所以快取照原本的時間過期。

sheet 資料以欄位代號存取（`B` 遊戲名、`G` 日期、`K` 想要程度，見 `src/annotate/types.ts`），另有名稱 HYPERLINK 的 `appId`。這一層不對內容做任何加工。

#### `src/annotate/domModifier.ts` — 比對與改 DOM

把 sheet 資料對應到畫面上的遊戲，並將結果附加上去。

- 標題：先用 AppID、再用名稱比對（`matchHeader`），補上 期待度 與 更新時間（如果太久）。標註放在 `.ekko-annotation` 裡，再跑一次會整段換掉；有年份時在括號裡放 ⭳，對不到遊戲時標 `(無)`；⟲ 放在標註最後（同一個標題的按鈕會重用，執行中的狀態不會被重畫打斷）。`useSheetData()` 換成重抓的表。
- 區域限制：（與 sheet 無關）另外抓取各遊戲的區域限制頁面取得數量後標示，並快取結果。

#### `src/annotate/refreshButton.ts`、`src/annotate/refresh.ts` — ⭳ 刷新

- `RefreshButton`：⭳ 按鈕與狀態訊息，由 `HeaderModifier` 放進標註。狀態訊息放在標註後面，所以 ⭳ 消失後訊息還在。
- `findAppId()`：從標題區塊的 Steam 連結取 AppID。
- `refreshRow()`：呼叫 `@watchlist/game-record-writer` 的 `refreshGame`。讀舊值時順便讀名稱欄，交給 `markUpdated()` 找快取裡的那一筆。

#### `src/annotate/resyncButton.ts` — ⟲ 重新讀取

- `ResyncButton`：⟲ 按鈕與狀態訊息。要抓哪一列由 `HeaderModifier.resyncAppId` 決定；重抓與重新標註由 `src/main.ts` 的 `onResync` 做（有 AppID 用 `refetchGame()`，沒有用 `fetchData()`；不論成敗都再 `useSheetData()` → 重跑 modify）。

`src/widgets.ts` 是 ⭳ 和 ⟲ 共用的按鈕樣式與狀態訊息框（`StatusBubble`）。

#### `src/filter/` — 篩選

- `presets.ts`：分類的設定（方向、兩格的預設值、`keepUnmatched`、是否暫時取消 `隱藏已入`）、兩格提供的等級，與期待度每高一級多算幾級（`accountLevelsPerWantLevel`）。
- `effectiveLevel.ts`：各等級剩下的比例、總時長與區域數的門檻、份數的指數，與篩選用的調整後等級 `effectiveLevelOf()`（含用到的基準，例如 `Lv1, 3H`）。
- `effectiveLevelLabel.ts`：調整後等級跟要求等級不同時，在列的最後標 `≈ Level N+`，樣式同 SteamGifts 綠色的 `Level N+`，外框改虛線。
- `wantLevelLabel.ts`：期待度比選的高（沒選就是 1 以上）時，在列的最後標橘色的期待度，畫在 `≈ Level N+` 之後，每次都移到最後。
- `criteria.ts`：條件 `FilterCriteria`、選分類時的轉換 `pickPreset()`（帶入預設值、暫時取消與恢復 `隱藏已入`），與清除篩選的 `clearPreset()`。
- `hiddenByCriteria.ts`：一列該不該隱藏。條件之間是 OR，每個條件只會隱藏、不會留下；所以分類的期待度和等級對留下的列來說是 AND。
- `applyHiddenState.ts`：每次重跑都改寫所有列的 `data-ekko-hidden`，注入的樣式把它變成 `display: none`。
- `filterPanel.ts`：面板，掛在 `.page__heading__breadcrumbs` 後面。SteamGifts 的 `.page__heading > *` 會給它跟其他格一樣的外框與 22px 行高，所以控制項都要塞進這一行。
- `storage.ts`：在 Tampermonkey 的 `filterCriteria` 存取分類、兩格等級與 `隱藏已入`；存的等級缺少或不對時，用分類的預設值。

localStorage 用到的 key 列在 `src/main.ts` 開頭的註解。
