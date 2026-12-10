# 工作日誌：2026-12-10｜AI｜Batch 1：建立 AI_Work_Log、盤點現況與規劃 SQLite + P0

## 一、實際操作內容
1. 依指示於專案根目錄建立 `AI_Work_Log/`，並完成初始化：
   - `AI_Work_Log/README.md`（架構對照與交接規範）
   - `AI_Work_Log/TASKS.md`（未完成項目 16 項逐項列管，P0 → P1 → P2）
   - `AI_Work_Log/DECISIONS.md`（規格待確認 9 項＋MySQL→SQLite 調整對照）
   - `AI_Work_Log/TEST_REPORT.md`（已完成項目 20 模組回歸清單）
2. 檢查現行程式入口與資料流：
   - 目前伺服器入口為 `server.ts`（Express + Socket.IO，Port 3000），前端為 `templates/index.html`。
   - 確認環境為 Node.js v22.23.5，內建 `node:sqlite`（`DatabaseSync`）可於無原生編譯工具的環境直接運作伺服器端 SQLite 檔案資料庫。
3. 盤點第一批 P0 關鍵缺口：
   - `src/store.ts` 目前為純記憶體 `Map/Array`，尚未持久化至 SQLite，需遷移為 `node:sqlite` 並建立完整資料表（`users`, `game_rooms`, `room_players`, `games`, `game_events`, `game_results`, `answer_records`）。
   - **P0 棋盤資料一致性**：`game_config.json` 的 `cities[].tiles` 與 `src/gameData.ts` / `templates/index.html` 的 `layout`（含 `f` 機會命運格）不一致，需統一為單一權威定義並由 `/api/config` 同步提供給前後端。
   - **P0 領地價格與經濟規則**：`templates/index.html` 單人練習模式中的 `COST` / `TOLL` / `CARDS` 說明與後端 `game_config.json` / `src/gameEngine.ts` 不一致（例如單人版寫答對原價購地、搶奪卡搶 40 幣；多人版採答對 8 折購地、升級 0.4/0.7 倍、固定過路費 10/20/40、搶奪卡搶最低階領地），需檢查並統一。
   - **斷線重連小 bug 發現**：`templates/index.html` 第 6063 行在自動重連時呼叫了不存在的 `joinSocketRoom(roomCode)`（正確函式名為 `joinSocketChannel(roomCode)`），列入 P1 斷線與重新連線修正。

## 二、異動檔案
- 新增 `AI_Work_Log/README.md`
- 新增 `AI_Work_Log/TASKS.md`
- 新增 `AI_Work_Log/DECISIONS.md`
- 新增 `AI_Work_Log/TEST_REPORT.md`
- 新增 `AI_Work_Log/2026-12-10_AI_Batch1_InitAndSQLite.md`

## 三、測試結果
- 已確認 `node:sqlite` (`DatabaseSync`) 於目前執行環境可正常建立資料表與讀寫查詢。

## 四、下一步
1. 實作 `src/db.ts`（`node:sqlite` 伺服器端 SQLite 初始化與資料存取），將 `src/auth.ts`、`src/roomManager.ts`、`src/gameEngine.ts` 全面接上 SQLite 持久化（支援 `QUIZGO_SQLITE_PATH` 環境變數以供獨立測試資料庫驗證）。
2. 完成 P0「棋盤資料一致性」與「領地價格與經濟規則」修正，並撰寫獨立腳本驗證 SQLite 持久化與重啟恢復。
