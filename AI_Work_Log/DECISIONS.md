# 規格待確認與決議紀錄（共 9 項＋資料庫調整）

依《QuizGo 開發項目盤點 - 規格待確認.pdf》與本次開發指示整理。

---

## 一、已定案執行項目

### 0. 資料庫架構調整：MySQL → 伺服器端 SQLite（依 2026-12-10 開發指示）
- **原 PDF 項目**：未完成項目 #14「正式環境 MySQL 測試」
- **調整後項目**：**正式環境 SQLite 持久化驗收**
- **決議內容**：統一改走伺服器端 SQLite（Node.js 22 內建 `node:sqlite` `DatabaseSync`），不依賴外部 MySQL/XAMPP。
- **預覽與正式環境區分**：AI 工作區可於本機預覽環境實測獨立測試資料庫與重啟恢復；正式部署環境持久化仍標示「待人工驗收」。

### 1. 棋盤格數／格子類型（P0）
- **目前差異**：原 `game_config.json`（無 `f` 機會命運格，且地標名稱與索引不同）與 `src/gameData.ts` / `templates/index.html`（固定 20 格，含 `s` 起點、`c` 領地、`e` 事件、`f` 機會命運於第 5、15 格）不一致。
- **決議**：統一以實際對局引擎與 3D 棋盤之 20 格配置（含 `s`/`c`/`e`/`f` 四種格子類型）為準，同步修正 `game_config.json`、`src/gameData.ts` 與 `templates/index.html` 並由後端 `/api/config` 輸出一致資料。

### 2. 題庫題數（P1）
- **目前差異**：後端 `src/gameData.ts` 僅 42 題（12/10/10/10）；前端 `templates/index.html` 已包含 100 題（每城 25 題）。
- **決議**：以後端作為唯一權威題庫來源，同步並擴充至四城市各 25 題以上（總計 ≥100 題）。

### 3. 題目解析與難度（P1）
- **目前差異**：目前題庫陣列未含 `difficulty` 與 `explanation` 欄位。
- **決議**：為全數題目補齊 `difficulty`（easy / medium / hard）與 `explanation`（繁體中文解說），並於答題回饋時呈現給玩家。

### 4. 個人紀錄／答題紀錄（P2）
- **目前差異**：原企劃為選做，未有獨立答題紀錄資料表與頁面。
- **決議**：依本次開發指示納入 P2 實作，於 SQLite 新增 `answer_records` 資料表及歷史對局／答題統計 API 與前端頁面。

---

## 二、待團隊確認項目（保留現行程式邏輯，先記錄選項與影響）

> 以下項目於 PDF 中仍註明須由團隊決定最終規則，請團隊確認後回覆選擇方案：

### 5. 對決獎勵與平手規則（P0｜原 PDF：對決獎勵）
- **現行行為**：
  - `src/gameEngine.ts`：先答對者（若雙對比作答時間戳 `ts`）獲得 **+25 知識分、+30 城市幣**；雙方皆錯則平手無獎勵。
  - 若單方或雙方逾時，目前未作答視同答錯。
- **可選方案**：
  - **方案 A（沿用現行程式）**：勝者 +25⭐、+30💰；雙對比時間；雙錯或逾時平手 0 獎勵。
  - **方案 B（回歸原企劃）**：勝者 +15⭐、+20💰；另定義雙對或特定平手條件（如各 +5⭐）。
- **會受影響的功能**：機會/命運格觸發之「知識搶答對決」、總分排行平衡、前端對決結果提示文案。

### 6. 資金獎勵與連勝加成（P0｜原 PDF：資金獎勵）
- **現行行為**：
  - `src/gameEngine.ts`：答對領地題基礎獎勵 **+10 知識分、+15 城市幣**；若連續答對 `streak >= 2`，額外獲得 **+10 城市幣**（共 +25 城市幣）。若使用「知識加倍卡」，知識分變為 **+20⭐**。
  - 前端單人練習模式需檢查是否一致。
- **可選方案**：
  - **方案 A（沿用現行程式）**：答對 +15💰，2 連勝起每題額外 +10💰。
  - **方案 B**：提高連勝門檻（如 3 連勝才加給）或改為僅固定 +15💰。
