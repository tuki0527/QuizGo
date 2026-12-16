# QuizGo V2.1 測試報告

測試環境：Windows 10 Home，Node.js `v22.17.0`，本機開發分支 `fix/stability-security-v2.1`。僅使用臨時測試簽章金鑰與獨立 SQLite；未連正式 API、Azure SQL 或正式服務。詳細持續紀錄見 [`AI_Work_Log/WORK_LOG.md`](../../AI_Work_Log/WORK_LOG.md)。

## 結果摘要

| 項目 | 結果 | 指令／情境 | 說明 |
|---|---|---|---|
| 安裝鎖檔一致性 | PASS | `npm install --ignore-scripts` 後 `npm ci --ignore-scripts` | 原 lockfile 未同步 manifest 的 `mssql` dependency；已只更新 lockfile 並完成 clean install。 |
| TypeScript build | PASS | `npm run build` | Phase 0 基線通過。 |
| TypeScript lint | PASS | `npm run lint` | script 執行 `tsc --noEmit`，通過。 |
| Dependency audit | FAIL | `npm audit --json` | 2 high findings，涉及 `mssql@11.0.3` 與 `tedious@18.6.2`；建議修正 `mssql@12.8.4` 為 major upgrade。未自動升級。 |
| 既有 regression assertions | FAIL（runner teardown） | `scripts/verify_all.ts`，以 process-local Windows spawn workaround 執行 | 測試輸出中 20 模組 assertions 完成，`game_results=6`、`answer_records=49`；其後刪除 SQLite 時遇 Windows `EBUSY`，整體 process exit 1，因此整體 suite 不可標為 PASS。 |
| 本機 HTTP／多人 smoke | PASS | 獨立 SQLite + 臨時簽章金鑰；`/health`、兩個測試帳號註冊、建房／加入、選角／準備、雙人開局及隨機擲骰 | 僅確認該 smoke 路徑；不是完整授權負向測試或 E2E。測試資料已清理。 |
| MSSQL CLI 可用性 | PASS（唯讀能力確認） | `sqlcmd -S .\SQLEXPRESS -E -b -Q "SET NOCOUNT ON; SELECT @@SERVERNAME, DB_NAME(), @@VERSION;"` | 可唯讀連線本機 SQL Server 2022 Express，預設 `master`。沒有建立或修改任何 DB。 |
| MSSQL adapter／Mock | NOT_RUN | 無專案內 MSSQL Mock；無隔離應用測試 DB／登入設定 | 本機 SQL 服務存在，但未以應用 adapter 執行整合；避免碰觸既有本機 DB 或變更登入。 |
| Azure SQL／正式 API | NOT_RUN | 明確禁止連線 | 未讀取或使用正式憑證，未連正式環境。 |
| `npm test` | NOT_RUN | `package.json` 無 `test` script | 現有可執行 regression 為 `scripts/verify_all.ts`。 |
| Browser E2E／UI 截圖 | NOT_RUN | Phase 0 未執行瀏覽器驗收 | Phase 7／8 按計畫執行並記錄 viewport 截圖。 |

## 執行細節

### Build、lint 與 lockfile

- `npm install --ignore-scripts`：用於修復既有 `package.json`／`package-lock.json` dependency metadata 不一致；`package.json` 未變更。
- `npm ci --ignore-scripts`：使用更新後 lockfile clean install，PASS。
- `npm run build`：PASS。
- `npm run lint`：PASS。
- 這些結果只代表當前 Phase 0 檔案與依賴狀態，不代表 `mssql` audit findings 已修補。

### npm audit

`npm audit --json` exit code 1，回報 2 high。當前解析版本為 `mssql@11.0.3` 及 `tedious@18.6.2`，建議修正 `mssql@12.8.4`；此修正跨 major。Phase 0 未執行自動依賴升級；Phase 6 需先驗證 Node 22、DB adapter、交易及 SQL 行為。

### 既有整合回歸 runner

直接 Windows 啟動遇 `.bin/tsx` spawn 相容問題。以未寫入 repository 的 process-local Node preload workaround 執行後，runner 輸出 20 個模組 assertions 完成及結果資料數；最終清理仍因開啟中的 SQLite file handle 遇 `EBUSY`，exit code 1。後續調查發現 runner 匯入 `flushWrites`，但未見在刪檔前呼叫 `closeDb`。這是可能原因，不是已證實根因；Phase 8 應以明確 close／teardown 測試確認。不得將此 runner 標為整體通過。

### 本機 HTTP／多人 smoke

