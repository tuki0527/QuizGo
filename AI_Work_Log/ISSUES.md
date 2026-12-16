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
| AUD-10 | P2 | OPEN | Token/session 重整與對局恢復政策不完整。 | Phase 2–4 |
| AUD-11 | P2 | OPEN | API timeout、錯誤提示及非冪等重送處理不一致。 | Phase 5 |
| AUD-12 | P1 | OPEN／release blocker | `npm audit` 回報 2 high，修復需評估 `mssql` major upgrade。 | Phase 6 |
| AUD-13 | P2 | OPEN | 無 MSSQL Mock／adapter suite；本機 SQL adapter integration NOT_RUN。 | Phase 6、8 |
| AUD-14 | P2 | OPEN | 無版本化 schema migration／rollback runner。 | Phase 6（如需 schema 變更） |
| AUD-15 | P2 | OPEN | 未見獨立 PR／開發分支 CI test workflow。 | Phase 9 |
| AUD-16 | P2 | OPEN | Windows regression runner spawn／SQLite teardown 失敗，exit 1。 | Phase 8 |
| AUD-17 | P2 | OPEN（保密界線） | 靜態單人題庫無法保密；解說 API 未依作答狀態授權。 | Phase 1／產品政策 |

Azure SQL／正式 API 未測試，且未執行正式資料庫操作。Phase 0 的歷史測試結果見 `AI_Work_Log/TEST_LOG.md` 及 `docs/v2.1/TEST_REPORT.md`。