- **會受影響的功能**：玩家前期買地速度、過路費破產機率、單人與多人經濟節奏一致性。

### 7. 結算同分排名規則（P1｜原 PDF：平手排名）
- **現行行為**：
  - `src/gameEngine.ts`（`computeRankings`）：依 `總分 (total) → 知識分 (score) → 剩餘城市幣 (coins)` 降冪排序，依次給予第 1、2、3、4 名（不並列）。
- **可選方案**：
  - **方案 A（沿用現行程式）**：依 `總分 → 知識分 → 城市幣` 分出唯一名次，若三者皆同依玩家順序或改為同排名。
  - **方案 B（回歸原企劃並列規則）**：總分相同即並列同一名次（如並列第一名），領取相同名次稱號。
- **會受影響的功能**：最終頒獎台 UI 顯示、`game_results.rank_no` 資料庫紀錄、個人歷史勝場/名次統計。

### 8. 遊戲時間與 15 分鐘軟上限（P1｜原 PDF：15 分鐘軟上限）
- **現行行為**：
  - 固定採 **8 輪（`max_rounds = 8`）** 制（每位玩家每輪行動 1 次），未實作 15 分鐘對局計時軟上限。
- **可選方案**：
  - **方案 A（僅採 8 輪制）**：維持 8 輪結束，搭配單回合操作逾時（擲骰 25s / 答題 20s / 對決 15s）自然控制局時。
  - **方案 B（加入 15 分鐘軟上限）**：對局滿 15 分鐘後觸發「本輪結束即提前結算」。
- **會受影響的功能**：`gameEngine.ts` 結算觸發條件、頂部 HUD 倒數計時顯示、長局體驗。

### 9. 斷線政策（P1｜原 PDF：斷線政策）
- **現行行為**：
  - 大廳等待室斷線：標記 `is_online = 0`，若原房主斷線，自動將房主轉交給下一位在線玩家；原房主重連後變為一般玩家。
  - 對局中斷線：對局繼續進行，若輪到斷線玩家未操作，將於 `phase_deadline` 逾時後由伺服器自動代操作推進回合；玩家重整或登入後可由 `/api/auth/me` 自動恢復連線。
- **可選方案**：
  - **方案 A（沿用現行：房主轉移＋對局自動托管推進）**：確保房間不卡死，體驗較流暢。
  - **方案 B（回歸原企劃：房主離線暫停且逾時結束）**：房主斷線即暫停房間並倒數，超時未歸則結束對局。
- **會受影響的功能**：`roomManager.ts` 斷線與逾時處理、`gameEngine.ts` 托管邏輯、大廳提示訊息。

  ---

  ## 三、本次工作紀錄治理決策

  ### D-20261215-01：建立永久 Agent 工作紀錄機制

  - 決策編號：D-20261215-01
  - 日期：2026-12-15
  - 問題背景：需要確保未來所有 AI Agent 在修改專案、執行指令、測試或進行技術決策時都能遵循一致規範並保留交接資訊。
  - 評估過的方案：
    - 只保留聊天紀錄：無法跨對話持久保存，不採用。
    - 僅增加單一記錄文件：容易遺失任務、決策、問題與測試分離，未採用。
    - 建立根目錄永久規範及分類工作紀錄：採用。
  - 最終選擇：新增或整合 `AGENTS.md`、`.github/copilot-instructions.md`，並維護完整 `AI_Work_Log/` 文件結構；保留既有歷史紀錄。
  - 選擇原因：可讓未來 Agent 自動取得規範、可分離任務與決策、可支援中斷後交接。
  - 缺點及代價：每次重要操作需要額外更新紀錄，增加 Agent 執行成本。
  - 影響範圍：後續所有開發、測試、除錯、Git 與資料庫操作。
  - 是否需要後續重新評估：否；除非專案團隊正式變更紀錄流程。

---

## V2.1 Phase 0 決策

### D-20261215-V21-01：以使用者提供的 Markdown 作為 V2.1 唯一權威規格

