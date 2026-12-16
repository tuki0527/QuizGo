# QuizGo V2.1 — Phase 1–9 實作計畫

本計畫依 Phase 0 程式碼證據及使用者提供的 V2.1 規格制定。每 Phase 先完成該階段測試，再 build／回歸、更新 `AI_Work_Log/` 及本文件相關成果，最後在開發分支建立本機 commit。不得 Push、Merge main、正式部署或連正式資料庫。Phase 0 已獲使用者有條件驗收並授權 Phase 1；Phase 1 完成後停在人工驗收點，不自行開始 Phase 2。

## 順序與依賴

| 順序 | 階段 | 核心交付 | 依賴 |
|---|---|---|---|
| 1 | Phase 1 — 資安與遊戲公平性 | 正式 API 固定、多人 REST／Socket 授權、伺服器端骰子與遊戲結果 | Phase 0 驗收；完成後等待人工驗收 |
| 2 | Phase 2 — 帳號與表單 | 帳號政策、表單防呆、限流、Token/session 決策 | Phase 1 身分模型 |
| 3 | Phase 3 — 多人房間 | 狀態機、授權及競態防護、離線開始限制 | Phase 1、Phase 2 |
| 4 | Phase 4 — 斷線與恢復 | 連線狀態、Socket 重訂閱、遊戲 hydrate 與計時器恢復 | Phase 1–3 |
| 5 | Phase 5 — API 異常處理 | timeout、錯誤映射、冪等重試與 UI 狀態 | Phase 1–4 的 API／狀態契約 |
| 6 | Phase 6 — 資料一致性 | 可靠寫入、交易／冪等、MSSQL 依賴與 adapter 測試 | Phase 0 audit；Phase 3–5 狀態契約 |
| 7 | Phase 7 — UI/UX | 健康狀態、繁中提示、表單與響應式檢查 | Phase 1–5 的 UI/API 契約 |
| 8 | Phase 8 — 自動化與 E2E | 全回歸、兩個 Browser Context、跨平台 runner | 各 Phase 的功能穩定版本；測試自 Phase 1 起逐步累積 |
| 9 | Phase 9 — CI/CD 相容性 | Node 22 CI 測試 workflow、靜態產物與相容性檢查 | Phase 8 測試入口穩定 |

Phase 6 的資料層安全更新可在 Phase 1–5 期間先做相容性 spike，但在其獨立驗收前不改正式依賴版本。Phase 8 不是延後才開始寫測試；每一 Phase 都須同時新增／執行相應測試。Phase 9 不觸發部署 workflow。

## Phase 1 — 資安與遊戲公平性（P0）

- **工作：** 固定 GitHub Pages 正式 API，將自訂 API 設定限制於明確本機開發模式；以 Bearer Token 推導多人 REST 身分、逐路由檢查房間成員／房主／狀態；Socket handshake 驗證並先授權再加入 channel；離房、切房、登出及 Token 過期清除訂閱；生產骰子及遊戲結果由伺服器決定；檢查公開狀態欄位。
- **依賴：** Phase 0 審查確認；定義公開路由與多人受保護路由。
- **風險：** 舊客戶端以 `player_id` 呼叫 API；單人離線和正式 API resolver 共用前端程式；Socket 重連可能受新授權流程影響。
- **驗收：** 缺少／無效／非成員 Token 得到 401／403；合法玩家與房主仍正常；URL 覆蓋無效；正式骰子不接受客戶端指定結果；未授權 Socket 不訂閱；離線單人回歸通過。
- **阻礙／決策：** 規格要求多人保護路由驗證 Token；需明確區分本機單人離線與多人伺服器操作，不將匿名 multiplayer fallback 保留成授權旁路。
- **實際執行狀態：** `server.ts` REST/Socket 認證與 membership guard、Token 到期 disconnect、Pages resolver／health UI、server-owned dice 已實作；`scripts/phase1_security.mjs` 十組隔離檢查及 legacy unit regression 通過；build/lint 通過。AUD-12 high dependency findings 未改，屬後續 release blocker；AUD-16 舊 Live runner teardown 及其 auth client 相容性留待 Phase 8。完整結果見 [`TEST_REPORT.md`](./TEST_REPORT.md)。

## Phase 2 — 帳號與表單（P0/P1）

