# AI_Work_Log 交接說明（QuizGo）

本目錄集中記錄 AI 依據《QuizGo 開發項目盤點》4 份 PDF 執行開發、SQLite 持久化、回歸測試與功能擴充之完整歷程。

## 目錄結構與用途

- `README.md`：交接規範、目前執行架構說明與後續接手指引。
- `TASKS.md`：對應「未完成項目」PDF 全部 16 項之逐項進度（依 P0 → P1 → P2 推進）。
- `DECISIONS.md`：對應「規格待確認」PDF 全部 9 項之決策紀錄與待團隊拍板事項（含「正式環境 MySQL 測試」調整為「正式環境 SQLite 持久化驗收」對照）。
- `TEST_REPORT.md`：對應「已完成項目」PDF 20 個模組與補完功能之全功能回歸測試報告（區分「已有程式」與「實測通過」，以及「建置 / API+Socket / 瀏覽器實測」）。
- `<日期>_<操作者>_<任務>.md`：各批次開發紀錄（Batch 1 ～ Batch 5）。

## 目前系統運行架構（已完成 Batch 1–5 盤點與實作）

- **運行環境**：Node.js v22 + TypeScript（`tsx server.ts`），監聽 `0.0.0.0:3000`。
- **資料庫持久化**：`src/db.ts` 採用 Node.js 內建 `node:sqlite`（`DatabaseSync`，啟用 WAL 模式），支援透過環境變數 `QUIZGO_SQLITE_PATH` 指定獨立資料庫路徑（預設專案根目錄 `quizgo.db`）。
  - 資料表：`users`、`game_rooms`、`room_players`、`games`、`game_events`、`game_results`、`answer_records`。
- **後端入口**：`server.ts`（Express + Socket.IO）。
- **核心模組**：
  - `src/auth.ts`：SQLite 帳號註冊、登入、密碼雜湊（`bcryptjs`）與 HMAC-SHA256 Token 驗證。
  - `src/roomManager.ts`：SQLite 房間建立、加入、選角互斥、準備鎖城、房主選城／轉交、房間逾時警告與解散回收。
  - `src/gameEngine.ts`：伺服器端權威對局引擎（回合、擲骰、問答、購地升級、過路費與半價變賣、8 角色技能、四城市特色事件敘述同步、搶答對決、神秘旅商、特殊卡、結算、再來一局、重啟殘局恢復）。
  - `src/gameData.ts` & `game_config.json`：單一來源 20 格四城市地圖、100 題（每城 25 題）含難度與解析題庫、四城市 13 個事件 × 各 3 種繁中在地敘述。
  - `src/store.ts`：`game_config.json` 載入與型別定義。
- **前端頁面**：`templates/index.html`（Three.js 3D 棋盤 + Socket.IO 客戶端 + 個人戰績中心統計／歷史查詢視窗 + 單人練習／多人連線 UI）。
- **舊 Python 路徑對應備註**：
  - `app.py` → `server.ts`
  - `db.py` + `schema.sql` → `src/db.ts`（SQLite）
  - `engine/auth.py` → `src/auth.ts`
  - `engine/room_manager.py` → `src/roomManager.ts`
  - `engine/game_engine.py` → `src/gameEngine.ts`
  - `engine/game_data.py` → `src/gameData.ts`

## 接手與驗證指令

- 型別與建置檢查：`npm run lint`（`tsc --noEmit`）、`npm run build`
- 開發伺服器啟動：`npm run dev`（Port 3000）
- 全功能自動化回歸測試（使用獨立測試資料庫，不汙染正式 `quizgo.db`）：
  ```bash
  QUIZGO_SQLITE_PATH=/tmp/quizgo_verify.db TEST_PORT=3101 npx tsx scripts/verify_all.ts
  ```

## 待團隊人工確認／驗收交接事項
1. `DECISIONS.md` 第二節所列 5 項「團隊決定」規格（對決獎勵與平手、連勝與資金獎勵、同分並列名次、15 分鐘軟上限、斷線政策）。
2. 正式部署環境 SQLite 持久化驗收，以及實際雙瀏覽器（Chrome/Edge/Safari）視覺操作驗收（本容器無安裝無頭瀏覽器）。
