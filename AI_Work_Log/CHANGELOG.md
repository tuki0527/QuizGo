# CHANGELOG

## Unreleased

### QuizGo V2.1 Session Persistence Bugfix

#### Added
- `scripts/session_persistence.mjs` 與 `npm run test:session`：隔離驗證 refresh restore、過期／竄改 Token、network／503、登出及儲存失敗行為。

#### Changed
- 前端保存有限效期 Bearer Token，reload/new tab 呼叫 `/api/auth/me` 復原伺服器確認的 user；加入驗證 loading、401 重新登入提示、暫時離線重試及主動登出清除。
- ISSUE-003／AUD-10 登記並依本機／瀏覽器測試更新狀態；完整遊戲房間重連仍留 Phase 4。

#### Security / Known Issues
- localStorage 中 Bearer Token 可被同源 XSS 讀取；Token 沿用 7 日效期，logout 僅移除本機憑證、不撤銷已簽發 Token。未保存密碼或 user profile；無 refresh token。
- 未連正式 API、Azure／正式 DB；未部署。

### QuizGo V2.1 Phase 1

#### Added
- `scripts/phase1_security.mjs` 與 `npm run test:phase1`：新增隔離 SQLite 的 REST／Socket 授權、API URL resolver 及伺服器骰子正負向檢查。
- `docs/v2.1/CHANGELOG.md`：記錄 Phase 1 安全與公平性實際變更。

#### Changed
- 多人 REST 身分改由 Bearer Token 推導；room/game read/action 檢查身份與房間 membership。
- Socket.IO 驗證 handshake Token，訂閱前驗 membership，對 Token expiry disconnect；前端 Socket 攜帶登入 Token。
- GitHub Pages 固定可信任 API，覆寫輸入限制在本機開發模式，顯示健康檢查狀態及 retry。
- 多人 roll route 拒絕 `fixed_steps`；引擎 deterministic dice hook 僅明確 test mode 可用。
- `AI_Work_Log/` 及 Phase 1 audit／test／known issues 記錄更新。

#### Security / Known Issues
- AUD-01–04 已完成隔離本機驗收；正式 Pages／Azure／部署及 Browser E2E 未測。
- `npm audit` 兩項 High（`mssql`／`tedious`）仍為 release blocker，未執行 major upgrade。
- 舊 `verify_all.ts` Live runner 的 SQLite `EBUSY` teardown 未修復，原因已定位，待 Phase 8。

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
