# @watchlist/apps-script

Sheet 的 Web App（server 端），負責查詢與寫入遊戲追蹤 Sheet，綁定在 Sheet 上；另外在 Sheet 上加一個選單，把遊戲從 `STEAM` 搬到或複製到 `歷史`。請求 / 回應的型別、錯誤碼、傾印列規則都定義在 `@watchlist/sheet-api`，這裡只實作；userscript 透過同一個 package 的 client 呼叫。

## 行為

所有請求都是 `POST`，body 是 JSON 的 `SheetApiRequestBody`：`{ token, action, ... }`。`token` 跟 script property `API_TOKEN` 比對，沒設定 `API_TOKEN` 時一律拒絕；token 只放在 body，不放在 URL，免得留在 log 或瀏覽紀錄裡。拒絕時回 `{ error, message }`（HTTP 仍是 200）。body 不是 JSON 物件時回 `invalid`；先比對 token 再看 `action`。

- `doGet`：一律回 `invalid`（訊息請使用者更新 userscript）。保留它是讓 GET 拿到正常的錯誤，而不是 Apps Script 找不到函式的頁面；不回 `unauthorized`，是因為改成 POST 之前的舊版 userscript 收到 `unauthorized` 會刪掉存好的 token。
- `doPost`：依 `action` 分派：
  - `dump`：`STEAM` 工作表的整表傾印（`{ games, labelMap }`）。每個遊戲帶上名稱 HYPERLINK 連到的 `appId`（名稱不是 HYPERLINK 時省略）；列的轉換規則是 `@watchlist/sheet-api` 的 `toDumpRow`，讓 client 讀單列時套用同一套規則。
  - `find` + `appId`：名稱欄連到這個 AppID 的那一列，回 `{ row }`；沒有這一列時回 `{ row: null, tagRules }`，`tagRules` 是標籤規則分頁的顯示值（第 1 列是標題），沒有這個分頁時是 `null`。分頁用固定的 gid 找（`@watchlist/game-record-writer` 的 `tagRulesWorksheetId`，`143895865`），不看名稱。新增用到規則，所以有這一列時不讀（更新時模式空白另外用 `tagRules` 讀）。給 `userscript-steam` 開頁時判斷要新增還是更新，規則的格式由 `@watchlist/game-record-writer` 的 `parseTagRules` 解讀（見它的 COLUMNS.md「標籤規則」），server 不檢查。
  - `tagRules`：只回 `{ tagRules }`，跟 `find` 的一樣（同一份快取）。給更新時模式是空白的列套標籤規則。
  - `row` + `appId` + `columns`（欄名陣列）：名稱欄連到這個 AppID 的那一列，回 `{ row, values, url }`。日期格式是 `YYYY/M/D`；`url` 開啟 Sheet 並選取整列（`#gid=<工作表>&range=<列>:<列>`）。`columns` 是空的時只回 `{ row, values: {} }`（只找列號，不多讀格子；`find` 之前的 userscript 用這個）。
  - `row` + `row`（列號）+ `columns`：用列號讀那一列，回 `{ row, appId, values, url }`，`appId` 取自它名稱欄的 HYPERLINK。給只知道列號的 client（`userscript-sheet`）用。只讀那一列的格子，不用 AppID 索引。名稱不是 HYPERLINK 時回 `not-found`。
  - `update` + `appId` + `values`：只寫指定的欄位。名稱、公式欄（例如 最低$）不能寫，目前含公式的格子也不能寫。
    - 帶 `row` 時直接寫那一列、不用 AppID 找列（不用索引），但那一列的名稱必須還連到 `appId`，否則回 `not-found`（例如中間插入或刪除了列）。
  - `append` + `appId` + `values`：先確認 Sheet 沒有這個 AppID（有的話回 `duplicate`），再在第 7 列後插入一列空白列（原本第 8 列起往下移一列），寫進新的第 8 列（`rows.ts` 的 `appendRow`）。第 7 列的公式（名稱除外）用 R1C1 複製下來，其餘寫入指定欄位。
  - `update`、`append` 寫入期間持有 script lock，寫完清掉傾印快取。
  - 其他 `action` 回 `invalid`。
- 欄位一律以第 1 列的標題名稱定位。AppID 只從名稱欄的 HYPERLINK 公式找（名稱一律是 HYPERLINK，沒有用「插入連結」的格子）。
- 三份快取都 gzip 後分塊存在 CacheService，最長 6 小時：
  - **整表傾印**（`dump:v2`）：寫入後清掉。重建時讀的名稱欄公式也拿來順便重建 AppID 索引快取。
  - **AppID → 列號索引**：讓單列查詢不必每次讀整個名稱欄。用到快取裡的列號前，會先讀那一格的公式確認還是同一個 AppID，不符就重新掃描，所以快取過期也不會讀錯或寫錯列。`append` 一律重新掃描來防重複，寫完把第 8 列起的列號加 1，再把新列加進索引。
  - **標籤規則**（`tagRules:v1`）：標籤規則分頁的顯示值（沒有分頁時也記下 `null`）。
  - 手動編輯 Sheet（任何分頁）時由 `onEdit` 三份都清掉；插入、刪除、排序整列不會觸發 `onEdit`，由 `onChange` 清掉（要手動設定觸發條件，見下方）。

## 選單：搬到「歷史」、複製到「歷史」

`onOpen` 在 Sheet 上方選單列（「說明」右邊）加一個「Ekko」選單，裡面的「搬到「歷史」」把買了的遊戲從 `STEAM` 搬到 `歷史`；「複製到「歷史」」走同一個流程，差別只有三處：不刪除 `STEAM` 那一列、Owned 不加 `O`、註記只寫 `-`（集中在 `src/history.ts` 的 `moveAction`、`copyAction`）。選單執行的是線上 HEAD，不經過 web app 部署，也不用 token。

