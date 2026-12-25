# 設計紀錄

為什麼這樣做、否決過什麼、實測查到的事實，只記其他文件沒寫的部分。只記現況，做了什麼看 `git log`。

- 結構與開發指令：[README.md](README.md)；各 package 的行為：各自的 README
- 欄位格式與新增 / 更新規則：[COLUMNS.md](packages/game-record-writer/COLUMNS.md)
- Web App 協定、快取、部署：[apps-script/README.md](packages/apps-script/README.md)

## 工作規則

- 直接 commit 在 `main`。push、`clasp deploy`、GitHub 設定變更都先問使用者。
- userscript 用到 Apps Script 的新功能時，先 `clasp push` + `deploy -i`，再 git push。
- 版本照 `version-bump` skill。
- 驗證：`pnpm check`、`pnpm -r test`、`pnpm -r build`。動到 userscript 的頁面行為時，在它的 `test/` 加測試（vitest + happy-dom），再用 happy-dom 對 `dist` 跑一次 smoke test。真實瀏覽器實測由使用者做。
- 名稱用完整單字，不用縮寫。library 用功能命名，userscript 叫 `userscript-<網站>`。
- 新的決策、否決的方案、查到的事實，補進本文件；其他文件已經寫了的不重複。

## 架構

- **Web App 匿名部署 + token**，不用 `MYSELF` 部署：`MYSELF` 每次請求多約 6 秒，兩個帳號還要各自部署。
- **userscript 依網站拆分**：工作電腦只需裝 SteamGifts 那支。SteamGifts 的 ⭳ 只在安裝層併進標註腳本，邏輯層分開，`userscript-sheet` 才不用拉進標註程式碼。
- **同一網站的不同意圖，在同一支 userscript 裡分功能資料夾，不拆成另一支**：SteamGifts 的篩選放在 `userscript-steamgifts` 的 `filter/`，跟 `annotate/` 互不 import，只共用 `page/`（selector 與寫在列上的期待度 `data-ekko-want`），由 `main.ts` 接起來；ESLint 的 `no-restricted-imports` 擋住反方向。否決拆成另一支：篩選要用標註比對出的期待度，拆開就得重抓 Sheet、重做比對，或跨腳本等對方寫好 DOM 再監看變化；還要多裝一支、多一份 dev build。只有一個網站用到，所以不抽成 library。
- **搬到「歷史」做成 Apps Script 的選單（`onOpen`），不做成 userscript 按鈕**：Sheets 的格子畫在 canvas 上，userscript 動不了列，一定要由 Apps Script 搬；選單直接在 server 端讀選取範圍，不用 token、不用 web app 請求，期待也能用 Sheet 原生的輸入框問。代價是要按兩下、手機 App 沒有選單，使用頻率比 ⭳ 低，可以接受。放在本 repo 而不是 WebHelpers：綁定的 Apps Script 專案由本 repo 用 `clasp push` 整包覆蓋，程式碼只能放在這裡。
- **期待在拿 lock 之前問，拿到 lock 後再確認一次列的 AppID 和要插的列**：輸入框等使用者時不能卡住 web app 的寫入；這段時間 `append` 可能插入了列、`歷史` 可能被手動改了，再確認才不會刪錯列，或插到跟輸入框顯示的不同的地方。
- **找重複分三級，「名稱相似」只列出、不決定插入位置**：2026-12 拿整張 `STEAM`（2946 款）對 `歷史`（1003 列）試算，同一個 AppID 168 款、名稱相同 16 款，都是同一款遊戲；「名稱相似」117 款約一半是別款（`Space Haven` 對到 `Haven`、`波斯王子 The Lost Crown` 對到 `Lost`、`Valley` 對到 4 款）。否決純子字串比對：`URBO` 對到 `Turbo`、`Rust` 對到 `Rusted Warfare`，需要整字邊界。否決讓使用者在輸入框選要插哪一列：多筆時插在最強一級最上面那列、其他列在框裡，不對就取消，夠用。
- **兩個帳號共用同一張 Sheet**，不做帳號切換。
- **AppID 從名稱欄的 HYPERLINK 讀**，不另外加欄。
- **API 形狀**：整表傾印 + server 快取，再依需要加單列查詢 / 寫入。批次查詢沒有速度優勢：瓶頸是每次請求約 1 秒的固定開銷，不是回傳大小。
- **monorepo**，不用 submodule（不想維護一堆獨立 repo）。
- **Apps Script 打包**：esbuild 打包成單一 `Code.js`，不 minify、保留來源路徑註解，在網頁編輯器上還讀得懂。不接 CI，在本機手動部署。
- **dev 發佈只有一版，發佈邏輯只放在 `main`**：`publish.yml` 是唯一的發佈流程，靠 `include_dev` 決定要不要帶 dev。推 `dev` 時 build `main` 與 `dev` 再部署；推 `main` 時只部署 `main`，dev 網址會消失，直到下次推 `dev`。原因：Pages 每次部署都是整站快照，推 `dev` 時必須帶上正式版；dev 版是暫時的，推 `main` 時可以捨棄。`dev` 上的 `pages-dev.yml` 只是入口，固定引用 `@main`，所以發佈邏輯改了不用同步；只有 `publish.yml` 需要的權限變了時要一起改（呼叫端給的權限是上限）。否決：`gh-pages` 分支來源（分區獨立部署需要它，但要改 Pages 來源設定，且 dev 只有一版，用不到）；把另一條的產物存成 Actions artifact 再取回（清理 run 會刪掉它）；per-commit 存檔與 index（超出需求）。
- **dev 版 `@version` 用時間戳，`@downloadURL` 指向固定的最新檔**：安裝一次後自動更新。否決固定版本（每次都要自己換）。
- **安裝網址與 `@downloadURL` 用 `dist` 分支的 raw 網址，Pages 照常發佈**：`publish.yml` 部署完 Pages 後，把同一份 `_site/` 以一個沒有 parent 的 commit 強制推到 `dist`，所以分支永遠只有一個 commit、路徑跟 Pages 相同。原因：Tampermonkey 從安裝網址推腳本的來源連結，github.io 推錯（見參考事實）；README 的安裝連結因此改成 raw 網址，`@downloadURL` 跟著指向同一處。Pages 不能停：從 Pages 裝的舊安裝要從那裡更新一次才會讀到新的 `@downloadURL`，`setup.html` 與 `@icon` 也還在 Pages。四支 userscript 都用。否決 jsDelivr（快取最長到 7 天）；否決把產物 commit 進 `main`（每次 build 都多一個 commit）。
- **剛發佈要馬上安裝時，用 run 摘要裡指定 `dist` commit 的網址**：raw 網址帶 `max-age=300`，CDN 和瀏覽器各會留舊檔 5 分鐘，所以部署完最多 10 分鐘內，`dist` 分支的網址可能還是舊版。`publish.yml` 推完 `dist` 後，在 run 的摘要列出每支 `*.user.js` 換成該 commit SHA 的 raw 網址，沒人快取過，一定是新檔；`@downloadURL` 不變，之後照常更新。平常不急就等 10 分鐘再檢查更新。否決 GitHub Releases（每次 push 都要建 release，只為了快 10 分鐘）。
- **Pages 部署的 `concurrency` 用 `cancel-in-progress: true`**：main 與 dev 共用同一個 group。每次部署都讀取當下最新的 `main` 與 `dev`，所以最後一次部署的內容一定是最新的。已知風險：部署中途被取消時，Pages 的狀態未驗證。
- dev 跟 main 相同 commit，且兩者都有發佈時，實際發佈內容會是 main 的產出。

