# QuizGo V2.1 變更紀錄

## Session Persistence Bugfix — 2026-12-16

- 登入成功後保存伺服器簽發的有限效期 Bearer Token；頁面重載及同源新 tab 先顯示登入驗證狀態，再以 `/api/auth/me` 恢復伺服器確認的 user。
- 401／過期或竄改憑證會清除保存值並提示重新登入；網路、逾時及非 401 錯誤保留 Token，顯示可重試狀態。
- 主動登出清除本機 Token；若瀏覽器拒絕清除，保留目前登入狀態並明確提示，避免呈現成功登出。
- 新增 `scripts/session_persistence.mjs`／`npm run test:session`；隔離 SQLite 測試 11/11 PASS。`npm run test:phase1` 10/10 PASS；Build/Lint PASS；本機 UI reload／新 tab／失效／網路／logout 回歸通過。
- 安全取捨：不保存密碼或 user profile；沿用 7 日簽章 Token 及現有 Bearer/CORS。localStorage Token 遭同源 XSS 仍可讀取，登出不構成伺服器端 Token revoke；完整多人房間重連仍屬 Phase 4。未連正式 API／Azure／正式 DB，未部署。

## Phase 1 — 安全與遊戲公平性（2026-12-16）

- 多人 REST 建房／加入／房間與遊戲端點要求有效 Bearer Token；玩家身份從 Token 推導，room/game 讀取與操作先檢查房間成員。
- Socket.IO handshake 驗證 Token，加入頻道前檢查 membership，拒絕玩家身份冒用；Token 到期 disconnect，登出／切換 session 關閉前端舊連線。
- GitHub Pages 固定使用可信任正式 API，忽略 query、window 與 localStorage 覆寫；自訂 API 輸入限制在本機開發模式，增加連線健康狀態及重試入口。
- 多人擲骰 API 拒絕 `fixed_steps`；固定骰子引擎 hook 僅在 `NODE_ENV=test` 且明確設定 `QUIZGO_ENABLE_TEST_DICE=1` 時可用。
- 新增 `npm run test:phase1` 隔離 HTTP／Socket.IO 安全驗收；Node.js 22 build、lint 及 legacy unit regression 均通過。
- 未修改 `mssql`／`tedious` 依賴；2 個 High audit findings 保持 release blocker，待評估 major upgrade 相容性。未連正式 API、Azure SQL，未部署。
