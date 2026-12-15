# AI_Work_Log 交接說明（QuizGo）

## V2.1 規格來源與目前 Phase

- V2.1 唯一權威規格為使用者提供的《QuizGo V2.1 — Stability & Security Update》Markdown；先前 PDF 中文擷取受阻歷史保留於 `WORK_LOG.md`，舊 PDF 不作為 V2.1 規格。
- 目前 Session：`qg-20261215-224148`；Phase 0 審查／測試基線完成後需由使用者驗收，確認前不可進入 Phase 1。
- 本版審查、計畫及基線結果：[`docs/v2.1/AUDIT.md`](../docs/v2.1/AUDIT.md)、[`IMPLEMENTATION_PLAN.md`](../docs/v2.1/IMPLEMENTATION_PLAN.md)、[`TEST_REPORT.md`](../docs/v2.1/TEST_REPORT.md)、[`KNOWN_ISSUES.md`](../docs/v2.1/KNOWN_ISSUES.md)。
- Phase 0 測試結果不得混淆：build／lint／SQLite smoke PASS；`npm audit` 2 high；既有 regression runner teardown FAIL；MSSQL adapter、Azure、`npm test` 與 Browser E2E NOT_RUN。詳見 `TEST_LOG.md`。

本目錄集中記錄 AI 依據《QuizGo 開發項目盤點》4 份 PDF 執行開發、SQLite 持久化、回歸測試與功能擴充之完整歷程。

## 目錄結構與用途

- `README.md`：交接規範、目前執行架構說明與後續接手指引。
- `TASKS.md`：對應「未完成項目」PDF 全部 16 項之逐項進度（依 P0 → P1 → P2 推進）。
- `DECISIONS.md`：對應「規格待確認」PDF 全部 9 項之決策紀錄與待團隊拍板事項（含「正式環境 MySQL 測試」調整為「正式環境 SQLite 持久化驗收」對照）。
- `TEST_REPORT.md`：對應「已完成項目」PDF 20 個模組與補完功能之全功能回歸測試報告（區分「已有程式」與「實測通過」，以及「建置 / API+Socket / 瀏覽器實測」）。
- `<日期>_<操作者>_<任務>.md`：各批次開發紀錄（Batch 1 ～ Batch 6）。

## 目前系統運行架構（已完成 Batch 1–6 盤點、修正與部署整理）

- **官方儲存庫**：`tuki0527/QuizGo`
- **運行環境**：Node.js v22 + TypeScript（開發 `npm run dev`；正式建置 `npm run build` 後執行 `npm start` 啟動 `dist/server.js`），監聽 `0.0.0.0:3000`。
- **資料庫持久化**：`src/db.ts` 採用 Node.js 內建 `node:sqlite`（`DatabaseSync`，啟用 WAL 模式），支援透過環境變數 `QUIZGO_SQLITE_PATH` 指定獨立或持久磁碟掛載路徑（預設專案根目錄 `quizgo.db`，並自動建立上層資料夾）。
  - 資料表：`app_meta`、`users`、`game_rooms`、`room_players`、`games`、`game_events`、`game_results`、`answer_records`。
- **後端入口**：`server.ts`（Express + Socket.IO，含 `https://tuki0527.github.io` 與 `ALLOWED_ORIGINS` 嚴格 Origin 白名單 CORS、`/health` 健康檢查、統一網頁路由）。
- **核心模組**：
  - `src/auth.ts`：SQLite 帳號註冊、登入、密碼雜湊（`bcryptjs`）與 HMAC-SHA256 Token 驗證（金鑰取自 `QUIZGO_SECRET_KEY` 或 SQLite `app_meta` 隨機金鑰）。
  - `src/roomManager.ts`：SQLite 房間建立、加入、選角互斥、準備鎖城、房主選城／轉交、房間逾時警告與解散回收。
  - `src/gameEngine.ts`：伺服器端權威對局引擎（回合、擲骰、問答、購地升級、過路費與半價變賣、8 角色技能、四城市特色事件敘述同步、搶答對決、神秘旅商、特殊卡、結算、再來一局、重啟殘局恢復）。
  - `src/gameData.ts` & `game_config.json`：單一來源 20 格四城市地圖、100 題（每城 25 題）含難度與解析題庫、四城市 13 個事件 × 各 3 種繁中在地敘述。
  - `src/store.ts`：`game_config.json` 載入與型別定義。
- **前端頁面與部署工具**：
  - `templates/index.html`（Three.js 3D 棋盤 + 動態 `API_BASE` 支援同源或 `?api=`／手動指定後端 + GitHub Pages 靜態入口引導 + 記憶體 Token 管理）。
  - `start_sqlite.bat`（Windows 本機開發一鍵啟動）、`render.yaml`、`Dockerfile`、`.env.example`。
- **舊 Python 路徑對應備註**：
  - `app.py` → `server.ts`
  - `db.py` + `schema.sql` → `src/db.ts`（SQLite）
  - `engine/auth.py` → `src/auth.ts`
  - `engine/room_manager.py` → `src/roomManager.ts`
  - `engine/game_engine.py` → `src/gameEngine.ts`
  - `engine/game_data.py` → `src/gameData.ts`

## 接手與驗證指令

- 型別與建置檢查：`npm run lint`（`tsc --noEmit`）、`npm run build`（輸出至 `dist/`）
- 開發伺服器啟動：`npm run dev`（Port 3000，Windows 可雙擊 `start_sqlite.bat`）
- 正式單一服務啟動：`npm run build && npm start`
- 全功能自動化回歸測試（使用獨立測試資料庫，不汙染正式 `quizgo.db`）：
  ```bash
  QUIZGO_SQLITE_PATH=/tmp/quizgo_persist_test/nested/quizgo_verify.db TEST_PORT=3101 npx tsx scripts/verify_all.ts
  ```

## 待團隊人工確認／驗收交接事項
1. `DECISIONS.md` 第二節所列 5 項「團隊決定」規格（對決獎勵與平手、連勝與資金獎勵、同分並列名次、15 分鐘軟上限、斷線政策）。
2. 公開環境部署與「公開網址實測通過」驗收（目前 `ais-pre` 公開端點為 404 待部署；待部署完成並驗證雙瀏覽器／跨裝置帳號與房間互見）。

## 永久 AI 開發規範

- 所有 AI Agent 必須先讀取根目錄 [`AGENTS.md`](../AGENTS.md)。
- GitHub Copilot 會透過 [`.github/copilot-instructions.md`](../.github/copilot-instructions.md)取得專案規範入口。
- 未來程式修改、終端機指令、測試、除錯、套件安裝、資料庫操作、Git 操作及技術決策均須即時追加至本目錄的工作紀錄。
- 本目錄既有歷史不得刪除、覆蓋或竄改。
