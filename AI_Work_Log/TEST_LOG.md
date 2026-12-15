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