## 功能取捨

### 價格查詢
- 否決「用名稱查單列」（server 端比對名稱，省掉整表傾印）：傾印有快取時，各遊戲的單列查詢本來就同時送出；改成 server 端一列一列比對可能更慢。
- 否決把最低$、目標價、列號放進傾印：價格可能 24 小時沒更新，傾印也變大。

### 最低off
規則見 COLUMNS.md「最低off」，這裡只記理由與否決的方案。
- 取**近 2.5 年**而不是全期：要的是「近期實際買得到的價格」，全期最低會被原價還很低時的特價拉走（Reventure）。
- 否決「SteamDB 和 ITAD 取較低」：SteamDB 是全期最低，會讓 2.5 年失效；而且只有 Steam 頁有區塊，數字會依從哪裡更新而跳動。所以 SteamDB 比較低時只加 `!`。
- 否決 storelow / historylow：只給全期最低，historylow 還跨商店。
- 否決開背景分頁讀 SteamDB 區塊：開分頁、等渲染、傳值、關分頁每一步都可能失敗。

### 標籤規則
規則見 COLUMNS.md「標籤規則」。
- 放在 Sheet 分頁：規則常改，使用者要能直接 review / 編輯，改規則不用發版本。
- 不多送請求：Steam 頁開頁時本來就要判斷新增或更新，`find` 在 Sheet 沒有這款時順便帶回規則。
- 更新時模式空白才另外送 `tagRules` 讀規則：大多數列模式已經有值，不值得每次更新都多讀；三個更新入口（Steam 頁、Sheet、SteamGifts）都走 `refreshGame`，由它判斷。
- 否決：規則寫在程式碼（每改一條就要發版）；repo 的 JSON 經 Pages 讀（要 commit + push，不如 Sheet 好編輯）；拿 Steam 標籤清單檢查打錯字（先不做）；「排除 User Tags」（要在策略列重列回合列的所有標籤，改用「排除輸出」）。

