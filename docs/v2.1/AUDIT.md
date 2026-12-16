# QuizGo V2.1 Phase 0 — 程式碼審查

基線：`fix/stability-security-v2.1`，Node.js 22，審查日期 2026-12-15。此文件記錄目前程式碼證據及本機測試，不代表任何項目已修復。所有重現均限隔離的本機測試環境；不得在正式站或正式資料庫測試。

## 優先級定義

- **P0**：身分／授權／遊戲公平性或正式端點信任邊界缺陷；修正並驗收前阻止發布。
- **P1**：高風險安全、資料一致性或核心多人流程缺陷；發布前需修正及驗證。
- **P2**：可靠性、測試、操作或使用者回饋缺口；依實作計畫完成，或明確接受風險。
- **P3**：低影響改善。本輪未列出經證據確認的 P3 缺陷。

## 系統盤點摘要

| 範圍 | 現況與程式證據 |
|---|---|
| REST API | [`server.ts`](../../server.ts#L198-L228) 提供 health 與註冊／登入；`/api/auth/me`、history/stats、config、questions、rooms 與 games 路由集中在 [`server.ts`](../../server.ts#L230-L803)。受保護操作目前共用 `resolveAuthorizedPlayerId`，但未集中定義公開／需登入／房間成員權限分類（見 AUD-01）。 |
| Token | [`src/auth.ts`](../../src/auth.ts#L14-L31) 取環境簽章 key，否則使用 SQLite `app_meta` 保存的隨機 key；Token 為 HMAC-SHA256、有效期 7 日，驗證時檢查簽章與 expiry（[`src/auth.ts`](../../src/auth.ts#L60-L106)）。路由清單未見 refresh/revoke endpoint。 |
| CORS | Express API 對允許的 Origin 設定 CORS headers，對不允許來源的 preflight 回 403；一般請求與 Socket Origin policy 均不能視為使用者授權（[`server.ts`](../../server.ts#L65-L119)）。Socket `allowRequest` 接受沒有 Origin 的連線，故必須另做 handshake Token 驗證。 |
| Socket.IO | 後端以 `join_room_channel` 事件接受 room/player 資料、廣播 room/game state，並以 socket ID 記錄最後房間（[`server.ts`](../../server.ts#L829-L883)）；前端以 `io(API_BASE, ...)` 連線，未附 Token auth payload（[`templates/index.html`](../../templates/index.html#L6499-L6510)）。缺少握手驗證與先授權後訂閱，見 AUD-02。 |
| 前端 API URL | 正式 Pages 預設 Azure API，但解析順序仍允許 query、`window` 與 localStorage 覆蓋；同源模式使用 `location.origin`（[`templates/index.html`](../../templates/index.html#L3873-L3920)）。 |
| 題庫保密界線 | 前端 `QUESTIONS` 題目資料及正確選項供單人離線玩法使用（[`templates/index.html`](../../templates/index.html#L3509-L3525)、[`templates/index.html`](../../templates/index.html#L5398-L5416)）；多人公開狀態會過濾題目正解欄位（[`src/gameEngine.ts`](../../src/gameEngine.ts#L588-L597)）。靜態送至瀏覽器的題目／答案無法對使用者保密；公開解說 API 的時機風險另見 AUD-17。 |
| 房間狀態 | 持久化房間狀態主要為 `waiting`、`playing`、`closed`；等待階段另含人數、ready、在線、房主與邀請／閒置計時資料（[`src/roomManager.ts`](../../src/roomManager.ts#L190-L215)、[`src/roomManager.ts`](../../src/roomManager.ts#L250-L270)）。目前未以單一明確 state-transition table 表達所有操作。 |
| 遊戲狀態與計時 | GameState phase 包含 `wait_roll`、問答、購地／升級、過路費、事件、位移、對決、商人及 ended（[`src/gameEngine.ts`](../../src/gameEngine.ts#L130-L165)）。每 phase 設 deadline：擲骰 25 秒、問答／對決依題目限制加緩衝，其餘 20 秒（[`src/gameEngine.ts`](../../src/gameEngine.ts#L465-L480)）；server 背景 loop 每 2 秒呼叫房間與遊戲逾時處理（[`server.ts`](../../server.ts#L135-L163)、[`src/gameEngine.ts`](../../src/gameEngine.ts#L1300-L1345)）。未見 15 分鐘軟上限；開局輪數採目前引擎 `max_rounds` 設定。 |
| DB driver／寫入 | `AZURE_SQL_CONNECTION_STRING` 有值選 MSSQL，否則以 `QUIZGO_SQLITE_PATH`／預設路徑選 `node:sqlite`（[`src/db.ts`](../../src/db.ts#L230-L310)）；DbClient 提供交易，但遊戲持久化有 `enqueueWrite` 背景佇列（[`src/db.ts`](../../src/db.ts#L45-L78)、[`src/db.ts`](../../src/db.ts#L165-L230)）。MSSQL 依賴 audit 及持久化問題見 AUD-07、AUD-12 至 AUD-14。 |
| Deploy／CI | Azure 與 Pages workflows 均以 `main` push 或手動觸發；Azure workflow 使用 Node 22、`npm install`／build 並部署，Pages workflow 建立靜態產物並部署（[Azure workflow](../../.github/workflows/deploy-azure.yml)、[Pages workflow](../../.github/workflows/deploy-pages.yml)）。未見獨立測試 CI workflow，見 AUD-15。 |
| Test scripts | `package.json` 只有 dev/start/build/lint，沒有 `test` script；可見整合回歸為 [`scripts/verify_all.ts`](../../scripts/verify_all.ts)，僅使用 SQLite，且 Windows 啟動／teardown 有問題（AUD-13、AUD-16）。 |

## 發現事項

### AUD-01 — 多人 REST 身分可由請求者提供

- **優先級／狀態：** P0／FIXED（Phase 1 本機驗收）
- **證據：** [`server.ts`](../../server.ts#L174-L187) 在缺少 Bearer Token 時會採用本文 `player_id`；多個多人操作共用此 helper（[`server.ts`](../../server.ts#L546-L803)）。建房／加入亦在缺少或無效 Token 時退回本文 `player_id`／`player_name`（[`server.ts`](../../server.ts#L492-L535)）。房間與遊戲狀態 GET 未在路由處檢查成員資格（[`server.ts`](../../server.ts#L537-L542)、[`server.ts`](../../server.ts#L654-L660)）。個人 history/stats 路由則有 Bearer 驗證（[`server.ts`](../../server.ts#L249-L315)）。
- **影響：** 呼叫端可能以客戶端指定的玩家識別值建立／加入房間或執行多人操作；未授權訪客亦可能取得不應公開的房間／遊戲狀態。
- **本機驗證條件：** 使用獨立 SQLite 建立兩個測試帳號；以缺少、錯誤及有效 Token 分別呼叫多人操作及讀取路由，確認身份只由驗證後的 Token 推導，非成員讀取／操作遭拒。不得使用正式帳號。
- **實際修正：** `server.ts` 對多人建房／加入／房間與遊戲讀取及操作強制有效 Bearer Token；建立／加入身份及顯示名稱由 Token 推導；room/game middleware 在進入路由前檢查成員資格；不符的 body `player_id` 回 403。離線單人仍由前端本地流程執行。
- **驗收：** `npm run test:phase1` 隔離 SQLite 覆蓋 anonymous／invalid Token／冒名／非成員及合法註冊登入、建房、加入、開局和擲骰，10 個檢查組 PASS；單人離線流程未修改，但 browser E2E NOT_RUN。

### AUD-02 — Socket.IO handshake 與房間訂閱未先授權

- **優先級／狀態：** P0／FIXED（Phase 1 本機驗收）
- **證據：** Socket.IO 初始化只見 CORS／`allowRequest` 設定，未見 handshake 身分驗證 middleware（[`server.ts`](../../server.ts#L65-L97)）。`join_room_channel` 以事件資料取得房間及玩家資訊並加入 channel，成員狀態處理在加入後（[`server.ts`](../../server.ts#L829-L858)）；disconnect 依 `sidMap` 記錄處理（[`server.ts`](../../server.ts#L860-L883)）。
- **影響：** 未驗證或非房間成員的 Socket 可能加入房間廣播；CORS／Origin 檢查不能取代身分與成員授權。重複訂閱及切換房間也可能留下舊 channel。
- **本機驗證條件：** 只在本機 Socket.IO 測試伺服器以匿名、非成員及合法成員連線／訂閱，確認未授權連線不能讀取房間事件；測試切換房間時舊 channel 立即清除。
- **實際修正：** Socket.IO handshake middleware 驗 Bearer/auth Token 並將驗證身份置於 socket data；每個事件重驗 Token；join 在 membership 驗證後才更新在線狀態並加入頻道；拒絕冒用玩家 ID；切換前退出舊頻道；leave 僅允許離開目前綁定頻道。前端 handshake 附記憶體 Token，登出／Token 改變時關閉舊 Socket。
- **驗收：** `npm run test:phase1` 證實匿名握手遭拒、合法成員訂閱、非成員訂閱及聲稱不同玩家 ID 均被拒；驗證為本機 WebSocket 測試，Browser 多分頁／Token 到期後重新連線仍 NOT_RUN（Phase 4）。

### AUD-03 — GitHub Pages 正式 API 位址可被覆蓋

- **優先級／狀態：** P0／FIXED（Phase 1 本機驗收）
- **證據：** API resolver 在固定正式 API 前接受 query 參數及 `window.QUIZGO_API_BASE`（[`templates/index.html`](../../templates/index.html#L3873-L3905)）；正式頁面另有更換伺服器入口（[`templates/index.html`](../../templates/index.html#L6413-L6425)、[`templates/index.html`](../../templates/index.html#L6436-L6454)）。登入等 API 請求使用該 resolver（[`templates/index.html`](../../templates/index.html#L6564-L6577)）。
- **影響：** 正式頁面可能將帳號憑證及 API 請求導向非預期伺服器。
- **本機驗證條件：** 在本機前端測試環境以不同 query／window 值檢查正式 Pages 模式仍選用固定可信 API；不得提交真實憑證，也不得對正式站測試。
- **實際修正：** GitHub Pages hostname 優先回傳固定正式 API，完全忽略 query、window 與 localStorage 覆寫；自訂端點輸入／連線按鈕只在 `localhost`、`127.0.0.1` 或 `file:` 顯示；其他 hosted origin 使用同源。移除公開正式 API URL 及「更換」入口，新增 health 狀態與重新檢查。
- **驗收：** resolver 測試對 Pages 注入 query/window/localStorage 假端點仍選固定 API；本機 query override 可用、其他 hosted origin 忽略覆寫；均由 `npm run test:phase1` PASS。未連正式服務。

### AUD-04 — 擲骰路由接受客戶端指定結果

- **優先級／狀態：** P0／FIXED（Phase 1 本機驗收）
- **證據：** roll 路由讀取 `fixed_steps` 並傳入遊戲引擎（[`server.ts`](../../server.ts#L663-L669)）；引擎在提供該值時採用固定步數（[`src/gameEngine.ts`](../../src/gameEngine.ts#L599-L610)），未見 production-only guard。
- **影響：** 多人遊戲的移動結果可能由客戶端控制，破壞競賽公平性。
- **本機驗證條件：** 對隔離測試伺服器傳入任何測試用結果欄位，確認正式模式忽略或拒絕該欄位，並由伺服器產生結果；不要在正式服務嘗試。
- **實際修正：** REST roll 路由只呼叫無固定值的 `rollDice`；若 request body 含 `fixed_steps` 明確回 400。引擎固定骰 hook 僅 `NODE_ENV=test` 且 `QUIZGO_ENABLE_TEST_DICE=1` 時啟用，一般本機與 production 均不啟用。
- **驗收：** 本機隔離 API 對固定骰欄位回 400，合法玩家無該欄位仍取得 1–6 的伺服器骰值；既有 deterministic unit matrix 以 test 專用旗標通過。不得視為正式環境測試。

### AUD-05 — 新註冊密碼下限弱且未見登入限流

- **優先級／狀態：** P1／OPEN
- **證據：** 註冊密碼最低長度為 4（[`src/auth.ts`](../../src/auth.ts#L120-L134)）；登入／註冊路由未見限流 middleware（[`server.ts`](../../server.ts#L206-L228)）。前端表單未見確認密碼及請求中鎖定設計（[`templates/index.html`](../../templates/index.html#L6441-L6480)）。
- **影響：** 新帳號可使用弱密碼，登入／註冊端點較易遭濫用；重複送出及密碼輸入錯誤缺少即時防呆。
- **本機驗證條件：** 只用臨時帳號測試新舊密碼相容性、長度／格式邊界、確認不一致、重複送出及限流回應；不得進行正式站猜密碼或壓力測試。
- **修正方向：** 新帳號採至少 8 字元政策（評估 12 字元建議值、bcrypt 位元組上限及不截斷行為）；舊短密碼仍可登入；加入經代理設定考量的登入與註冊限流、型別及字元驗證、確認欄位及 in-flight lock。
- **驗收條件：** 新註冊弱密碼被拒、既有短密碼可登入、重複註冊及重複送出安全、濫用回應 429，且無密碼／Token 洩漏。

### AUD-06 — 房間開始條件未檢查玩家在線狀態

- **優先級／狀態：** P1／OPEN
- **證據：** `startGame` 檢查房主、人數、角色及 ready 狀態，未見 `is_online` 檢查（[`src/roomManager.ts`](../../src/roomManager.ts#L596-L620)）。
- **影響：** 已暫離或斷線玩家可能仍被視為準備完成並開始多人對局。
- **本機驗證條件：** 在隔離房間準備完成後，將其中一位測試玩家標為離線並嘗試開始；伺服器須拒絕並回傳可理解原因。
- **修正方向：** 將在線狀態納入伺服器端開始條件，並將「準備」與「在線」的狀態轉換明確定義。
- **驗收條件：** 全員在線且準備才可開始；離線／未準備／非房主開始均遭拒；原有合法開局流程通過。

### AUD-07 — 重要遊戲寫入採背景排隊，成功回應未保證持久化

- **優先級／狀態：** P1／OPEN
- **證據：** `enqueueWrite` 不等待背景寫入，錯誤僅記錄至 console（[`src/db.ts`](../../src/db.ts#L48-L78)）；遊戲狀態、事件等使用背景保存（[`src/gameEngine.ts`](../../src/gameEngine.ts#L310-L371)）。部分 API 會在操作後立即回應／廣播（例如 [`server.ts`](../../server.ts#L663-L680)）。
- **影響：** 伺服器在寫入完成前停止或寫入失敗時，客戶端可能已收到成功結果，但持久化狀態落後；重試可能造成重複效果。
- **本機驗證條件：** 對獨立 SQLite 注入可控寫入失敗並重啟，檢查伺服器成功回應、狀態、事件及結算一致性；所有資料限測試資料。
- **修正方向：** 區分關鍵與非關鍵寫入；關鍵狀態／交易需在可靠保存後才回應，加入交易、冪等鍵、有限重試與佇列失敗告警；維持可觀測 graceful shutdown。
- **驗收條件：** 關鍵操作在持久化失敗時明確失敗且可恢復；重送不重複扣款／得分／結算；SQLite rollback 與重啟恢復測試通過。

### AUD-08 — 多 Socket／多分頁的在線狀態可能互相覆蓋

- **優先級／狀態：** P1／OPEN
- **證據：** 連線狀態以單一 `sidMap` 對應 socket 的最後房間／玩家；加入房間及 disconnect 依該 map 更新（[`server.ts`](../../server.ts#L135)、[`server.ts`](../../server.ts#L829-L883)）。未見同一帳號多 Socket 的聚合在線計數。
- **影響：** 同帳號另一分頁仍在線時，一個 Socket 斷線可能錯誤地將玩家標為離線；連續加入不同房間也可能留下舊訂閱。
- **本機驗證條件：** 以同一測試帳號建立兩個本機 Socket，分別加入／離開房間及中斷其中一個，確認另一個仍在線且訂閱狀態正確。
- **修正方向：** 以玩家身份追蹤有效 Socket 集合或等價的連線世代，最後一個有效 Socket 離線才更新玩家狀態；明確限制同帳號跨房策略。
- **驗收條件：** 多分頁連線／局部斷線不誤標離線；房間切換、重連與逾時狀態一致。

### AUD-09 — 健康端點回報未實際驗證資料庫可用性

- **優先級／狀態：** P2／OPEN
- **證據：** `/health` 回應 `ok: true` 與資料庫 dialect／uptime，未見 DB readiness probe（[`server.ts`](../../server.ts#L198-L204)）。
- **影響：** 資料庫不可用時，health 回應仍可能呈現正常，前端無法區分 API 可達與遊戲資料層可用。
- **本機驗證條件：** 本機健康檢查測試分別模擬 API 可達、SQLite 可用及資料庫錯誤；不呼叫正式 health endpoint。
- **修正方向：** 定義 liveness 與 readiness 語義，readiness 採輕量且有界限的資料庫檢查，避免頻繁 health polling 對 SQL Basic 造成負擔。
- **驗收條件：** DB 故障時 readiness 不回報正常，liveness 仍能區分；前端只在實際健康檢查成功後顯示正常並提供重試。

### AUD-10 — Token 僅存記憶體，重整後缺少 session 恢復機制

- **優先級／狀態：** P2／FIXED（本機隔離及瀏覽器流程通過；完整多人房間重連仍屬 Phase 4）
- **根因證據：** 修正前 `authToken` 僅是頁面記憶體變數；頁面重載會初始化為空，因而略過 `/api/auth/me`。目前 Token 由 `localStorage` key `quizgo_auth_token` 載入（[`templates/index.html`](../../templates/index.html#L6245-L6250)）；後端仍以有限效期簽章 Token 權威驗證（[`src/auth.ts`](../../src/auth.ts#L81-L109)），並由 `/api/auth/me` 回傳伺服器 user（[`server.ts`](../../server.ts#L278-L298)）。
- **影響／剩餘限制：** 同源 XSS 可讀取並重放 localStorage Bearer Token；此選擇配合 Pages/Azure 跨來源現行 Bearer/CORS，避免 Cookie 的第三方 Cookie／credentialed CORS／CSRF 複雜度。Token 沿用 7 日 expiry；登出清除本機 Token，但不代表伺服器端撤銷該已簽發 Token。完整對局重連、多分頁即時同步及伺服器端 revoke 不屬本次修正。
- **實際修正：** `templates/index.html` 登入成功即保存有限效期 Bearer Token；重載先顯示 checking 狀態，再向 `/api/auth/me` 驗證，僅採用伺服器 user；401 清除 Token 並提示登入；網路、逾時及非 401 錯誤保留 Token 並提供 retry；logout 移除本機 Token，無法清除時顯示錯誤且不假裝登出。未保存密碼或 user profile，未改 API Token expiry／CORS／資料庫。
- **本機驗證：** `npm run test:session` 11/11 checks PASS，包含真正簽章過期 Token、竄改 Token、restore／network／503／logout；`npm run test:phase1` 10/10 PASS；在本機隔離 SQLite 瀏覽器測試 reload、新 tab、401、網路中斷／重試及登出後 reload。Pending request 可見 loading 且無登入表單；Browser harness 延遲成功回應 fixture 未能完成，該特定視覺 transition 未獨立驗證（詳 `TEST_REPORT.md`）。
- **驗收：** Token 到期／無效由伺服器拒絕；重載與同源新 tab 以 `/api/auth/me` 恢復；401 提示重新登入；網路中斷保留憑證且可重試；正常登出後重新載入不恢復。未連正式 Pages、Azure 或正式資料庫。

### AUD-11 — API 錯誤、逾時與重送處理不一致

- **優先級／狀態：** P2／OPEN
- **證據：** 共用 API helper 使用 `fetch`，未見 timeout／abort 與統一的非 JSON／HTTP 錯誤轉譯（[`templates/index.html`](../../templates/index.html#L6564-L6580)）；若干操作有空 catch 或僅 console 處理（例如 [`templates/index.html`](../../templates/index.html#L7146-L7267)）。
- **影響：** 逾時或伺服器錯誤可能呈現永久等待、沒有可理解提示，或在結果不明時重送非冪等操作。
- **本機驗證條件：** 本機測試伺服器回傳指定 HTTP 狀態、非 JSON、延遲及網路中斷；確認提示與遊戲狀態同步，不重複執行交易。
- **修正方向：** 統一 timeout、loading、HTTP／網路錯誤、Token 過期及 429 處理；重要操作使用 in-flight lock／冪等鍵，逾時後先同步狀態再決定是否重試。
- **驗收條件：** 400／401／403／404／409／410／429／500／503 及 timeout／HTML 錯誤均有適當繁中提示；重試不重複產生效果。

### AUD-12 — `mssql` 依賴存在 high audit findings

- **優先級／狀態：** P1／OPEN
- **證據：** 本機 `npm audit --json` 回報 `mssql` direct high（受影響範圍 `0.5.4–12.6.0`）及 `tedious` transitive high（`<=20.4.0`）；目前 lock 解析版本為 `mssql@11.0.3`、`tedious@18.6.2`。兩項 package finding 來自同一個 GHSA-2mw9-3rwf-qwcg 經依賴樹呈現。最初 Phase 0 audit 建議 `mssql@12.8.4`；Phase 1 重查目前建議 `mssql@12.8.5`，均屬 major upgrade。依賴宣告見 [`package.json`](../../package.json)，鎖定版本見 [`package-lock.json`](../../package-lock.json)。
- **影響：** 生產 SQL Server adapter 的依賴樹含 npm audit 標示的高風險弱點；major upgrade 可能造成相容性回歸。
- **本機驗證條件：** 升級後只在隔離環境執行 `npm ci`、build、audit、SQLite 回歸及 MSSQL mock／本機專用整合；不以正式連線驗證。
- **修正方向：** Phase 6 評估支援的已修補版本（Phase 1 重查 audit 建議 `mssql@12.8.5`，修補 Tedious 版本為 `20.4.1`），逐項確認連線、交易、參數、identity 與 schema 行為；不以 `npm audit fix --force` 取代相容性評估。
- **驗收條件：** 依賴解析至已修補版本，audit 對該 advisory 無 high；Node 22 build 與資料層測試通過，lockfile 可由 `npm ci` 重現。

### AUD-13 — MSSQL adapter 缺少專案內可重現測試

- **優先級／狀態：** P2／OPEN
- **證據：** `package.json` 沒有 MSSQL Mock／test script；現有回歸集中於 [`scripts/verify_all.ts`](../../scripts/verify_all.ts)，使用 SQLite。`src/db.ts` 依 `AZURE_SQL_CONNECTION_STRING` 選擇 MSSQL adapter（[`src/db.ts`](../../src/db.ts#L250-L310)）。
- **影響：** SQLite 測試通過不能證明 MSSQL 參數轉換、T-SQL schema、交易與 identity 行為相容。
- **本機驗證條件：** 本次環境找到 SQL Server 2022 Express、`sqlcmd`，且目前 Windows 身分可唯讀連線到 `.\SQLEXPRESS`；但專案未配置獨立測試 DB／應用程式登入或 MSSQL Mock，故 adapter 整合測試 **NOT_RUN**。未建立、修改或刪除任何 SQL 資料庫。
- **修正方向：** 建立可重現、明確隔離的 MSSQL Mock 與／或本機測試 DB fixture，將 adapter 測試與真實 Azure SQL 測試分開標示；不得將 mock 宣稱為真實 SQL 整合。
- **驗收條件：** SQLite CRUD／rollback、MSSQL Mock、可選本機 SQL 整合各自有獨立結果；無正式連線設定即可執行 SQLite suite。

### AUD-14 — Schema 目前缺少版本化 migration 流程

- **優先級／狀態：** P2／OPEN
- **證據：** SQLite 與 MSSQL schema 以程式內 `CREATE TABLE IF NOT EXISTS`／`OBJECT_ID` 初始化（[`src/db.ts`](../../src/db.ts#L320-L430)）；未見 migration version／rollback runner。
- **影響：** 後續 schema 改動的升級順序、重複執行及回復方式不明確，SQLite 與 MSSQL 可能逐步分歧。
- **本機驗證條件：** 後續若需 schema 變更，只在可丟棄測試資料庫上由空庫與既有 fixture 重複升級／回復；Phase 0 未執行 migration。
- **修正方向：** Phase 6 只有在確有 schema 變更需求時引入版本化 migration，提供重複執行、備份與 rollback 驗證；禁止直接對正式環境執行。
- **驗收條件：** SQLite／MSSQL migration 版本一致、可重複執行，升級與 rollback 在本機 fixture 通過。

### AUD-15 — 沒有獨立 CI 測試 workflow

- **優先級／狀態：** P2／OPEN
- **證據：** `.github/workflows/` 僅見正式 Azure／Pages 發布 workflow，未見 PR／開發分支 CI 測試 workflow（[`deploy-azure.yml`](../../.github/workflows/deploy-azure.yml)、[`deploy-pages.yml`](../../.github/workflows/deploy-pages.yml)）。
- **影響：** build／測試失敗不一定在發布前被自動攔截；部署工作流程不能替代 PR 測試。
- **本機驗證條件：** 靜態檢查 workflow 觸發條件與工作步驟；不觸發、不手動 dispatch 正式部署 workflow。
- **修正方向：** Phase 9 評估新增最小權限、Node 22 的 CI test workflow，只在 PR／指定開發分支執行 install、lint、build、測試；部署權限及正式 workflow 保持不變。
- **驗收條件：** CI 對 PR／指定分支執行測試且不部署；未經管理員授權不變更 branch protection。

### AUD-16 — 現有回歸 runner 在 Windows spawn／清理失敗

- **優先級／狀態：** P2／OPEN
- **證據：** [`scripts/verify_all.ts`](../../scripts/verify_all.ts#L6-L21) 以 `.bin/tsx` 啟動子程序；結束時在未先關閉資料庫 handle 的情況下清理 SQLite 檔案（[`scripts/verify_all.ts`](../../scripts/verify_all.ts#L940-L942)）。
- **影響：** Windows 原生執行會遇到 spawn 相容性問題；使用本機相容 workaround 後 assertions 完成，但 runner 在 SQLite teardown 收到 `EBUSY` 並以 exit 1 結束，令結果不能視為整體 PASS。
- **本機驗證條件：** Windows 直接執行 runner，確認啟動與 teardown；隔離 temp DB，不刪除其他測試資料。
- **修正方向：** Phase 8 使用跨平台 Node executable 啟動方式，並在 teardown 明確 flush／close DB 後才刪除自身 temp 檔；保留失敗時資料供診斷。
- **驗收條件：** Windows 與 CI runner 無 spawn／EBUSY；全部 assertions 完成且 process exit 0，留下可核對測試數。

### AUD-17 — 題庫／解說內容無競賽保密保證

- **優先級／狀態：** P2／OPEN（產品保密界線）
- **證據：** 前端有供單人離線題目使用的 `QUESTIONS` 資料（[`templates/index.html`](../../templates/index.html#L3509-L3525)）；單人答題完成後才呼叫解說 API（[`templates/index.html`](../../templates/index.html#L5398-L5416)），但 API 本身不驗證身份、作答或遊戲狀態，按 prompt 回傳 explanation（[`server.ts`](../../server.ts#L479-L489)）。多人 `getPublicState` 會刪除 pending question／duel 的答案及解析欄位（[`src/gameEngine.ts`](../../src/gameEngine.ts#L588-L597)）。
- **影響：** 使用者可從已下載的靜態前端取得單人題目與正確選項；多人呼叫端也可在任意時間取得已知 prompt 的解析。公開給瀏覽器的題目內容不能被宣稱為保密。
- **本機驗證條件：** 在本機 build 檢查題庫 bundle 及解說 API 的作答前後行為；不得對正式遊戲玩家或正式服務測試。
- **修正方向：** 明確將單人離線題庫定位為公開內容；若競賽保密為產品需求，需另以伺服器選題／答案驗證並只在伺服器確認作答後提供解析，且不得改壞離線模式。Phase 1 檢查多人公開狀態。
- **驗收條件：** 文件不宣稱靜態題庫可保密；多人未作答前公開狀態不含正解／解析；解說揭露符合明確的玩法狀態政策。

## Phase 0 已完成的基線修正（非功能修正）

`package.json` 宣告 `mssql`，原 `package-lock.json` 根 dependency 欄位未同步。為使鎖檔與 manifest 一致並能以 `npm ci --ignore-scripts` 重現安裝，Phase 0 執行 `npm install --ignore-scripts` 後驗證 clean install；只有 [`package-lock.json`](../../package-lock.json) 變更。該同步沒有消除上述 audit findings，也沒有升級 `mssql` major。

## 範圍與限制

- 本審查為本機靜態程式碼盤點及隔離 SQLite 測試；不代表正式環境滲透測試。
- 本機 SQL Server Express 可透過 `sqlcmd` 唯讀連線，但沒有為應用程式設定獨立資料庫／登入；未執行 MSSQL adapter 整合。
- 既有 `getPublicState` 有過濾部分答案欄位（[`src/gameEngine.ts`](../../src/gameEngine.ts#L588-L597)）；本報告不宣稱已發現公開答案洩漏，僅列出目前未授權讀取狀態路由的風險。
- 無 P3 級別項目是本次證據範圍的結果，不表示所有 P3 改善皆已盤點。
