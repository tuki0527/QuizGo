# QuizGo V2.1 Phase 0 — 測試基線報告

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