### bundle 價格
做法見 bundle-price-scraper 的 README，這裡只記理由。
- 讀商店自己的 API，價格和算法跟商店頁一致。否決改用 ITAD 的 bundle 資料：要另存 ITAD API key，幣別和 pick-and-mix 的表示方式不一定跟商店頁一樣。
- Fanatical 讀整份目錄（`/api/all/en`，約 200KB），不讀 bundle 自己的 API：後者只回應 Fanatical 頁面發出的請求，`GM_xmlhttpRequest` 實測也是 403。否決偽造 header 繞過：`Sec-Fetch-*` 由瀏覽器控制，而且是在規避對方刻意設的阻擋，隨時會失效。也否決在 Fanatical 的頁面裡讀：iframe 會被 `X-Frame-Options: SAMEORIGIN` 擋，背景分頁的理由同「最低off」。
- 抓取和計算放在獨立的 library，依商店分檔：以後別的商店或別支腳本要用，只要多一個檔案。
- 否決跟著 Awin 轉址拿最後的網址：多一個請求，而且 `ued` 參數裡本來就有商店網址。
- 幣別固定 TWD，不讀使用者在 Fanatical 選的幣別：它存在 Fanatical 網站的 localStorage，Gmail 上讀不到。
### SteamGifts 快速參加
- 用 SteamGifts 自己的快速參加按鈕，只解鎖 ⊕，按鈕組留在列的最右邊；否決搬到剩餘時間後面：使用者要原位。不自己寫參加按鈕，也不接手 Steamgifts One-Click Entry。One-Click Entry 沒有標授權（Greasy Fork 上是 N/A），2016 年後沒更新；它多出來的只有一鍵全參加，跟繞過「先看說明」的鎖。
- 解鎖用樣式蓋掉 `.is-locked`，不在載入時拿掉 class：SteamGifts 關掉說明時會把 class 加回去。
- **全加、全退也是按 SteamGifts 自己的 ⊕ / ⊖**，不自己送 `ajax.php`：列的淡化、參加人數、標題列點數都由 SteamGifts 更新，跟手動按一樣。一次一筆，等前一筆回應（`.giveaway__quick-entry-loading` 消失）再按下一筆，中間隔 300ms；否決同時送出：點數要照順序扣，也不想一次打出一堆請求。
- **只處理篩選後顯示中的列，依頁面順序挑，停在第一筆放不下的**：要處理哪些先用篩選決定。否決略過放不下的、繼續看後面比較便宜的：邏輯較複雜（預估與每筆前的檢查都要分略過或停止），使用者選停下。
- **全加、全退不處理 Featured**：Featured 排在最上面，全加會先把點數花在那裡，收合在 `Show N More` 裡看不到的也會算進去。否決只排除收合的：使用者選全部排除。
- **全退不超過 400 點上限**：超過的點數會浪費。預估時算一次，每筆按之前再用 `.nav__points` 檢查一次，因為點數會隨時間增加；放不下就停。
- **超過 5 筆才先確認，遇到第一筆失敗就停**：確認框列出筆數、點數變化與前後點數；5 筆以下直接執行，算的是實際會處理的筆數，不含放不下的。失敗多半是點數或狀態跟預期不同，繼續按下去結果難預料。

