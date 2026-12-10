# 2026-12-10 AI Batch 4：P0–P2 與 20 模組全功能回歸測試

- **操作者**：AI 開發引擎
- **任務目標**：建立自動化端對端測試腳本驗證全部 20 個「已完成項目」模組與本次補完功能。

## 實際操作與異動檔案
- 新增測試腳本：`/scripts/verify_all.ts`
- 使用獨立測試資料庫 `QUIZGO_SQLITE_PATH=/tmp/quizgo_verify.db` 與獨立伺服器行程組（埠 `3101`）執行完整整合驗證。

## 實測覆蓋項目與結果
1. **[建置／靜態檢查]**：
   - `npm run build` 與 `tsc --noEmit` 通過。
   - 以 `node:vm` 檢查 `/templates/index.html` 全部內嵌 `<script>` 語法無誤，且確認移除 `joinSocketRoom` 錯誤呼叫。
2. **[規則與資料驗證]**：
   - 四座城市 × 20 格、`game_config.json` ≡ `CITY_LAYOUTS` ≡ `/api/config`。
   - `QUESTION_BANK` 100 題（25×4）0 重複題、難度與解析完整；`getPublicState` 與 `/api/questions/meta` 不洩漏答案。
   - 8 位角色主動／被動技能、3 種道具卡（含無目標失敗與搶最低階領地）、4 座城市事件（選擇/即時/位移/回起點）、強制半價賣地償還過路費、知識對決全部邊界（雙對比速度、單對、雙錯、單逾時、雙逾時自動結算）全數通過。
3. **[API + Socket.IO + 重啟恢復 E2E]**：
   - 完整跑完 **2 人場（8 輪）** 與 **4 人場（8 輪）** 對局，包含註冊、登入、重複/錯密碼阻擋、建房、加入、滿房 403 阻擋、無效房號 404、選角互斥 409、準備鎖城 409、非房主開局 403、回合權限 403、對決重答 409、斷線房主轉交通知、`rematch` 重置狀態。
   - **2 人局第 4 輪中途強殺伺服器並重啟**：`/api/auth/me` 與 Socket.IO `join_room_channel` 成功恢復殘局並繼續打完結算；重啟後查驗 `/api/me/history`（2 場）與 `/api/me/stats`，並直接檢查 SQLite 寫入 `game_results=6` 筆、`answer_records=53` 筆。
4. **[本機預覽伺服器驗證]**：
   - 預覽伺服器 `http://127.0.0.1:3000` 回應 `200 OK`，`/api/config` 與 `/api/questions/meta` 正常。

## 下一步
- 依指示執行 Batch 5：新增「待新增項目」之 **四座城市的特色事件敘述**（不改變原有獎勵、機率與數值），並重新執行完整回歸驗證與更新最終測試報告。
