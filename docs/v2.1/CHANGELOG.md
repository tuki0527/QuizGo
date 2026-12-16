# QuizGo V2.1 變更紀錄

## Phase 1 — 安全與遊戲公平性（2026-12-16）

- 多人 REST 建房／加入／房間與遊戲端點要求有效 Bearer Token；玩家身份從 Token 推導，room/game 讀取與操作先檢查房間成員。
- Socket.IO handshake 驗證 Token，加入頻道前檢查 membership，拒絕玩家身份冒用；Token 到期 disconnect，登出／切換 session 關閉前端舊連線。
- GitHub Pages 固定使用可信任正式 API，忽略 query、window 與 localStorage 覆寫；自訂 API 輸入限制在本機開發模式，增加連線健康狀態及重試入口。
- 多人擲骰 API 拒絕 `fixed_steps`；固定骰子引擎 hook 僅在 `NODE_ENV=test` 且明確設定 `QUIZGO_ENABLE_TEST_DICE=1` 時可用。
- 新增 `npm run test:phase1` 隔離 HTTP／Socket.IO 安全驗收；Node.js 22 build、lint 及 legacy unit regression 均通過。
- 未修改 `mssql`／`tedious` 依賴；2 個 High audit findings 保持 release blocker，待評估 major upgrade 相容性。未連正式 API、Azure SQL，未部署。
