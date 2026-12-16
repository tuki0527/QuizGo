# QuizGo V2.1 — 已知問題與阻擋

本清單反映 Phase 0 基線；未完成修正／驗收的項目不得標為已解決。證據與本機驗收條件見 [`AUDIT.md`](./AUDIT.md)，Phase 順序見 [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)，實測結果見 [`TEST_REPORT.md`](./TEST_REPORT.md)。

| ID | 優先級 | 狀態 | 問題摘要 | 預定處理 |
|---|---|---|---|---|
| AUD-01 | P0 | FIXED — 本機隔離驗收 PASS | 多人 REST 僅接受 Token 身分，room/game 路由驗證會員。 | Phase 1；Browser E2E NOT_RUN |
| AUD-02 | P0 | FIXED — 本機隔離驗收 PASS | Socket 握手與 room membership 授權先於頻道訂閱。 | Phase 1；Browser 多分頁／過期重連留 Phase 4 |
| AUD-03 | P0 | FIXED — resolver 隔離驗收 PASS | Pages API 固定；自訂端點限定本機開發模式。 | Phase 1；未連正式服務 |
| AUD-04 | P0 | FIXED — 本機隔離驗收 PASS | REST 拒絕 `fixed_steps`，合法骰子由伺服器產生。 | Phase 1；正式部署 NOT_RUN |
| AUD-05 | P1 | OPEN | 新註冊密碼下限弱，未見登入／註冊限流及確認密碼／重複送出防護。 | Phase 2 |
| AUD-06 | P1 | OPEN | 房間開始條件未檢查全員在線狀態。 | Phase 3 |
| AUD-07 | P1 | OPEN | 關鍵遊戲資料背景寫入，成功回應未保證持久化完成。 | Phase 6 |
| AUD-08 | P1 | OPEN | 多 Socket／多分頁在線狀態可能因單一 socket disconnect 誤判。 | Phase 3–4 |
| AUD-09 | P2 | OPEN | `/health` 回報未實際探測資料庫 readiness。 | Phase 5–7 |
| AUD-10 | P2 | FIXED — 本機隔離／瀏覽器流程通過 | 有限效期 Bearer Token localStorage persistence；reload／新 tab 由 `/api/auth/me` 驗證。localStorage XSS、伺服器端 revoke 及完整對局重連仍有限制。 | 本次授權 bugfix；完整房間重連仍 Phase 4 |
| AUD-11 | P2 | OPEN | API timeout、錯誤轉譯、空 catch 及非冪等重送處理不一致。 | Phase 5 |
| AUD-12 | P1 | OPEN — release blocker | `mssql`／`tedious` 兩筆 High package findings（同 GHSA）；Tedious invalid TDS packet-size 可造成 Node event loop hang。Phase 1 重查 audit 建議 `mssql@12.8.5`（major）；未自動修復。 | Phase 6；先評估 patched `tedious@20.4.1` 解析相容性及 adapter |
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
- Phase 1 隔離測試已通過 10 組安全檢查及合法多人基本流程；Build/Lint 與既有 unit regression 通過。舊 `verify_all.ts` Live 段因匿名 REST／無 Token Socket client 尚未更新，未執行；Windows teardown EBUSY 為既有 runner 問題，程式只在 `finally` unlink 開啟的 DB，未呼叫 `closeDb()`，Phase 8 再修 runner。
- AUD-12 詳情：目前 lock 解析 `mssql@11.0.3`／`tedious@18.6.2`。npm audit 中 `mssql` direct 與 `tedious` transitive 兩筆 High 均關聯 GHSA-2mw9-3rwf-qwcg，影響 `tedious <=20.4.0`；畸形 server-sent TDS `PACKET_SIZE` 可使 OutgoingMessageStream 產生非前進分段並同步卡住 Node event loop，令該 Node process 的請求不可用。修補版 `tedious@20.4.1`；Phase 1 重查 npm audit 推薦 `mssql@12.8.5`（major），尚未評估 adapter 相容性或升級。真實資料庫未測試。

## Session Persistence Bugfix — 2026-12-16

- 已修正登入後重新整理／同源新 tab 無法恢復登入：登入成功保存有限效期 Bearer Token，重載時由 `/api/auth/me` 驗證伺服器 user。
- `npm run test:session`：11/11 檢查組 PASS；含隔離 SQLite auth API、有效／過期／竄改 token、前端狀態 restore、401 清除、network／503 保留及重試、logout/reload。
- `npm run test:phase1`：10/10 PASS，包含正常註冊／登入／多人建房／加入／開始／骰子回歸。最終 `npm run build`、`npm run lint` PASS。
- 本機瀏覽器：登入後 reload、新 tab 皆恢復；竄改憑證提示重新登入並清除；中斷 `/api/auth/me` 保留 Token、提供 retry 並成功恢復；登出後 reload 保持未登入。驗證 pending state 顯示 loading 且不顯示登入表單。
- 測試範圍僅 localhost 與獨立暫存 SQLite；正式 Pages／Azure／正式 DB 未測。Browser route harness 未完成 delayed success fixture，因此 delayed response 的整段 loading→authenticated 視覺連續性另標 NOT_RUN；timeout、pending loading snapshot 與正常 reload 已驗證。
- 剩餘安全限制：Bearer Token 在 `localStorage` 可被同源 XSS 讀取；Token 沿用 7 日有效期，logout 移除本機保存但不在伺服器撤銷已簽發 Token。無 refresh token。完整房間重連仍留 Phase 4。

## Phase 0 已解決的準備事項

- 原 `package-lock.json` 未同步 `package.json` 宣告的 `mssql` dependency；已在 Phase 0 僅更新 lockfile，並以 `npm ci --ignore-scripts` 驗證一致性。這不代表 dependency audit issue AUD-12 已解決。
- 先前 PDF 規格無法可靠辨識的阻塞已由使用者提供完整 Markdown 規格解除；歷史記錄保留在 [`AI_Work_Log/WORK_LOG.md`](../../AI_Work_Log/WORK_LOG.md)。