- **日期：** 2026-12-15
- **背景：** Repository 舊 PDF 的中文內容無法可靠擷取；其內容亦非本次 V2.1 完整驗收規格。
- **選項：** 依舊 PDF 推測；或依使用者本輪提供的完整 V2.1 Markdown 規格執行。
- **決定：** 使用本輪完整 Markdown 規格；舊 PDF 不作為 V2.1 權威來源。保留先前 PDF 受阻紀錄並標示已解除。
- **理由／影響：** 可依明確 Phase 0 驗收條件盤點，避免把既有功能清單誤當本版規格。
- **狀態：** 已採用；Phase 0 報告見 `docs/v2.1/`。

### D-20261215-V21-02：Phase 0 只同步 lockfile，不升級有 audit findings 的 MSSQL major

- **日期：** 2026-12-15
- **背景：** `package.json` 宣告 `mssql`，原 lockfile 根 dependency metadata 不一致；clean install 無法作為可靠基線。audit 指向 `mssql@12.8.4` 修正，但屬 major upgrade。
- **選項：** 不處理 lockfile；只修復 lockfile metadata；或同時升級 `mssql` major。
- **決定：** 以 `npm install --ignore-scripts` 同步並以 `npm ci --ignore-scripts` 驗證 lockfile；Phase 0 不升級 `mssql`。
- **理由／影響：** Phase 0 不做功能／依賴重構；major upgrade 需 Phase 6 adapter 相容性與測試。audit 2 high 保持 OPEN／release blocker。
- **狀態：** lockfile 同步完成；依賴弱點未修復。

### D-20261215-V21-03：不以既有 SQL Server Express 取代隔離應用測試環境

- **日期：** 2026-12-15
- **背景：** 本機 SQL Server 2022 Express 可由 `sqlcmd` 以目前 Windows 身分唯讀連線，但專案沒有獨立應用測試 DB／登入或 MSSQL Mock。
- **選項：** 修改本機登入／DB 配置；建立並清除本機測試 DB；或只驗證唯讀連線能力並將 adapter 測試標 NOT_RUN。
- **決定：** 僅執行唯讀版本與資料庫識別查詢；不建立／變更／刪除 DB，不改登入設定；MSSQL adapter 整合標記 NOT_RUN。
- **理由／影響：** 避免未經確認觸碰既有本機 DB；後續 Phase 6 需先建立可重現隔離 fixture。Azure SQL 永不作 Phase 0 測試目標。
- **狀態：** 已執行唯讀檢查；無 DB 副作用。

## V2.1 Phase 1 決策

### D-20261216-V21-01：線上多人房間操作一律由有效 Bearer Token 識別玩家

- **日期：** 2026-12-16
- **背景：** Phase 0 發現多人 REST 路由可退回 request-body `player_id`；部分 room/game read 未驗 membership；Socket 使用客戶端提供 player ID。
- **決定：** 建立房間、加入、房間／遊戲讀取及所有多人狀態變更均要求有效 Token；身份只採 token subject；若 body 仍提供不同 `player_id`，明確回 403；讀取／操作先驗房間 membership。登記／登入、health、靜態設定及既有公開題庫 metadata 按其功能維持公開。單人離線不需呼叫受保護多人 API。
- **理由／影響：** 防止匿名玩家、身份冒用及非成員讀取／操作；前端需登入後才能建房／加入，單人離線流程仍獨立運作。
- **狀態：** 已實作；隔離安全測試及基本合法多人流程通過；待使用者 Phase 1 人工驗收。

### D-20261216-V21-02：Socket.IO 先驗 handshake Token，訂閱身份取自 socket session

- **日期：** 2026-12-16
- **背景：** Origin／CORS 不構成身份授權，且舊 join event 接受任意 room/player ID 並先 join 再檢查。
- **決定：** 用 Socket.IO `io.use` 驗證 handshake Bearer／auth Token；`join_room_channel` 只接受房間碼，玩家身份取自已驗證 socket data；先檢查 room membership，再更新在線狀態與加入 channel；拒絕錯誤 player claim，房間切換先離開舊 channel。
- **理由／影響：** room/game 廣播只有已驗證成員可訂閱；前端 handshake 需附目前記憶體 Token。
- **狀態：** 已實作；含 Token expiry disconnect；隔離 Socket 認證／membership 檢查通過；瀏覽器多分頁重連留待 Phase 4。

### D-20261216-V21-03：生產骰子端點拒絕固定結果，確定性骰子只限明確本機測試

