# TEST_LOG

## T-20261215-001

- 測試時間：2026-12-15 22:29:45 +08:00
- 測試環境：Windows，本機 Repository `C:\Users\jessi\Downloads\QuizGo`，Node.js v22.17.0
- 測試目標：Repository 身分與工作樹驗證
- 執行指令：`git rev-parse --show-toplevel`; `git remote -v`; `git branch --show-current`; `git status --short --branch`; `git log -1 --oneline`; `node --version`
- 預期結果：remote 為 `tuki0527/QuizGo`、分支不是 main、工作樹乾淨、Node.js 22。
- 實際結果：Repository、remote、分支與 Node.js 版本符合預期；工作樹乾淨。
- 結果：PASS
- 失敗原因：無。
- 相關修正：無。
- 重新測試結果：不適用。

## T-20261215-003

- 測試時間：2026-12-15 22:45:00 +08:00
- 測試環境：Windows，本機 Repository
- 測試目標：V2.1 Phase 0 開發驗收
- 執行指令：NOT_RUN（完整規格與 Phase 0 驗收條件尚未確認，未開始功能實作）
- 預期結果：依使用者提供／確認的規格完成 Phase 0 並執行最小必要驗證。
- 實際結果：NOT_RUN；已完成 Repository 身分驗證與規格檔案盤點，但沒有可靠的 Phase 0 規格可供實作。
- 結果：BLOCKED
- 失敗原因：缺少可確認的 V2.1 完整開發規格與 Phase 0 驗收條件。
- 相關修正：無程式修改。
- 重新測試結果：待使用者提供／確認規格後執行。

## T-20261215-002

- 測試時間：2026-12-15 22:32:08 +08:00
- 測試環境：Windows，本機 Repository
- 測試目標：永久規範與工作紀錄文件存在性及 Git 修改範圍
- 執行指令：檔案存在性檢查、`git diff --stat`、`git status --short --branch`
- 預期結果：所有必需文件存在；僅包含本階段文件修改；無程式功能變更。
- 實際結果：所有必需文件存在；Git 狀態僅含新增或更新的規範／紀錄文件；功能程式未修改。
- 結果：PASS
- 失敗原因：無。
- 相關修正：無。
- 重新測試結果：不適用。

## T-20261215-V21-001 — V2.1 Phase 0 基線

- 測試時間：2026-12-15（各項實際時間及指令詳見 `WORK_LOG.md`）
- 測試環境：Windows 10 Home、Node.js v22.17.0、分支 `fix/stability-security-v2.1`；本機獨立 SQLite 與臨時測試簽章金鑰。
- 安全界線：未連正式 API、Azure SQL 或正式服務；未使用真實會員資料；未執行正式部署。
- 安裝可重現性：`npm install --ignore-scripts` 同步原 lockfile 缺少的 `mssql` metadata，之後 `npm ci --ignore-scripts` PASS；`package.json` 未變更。
- Build：`npm run build` PASS。
- Lint：`npm run lint` PASS（`tsc --noEmit`）。
- Dependency audit：`npm audit --json` FAIL，2 high，涉及 `mssql@11.0.3`／`tedious@18.6.2`；建議 `mssql@12.8.4` 為 major upgrade；未自動修復。
- 既有 regression：`scripts/verify_all.ts` 使用未提交的 process-local Windows spawn workaround 啟動；assertions 輸出完成（20 模組、`game_results=6`、`answer_records=49`），但 SQLite teardown `EBUSY` 使 runner exit 1。整體結果 FAIL，不得標 PASS；assertion 案例總數未由 runner 輸出。
- 本機 HTTP／多人 smoke：獨立 SQLite 下 `/health`、兩帳號註冊、建房／加入、選角／準備、雙人開局及隨機擲骰 PASS；非完整安全測試／瀏覽器 E2E。
- MSSQL：本機 `.\SQLEXPRESS` SQL Server 2022 Express 可由 `sqlcmd` 以 Windows 身分唯讀查詢 `master`；未建立／修改 DB。無專案 MSSQL Mock／隔離應用測試 DB，adapter integration NOT_RUN。
- Azure SQL／正式 API：NOT_RUN（依限制未連線）。
- `npm test`：NOT_RUN（無 `test` script）。
- Browser E2E／截圖：NOT_RUN。
- 結果：Phase 0 基線已取得；audit 與 runner failure 需在後續 Phase 處理；不是 V2.1 功能通過結論。
- 詳細指令、錯誤與結果：`WORK_LOG.md`、`docs/v2.1/TEST_REPORT.md`。

## T-20261216-V21-P1 — Phase 1 安全與公平性隔離驗證

