# 2026-12-10 AI Batch 5：待新增功能「四座城市的特色事件敘述」與最終總驗收

- **操作者**：AI 開發引擎
- **任務目標**：在核心功能與 20 模組回歸測試全部通過後，實作「待新增項目」PDF 之「AI 事件敘述（四座城市的特色事件敘述）」，並維持既有遊戲數值、獎勵與機率不變。

## 實際操作與異動檔案
1. **`/src/gameData.ts`**：
   - 擴充 `CityEvent` 介面加入 `narratives: string[]` 欄位，為臺北、臺中、臺南、花蓮四座城市共 13 個城市事件各預先撰寫 **3 種具在地地景與生活氣息的繁體中文故事敘述**（共 39 則，皆經人工審定並存入靜態資料，不依賴執行期外部 AI API）。
   - 新增純函式 `pickEventNarrative(ev)` 供事件觸發時挑選當次敘述；所有既有 `cost`、`coin_delta`、`score_delta`、`gamble` 與 `delta` 數值完全維持不變。
2. **`/src/gameEngine.ts`**：
   - 於 `rollDice` 踩到城市事件格（`tile.t === 'e'`）時由伺服器端呼叫 `pickEventNarrative(ev)` 選定單一敘述，寫入 `pending_event.desc`、`pending_displacement.desc`、`last_action.desc` 與 `game_events` 紀錄，確保同一場對局中的所有連線玩家看到完全一致的事件敘述。
3. **`/server.ts`**：
   - `/api/config` 同步輸出各城市事件與 `narratives` 清單供檢視。
4. **`/templates/index.html`**：
   - 單人練習模式 `CITIES[0..3].events` 同步補齊對應 `narratives` 並於 `handleCityEvent` 隨機呈現；多人模式於 `wait_roll` 狀態列同步顯示 `event_result` 之 `desc`。
5. **`/scripts/verify_all.ts`**：
   - 新增測試斷言：驗證 4 城市 13 個事件各有 ≥ 3 種不重複敘述；驗證 3 人開局支援；驗證 `RoomManager.tickTimers()` 單人倒數／9 分鐘警告／10 分鐘解散；驗證雙 Socket.IO 玩家於臺北踩中事件格時，兩端收到完全相同的事件敘述字串。

## 實測結果
- `QUIZGO_SQLITE_PATH=/tmp/quizgo_verify.db TEST_PORT=3101 npx tsx scripts/verify_all.ts`：全數通過（`game_results=6, answer_records=43`）。
- `npm run build` 與 `npm run lint`：通過（0 錯誤）。
- 本機預覽伺服器（`http://127.0.0.1:3000`）：重新啟動並回應 `200 OK`。

## 後續交接事項
1. 請團隊依 `AI_Work_Log/DECISIONS.md` 第二節確認 5 項遊戲規則定稿（對決獎勵與平手、連勝獎金、同分並列、15 分鐘軟上限、斷線政策）。
2. 請於正式部署環境進行 SQLite 持久化與雙瀏覽器實際遊玩視覺驗收。