使用獨立 temp SQLite、臨時簽章金鑰及本機 server，確認 health、測試帳號註冊、建房／加入、選角／準備、雙人開局及隨機擲骰路徑。Smoke 通過；未連 Azure，未使用真實會員資料。此測試未覆蓋匿名拒絕、非成員拒絕、Socket 未授權訂閱或完整玩法。

### MSSQL 測試界線

`sqlcmd` 可透過 Windows Integrated Authentication 唯讀確認本機 `.\SQLEXPRESS` SQL Server 2022 Express。專案沒有 MSSQL Mock／adapter suite，亦未配置隔離測試 DB 與應用程式連線身分；沒有使用本機 SQL Server 執行 schema／CRUD／transaction 測試，沒有建立或刪除資料庫。正式 Azure SQL 明確 `NOT_RUN`。

## 測試計數與解讀

- Build：1 項，PASS。
- Lint：1 項，PASS。
- 安裝可重現性：1 項，PASS。
- Dependency audit：1 項，FAIL（2 high findings）。
- 既有 suite：assertion 輸出完成，但 runner 整體 FAIL；runner 未提供可核對的 assertion 總數，不能據輸出的 20 模組推算測試案例數。
- 本機 smoke：1 項，PASS。
- MSSQL adapter、Azure、`npm test`、Browser E2E／截圖：各為 NOT_RUN，原因如上。
- 未執行正式站掃描、負載測試或資料庫操作。

## Phase 1 — 安全與遊戲公平性

測試時間：2026-12-16；Windows 10 Home、Node.js `v22.17.0`。`npm run test:phase1` 啟動獨立本機 HTTP/Socket.IO 子程序，使用 OS 暫存目錄唯一 SQLite、隨機測試簽章 key 及本機埠；所有測試資料於正常完成後清理。沒有連線正式 API、Azure SQL 或其他遠端 DB。

| 項目 | 結果 | 指令／情境 | 說明 |
|---|---|---|---|
| TypeScript build | PASS | `npm run build` | Phase 1 修改後通過。 |
| TypeScript lint | PASS | `npm run lint` | `tsc --noEmit` 通過。 |
| REST／Socket／API URL／骰子隔離安全測試 | PASS | `npm run test:phase1` | 10 組斷言通過：health、註冊／登入、匿名／錯誤 Token／冒名、非成員 room/game 讀取、未授權狀態操作、Socket 未登入／非成員／冒名、合法成員頻道、拒絕 `fixed_steps`、伺服器隨機擲骰、Pages URL override 抵抗及本機開發 override。 |
| 舊 unit regression | PASS | `SKIP_SERVER_TESTS=1` 下 `node node_modules/tsx/dist/cli.mjs scripts/verify_all.ts`；測試程序使用獨立暫存 SQLite、臨時 key、`NODE_ENV=test`、`QUIZGO_ENABLE_TEST_DICE=1` | 舊 unit/matrix assertions 全部完成，runner exit 0；Live server 子套件刻意跳過，不能代表整個舊 suite 通過。 |
| 舊 Live integration runner | NOT_RUN | `scripts/verify_all.ts` | 原 Live 測試仍使用匿名 API 呼叫及無 Token Socket client，與 Phase 1 權限政策不相容；不將它執行失敗當作安全測試結果。專用 Phase 1 runner 已驗證基本合法建房／加入／開始／擲骰。 |
| Windows SQLite EBUSY 根因 | 已調查，尚未修復 | 檢視 `scripts/verify_all.ts` 的 `finally` teardown | runner 在匯入並初始化 SQLite 的父程序中，最後直接 unlink DB/WAL/SHM，沒有呼叫 `closeDb()`；這是 EBUSY 的直接程式碼風險來源，尚未在舊 runner 中修補／重現，列 Phase 8 修復。Phase 1 runner 以正常 SIGTERM graceful shutdown 及等待 socket close 清理後成功。 |
| `npm audit` 高風險依賴 | FAIL／release blocker 保留 | Phase 1 再次讀取 `npm audit --json` package findings | 兩筆 High package finding（direct `mssql@11.0.3`、transitive `tedious@18.6.2`）均關聯 GHSA-2mw9-3rwf-qwcg，Tedious 影響 `<=20.4.0`；畸形 packet-size 可同步阻塞 Node event loop，修補版 `20.4.1`。Phase 1 audit 建議 `mssql@12.8.5` major；未盲目 `audit fix --force`、未改依賴。 |
| MSSQL Mock／本機 SQL adapter／Azure | NOT_RUN | 無隔離 adapter fixture；正式資源禁止 | Phase 1 未連任何 SQL Server；不以 SQLite 測試代替。 |
| Browser E2E／UI 截圖／正式 Pages 與部署 | NOT_RUN | 無瀏覽器自動化，本階段不連正式站 | URL resolver 以實際前端程式碼擷取執行本機 VM 測試；不宣稱正式瀏覽器或部署已驗證。 |

