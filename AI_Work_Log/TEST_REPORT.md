# 全功能回歸測試報告（TEST_REPORT）

> 區分原則：
> - **已有程式** vs **實測通過**：所有模組皆經由實際建置與自動化測試腳本驗證後才標記為「實測通過」。
> - 測試類型區分：**[建置]**（`npm run build` / `tsc --noEmit`）、**[API/Socket]**（真實 HTTP + Engine.IO/Socket.IO 請求與 SQLite 獨立測試庫 `/tmp/quizgo_verify.db`）、**[預覽與語法檢查]**（本機 `127.0.0.1:3000` 服務實測與 `node:vm` 前端 JS 語法檢查）。
> - **環境限制誠實聲明**：目前容器內未安裝 Chromium / Playwright 等無頭瀏覽器（`which chromium google-chrome` 皆無結果），故無法於容器內自動點擊多瀏覽器畫面 DOM；多人同步、重連與 API/WebSocket 流程已透過獨立雙 Socket.IO 客戶端完成全功能實測，視覺瀏覽器操作列為人工確認項目。

---

## 一、「已完成項目」20 個模組回歸盤點表

| # | 功能模組 | 原負責人 | 已有程式 | 實測通過 | 測試環境 | 測試操作與預期結果 | 實際結果 | 證據／備註 | 狀態 |
| :---: | :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | 帳號系統 | 周 | 是 | **是 [API/SQLite]** | Node.js + SQLite | 註冊 4 個帳號、重複帳號 `409` 阻擋、錯密碼 `401` 阻擋、登入與 `/api/auth/me` Token 驗證 | 全部符合預期，狀態碼與使用者資料正確回傳 | `scripts/verify_all.ts` + 獨立 `/tmp/quizgo_verify.db` | **實測通過** |
| 2 | 房間建立與加入 | 周 | 是 | **是 [API/SQLite]** | Node.js + SQLite | 建房產生 6 碼房號、2–4 人加入、第 5 人滿房拒絕、無效房號 `ZZZZ99` 回傳 `404` | 6 碼房號正常，滿房回 `403`，無效房號回 `404` | `scripts/verify_all.ts` 雙人/三人/四人測試 | **實測通過** |
| 3 | 等待室流程 | 周 | 是 | **是 [API/Socket]** | Node.js + Socket.IO | 選角互斥 `409`、準備後切換城市鎖定 `409`、非房主開局阻擋 `403` | 全數依規則攔截並即時廣播 `room_state` | `scripts/verify_all.ts` 雙 Socket 實測 | **實測通過** |
| 4 | 玩家人數限制 | 周 | 是 | **是 [API/Socket]** | Node.js + Socket.IO | 分別測試 2 人、3 人、4 人成功開局，並阻擋第 5 人加入 | 2/3/4 人皆成功進入對局，第 5 人被拒 | `scripts/verify_all.ts`（2人/3人/4人場） | **實測通過** |
| 5 | 四座城市資料 | 周 | 是 | **是 [單元/API]** | Node.js + `/api/config` | 比對 `game_config.json`、`CITY_LAYOUTS`、`/api/config` 與前端格數／地名／價格一致（20 格） | 四座城市全數 20 格、`s`/`c`/`e`/`f` 與基礎地價完全一致 | `scripts/verify_all.ts` 第 1 節檢查 | **實測通過** |
| 6 | 3D 城市棋盤 | 周 | 是 | **部分（語法與 HTTP 通過；視覺待人工）** | `node:vm` + Port 3000 | 驗證 `templates/index.html` 全數 `<script>` 語法無誤、無 `joinSocketRoom` 錯誤、`http://127.0.0.1:3000/` 回應 `200` | `<script>` 解析 0 錯誤，預覽首頁回傳 `200 OK` | 容器無 Chromium，3D 畫面旋轉渲染標示待人工驗收 | **程式通過／畫面待人工** |
| 7 | 回合與擲骰移動 | 周 | 是 | **是 [API/Engine]** | Node.js + Socket.IO | 回合輪轉、非當前玩家擲骰 `403`、跨越起點領取 `+20💰` | 輪轉與跨起點加幣皆正確，非法擲骰被拒 | `scripts/verify_all.ts` 多局實測 | **實測通過** |
| 8 | 領地答題與購買／升級 | 周 | 是 | **是 [API/Engine]** | Node.js + SQLite | 題目不預先洩漏答案、答題後顯示難度與解析、臺南 Lv.1 8 折購地扣 `72💰`、升級扣款與拒絕 | 未作答前 `correct_index/explanation` 皆為 `undefined`；作答後扣款與擁有權正確 | `scripts/verify_all.ts` 第 3–4 節 | **實測通過** |
| 9 | 過路費處理 | 周 | 是 | **是 [Engine]** | Node.js | 踩敵領地支付 `10/20/40💰`，現金不足 (`5💰`) 自動變賣既有地產半價退款 (`+75💰`) 後付費 (`60💰`) | 變賣領地後擁有權歸 `-1`，餘額精準為 `60💰` | `scripts/verify_all.ts` 矩陣驗證 | **實測通過** |
| 10 | 城市事件 | 周 | 是 | **是 [Engine/Socket]** | Node.js + Socket.IO | 測試四座城市全部 13 個事件（選擇、即時、位移、回起點）與事件敘述雙端同步一致 | 資源加減、位置移動及雙 Socket 事件敘述字串完全一致 | `scripts/verify_all.ts` 第 3–4 節 | **實測通過** |
| 11 | 神秘旅商 | 周 | 是 | **是 [API/Engine]** | Node.js | 機會格觸發旅商 (`50💰` 抽卡)、婉拒保留現金流程正常 | 婉拒旅商正確推進回合與維持金幣 | `scripts/verify_all.ts` 完整對局測試 | **實測通過** |
| 12 | 特殊卡系統 | 周 | 是 | **是 [Engine]** | Node.js | 驗證免稅護盾抵銷過路費、知識加倍 `+20⭐`、地產搶奪無敵地報錯與搶最低階領地 | 3 種卡均正確觸發一次並消耗，重複/無效使用被拒 | `scripts/verify_all.ts` 卡片矩陣 | **實測通過** |
| 13 | 角色系統 | 周 | 是 | **是 [Engine]** | Node.js | 逐一測試 0～7 號共 8 位角色之主動技能次數與被動加減成（含穿山甲 25s、學院旅人排錯 3 次上限） | 8 位角色成功與用盡／錯誤時機失敗邊界全部通過 | `scripts/verify_all.ts` 角色矩陣 | **實測通過** |
| 14 | 知識對決 | 周 | 是 | **是 [Engine/API]** | Node.js + Socket.IO | 測試雙對比速度 (+25⭐/+30💰)、單對、雙錯平手、單方逾時、雙方逾時與重複作答 `409` | 5 種邊界情境與對決後解析輸出全部正確 | `scripts/verify_all.ts` 對決邊界測試 | **實測通過** |
| 15 | 遊戲結算 | 周 | 是 | **是 [API/SQLite]** | Node.js + SQLite | 2 人場與 4 人場打滿 8 輪結束結算，驗證名次、獎狀與 `game_results` 寫入 | 兩場共寫入 6 筆 `game_results` 與 43 筆 `answer_records` | `scripts/verify_all.ts` 直連 SQLite 查驗 | **實測通過** |
| 16 | 即時狀態同步 | 周 | 是 | **是 [Socket.IO]** | Node.js + WebSocket | 兩組獨立 Socket.IO 連線同時加入同一房，接收 `room_state`、`game_started` 與 `game_state` | 雙端即時收到相同 `seq` 與事件敘述狀態 | `scripts/verify_all.ts` `SimpleSocketIOClient` | **實測通過** |
| 17 | 逾時背景處理 | 周 | 是 | **是 [Engine/RoomMgr]** | Node.js + SQLite | 驗證單人倒數自動關閉、9 分鐘閒置警告、10 分鐘閒置解散、對局階段逾時自動推進 | 4 種逾時機制皆於對應時間窗正確觸發 | `scripts/verify_all.ts` `tickTimers` & `processTimeouts` | **實測通過** |
| 18 | 再來一局 | 周 | 是 | **是 [API/Socket]** | Node.js + SQLite | 2 人場結算後呼叫 `/api/games/:code/rematch` | 房間恢復 `waiting`、所有玩家保留且 `is_ready` 重置為 `false` | `scripts/verify_all.ts` 2 人局結算後驗證 | **實測通過** |
| 19 | 資料庫基本架構（SQLite） | 周 | 是 | **是（預覽環境通過）** | `node:sqlite` + 獨立行程 | 進行第 4 輪中途強制終止伺服器並重啟，以 Token 登入查 `/api/auth/me` 與繼續完賽、再重啟查戰績 | 重啟後殘局狀態、回合數與最終 `game_results` / `answer_records` 完整保留 | 正式部署環境之持久化標示 **待人工驗收** | **預覽實測通過** |
| 20 | 測試程式與啟動工具 | 周 | 是 | **是 [CLI]** | Node.js (`tsx`) | 建立並執行整合測試腳本 `scripts/verify_all.ts` | 全部斷言通過，exit code `0` | 取代舊 Python `.py` 測試之 Node.js/TS 整合測試 | **實測通過** |