- 結果記錄時間：2026-12-16 20:11:23 +08:00；最終 Build／Lint／Security suite 為本紀錄更新前剛完成。
- 測試環境：Windows 10 Home、Node.js v22.17.0；唯一暫存 SQLite、隨機簽章 key、本機測試 port。
- 安全界線：未連正式 API、Azure SQL／其他正式 DB；未使用真實會員資料或正式憑證。
- Build：`npm run build` PASS。
- Lint：`npm run lint` PASS（`tsc --noEmit`）。
- 專用 Phase 1 測試：`npm run test:phase1` PASS，10/10 檢查組；包括本機 health、註冊／登入、anonymous／invalid token／冒名、room/game member read/action authorization、Socket 未驗證／合法成員／非成員／冒名、固定骰 400、伺服器骰 1–6、Pages query/window/localStorage 覆寫不生效、本機 API override 可用及其他 hosted origin 使用同源。
- Legacy unit regression：隔離 temp SQLite 執行 `node node_modules/tsx/dist/cli.mjs scripts/verify_all.ts`，`SKIP_SERVER_TESTS=1`、`NODE_ENV=test`、`QUIZGO_ENABLE_TEST_DICE=1`；unit／matrix 三主要區塊 PASS，exit 0；Live server 子套件 NOT_RUN。
- 舊 Live integration：NOT_RUN；既有 client 未提供 Bearer API／Socket handshake token，需更新 client 後再跑。
- `npm audit`：FAIL，2 High package findings（`mssql@11.0.3` direct／`tedious@18.6.2` transitive，均關聯 GHSA-2mw9-3rwf-qwcg）；影響 `tedious <=20.4.0`，patch `20.4.1`。Phase 0 當時建議 `mssql@12.8.4`；Phase 1 重查建議 `12.8.5` major；未自動修復。
- Windows EBUSY：舊 regression runner `finally` 直接 unlink SQLite 主檔/WAL/SHM，未呼叫 `closeDb()`；已定位程式碼風險，舊 runner 本身未修復，Phase 8 追蹤。Phase 1 runner teardown 會等 Socket close 與 server graceful shutdown，最終清理通過。
- Browser E2E／截圖、MSSQL adapter／Mock、Azure SQL、正式 API／部署：NOT_RUN；未進行正式環境測試。
- 中途失敗：Phase 1 runner 初次清理遇 EBUSY，resolver extractor 曾錯取程式區段；兩者修正後完整 rerun PASS，詳見 `WORK_LOG.md`。
- 結果：Phase 1 功能相關 build、lint、專用 security tests 及既有 unit regression PASS；High dependency audit 仍為 release blocker，正式環境／瀏覽器與舊 Live suite 未驗證。

## T-20261216-V21-SESSION — Session Persistence bugfix

- 測試時間：2026-12-16 22:25–22:30 +08:00。
- 測試環境：Windows 10 Home、Node.js v22.17.0；localhost，唯一暫存 SQLite、隨機簽章 key／port；瀏覽器測試帳號為臨時資料。沒有使用真實會員資料或正式憑證。
- Build：`npm run build` PASS（最終修改後）。
- Lint：`npm run lint` PASS（`tsc --noEmit`，最終修改後）。
- 專用測試：`npm run test:session` PASS，11/11 檢查組。覆蓋獨立 SQLite health、註冊／登入、有效 `/api/auth/me`、有效簽章但過期 Token 401、竄改 Token 401；實際前端 source VM 驗證 reload 讀取 Token但不信任 cached user、server user restore、expired/tampered 401 清除並提示、network fetch error 與 HTTP 503 保留 Token、retry 成功、logout 清除後 reload anonymous、storage access failure 顯示錯誤且不假裝登出。最終 exit 0；本次專用 SQLite／WAL/SHM 清理成功。
- Phase 1 regression：`npm run test:phase1` PASS，10/10 檢查組；包含合法註冊／登入、多人建房／加入／角色選擇／準備／開始／擲骰及既有 REST／Socket／dice 安全行為。exit 0。
- 本機瀏覽器：以 `http://127.0.0.1:32187/` 使用明確 localhost development API override。登入後 reload 與同源新 tab 均恢復後端 user；無效 Token reload 回 401，提示重新登入並清除；中斷 `/api/auth/me` 顯示暫時無法驗證並保留 Token，解除後 retry 恢復；主動登出清除 Token，reload 不恢復。Pending request snapshot 顯示 loading 且無登入表單。延遲成功回應的瀏覽器 fixture 無法由 harness 完成，該特定視覺 transition NOT_RUN；一次 10 秒 timeout 路徑顯示 timeout 並保留 Token。
- 中途失敗：`renderIntroAuth` VM mock `this` TypeError、Windows WAL `EBUSY` 清理、摘要 `11/10` 及 Browser page ID 失效均已記錄。Harness／摘要／bounded cleanup 修正後 session suite 最終 11/11 PASS；Browser page ID 失效後重新開頁完成測試。一次 delayed route continuation／fulfill 無法完成，不隱瞞為 NOT_RUN。
- 清理：localhost server 已停止；TCP 32187 無 listener；唯一 temp UI test folder 已刪除。`npm run test:session` 自動清理成功。
- 正式 API、Azure SQL、正式 DB／部署：NOT_RUN；未執行 `npm audit`、MSSQL adapter、跨瀏覽器矩陣或截圖；沒有正式環境操作。
- 結果：授權範圍內的 Session Persistence、build/lint 及 Phase 1 regression 通過；仍保留 localStorage 同源 XSS、7 日 expiry／無 server revoke、延遲成功視覺 fixture NOT_RUN；等待人工驗收。