- **工作：** 新帳號 3–24 字元與格式正規化；新密碼最低 8 字元（評估 12 字元建議）、bcrypt 位元組限制且不默默截斷；既有短密碼仍可登入；確認密碼、顯示／隱藏、即時提示、請求鎖定與後端輸入驗證；登入／註冊限流；Token 到期、登出、重整恢復與多分頁政策。
- **依賴：** Phase 1 身分與錯誤碼；不破壞現有會員格式。
- **風險：** 大小寫正規化造成既有帳號衝突；跨來源 Cookie／第三方 Cookie 限制；bcrypt 長密碼處理與既有 hash 相容性。
- **驗收：** 新舊帳號相容；不合法輸入、確認不符、重複註冊及重複送出正確拒絕；限流 429；401／過期 session 明確；不洩漏密碼或 Token。
- **阻礙／決策：** session 儲存採短期記憶體 Bearer、Cookie 或混合方案，須先比較 GitHub Pages 與 Azure 跨來源部署限制；不得未評估即持久化長效 Token 至 localStorage。

## Phase 3 — 多人房間（P1）

- **工作：** 定義房間狀態及允許轉換；防止重複建立／加入、非法房號、滿員／已開始、同帳號跨房及角色衝突；準備／房主開始／全員在線規則；處理競態、邀請期限、房主離開、解散與離房政策。
- **依賴：** Phase 1 成員授權及 Phase 2 session 身分。
- **風險：** 現有閒置解散與房主轉交可能依賴現行狀態轉換；修改需保持既有房間流程。
- **驗收：** 兩位合法玩家完成建房→加入→選角→準備→開始；非法狀態遭後端拒絕且錯誤可理解；並行建立／加入不產生重複資料。
- **阻礙／決策：** 明確定義同一帳號跨房、離房與房主離開政策；如涉及 schema unique／migration，先由 Phase 6 評估。

## Phase 4 — 斷線與恢復（P1）

- **工作：** 建立 Connecting／Connected／Disconnected／Reconnecting／Failed 呈現；有限重試與手動重連；驗證 session／成員後重新訂閱並 hydrate 最新狀態；使用 seq/version 排除舊事件；處理多 Socket 在線、房主寬限、玩家暫離、回合逾時、重啟恢復及單次結算。
- **依賴：** Phase 1 Socket 認證、Phase 2 session、Phase 3 房間生命週期。
- **風險：** 不可建立與既有計時器競爭的第二套計時器；事件版本與目前狀態尚需確認。
- **驗收：** 兩個獨立瀏覽器情境完成斷線、重連、重整、伺服器重啟及獎勵／歷史一致性檢查；無重複事件、結算或計時。
- **阻礙／決策：** 房主短暫離線建議 30 秒寬限，需依目前房間規則驗證後才採用；離線託管／棄權需明確玩法政策。

## Phase 5 — API 異常處理（P1/P2）

- **工作：** 統一 fetch/API 錯誤映射、timeout、loading、HTML／非 JSON、網路錯誤、401／429；修補空 catch；重大操作建立 in-flight lock、operation ID／冪等及失敗後狀態同步；一般錯誤使用繁中提示／Toast。
- **依賴：** Phase 1–4 定義之狀態、錯誤碼及授權行為。
- **風險：** timeout 後伺服器可能已完成交易；不可直接重送扣款、得分及結算操作。
- **驗收：** 本機模擬 400／401／403／404／409／410／429／500／503、非 JSON 及 timeout；提示正確且重送不重複造成效果。
- **阻礙／決策：** 每種非冪等操作需定義可安全查詢的狀態確認方式及冪等鍵保存範圍。

## Phase 6 — 資料一致性（P0/P1）