### 記錄 Waitlist 通知的折扣
做法見 [waitlist-sale-recorder README](packages/waitlist-sale-recorder/README.md)，這裡只記理由。
- **本機 CLI，先預覽、`--apply` 才寫**：大約半年跑一次，寫入前要能逐款看過。否決 userscript 按鈕（使用次數少，做 UI 不划算，預覽也不好呈現）；否決 Apps Script 選單（ITAD key 要另存在 script properties，HTML 要在 Apps Script 裡解析，預覽只能塞進輸入框）；否決每次請 Claude 臨時處理（格式和規則每次可能不同）。
- **讀通知的網頁版，不讀 Gmail**：網頁版不用登入、跟信是同一份 HTML，在 Node 上直接抓得到。
- **用 banner 裡的 ITAD game id 換 Steam AppID，不比名稱**：ITAD 的名稱跟 Sheet 常不同（Sheet 有 `/` 別名、中文名），比名稱會對錯或對不到；2026-12 一張 69 款的通知，68 款 ITAD 直接給 app，1 款（长梦）只給 package，用 Steam 的 `packagedetails` 換到 app。ITAD 給好幾個 app 時每個都試：Wander Hero 排第一的是已下架的舊商店頁。
- **用現有 web app 的 `row` / `update`，不加批次 action**：只把特賣加進 `update` 的白名單；69 款一款一款讀寫約 2–3 分鐘，半年一次可以接受。
- **Steam 的折扣放第一，其他商店取最低價那家、加 `!`**：使用者訂的格式。比價格不比折扣，因為各家原價不同。
- **防重複寫用本機紀錄檔，不看格子內容**：連續兩次特價折扣相同很常見，從格子看不出是不是同一張通知已經寫過。紀錄檔一款一行，中途失敗後重跑會從沒寫的款繼續。

### ITAD Waitlist 規則
做法見 [userscript-itad README](packages/userscript-itad/README.md)，這裡只記理由。
- **價格上限是目標價，折扣是 AnyDeal 減 5**：使用者訂的規則。
- **Sheet 用公式產生連結、在網址帶值，ITAD 端的 userscript 只照網址填**：從 Sheet 的一列點一下就套用，ITAD 那支不用讀 Sheet、不用 token，也不用從 ITAD 頁面找 AppID。否決：在 Sheet 的 userscript 加按鈕（使用者怕擋到頁面）；Apps Script 選單（跟它無關，要按兩下，開網址還要繞過 HTML 對話框）；把連結包進目標價那欄（`HYPERLINK` 包住之後讀到的值還要不要是數字得先驗證，`price-lookup` 和兩支標註都讀這欄）；ITAD 頁面上放按鈕、自己讀 Sheet（要存 token、找 AppID，等有「逛 ITAD 時順手套用」的需求再做）；本機 CLI 透過 Brave 遠端除錯批次改（Brave 要開遠端除錯、每次連線要按允許，只能在這台電腦用；要一次改很多款時再加）。
- **連結欄插在 AnyDeal（L）和它後面的空白欄之間**：整表傾印照欄字母讀 B–L，`月包組包` 的 `OFFSET(STEAM!$B$2, …, 欄數)` 用數字取欄、插欄不會跟著調整，最遠取到 L，插在 L 後面兩者都不受影響。web app 新增列時複製上一列每一格的公式，新欄不用改程式。否決直接用 L 後面原本的空白欄：使用者選插新欄。連結由已命名函式 `ITAD_LINK` 產生，每列只寫 `ITAD_LINK(B2, L2, U2)`，改連結格式時不用整欄重貼。
- **只改專屬規則的「Price less than」**：分類的規則也套用在其他遊戲；其他價格上限（store low、historical low）不是目標價的意思。已在 Waitlist 但沒有專屬規則的也不建立。這些都只顯示原因、不改。
- **不在 Waitlist 的，點 `rule` 就直接加入並建立專屬規則**：使用者要求。分類用 ITAD 的預設。中途失敗時按 X 取消，讓 ITAD 自己撤回，不留下沒有規則的遊戲。
- **幣別一律改成 TWD，數字照連結、不換算**：使用者要所有規則最後都是 TWD。有 Regular 的列（2026-12 有 107 列，Regular 看起來是美金價）目標價也照樣當 TWD；否決讓連結帶幣別、有 Regular 時設成 USD：使用者不要。
- **一律勾選 `Use default shop selection`**：使用者要每款都用預設的商店；規則自己選了商店時也改掉。
- **移出 Waitlist 用 AnyDeal 填 `!` 產生的連結，點完再清 L**：L 清掉後連結只剩 `page`，所以要在清除前讓連結變成移除。使用者選 `!` 當標記；整表傾印只認剛好是 `已有` 的 L，`!` 不影響。否決：L 是 `已有` 就給移除（每列 `已有` 都變成移除連結，點舊列也會移除）；L 空白就給移除（新列的 L 也是空的，誤點就移除）；手動在網址補 hash（要打字）；另開一欄放移除連結（一個公式只能有一個連結，多佔一欄）。
- **移除時直接按 Confirm，不另外問**：點 `remove` 連結本身就是確認，L 填 `!` 又多一步。訊息列出原本的專屬規則，點錯時可以照著手動加回去。移除成功跟改規則一樣算有變更，3 秒後關分頁；本來就不在 Waitlist 時不關。
- **一開始就拿掉網址的 hash**：重新整理或中途失敗都不會再套一次，要重試就從 Sheet 再點。規則已經是這個值時不按 Save。

