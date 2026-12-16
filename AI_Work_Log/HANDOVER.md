# HANDOVER

- 目前工作 Session：`qg-v21-session-persistence-20261216-215808`，Session Persistence bugfix 本機實作／測試完成，待建立本機 Commit 及使用者人工驗收；不代表開始 Phase 2。
- 使用者已於 2026-12-16 有條件驗收 Phase 0，正式授權 Phase 1；不得因授權而開始 Phase 2。
- 開始狀態：指定 Repository／分支正確，Phase 0 commits `97b887b` 與 `59a26a1` 均在分支歷史，Node `v22.17.0`，工作樹乾淨。
- Phase 1 實際修改：`server.ts` 多人 REST Bearer 身分及 room/game membership middleware、Socket handshake token／membership／identity guard／到期 disconnect／頻道切換清理；`templates/index.html` Pages 固定 API、本機限定覆寫、health 顯示／重試、Socket 附 Token；`src/gameEngine.ts` 固定骰僅 test flag 啟用；新增 `scripts/phase1_security.mjs` 與 `test:phase1` script；同步 Phase 1 docs／工作紀錄。
- Phase 1 最終驗證：Build PASS、Lint PASS、`npm run test:phase1` 10 組 PASS；legacy unit regression 在 `SKIP_SERVER_TESTS=1` 與隔離 SQLite/test-only dice flag 下 PASS。舊 Live suite NOT_RUN（舊 client 尚無 Token）；Azure／MSSQL adapter／Browser E2E／截圖 NOT_RUN。
- 調查：npm audit 高風險涉及 `mssql@11.0.3`／`tedious@18.6.2`；兩筆 High 均關聯 GHSA-2mw9-3rwf-qwcg，影響 `tedious <=20.4.0`；畸形 packet-size 可能造成 Node event loop hang；修補版 `20.4.1`，Phase 1 audit 重查提議 `mssql@12.8.5` major，未盲目升級。Windows EBUSY runner 在 `finally` unlink 開啟 DB/WAL/SHM，未呼叫 `closeDb()`，待 Phase 8 修正。
- 最新狀態：Phase 1 程式、測試、文件及本機 Commit `76a50ef` 完成，等待使用者人工驗收。Build/Lint/專用 10 組安全測試與 legacy unit regression PASS；AUD-12 High dependency findings 仍為 release blocker；AUD-16 teardown 根因已定位、待 Phase 8 修復。禁止正式環境、Push、Merge、部署及進入 Phase 2。

- Session：`qg-20261215-224148`
- Repo／分支：`tuki0527/QuizGo`／`fix/stability-security-v2.1`
- 基礎 Commit：`8d33e35`，已依規格確認位於本次工作分支歷史。
- Phase 0 artifact Commit：`97b887b docs: add V2.1 Phase 0 audit baseline`，本機 `fix/stability-security-v2.1` 提交，未 Push。
- 本次工作：使用者提供完整 V2.1 Markdown 規格後解除舊 PDF 規格阻塞；完成 Phase 0 程式碼／測試／workflow 基線，建立 `docs/v2.1/AUDIT.md`、`IMPLEMENTATION_PLAN.md`、`TEST_REPORT.md`、`KNOWN_ISSUES.md`，同步 README、AI_Work_Log 與 lockfile。功能程式未修改。
- 目前狀態：Phase 0 文件、基線及本機 artifact commit 完成；等待使用者人工驗收，確認前不進入 Phase 1。
- 重要結果：
  - `npm ci --ignore-scripts`、`npm run build`、`npm run lint` PASS；Phase 0 獨立 SQLite HTTP／兩人房間 smoke PASS。
  - `npm audit --json` 有 2 high，修復建議 `mssql@12.8.4` 為 major upgrade；未自動修復。
  - `scripts/verify_all.ts` assertions 有輸出，但 Windows SQLite teardown `EBUSY`，runner exit 1，整體 FAIL。
  - 本機 SQL Server 2022 Express 僅確認 `sqlcmd` 唯讀連線成功；MSSQL adapter、Azure、`npm test`、Browser E2E／截圖 NOT_RUN。
- 風險／未完成：P0/P1 稽核發現均未修復；AUD-12 high dependency findings 是 release blocker。詳見 `docs/v2.1/KNOWN_ISSUES.md`。
- 下一步：先取得使用者 Phase 0 驗收確認；確認前不執行 Phase 1。
- 不可執行：Phase 1 功能修改、Push、Merge main、正式部署、正式 API／資料庫操作、Azure 資源變更；不得刪除既有工作紀錄或不明使用者修改。
- 最近基線 Git Commit：`8d33e35`；Phase 0 artifact commit：`97b887b`。

## 2026-12-16 Session Persistence Bugfix（實作及本機驗證完成，待提交／人工驗收）

- Session／Task：`qg-v21-session-persistence-20261216-215808`／`QG-V21-SESSION-PERSISTENCE`。
- 使用者授權：修復登入後重新整理或重新開啟即登出；需測有效／過期／竄改憑證、網路中斷、主動登出及初始化 loading。完整多人房間重連仍屬 Phase 4。
- Repository 已驗證：`C:\Users\jessi\Downloads\QuizGo`，origin `https://github.com/tuki0527/QuizGo.git`，分支 `fix/stability-security-v2.1`，Node `v22.17.0`；Phase 0 commits `97b887b`、`59a26a1` 在歷史中。工作樹初始乾淨；目前分支相對 `origin/main` ahead 6／behind 1，未同步，不得據此執行 merge/rebase。
- 根因：`templates/index.html` 的 `authToken` 每次頁面初始化為空；登入只存記憶體；`restoreAuthSession()` 只有記憶體 Token 存在才呼叫 `/api/auth/me`。伺服器 Token 目前有效 7 天，簽章／期限由 `src/auth.ts` 驗證；`server.ts` 已提供以 Bearer Token 驗證並返回伺服器 user 的 `/api/auth/me`。
- 記錄狀態：`ISSUE-003`／AUD-10 已標示本機驗證完成，`QG-V21-SESSION-PERSISTENCE` DONE；決策 D-20261216-V21-BUG-01 已記錄採用 finite Bearer Token localStorage 的取捨。
- 實際修改：`templates/index.html` persistence／server validation／loading／401／retry／logout；新增 `scripts/session_persistence.mjs` 與 `npm run test:session`；更新 docs/v2.1 與 AI_Work_Log。沒有依賴安裝、lockfile 或後端 API/CORS／expiry 修改。
- 最終測試：`npm run test:session` 11/11 PASS；`npm run test:phase1` 10/10 PASS；`npm run build`／`npm run lint` PASS。Browser localhost 登入 reload／新 tab、tampered 401、network abort 保留／retry、logout reload 通過；delayed success response visual transition NOT_RUN。
- 尚待：最終 diff／敏感資料／Git status 核對及本機 Commit；完成後等待使用者人工驗收。
- 風險：localStorage bearer 可被 same-origin XSS 讀取；Token 7 日後過期但無 refresh/revoke，logout 只清本機副本；完整對局重連 Phase 4；AUD-12 High dependency blocker 未解。
- 禁止：Push、Merge、部署、正式 API／資料庫操作、Phase 2 其他重構。提交後停在人工驗收點。