- **工作：** 區分 SQLite／MSSQL 行為與交易；檢查參數化、NULL、identity、日期、大小寫、長度及 unique；關鍵寫入可靠完成後才成功回應；有限重試、錯誤可見、佇列監控及 graceful shutdown；評估 Basic 5 DTU 負載；建立需用 schema 變更的 migration；更新存在 high audit findings 的 `mssql` 依賴並驗證相容性。
- **依賴：** Phase 0 DB audit、Phase 3–5 的遊戲狀態契約。依賴升級可先建立獨立分支內測試變更，但需通過 Phase 6 gate 才算完成。
- **風險：** Phase 0 audit 曾建議 `mssql@12.8.4`；Phase 1 重查建議 `mssql@12.8.5`，均為 major upgrade；Tedious 修補版為 `20.4.1`。Azure SQL 未授權測試。不可把 mock 當真實 SQL 測試，也不可對正式 DB 執行 migration。
- **驗收：** SQLite 真實交易／rollback／持久化／注入失敗及重啟恢復；MSSQL Mock 與可選本機 SQL 整合分開報告；更新依賴後 Node 22 build、audit、`npm ci` 與 adapter 行為通過；critical write 不產生重複效果。
- **阻礙／決策：** 本機目前有 SQL Server Express，但應用程式未設定隔離測試 DB／登入；需先建立安全 fixture／mock，不能借用正式 Azure 憑證。任何正式 migration 需另取得明確授權。

## Phase 7 — UI/UX（P2）

- **工作：** 保留繁體中文、3D 棋盤、既有玩法、動畫及活潑桌遊風格；移除正式頁面 API URL 更換；顯示經驗證的健康狀態；一致化 Toast、Loading、Confirm、Error、Network Banner、Empty／Disabled 狀態；完成登入防呆與合理過場。
- **依賴：** Phase 1–5 的 API／session／錯誤契約。
- **風險：** 不為顯示健康狀態而頻繁探測 Basic DB；不新增一般操作的多餘確認。
- **驗收：** 1920×1080、1366×768、平板、手機直／橫向及縮放檢視；按鈕、Modal、觸控、鍵盤均可用，狀態不只靠顏色表達；提供實際截圖，無法執行時標 `NOT_RUN`。
- **阻礙／決策：** 若無 Browser／裝置環境，需列出未測 viewport，不以靜態 build 代替視覺驗收。

## Phase 8 — 自動化與 E2E

- **工作：** 修復現有 `verify_all.ts` 的 Windows spawn／SQLite teardown；沿用現有測試方式，只有缺口成立才加入最小依賴；涵蓋帳號、房間、遊戲、網路、DB、安全及至少兩個 Browser Context 的完整流程。
- **依賴：** 各 Phase 的可測試 API／狀態契約；測試由 Phase 1 起逐階段擴充。
- **風險：** 不因環境問題刪測試或降低門檻；Mock、SQLite、MSSQL 真實整合及瀏覽器 E2E 分開統計。
- **驗收：** A–G 測試矩陣有實際 PASS／FAIL／NOT_RUN；至少兩個獨立 Browser Context 覆蓋登入至結算及歷史／統計；保留實際結果與截圖；runner 在 Windows／CI 退出碼正確。
- **阻礙／決策：** UI／瀏覽器 E2E 是否需 Playwright，待盤點現有工具後決定，避免重複依賴。

## Phase 9 — CI/CD 相容性

- **工作：** Node 22 CI build／lint／測試 workflow；確認 Pages 靜態路徑及 Azure 產物相容；審核 trigger、依賴鎖檔與 API 前後端相容；列出需管理員設定而不自行更改的保護規則。
- **依賴：** Phase 8 穩定測試命令；與部署 workflow 分離。
- **風險：** 不修改既有正式 workflow 的權限／Secrets／OIDC；前後端獨立發布可能版本不一致。
- **驗收：** 安全 CI 在 PR／開發分支執行 build／測試，不部署；Node 22 `npm ci` 可重現；前後端 API contract 向後相容。未執行正式部署即不得宣稱部署驗證成功。
- **阻礙／決策：** 若需 branch protection 或組織層級 secrets，列為管理員工作，不自行變更。

## Phase Gate 與發布阻擋

1. Phase 0 人工驗收前不開始 Phase 1。
2. Phase 1 的四項 P0（REST 身分、Socket 授權、正式 API 固定、伺服器骰子）全部驗收前不得發布。
3. P1 身分、房間、重要寫入及高風險依賴問題須有修正與可重現測試；未完成要標示 release blocker。
4. 所有 Phase 的實際測試結果、NOT_RUN 原因、風險及 commit hash 持續更新至 `AI_Work_Log/`。
5. 不進行 Push、Merge、正式部署、正式資料庫操作或未授權 Azure 資源變更。
