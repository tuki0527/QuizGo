# ISSUES

## ISSUE-001：起始資料夾不是 Git Repository

- Severity：Medium
- 問題描述：初始工作目錄 `C:\Users\jessi\Downloads\QuizGo-azure` 與巢狀目錄不是 Git Repository。
- Reproduction：執行 `git rev-parse --show-toplevel`，回傳 not a git repository。
- 錯誤訊息：`fatal: not a git repository (or any of the parent directories): .git`
- 可能原因：工作目標資料夾與實際 Repository 路徑分離或目錄為未初始化副本。
- 目前處理狀態：RESOLVED
- 修正方案：切換至已驗證的 `C:\Users\jessi\Downloads\QuizGo`，確認 remote 為 `tuki0527/QuizGo`。
- 驗證結果：已確認正確 Repository；未在錯誤資料夾執行任何修改。

## ISSUE-002：V2.1 Phase 0 規格來源未確認

- Severity：High（無法判定使用者要求的 Phase 0 工作範圍與驗收條件）
- 問題描述：Repository 中沒有明確標示 V2.1／Phase 0 的完整開發規格。四份 PDF 可讀部分屬既有 P0/P1/P2 項目／決策或其他課程需求；中文擷取不可靠。
- Reproduction：搜尋 Repository 的 `V2.1`、`Phase 0`、`Phase0`、`完整開發規格`；檢視 `public/assets/aistudio/*.pdf`。PDF Viewer 無文字輸出，Python 標準函式庫只能部分解碼且中文錯亂。
- 目前處理狀態：RESOLVED（2026-12-15 22:58:57 +08:00）；使用者已提供完整 V2.1 權威 Markdown 規格，明確舊 PDF 不作為本版本依據。
- 結果：解除 Phase 0 規格阻礙，依使用者明確的 Phase 0 範圍繼續；保留此前規格無法辨識及尚未執行功能修改／測試的歷史紀錄。

## V2.1 Phase 0 程式碼與測試問題

以下項目依 `docs/v2.1/AUDIT.md` 編號追蹤；證據、僅限本機的重現方式、修正方向及驗收條件皆以該報告為準。

| Audit ID | 優先級 | 狀態 | 摘要 | 預定階段 |
|---|---|---|---|---|
| AUD-01 | P0 | FIXED（隔離驗收 PASS） | 多人 REST 身分由 Token 推導，room/game 路由驗證會員。 | Phase 1 |
| AUD-02 | P0 | FIXED（隔離驗收 PASS） | Socket handshake Token、事件 membership 及頻道授權。 | Phase 1；多分頁重連屬 Phase 4 |
| AUD-03 | P0 | FIXED（resolver 測試 PASS） | Pages 正式 API 固定；override 僅限本機。 | Phase 1；正式部署 NOT_RUN |
| AUD-04 | P0 | FIXED（隔離驗收 PASS） | REST 不接受客戶端固定骰值，結果由伺服器決定。 | Phase 1 |
| AUD-05 | P1 | OPEN | 新註冊密碼下限弱，未見限流及表單防重複送出。 | Phase 2 |
| AUD-06 | P1 | OPEN | 房間開始條件未檢查玩家在線狀態。 | Phase 3 |
| AUD-07 | P1 | OPEN | 關鍵遊戲資料背景寫入，成功回應未保證持久化。 | Phase 6 |
| AUD-08 | P1 | OPEN | 多 Socket／分頁斷線可能誤判玩家 offline。 | Phase 3–4 |
| AUD-09 | P2 | OPEN | health 回應未實際驗證 DB readiness。 | Phase 5–7 |
| AUD-10 | P2 | FIXED（本機隔離／瀏覽器流程通過） | 有限效期 Bearer Token 持久化並由 `/api/auth/me` 驗證；XSS／server revoke／完整房間重連仍有限制。 | 本次授權 bugfix；完整房間重連仍屬 Phase 4 |
| AUD-11 | P2 | OPEN | API timeout、錯誤提示及非冪等重送處理不一致。 | Phase 5 |
| AUD-12 | P1 | OPEN／release blocker | `npm audit` 回報 2 high，修復需評估 `mssql` major upgrade。 | Phase 6 |
| AUD-13 | P2 | OPEN | 無 MSSQL Mock／adapter suite；本機 SQL adapter integration NOT_RUN。 | Phase 6、8 |
| AUD-14 | P2 | OPEN | 無版本化 schema migration／rollback runner。 | Phase 6（如需 schema 變更） |
| AUD-15 | P2 | OPEN | 未見獨立 PR／開發分支 CI test workflow。 | Phase 9 |
| AUD-16 | P2 | OPEN | Windows regression runner spawn／SQLite teardown 失敗，exit 1。 | Phase 8 |
| AUD-17 | P2 | OPEN（保密界線） | 靜態單人題庫無法保密；解說 API 未依作答狀態授權。 | Phase 1／產品政策 |