用法：在 `STEAM` 選取那款遊戲那一列的任一格，按「Ekko」→「搬到「歷史」」或「複製到「歷史」」，在跳出的輸入框填期待（框裡顯示 STEAM 的 `購買/期待度：<值>` 供參考，以及下方「找重複」的結果），按確定。

1. 只接受 `STEAM` 工作表的單一一列，名稱必須是連到 Steam 商店頁的 HYPERLINK；其他情況跳出說明，不會問期待。
2. 在 `歷史` 找這款遊戲以前的紀錄（見下方「找重複」），決定插在哪一列，寫在輸入框裡。
3. 輸入框按取消或關掉，什麼都不改。期待填數字就寫數字；留空的話寫 `期待度<購買/期待度>`（例如 `期待度2`），提醒之後自己改。
4. 拿 script lock 後再確認一次：`STEAM` 那一列的名稱還連到同一個 AppID（輸入框開著時可能有 web app `append` 插入了列），`歷史` 重新找重複的結果也還是同一列（可能手動改了 `歷史`）；不符就拒絕，請再做一次。
5. 在要插的那一列前插入一列空白列（原本那一列起往下移一列），依 `歷史` 第 1 列的標題寫入下表的欄，其他欄留空；兩個工作表缺任何一欄時，插入前就拒絕。
6. 搬的時候，刪掉 `STEAM` 那一列，清掉傾印與 AppID 索引快取（script 的修改不會觸發 `onEdit`、`onChange`）。複製時略過這步：`STEAM` 沒有變，快取不用清。
7. 跳到 `歷史` 並選取新的那一列整列，右下角顯示「已把「名稱」搬到「歷史」第 N 列。」（複製時寫「複製到」）。

| `歷史` 欄 | 來源（`STEAM` 欄） |
|---|---|
| 名稱 | 名稱的 HYPERLINK 公式原樣複製 |
| 類別 | 模式 |
| 期待 | 輸入框 |
| Owned | `O`；已有序號有值時接在後面，例如 `O, Ep`。複製時不加 `O`，只寫已有序號的值，沒有就留空 |
| 註記 | 評價度、特、備註，跳過空白的，以 `，` 連接。複製時只寫 `-` |
| 年份 | 上市的年份（日期格依試算表時區；文字取第一個 4 位數，沒有就留空） |

### 找重複

拿 `STEAM` 的名稱（顯示的文字）跟 `歷史` 名稱欄的每一列比，分三級（`src/history.ts` 的 `findInHistory`）：

| 級 | 條件 | 用途 |
|---|---|---|
| 同一個 AppID | `歷史` 的名稱連到同一個 AppID | 插在它上面 |
| 名稱相同 | 名稱用 `/` 切開後，有一段相同（不分大小寫、全形半形，連續空白算一個） | 插在它上面 |
| 名稱相似 | 一段以完整單字出現在另一段裡，例如 `Monster Train` 在 `Monster Train 2` 裡；不算單字的一部分，`URBO` 不會對到 `Turbo` | 只列在輸入框裡，仍插在第 31 列 |

插在「最強的那一級裡最上面的那一列」上面；沒有前兩級時插在第 31 列。其他對到的列列在輸入框裡（最多 3 筆，其餘只計數），按確定前看得到，不對就取消。

第一次用這個選單時 Google 會要求授權：`appsscript.json` 為了跳出輸入框和選單加了 `script.container.ui` 權限。

部署設定在 `appsscript.json`：以部署者身分執行（`USER_DEPLOYING`）、匿名存取（`ANYONE_ANONYMOUS`），由 token 把關。

## 目錄

- `src/`：原始碼。`main.ts` 的每個 export 都會在 `dist/Code.js` 尾端宣告成全域函式（清單在 `scripts/build.mjs`）。
- `original/`：搬進 repo 前的線上程式碼快照，只供參考，不會部署。
- `dist/`：`pnpm build` 的產出（`Code.js` + `appsscript.json`），也是 `.clasp.json` 的 `rootDir`。不進版控。

## 部署

repo 是唯一來源：`clasp push` 會整包覆蓋線上專案，不要在網頁編輯器改程式碼。

第一次使用：到 <https://script.google.com/home/usersettings> 開啟「Google Apps Script API」，再執行 `pnpm dlx @google/clasp login`（用擁有專案的帳號）。

在本目錄執行：

```sh
pnpm push                                            # build 後 clasp push，更新線上 HEAD
pnpm dlx @google/clasp deployments                   # 列出部署
pnpm dlx @google/clasp deploy -i <deploymentId>      # 把既有部署更新到新版本，/exec URL 不變
```

`clasp deploy` 不帶 `-i` 會新建一個部署（新的 URL）。userscript 用的部署 URL 寫在 `packages/sheet-api/src/index.ts` 的 `deployedWebAppUrl`。

### onChange 觸發條件（設定一次）

`onEdit` 是簡單觸發條件，會自動執行；`onChange` 是可安裝的觸發條件，要手動新增：Apps Script 編輯器 → 左側「觸發條件」→「新增觸發條件」→ 函式選 `onChange`、事件來源選「試算表」、事件類型選「變更時」→ 儲存並授權。

沒設定也不會寫錯資料（見上方的確認機制），只是插入或刪除整列之後，頁面上的按鈕最多有 6 小時可能顯示錯（例如已經刪掉的遊戲仍顯示「⭳ 更新」）。

### token

在 Apps Script 網頁編輯器的「專案設定」→「指令碼屬性」新增 `API_TOKEN`。每台電腦的 userscript 第一次執行時會要求輸入同一個值。
