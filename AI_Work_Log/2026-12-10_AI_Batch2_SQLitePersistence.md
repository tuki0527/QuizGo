# Batch 2 工作紀錄：後端全面遷移至 SQLite 持久化與重啟恢復驗證

- **日期**：2026-12-10
- **操作者**：AI 開發助手
- **任務項目**：將房間大廳與對局引擎從記憶體遷移至伺服器端 `node:sqlite`（`src/db.ts`），完成重啟恢復驗證。

## 實際操作與異動檔案
1. `src/roomManager.ts`
   - 移除 `memoryStore` 依賴，改為所有房間建立、加入、選角、準備、換城、離線房主轉交、開始遊戲與閒置倒數均直接讀寫 SQLite `game_rooms` 與 `room_players` 表。
   - 新增 `markPlayerOnline`，並於 `startGame` 使用 `BEGIN IMMEDIATE` 交易寫入 `games` 表。
2. `src/gameEngine.ts`
   - 移除 `memoryStore` 依賴，對局進度每一步均持久化至 SQLite `games.state_json` 與 `game_events` 表。
   - 答題與搶答對決即時寫入 `answer_records` 表；結算寫入 `game_results`（防重複寫入）。
   - `findActiveGameForPlayer` 與 `processTimeouts` 改由查詢 SQLite 進行中對局，確保伺服器重啟後仍能恢復與繼續執行倒數。
   - `rematch` 同步將 SQLite `game_rooms.room_status` 重設為 `waiting` 並清除所有成員 `is_ready`。
3. `server.ts`
   - 啟動時呼叫 `initDb()`；Socket `join_room_channel` 時自動恢復玩家在線狀態並於遊戲進行中同步補送最新 `game_state`。

## 測試結果
- `compile_applet`（`npm run build` / `tsc`）：通過。
- `lint_applet`（`tsc --noEmit`）：通過。
- 隔離測試資料庫驗證（`QUIZGO_SQLITE_PATH=/tmp/quizgo_batch2_test.db`）：
  - Process 1：註冊 2 名玩家 → 建房 → 加入 → 選角 → 準備 → 開局 → 擲骰（臺南市第 1 格）→ 關閉行程。
  - Process 2（模擬伺服器重啟）：以同帳號登入 → `findActiveGameForPlayer` 成功找回對局與 `seq=2` → 作答正確寫入 `answer_records` → 買下 Lv.1 地標寫入 `games.state_json`。

## 下一步
- 執行 Batch 3（P0 全數 5 項）：統一 `game_config.json`、`src/gameData.ts` 與前端 `templates/index.html` 的 20 格棋盤與經濟公式；補強對決重複答題拒絕；執行 2 人／4 人完整端對端與權限測試。
