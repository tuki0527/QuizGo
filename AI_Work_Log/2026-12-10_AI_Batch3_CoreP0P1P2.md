# 2026-12-10 AI Batch 3：P0 / P1 / P2 核心開發與缺口修補

- **操作者**：AI 開發引擎
- **任務目標**：依優先級 P0 → P1 → P2 完成「未完成項目」全部開發項目並對照「規格待確認」PDF 統整差異。

## 實際操作與異動檔案
1. **`/game_config.json`、`src/gameData.ts`（P0 棋盤與經濟一致性）**：
   - 統一四座城市固定 20 格棋盤（`s` 起點、`c` 地產領地、`e` 城市事件、`f` 機會命運於第 5 與第 15 格）。
   - `src/gameData.ts` 的 `CITY_LAYOUTS` 改由 `loadGameConfig()` 單一來源動態建立。
   - `/api/config` 完整輸出 `economy`、`base_price`、`toll_mul` 與 `tiles`。
2. **`/src/gameData.ts`、`src/gameEngine.ts`、`/server.ts`（P1 題庫擴充至 100 題＋難度與解析）**：
   - `QUESTION_BANK` 擴充至四城市各 25 題、共 **100 題不重複題目**，每題皆附 `difficulty`（`easy`/`medium`/`hard`）與繁體中文 `explanation`。
   - 新增 `GET /api/questions/meta`（僅回傳難度，不洩漏答案與解析）與 `POST /api/questions/explanation`（供單人練習答題後查詢解說）。
   - 多人對局 `getPublicState` 嚴格遮罩作答前之 `correct_index` 與 `explanation`，作答或對決結算後才隨 `last_action` 回傳正解與解析。
   - 補強 `submitDuelAnswer` 重複作答回傳 `409` 錯誤拒絕。
3. **`/server.ts`、`/templates/index.html`（P1 重連修復＋單人同步＋P2 個人戰績）**：
   - 修正 `templates/index.html` `restoreAuthSession()` 原誤寫 `joinSocketRoom` 之 `ReferenceError` 缺陷為 `joinSocketChannel(roomCode)`。
   - 同步單人練習模式 `CITIES[].tag`、`CARDS`（`免稅護盾卡`、`知識加倍卡`、`地產搶奪卡`）、`COST`/`TOLL` 計算公式及 `snatch` 搶奪最低階領地規則。
   - 新增 `GET /api/me/history`（讀取 `game_results` + `games` + `game_rooms`）與 `GET /api/me/stats`（彙總 `answer_records` 總題數、正確率、各城市與各難度表現、對決統計）。
   - 於首頁與大廳新增「📊 個人戰績中心」視窗（分頁切換「📈 答題統計」與「🏆 歷史對局」）。
   - 補強單人與多人答錯／對決結束後之知識解析呈現與各階段 API 錯誤防護。

## 驗證結果
- `tsc --noEmit`（`npm run lint`）與 `npm run build` 編譯全數通過，0 錯誤。

## 下一步
- 執行 Batch 4：全功能與 20 模組自動化端對端回歸測試。