Phase 1 首輪安全測試在全部功能斷言通過後，因測試 teardown 直接刪除仍開啟的 SQLite 檔案而遇 Windows `EBUSY`，退出 1；修正 Phase 1 測試器 teardown 為等待 Socket close／子程序 graceful exit 後，重跑成功。resolver 測試曾因測試 extractor 邊界錯誤失敗一次，修正測試 extractor 後重跑成功。這兩次失敗均已保留在 `AI_Work_Log/WORK_LOG.md`；不計入最終 PASS。

### Phase 1 結果計數

- 專用 Phase 1 安全檢查：10 組，10 PASS、0 FAIL（最終執行）。
- Build：1 PASS；Lint：1 PASS；舊 unit regression：1 PASS。
- Phase 1 舊 Live suite：NOT_RUN（需更新其 client 的 Bearer／Socket auth 才能代表 Phase 1 完整 regression）。
- `npm audit`：FAIL，2 High；不是 Phase 1 程式測試。
- Azure／MSSQL adapter、Browser E2E／截圖、正式 Pages／部署：NOT_RUN。

## Session Persistence Bugfix — 2026-12-16

| 項目 | 結果 | 指令／情境 | 說明 |
|---|---|---|---|
| TypeScript build | PASS | `npm run build` | 最終前端／測試修改後執行。 |
| TypeScript lint | PASS | `npm run lint` | `tsc --noEmit`。 |
| Session Persistence suite | PASS | `npm run test:session` | 11/11 檢查組；獨立 SQLite、臨時簽章 key 與隨機 localhost port。包含註冊／登入、有效／真正過期／竄改 Token、前端 restore、401 清除、fetch 失敗／503 保留 Token 及 retry、logout/reload、storage failure。最終 runner exit 0，獨立 DB/WAL/SHM 清理成功。 |
| Phase 1 regression | PASS | `npm run test:phase1` | 10/10 檢查組；正常 auth、REST／Socket 授權、建房／加入／開始、固定骰拒絕、伺服器決定骰子。 |
| Browser reload／reopen | PASS | localhost UI；臨時測試帳號登入後 reload 及同源新 tab | 兩者皆由 `/api/auth/me` 恢復 server user；只用本機 SQLite。 |
| Browser invalid token | PASS | 將測試憑證改為無效值後 reload | API 401，顯示重新登入訊息、清除保存值、不顯示登入 user。有效簽章但過期 Token 另由專用 API suite 驗證為 401。 |
| Browser network failure／retry | PASS | 攔截 `/api/auth/me` 並 abort；解除後按 retry | 畫面維持未驗證狀態、保留 Token；retry 後恢復 server user。 |
| Browser logout／reload | PASS | 正常登出後檢查 localStorage 並 reload | Token 移除；reload 留在登入表單，不恢復 user。 |
| Initialization loading | PASS（pending state）／NOT_RUN（延遲成功回應動畫連續性） | VM 驗證初始狀態 `checking`；Browser pending request snapshot 顯示 loading 且無登入表單 | Browser harness 兩次 delayed-response route fixture 未能完成回應；第一次走 10 秒 timeout 後顯示逾時並保留 Token，第二次維持 pending 後清除測試 route。沒有把 delayed success visual transition 報為 PASS。 |
| 正式 API／Azure SQL／部署 | NOT_RUN | 依限制未連正式服務 | 所有測試僅使用 localhost 與本次專屬 temp SQLite。 |

### Session Persistence 測試歷程與解讀

- 專用 suite 首次遇測試 VM `renderIntroAuth` mock 的 `this` 綁定 TypeError；修正 harness 後所有 assertions 通過，但 Windows `EBUSY` 清理令 runner exit 1，整體當輪記為 FAIL。
- 修正本次 runner teardown，沿用既有 Phase 1 runner 的 200ms handle-release wait 及有界 EBUSY retry；最終 suite exit 0、11/11 PASS。這只修本次新增 runner，不代表 Phase 8 舊 `verify_all.ts` EBUSY 已解決。
- 一次摘要誤顯示 `11/10`，更正後再跑並確認 `11/11`；歷次錯誤及中間結果保留於 `AI_Work_Log/WORK_LOG.md`。
- Dependency audit、MSSQL adapter、Browser 跨瀏覽器矩陣／截圖、正式 Pages／Azure 均未在本任務重跑；不可將其他階段既有 PASS 延伸為本任務驗證。
