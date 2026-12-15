# QuizGo V2.1 — 已知問題與阻擋

本清單反映 Phase 0 基線；未完成修正／驗收的項目不得標為已解決。證據與本機驗收條件見 [`AUDIT.md`](./AUDIT.md)，Phase 順序見 [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)，實測結果見 [`TEST_REPORT.md`](./TEST_REPORT.md)。

| ID | 優先級 | 狀態 | 問題摘要 | 預定處理 |
|---|---|---|---|---|
| AUD-01 | P0 | OPEN — release blocker | 多人 REST 身分可由請求提供，部分狀態讀取未驗成員資格。 | Phase 1 |
| AUD-02 | P0 | OPEN — release blocker | Socket handshake／房間訂閱缺少先驗身份與成員授權。 | Phase 1 |
| AUD-03 | P0 | OPEN — release blocker | GitHub Pages 正式 API 位址可由 query／window 設定覆蓋。 | Phase 1 |
| AUD-04 | P0 | OPEN — release blocker | 擲骰 API 接受客戶端指定結果參數，未見正式模式隔離。 | Phase 1 |
| AUD-05 | P1 | OPEN | 新註冊密碼下限弱，未見登入／註冊限流及確認密碼／重複送出防護。 | Phase 2 |
| AUD-06 | P1 | OPEN | 房間開始條件未檢查全員在線狀態。 | Phase 3 |
| AUD-07 | P1 | OPEN | 關鍵遊戲資料背景寫入，成功回應未保證持久化完成。 | Phase 6 |
| AUD-08 | P1 | OPEN | 多 Socket／多分頁在線狀態可能因單一 socket disconnect 誤判。 | Phase 3–4 |
| AUD-09 | P2 | OPEN | `/health` 回報未實際探測資料庫 readiness。 | Phase 5–7 |
| AUD-10 | P2 | OPEN | Token 僅存記憶體，重整／對局恢復 session 政策不完整。 | Phase 2–4 |
| AUD-11 | P2 | OPEN | API timeout、錯誤轉譯、空 catch 及非冪等重送處理不一致。 | Phase 5 |
| AUD-12 | P1 | OPEN — release blocker | `npm audit` 有 2 high；修正建議 `mssql@12.8.4` 為 major upgrade。 | Phase 6 |
| AUD-13 | P2 | OPEN | 缺少 MSSQL Mock／adapter 整合測試；本機 SQL 僅確認唯讀連線。 | Phase 6、8 |
| AUD-14 | P2 | OPEN | Schema 沒有版本化 migration／rollback runner。 | Phase 6（若需 schema 變更） |
| AUD-15 | P2 | OPEN | 未見 PR／開發分支 CI test workflow。 | Phase 9 |
| AUD-16 | P2 | OPEN | Windows regression runner spawn／SQLite teardown 失敗，整體 exit 1。 | Phase 8 |
| AUD-17 | P2 | OPEN（保密界線） | 靜態單人題庫無法保密；公開解說 API 未依遊戲作答狀態授權。 | Phase 1／產品政策 |

## 測試結果注意事項

- Phase 0 的 `npm run build`、`npm run lint`、clean `npm ci` 及隔離 SQLite HTTP smoke 通過。
- `npm audit` 有 2 high；未修復。
- `scripts/verify_all.ts` assertion 輸出完成不等同 suite 通過；runner 因 SQLite teardown `EBUSY` exit 1。
- 本機 SQL Server Express 可由 `sqlcmd` 唯讀連線；專案 MSSQL adapter 整合及 Azure SQL 均 `NOT_RUN`。
- Phase 0 沒有正式 API／資料庫測試，沒有 UI 截圖，沒有功能程式修改。

## Phase 0 已解決的準備事項

- 原 `package-lock.json` 未同步 `package.json` 宣告的 `mssql` dependency；已在 Phase 0 僅更新 lockfile，並以 `npm ci --ignore-scripts` 驗證一致性。這不代表 dependency audit issue AUD-12 已解決。
- 先前 PDF 規格無法可靠辨識的阻塞已由使用者提供完整 Markdown 規格解除；歷史記錄保留在 [`AI_Work_Log/WORK_LOG.md`](../../AI_Work_Log/WORK_LOG.md)。