### 憑證
- 否決：web app 發 ITAD key（token 仍要各自輸入）；合併成一支腳本；設定頁網址帶 `#token=…`（會留在瀏覽紀錄）。

### SteamGifts 列表篩選
行為與條件見 [userscript-steamgifts README](packages/userscript-steamgifts/README.md)，這裡只記決策與否決的做法。

- **隱藏，不淡化**：列表頁篩掉的列直接隱藏。否決淡化（dim）：使用者選隱藏。
- **JS 算、CSS 藏**：規則是純函式 `isHiddenByCriteria`，逐列寫 `data-ekko-hidden`，樣式是 `display: none !important`，不佔高度。否決：`visibility: hidden`、`opacity` 會保留空間；高度 0 或 margin 歸零會留下邊框與 padding；從 DOM 移除要多管理一份狀態，又可能破壞站方 JS 對列的參照。
- **每次套用都重新讀 `is-faded`，不快取**：變更條件時一併生效。按 Enter 之後列是否原地更新，還沒在實機確認。
- **條件用分類（`—` / `高` / `中` / `低` / `退`）帶入，取代 `滿` / `頂` 單一方向**：分類決定方向（以上或以下）、期待度與等級兩格的預設值、對不到 Sheet 的遊戲留不留（`keepUnmatched`），都寫在 `filter/presets.ts`；兩格選完仍可改。`keepUnmatched` 不在面板上，跟著分類走。
- **期待度和等級之間固定 AND**：每個條件只會隱藏，兩個都要過才留下。改成可選 AND / OR 等真的需要時再做。
- **期待度每高一級，等級多算 2 級（只在方向是以上時）**：單純 AND 時，放寬到 `低`（W2 Lv1）反而會漏掉 `高` 會留的 W4 Lv0；加上後 `高` ⊂ `中` ⊂ `低`。取 2 是因為 Lv2 約剩一半的人，等於多想要一級就願意跟多一倍的人搶。期待度那格仍是底線。否決：把期待度全換算成等級、只用一個門檻（W1 只要夠好抽就會混進來，也表達不出「W4 以上都留」）；W4 以上一律不看等級（W3 沒有優待）；兩項改 OR（太寬）。`退` 只列低期待度的，沒有這個問題，不加。
- **設了期待度或等級，就一律隱藏 Featured**：使用者要的，不看 Featured 自己符不符合。只開 `隱藏已入` 時照一般列處理。Featured 沒有列留下時，連同外框和 `Show N More` 那一行一起藏，否則會剩空框。
- **`退` 暫時取消 `隱藏已入`**：要退的抽獎都是已參加的。離開 `退` 時，`隱藏已入` 若還是取消的，恢復成進入前的狀態；在 `退` 裡手動勾回就保留。
- **記住分類、兩格等級和 `隱藏已入`**：換頁後沿用上一頁的條件，包括手動改的等級。載入等於重新選一次分類、再套上存的等級，所以在 `退` 時存的 `隱藏已入` 是離開後會恢復成的狀態，換頁後離開 `退` 仍能恢復。
- **`—` 時兩格仍可選，方向是以上**：不選分類也能只篩一項。⊗ 把分類一起清成 `—`；否決只清兩格、分類留著：再選同一個分類不會觸發 `change`，預設值帶不回來。
- **等級、開放時間、區域限制的「剩下比例」相乘，換算成一個調整後等級**（`filter/effectiveLevel.ts`）：三者都是減少能加入的人，篩選只看一個等級。同款遊戲互比的[實測](packages/userscript-steamgifts/ACTIVE-USERS.md#實測已結束的抽獎)顯示，同樣的時間或區域限制不論等級高低，砍掉的比例都差不多；Lv1–5 配三種時間的 15 種組合，算出的比例跟實測最多差 4 個百分點。否決取較高的：同時有兩種限制時低估；否決固定加幾級：等級越高，同樣的限制少掉的人越少。
- **時間與區域先各自當成一個等級**：區間是使用者訂的，等級取實測最接近的；3 小時內實測 41%，介於 Lv3 與 Lv4，使用者選 Lv3。4–90 區沒有足夠的場次，用推算的。
- **份數用 `1 / N^0.75`，跟其他比例相乘**：調整後等級比的是每一份有多少人搶，所以份數也算進去。否決 `1 / N`：份數多也會吸引更多人，2 份[實測](packages/userscript-steamgifts/ACTIVE-USERS.md#份數)每份剩 64%，不是 50%。否決像時間、區域那樣分區間：份數是精確的數字、範圍很廣，分區間會把 5 份和 50 份當成一樣。
- **區域只看區域數，不算國家比例**：排除哪幾國比排除幾國影響大，但要讀完整的國家清單（區域頁分頁，240 區要 10 頁），統計頁前 25 國以外也沒有人數，而實測到的限區抽獎大多是 240 區以上，換算成等級後幾乎沒有差別。
- **調整後等級跟要求等級不同才標 `≈ Level N+`**：不標的話，`Level 1+` 的列通過 `Lv4` 篩選時看不出原因。樣式跟 SteamGifts 綠色的 `Level N+` 相同，只把外框改成虛線表示推估；否決換成別的顏色（琥珀、青綠等）：使用者選虛線框。
- **期待度比篩選選的高才在列上標橘色的 `W…`**（`filter/wantLevelLabel.ts`）：標題的 `(W4)` 在名稱後面，掃過一頁時不好比；標在 Level 那一排更醒目。只標高於門檻的（沒選期待度時門檻是 0），才會突出值得注意的列；否決每列都標：滿畫面橘色就沒有重點。比較用跟篩選相同的最低數字。所有期待度同一個橘色、實線框，避開 SteamGifts 的綠（等級）、藍、紅；否決依期待度分三段顏色：使用者選單色。不分分類：`退` 底下會標的列本來就被藏起來，否決另外判斷方向，少一條例外。標題的 `(W4🔍)` 保留：🔍 住在那裡，單一頁面也需要。
- **區域數抓到後再篩一次**：區域數由區域標註另外抓（快取一天），在第一次篩選之後才到；標註把數字寫在列上的 `data-ekko-regions`，`main.ts` 等全部抓完再算、再篩一次。抓不到或還沒抓到的當作沒有區域限制。
- **只作用在當前頁**：站方翻頁是整頁重新載入。第一版不背景抓下一頁；之後要做再另開計畫。
- **搜尋頁（有 `q` 參數）只例外「隱藏已 entered」**：其他條件照常套用，與 SteamGifts Helper 的做法相同。我們自己實作，沒有複製 Helper 的程式碼（Helper 為 GPL-3.0）。
- **`hideEntered` 預設 `false`**：預設不隱藏任何列。
- **設定存在 Tampermonkey 的 GM 儲存**：每個瀏覽器各一份。
- **與 SteamGifts Helper 共存**：Helper 的隱藏功能開著時，它的隱藏規則也會作用。我們不改 Helper 的設定，測試時先關掉它的隱藏功能。

## 參考事實

### Sheet / Apps Script
- H 欄的 `UPDATE_DIFF`、ADLink 欄的 `ITAD_LINK` 是 Sheet 的「已命名函式」，不在 Apps Script 裡。
- clasp 沒有全域安裝，一律 `pnpm dlx @google/clasp`。`onChange` 觸發條件已手動設好。
- 選單和自訂函式一樣跑線上 HEAD，只要 `clasp push` 就生效，不用 `deploy`。`appsscript.json` 明列 `oauthScopes`，所以選單和輸入框要另外列 `script.container.ui`。
- 每次請求約 1–1.5 秒固定開銷，server 端只花 0.15–0.25 秒；client 偶爾等到數十秒，慢在 redirect 之後，程式控制不了。
- 讀名稱欄整欄的公式約 0.7 秒。整表傾印約 159KB，超過 CacheService 單一值的 100KB，所以要 gzip（約 73KB）後分塊存。

### Steam
- 評論用官方的 `IUserReviewsService/GetAppReviews`。商店的 `/appreviews/<appid>` 已 deprecated，2026-10-23 起一律 302 回商店首頁（HTML）；商店頁評論區塊自己用的 `/ajaxappreviews/<appid>` 沒有文件，所以不用；它跟 `GetAppReviews` 結果完全相同（499170、900270、1145360 的總數與抽樣）。
- 商店頁「所有評論」的總數比 API 多幾篇（900270：8,468 對 8464，新舊端點都一樣），好評比例相同。
- 商店頁的 `filter=summary` 固定回傳 10 篇、只取約 7 天內的評論，不適合時長抽樣，所以抽樣依有幫助程度加 `day_range`。
- 商店頁是 `X-Frame-Options: DENY`，不能用 iframe 載入。
- 繁中標籤 429 個（`tagdata/populartags/tchinese`）：16 個帶空格，沒有一個含 `、`、`,`、`，`，所以標籤規則用 `、` 分隔。
- **未驗證**：開著的頁面直接解析時，SteamDB 擴充插入的元素會不會被價格選擇器誤抓。

### IsThereAnyDeal
- 文件 https://docs.isthereanydeal.com/。key 是註冊 app 的 API Key（不是 OAuth）。限流每 5 分鐘 1000 次。
- AppID → ITAD id：一般、特價、搶先體驗、未發售、免費、已下架、DLC 都對得到。
- `found: true` 不代表有價格紀錄（IDLE DEVILS 2226700 是空陣列）。
- 一個 app 有好幾個 sub 時，ITAD 追蹤本體（DREDGE 749，不是 Deluxe 799）。
- 只有 AppID 時，`https://isthereanydeal.com/steam/app/<appid>/` 會轉到遊戲頁。
- 公開 API 改不了 Waitlist 的通知規則，只能操作網頁上的規則編輯框（使用者確認）。
- `/steam/app/<appid>/` 轉到遊戲頁時保留網址的 hash（2026-12 實測）。
- 遊戲頁先由 server 畫好再由 Svelte 接手：剛載入時點規則沒有反應；server 畫的頁面沒有使用者的 Waitlist，`Wait` 按鈕沒有 `active`、也沒有規則，載入後才補上。規則編輯框要等 `requestAnimationFrame`，背景分頁不會跑，所以只在前景開得出來（2026-12 透過 Brave 遠端除錯實測）。
- 點 `active` 的 `Wait` 按鈕會開頁面自己的 `dialog`（`Remove from Waitlist?`，不是 `window.confirm`），背景分頁也開得出來；按 Cancel 後整個 dialog 從 DOM 移除。按 Confirm 會連同專屬規則一起刪掉（使用者確認）。點沒有 `active` 的 `Wait` 會直接加入 Waitlist（2026-12 實測）。
- 規則編輯框的 Price Cut 在 `input` 事件後約 50 毫秒才生效（價格立刻生效），填完馬上按 Save 會存成舊的折扣（2026-12 實測）。
- 規則編輯框的欄位與文字格式見 [userscript-itad README](packages/userscript-itad/README.md#怎麼找到頁面上的元素)。

### SteamGifts
- 列表頁每一列右邊有原生的快速參加按鈕組 `.giveaway__quick-entry-wrap`：≡ 說明、⊕ 參加、⊖ 退出，⊕/⊖ 在同一個帶 `xsrf_token`、`code` 的 form 裡，送到 `ajax.php`。
- 有說明的抽獎（`has-description`），⊕ 有 `is-locked`，要先展開說明才解開。鎖只有 CSS（`pointer-events: none` 加灰色），點擊處理不檢查它；server 也不擋，沒看說明照樣參加得了（使用者 2026-12-15 實測）。展開另一則說明，或在別列按 ⊕/⊖ 時，SteamGifts 會把開著的那則說明收起來，並把那一列的 `is-locked` 加回去。
- 這些按鈕的點擊都掛在 `document`，用 `closest('.giveaway__row-outer-wrap')` 找列；說明面板插在 `.giveaway__row-inner-wrap` 後面。所以按鈕組搬到列裡的其他位置也照常運作。（讀 `cdn.steamgifts.com/js/bundle-v18.js` 確認）
- 按下 ≡、⊕、⊖ 時 SteamGifts 立刻把那顆按鈕加上 `is-hidden`。提示框是 jQuery UI tooltip（`$(document).tooltip`，`[data-ui-tooltip]`），只在離開按鈕（`mouseleave`）時關，按鈕藏起來後瀏覽器不會送出離開，提示框就一直留著。對按鈕送一個不冒泡、`relatedTarget` 為 null 的 `mouseout` 就會正常關掉（2026-12-15 在使用者的頁面上實測）；直接移除 `.ui-tooltip` 不行：按鈕上的 `ui-tooltip-id` 還在，jQuery UI 之後就不再替它開提示框（讀 `bundle-v18.js` 確認）。
- 按 ⊕ / ⊖ 時（`bundle-v18.js` 的同一個處理函式），SteamGifts 把 form 的 `do` 設成按鈕的 `data-do`（`entry_insert` / `entry_delete`），在 form 裡加 `.giveaway__quick-entry-loading`，用 `fetch` 送 `ajax.php`。回應後移除 loading；成功時加上或拿掉列的 `is-faded`、更新參加人數，失敗時在按鈕組前面插 `.giveaway__quick-entry-error`（2 秒後移除）；不論成敗都把回應的 `points` 寫進 `.nav__points`。網路錯誤時 loading 不會移除。（讀 `bundle-v18.js` 確認）
- 列表每一列的 `.giveaway__columns` 有兩個 `data-timestamp`（Unix 秒）：先截止、後建立，沒有開始時間。已結束的抽獎在 `/game/<代碼>/<名稱>/closed`，一頁 25 場，格式跟列表相同、有最終參加人數；`/archive/closed` 沒有參加人數。（2026-12-16 在使用者的頁面上確認）
- Featured 在列表上方的 `.pinned-giveaways`，裡面的列跟一般列表一樣是 `.giveaway__row-outer-wrap`。`Show N More` 只切換 `.pinned-giveaways` 的 `pinned-giveaways-expanded`，收合的列一直在頁面裡。（讀 `bundle-v18.js` 確認）
- `.giveaway__columns > *` 每格都是 26px 行高、1px 外框、左右 8px padding；按鈕組本身也是 26px 高、1px 外框。

### Tampermonkey / 發佈
- 腳本列表「首頁」欄的腳本圖示連結（不是 🏠）是 Tampermonkey 從腳本的安裝網址推的，依序取 `fileURL`（第一次安裝的網址）、`@downloadURL`、`@updateURL`：Greasy Fork 推成腳本頁，`raw.githubusercontent.com/<user>/<repo>/…` 推成 `github.com/<user>/<repo>`，`<user>.github.io/<repo>/…` 卻推成不存在的 `github.com/<user>/<user>.github.io`。已經裝著同名同 `@namespace` 的腳本（包括回收桶裡的）時，重裝、更新都沿用它的 `fileURL`，所以要刪除、從回收桶永久刪除，再從新網址安裝才會換。🏠 是首頁：`@homepageURL`，沒有時用 http(s) 開頭的 `@namespace`；跟腳本圖示的網址相同時只畫一個。（讀 Tampermonkey 的 background.js 確認）
- 只改 `@name`（`@namespace`、`@downloadURL` 不變）時，自動更新會原地換掉已安裝的腳本，不會多裝一支，GM 儲存也還在：dev 版從 `Ekko SteamGifts Annotator (dev)` 改成 `Ekko SteamGifts Annotator and Filter (dev)` 時實測。改 `@namespace` 沒有驗證過，當作會變成另一支，要手動移除重裝、重新輸入 token。
- `@icon` 一律用腳本所在網站的 favicon；改 `@icon` 要 bump 版本才會更新圖示。
- 加了新的 `@connect`，更新時會要使用者確認權限。
- 「儲存」分頁要把「設定模式」切到「進階」才出現。
- Pages 只由 `main` 的 `publish.yml` 發佈：推 `main` 只發佈正式版；推 `dev` 會同時發佈正式版與 dev 版。`github-pages` environment 的部署分支政策需要同時允許 `main` 與 `dev`。
- ITAD 信件樣本：Gmail「顯示原始郵件」取得，含 email 和取消訂閱 token，fixture 只取內文並換掉 token。

### git
- `userscript-steamgifts` 的舊歷史：`git log $(git subtree split --prefix=packages/userscript-steamgifts)`。
- 不要對包含 annotator commit 的範圍跑 `git filter-branch`：有 GPG 簽章的 commit 會換 hash，subtree 就對不上。
