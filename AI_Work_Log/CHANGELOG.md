# CHANGELOG

## Unreleased

### QuizGo V2.1 Phase 0

#### Added
- `docs/v2.1/AUDIT.md`：以程式碼證據列出 Phase 0 安全、可靠性及測試發現與本機驗收條件。
- `docs/v2.1/IMPLEMENTATION_PLAN.md`：記錄 Phase 1–9 順序、依賴、風險、驗收及阻礙。
- `docs/v2.1/TEST_REPORT.md`、`KNOWN_ISSUES.md`：記錄真實基線結果與未完成問題。

#### Changed
- `package-lock.json`：同步 `package.json` 原先宣告但 lockfile metadata 遺漏的 `mssql` dependency；以 `npm ci --ignore-scripts` 驗證。未升級 `mssql` major。
- `AI_Work_Log/`：記錄 Phase 0 審查、測試、風險與交接。

#### Security / Known Issues
- Phase 0 未修改功能程式；P0/P1 安全與資料一致性發現仍 OPEN。
- `npm audit` 有 2 high；既有 regression runner 在 Windows SQLite teardown exit 1；MSSQL adapter／Azure 測試 NOT_RUN。

### Added
- 建立永久 `AGENTS.md` AI 開發規範。
- 建立 `.github/copilot-instructions.md`，讓 GitHub Copilot 自動取得並讀取根目錄規範。
- 建立永久 AI 工作紀錄機制所需的 CURRENT_STATUS、WORK_LOG、ISSUES、TEST_LOG、CHANGELOG 與 HANDOVER 文件。

### Changed
- `AI_Work_Log/TASKS.md` 與既有決策紀錄將保留歷史資料並新增本次治理任務。

### Fixed
- 無程式功能修正。

### Security
- 工作規範加入正式環境、敏感資訊及來源不明修改保護。

### Known Issues
- 正式環境 SQLite 持久化與公開網址人工驗收仍為既有待辦事項；本階段不進行部署。