- **日期：** 2026-12-16
- **背景：** REST roll 接受 `fixed_steps` 並傳入 engine，舊 regression 測試仰賴內部固定骰值。
- **決定：** 外部 API 出現 `fixed_steps` 一律 400，不由 body 決定骰子；Engine deterministic hook 只有 `NODE_ENV=test` 且 `QUIZGO_ENABLE_TEST_DICE=1` 才可使用，測試 runner 明確設此 flag。生產／一般本機 server 不開啟。
- **理由／影響：** 保留既有確定性 unit coverage，同時不允許 REST 客戶端選骰；不得於正式部署設定測試旗標。
- **狀態：** 已實作；固定骰欄位拒絕、伺服器隨機擲骰及 test-only 引擎 hook 驗證通過。

### D-20261216-V21-04：GitHub Pages 固定可信任 API，覆蓋設定只在本機開發模式生效

- **日期：** 2026-12-16
- **背景：** Phase 0 發現 query/window/localStorage 可覆蓋正式 Pages API。
- **決定：** Pages 主機一律優先固定 API，忽略 query、window 及 localStorage；自訂 API 只允許 localhost／127.0.0.1／file 本機開發入口；其他 hosted origin 使用同源。
- **理由／影響：** 防止正式頁面將登入請求送至攻擊者提供之 origin，同時保留明確本機測試能力。
- **狀態：** 已實作；實際前端 resolver 單元情境驗證 Pages 忽略 query/window/localStorage，本機開發 override 保留；未連正式 Pages／API。

## Session Persistence Bugfix 決策

### D-20261216-V21-BUG-01：以有限效期 Bearer Token 持久化並由 API 驗證 Session

- **日期：** 2026-12-16
- **背景：** 頁面重載會清除記憶體 `authToken`；前端因此未呼叫既有 `/api/auth/me`。正式前端 GitHub Pages 與 Azure API 為跨來源。
- **評估方案：**
  - 跨來源 HttpOnly Cookie：瀏覽器自動附帶 Cookie 可降低 JavaScript 直接讀取憑證的風險，但需處理 `SameSite=None; Secure`、第三方 Cookie 封鎖、credentialed CORS、Origin 與 CSRF 防護，且與目前 Bearer/CORS 架構不相容。
  - 現有有限效期 Bearer Token：只持久化伺服器簽發 Token，頁面重載後以 `Authorization` 呼叫 `/api/auth/me`；跨站請求不會自動附加 Bearer，維持現有明確 CORS／preflight 模式。
- **決定：** 本次 bugfix 採有限效期 Bearer Token 的 localStorage 持久化；不保存密碼、不得以 localStorage 中的 user profile 作已登入判斷；必須每次初始化由 `/api/auth/me` 驗證，伺服器仍是身份權威。明確 401 才視為憑證失效；網路／非 401 錯誤保留 Token 並顯示可重試狀態；主動登出移除持久 Token。沿用目前 `src/auth.ts` 7 日 expiry，不新增永久／refresh Token。
- **安全取捨：** localStorage 中的 Bearer Token 可被同源 XSS 讀取及重放，這是 Cookie 方案較強的地方；目前採用原因是 GitHub Pages/Azure 跨來源 Cookie 的瀏覽器限制與 CSRF/CORS 改動風險。本方案須保留既有 API Origin allowlist 與 Authorization CORS；仍需將 XSS 防護列為剩餘風險，不宣稱 localStorage 等同 HttpOnly Cookie。
- **影響範圍：** 前端登入初始化、Token 寫入／清除、驗證狀態與重試 UI；不改 API Token 格式、expiry、CORS policy、Socket 房間恢復流程或資料庫。
- **驗收條件：** 本機隔離測試確認有效 Token 重載後由 `/api/auth/me` 恢復；401 過期／竄改 Token 被清除並提示登入；網路錯誤保留 Token 且可重試；登出後重載不恢復；初始化期間顯示 loading。實測完成後更新狀態。
- **狀態：** 已實作並由本機隔離／瀏覽器流程驗證；`npm run test:session` 11/11、`npm run test:phase1` 10/10、Build/Lint PASS。Browser delayed-success visual transition NOT_RUN；localStorage XSS 及無 server revoke 保留為風險。