---

## 二、本次補完與新增功能驗證紀錄（區分預覽環境 vs 公開網址）

### A. AI Studio 預覽／本機實測結果（AI Studio 預覽通過）
- [x] **[建置]** `npm run build`（輸出 `dist/server.js`）與 `npm run lint`（`tsc --noEmit`）全數通過（0 錯誤）
- [x] **[API/單元]** P0 棋盤資料一致性與經濟規則驗證（4 城 × 20 格、前後端一致）
- [x] **[API/Engine]** P0 回合權限與防重複操作驗證（`400` / `403` / `409`）
- [x] **[API/Socket]** P0 2 人場完整 8 輪對局端對端實測（含結算與 `rematch`）
- [x] **[API/Socket]** P0 4 人場完整 8 輪對局端對端實測（含 5 人滿房拒絕與結算）
- [x] **[SQLite/重啟]** 預覽環境獨立巢狀資料庫路徑（`/tmp/quizgo_persist_test/nested/quizgo_verify.db`）自動建目錄、持久化、中斷重啟後重新登入與殘局恢復實測（`game_results=6`, `answer_records=50`）
- [x] **[Socket.IO]** 雙獨立連線同後端即時同步、斷線房主自動轉交與重連狀態恢復實測
- [x] **[資料/API]** P1 題庫擴充（100 題不重複）＋難度（easy/medium/hard）＋繁中解析防洩漏驗證
- [x] **[API/SQLite]** P2 個人歷史對局（`/api/me/history`）與個人答題統計（`/api/me/stats`）重啟後查詢實測
- [x] **[新功能｜API/Socket]** 四座城市特色事件敘述（13 事件 × 各 3 種繁中在地故事文案）：已驗證雙連線玩家收到完全相同事件敘述且不影響原有獎勵、機率與數值
- [x] **[Batch 6｜CORS 與統一服務]** 本機預覽埠 `http://127.0.0.1:3000/health` 回傳 `200 OK`；`OPTIONS`/`POST /api/auth/register` 攜帶 `Origin: https://tuki0527.github.io` 放行並回傳正確 `Access-Control-Allow-Origin`，惡意來源 `https://evil.example` 回傳 `403` 阻擋；`templates/index.html` 已確認不於 `sessionStorage`/`localStorage` 儲存 Bearer Token 且具備靜態頁引導。

### B. 公開網址實測結果（待部署／待人工驗收）
- [ ] **[公開網址實測通過｜待部署]** 公開共用網址 `https://ais-pre-kilwtqrb2i5vrhgayrxuwq-71557860636.asia-northeast1.run.app/health` 目前實測回傳 `HTTP/2 404`（尚未部署），開發網址 `ais-dev-...` 回傳 `302` 登入閘道；待使用者將 `tuki0527/QuizGo` 部署為公開單一服務後，再實測公開網址註冊 JSON、SQLite 重啟保留及雙帳號建房加入互見。
- [ ] **[待人工驗收]** 實際雙瀏覽器視窗互動與 Three.js 3D 畫面視覺操作驗收（容器無瀏覽器二進位檔）
