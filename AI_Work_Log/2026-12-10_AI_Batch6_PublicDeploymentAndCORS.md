# Batch 6：公開網址註冊 405 根因排除、統一服務部署與 SQLite 持久化整理

- **日期**：2026-12-10
- **目標儲存庫**：`tuki0527/QuizGo`（絕不推送至 `jiya-99/QuizGo`）

---

## 一、問題根因定位（GitHub Pages `405 Method Not Allowed`）

1. **前端組裝網址位置**：原 `templates/index.html` 全數使用相對路徑（`fetch('/api/auth/register')`、`fetch('/api/config')`、`fetch('/api/auth/me')`、`io({ transports: ['websocket', 'polling'] })` 與 `${location.origin}/?room=...`）。
2. **實際執行環境**：後端入口為 Node.js/TypeScript 檔案 `server.ts`（Express + Socket.IO + `node:sqlite`，監聽 `0.0.0.0:3000`），並非 GitHub Pages 上的靜態檔案。
3. **錯誤成因**：當玩家開啟 `https://tuki0527.github.io/QuizGo/templates/index.html` 時，相對路徑 `/api/auth/register` 會送往 GitHub Pages 靜態主機，遭回應 `405 Method Not Allowed` HTML 錯誤頁，造成 `res.json()` 解析失敗（`Unexpected token '<'`）。
4. **既有公開端點檢測**：
   - `https://ais-pre-kilwtqrb2i5vrhgayrxuwq-71557860636.asia-northeast1.run.app/api/config` 與 `/health`：實測回傳 `HTTP/2 404`（尚未執行 AI Studio Share / Deploy）。
   - `https://ais-dev-kilwtqrb2i5vrhgayrxuwq-71557860636.asia-northeast1.run.app/api/config`：實測回傳 `302`（需帳號登入之開發預覽通道，非公開遊戲入口）。
   - `https://tuki0527.github.io/QuizGo/templates/index.html`：回傳 `200 OK` 靜態 HTML。

---

## 二、本次異動檔案與設計說明

- **`server.ts`**：
  - 新增嚴格 Origin 白名單 CORS（預設允許 `https://tuki0527.github.io`、`ALLOWED_ORIGINS`、`localhost/127.0.0.1` 與同網域 `Host`/`X-Forwarded-Host`），同步套用於 `/api/*` 與 Socket.IO `cors`／`allowRequest`，拒絕未授權來源（如 `https://evil.example` 回傳 `403`）。
  - 設定 `app.set('trust proxy', 1)`、安全回應標頭（`X-Content-Type-Options: nosniff`、`Referrer-Policy`）。
  - 統一由同一服務提供 `/`、`/index.html`、`/templates/index.html`、`/QuizGo/` 遊戲頁面、`/health` 健康檢查，以及 `/api/*` 未知端點之 JSON `404`（避免回傳 HTML）。
  - 加入 `resolveAuthorizedPlayerId` 驗證 Bearer Token 與請求 `player_id` 一致性。
- **`src/db.ts`**：
  - 開啟資料庫前自動建立 `QUIZGO_SQLITE_PATH` 之上層資料夾（支援雲端持久磁碟路徑如 `/var/data/quizgo.db` 或 `/data/quizgo.db`）。
  - 新增 `app_meta` 資料表儲存伺服器端隨機產生的簽章金鑰。
- **`src/auth.ts` 與 `src/store.ts`**：
  - 移除硬編碼預設密鑰字串；改優先讀取 `process.env.QUIZGO_SECRET_KEY`，未設定時以 `crypto.randomBytes(32)` 產生並保存於 SQLite `app_meta`，兼顧安全性與重啟後登入狀態不失效。
- **`templates/index.html`**：
  - 新增 `API_BASE` 解析器（支援 `?api=` / `?server=` 參數（限 `http:`/`https:` 協定）、`DEFAULT_PUBLIC_API_BASE`、同源自動對接、以及 `*.github.io` 偵測）。
  - 當於 GitHub Pages 且尚未設定公開後端網址時，顯示清楚的繁中連線引導（輸入已部署的後端網址即可連線測試，或先體驗單人離線練習），不再對 GitHub Pages 發送會觸發 405 的 `POST /api/...` 請求。
  - `apiPost` 改為安全解析 JSON，非 JSON 回應時顯示可讀錯誤訊息；Socket.IO 與邀請連結（`${API_BASE || location.origin}/?room=...`）同步對齊後端網址。
  - 遵循安全準則，將 Bearer `authToken` 僅保留於 JS 記憶體中（移除 `sessionStorage` 儲存），並於登入／註冊後自動檢查 `/api/auth/me` 恢復進行中對局。
- **`tsconfig.json`、`package.json`、`Dockerfile`、`render.yaml`、`.env.example`、`.gitignore`、`start_sqlite.bat`、`README.md`**：
  - 整理為純 Node.js 編譯部署架構（`npm run build` 產生 `dist/server.js`，`npm start` 執行 `node dist/server.js`），補齊 Windows `start_sqlite.bat` 與 `tuki0527/QuizGo` 說明文件。
- **`scripts/verify_all.ts`**：
  - 補入巢狀持久目錄 `QUIZGO_SQLITE_PATH=/tmp/quizgo_persist_test/nested/quizgo_verify.db`、`/health`、`/api` JSON `404`、GitHub Pages CORS 白名單放行與惡意網域 `403` 阻擋、重啟後重新登入與雙帳互見房態實測。

---

## 三、驗證結果區分（預覽 vs 公開網址）

| 項目 | 狀態 | 說明與證據 |
| :--- | :---: | :--- |
| TypeScript 編譯與型別檢查 (`npm run build`, `npm run lint`) | **AI Studio 預覽通過** | `tsc` 與 `tsc --noEmit` 皆 0 錯誤，成功產出 `dist/server.js`。 |
| 端對端自動化回歸 + CORS + SQLite 重啟驗證 (`verify_all.ts`) | **AI Studio 預覽通過** | 全數通過（含巢狀目錄建立、GitHub Pages CORS、`game_results=6`, `answer_records=50`、重啟後登入與雙人同房互見）。 |
| 本機預覽埠 `http://127.0.0.1:3000` (`/health`, CORS OPTIONS) | **AI Studio 預覽通過** | `/health` 回傳 `200 OK`；`Origin: https://tuki0527.github.io` 回傳 `204` + 正確 `Access-Control-Allow-Origin`。 |
| 公開網址端對端實測 (`https://ais-pre-...` / Render / GitHub Pages 同步後) | **待部署／待人工驗收** | 實測 `ais-pre-...` 目前回傳 `404`，須由使用者推送至 `tuki0527/QuizGo` 並於託管平台部署（或於 AI Studio 點擊 Share/Deploy）取得正式網址後再行線上實測。 |

---

## 四、下一步交接（使用者操作順序）

1. 將本次修改同步推送至 `tuki0527/QuizGo`。
2. 擇一完成單一服務公開部署（見最終回覆說明之點擊與設定步驟，掛載持久磁碟並設定 `QUIZGO_SQLITE_PATH`）。
3. 取得正式公開網址後，可選擇直接以該網址作為玩家統一入口，或將該網址填入 `templates/index.html` 的 `DEFAULT_PUBLIC_API_BASE` 後推送至 `tuki0527/QuizGo` 讓 GitHub Pages 入口自動連線。