Azure SQL／正式 API 未測試，且未執行正式資料庫操作。Phase 0 的歷史測試結果見 `AI_Work_Log/TEST_LOG.md` 及 `docs/v2.1/TEST_REPORT.md`。

## ISSUE-003：登入後重新整理遺失登入狀態

- Severity：P1（登入流程可靠性；Token 持久化同時需控制 XSS／憑證失效風險）
- Session／Task：`qg-v21-session-persistence-20261216-215808`／`QG-V21-SESSION-PERSISTENCE`
- 問題描述：成功登入後重新整理或重新開啟頁面，使用者被要求重新登入。
- 根因證據：`templates/index.html` 將 `authToken` 初始化為空字串，只在記憶體內設定登入狀態；`restoreAuthSession()` 只在記憶體 Token 存在時呼叫 `/api/auth/me`。頁面重載會丟失此變數，因而不會驗證既有登入憑證。後端已有有限效期的簽章 Token 及 `/api/auth/me` 權威驗證端點。
- 修正前重現條件：於本機隔離環境登入，重新載入首頁；修正前頁面會直接顯示登入表單，沒有嘗試伺服器驗證。
- 影響：需重複登入；暫時網路失敗與無效憑證目前亦缺乏足夠明確的登入恢復狀態。
- 修正方向：持久化有限效期的 Bearer Token（不保存密碼或前端可信身份）；初始化先顯示驗證狀態，再向 `/api/auth/me` 驗證；401 才清除憑證並提示重新登入；暫時網路錯誤保留憑證且提供重試；登出清除憑證。
- 安全取捨：跨來源 HttpOnly Cookie 需處理第三方 Cookie 限制、credentialed CORS 及 CSRF；本次評估採用現有 Bearer/CORS 架構，須明確記錄 localStorage Token 可被同源 XSS 讀取的剩餘風險及有限 Token 到期時間。
- 驗收條件：本機隔離測試覆蓋登入後重載／重新開啟、有效 Token 復原伺服器 user、過期／竄改 Token 清除並提示、網路中斷保留 Token 且可重試、主動登出後重載不恢復；初始化期間不閃現登入表單。
- 修正及驗證：`templates/index.html` 登入成功保存有限效期 Bearer Token；重載先顯示 checking 再以 `/api/auth/me` 驗證，401 清除並提示，network／逾時／非 401 保留 Token 並提供 retry，logout 清除本機 Token。`npm run test:session` 11/11、`npm run test:phase1` 10/10、Build、Lint 均 PASS；本機瀏覽器 reload／新 tab／tampered／offline retry／logout reload 均通過。
- 目前處理狀態：RESOLVED（2026-12-16，本機隔離／瀏覽器驗證）；`docs/v2.1/TEST_REPORT.md` 記錄延遲成功回應視覺 transition NOT_RUN。
- 剩餘風險：localStorage Bearer Token 可被同源 XSS 讀取；Token 沿用 7 日 expiry，登出不做 server revoke；完整多人房間重連留 Phase 4。
