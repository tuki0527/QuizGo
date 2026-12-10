# QuizGo｜臺灣城市知識冒險桌遊

> 官方開發與同步儲存庫：`tuki0527/QuizGo`

QuizGo 目前採用 **Node.js (v22+) + TypeScript + Express + Socket.IO + 伺服器端 SQLite (`node:sqlite`)** 統一架構，由單一後端服務同時提供：
- 遊戲前端畫面（`templates/index.html`）
- 帳號、房間、對局與個人戰績 REST API（`/api/*`）
- 即時雙向多人同步（Socket.IO）
- 伺服器端 SQLite 持久化資料庫（手機與電腦共用同一份帳號與對局資料）

---

## 一、Windows 本機開發一鍵啟動

1. 安裝 **Node.js v22 以上版本**（內建 `node:sqlite`）。
2. 直接雙擊 **`start_sqlite.bat`**。
3. 啟動後在瀏覽器開啟：`http://127.0.0.1:3000`

### 手動指令啟動（macOS / Linux / PowerShell）
```bash
npm install
npm run dev
```
啟動後開啟：`http://127.0.0.1:3000`

### 正式建置啟動（單一服務）
```bash
npm run build
npm start
```

---

## 二、環境變數與 SQLite 持久化設定

可參考 `.env.example` 設定：

| 環境變數 | 說明 | 預設值 |
| :--- | :--- | :--- |
| `PORT` | 伺服器監聽埠號 | `3000` |
| `QUIZGO_SQLITE_PATH` | SQLite 資料庫檔案路徑；線上部署請指向持久磁碟掛載目錄（例如 `/var/data/quizgo.db` 或 `/data/quizgo.db`），避免升級或重啟遺失資料 | `./quizgo.db` |
| `ALLOWED_ORIGINS` | 允許跨來源連線之網域白名單（逗號分隔） | `https://tuki0527.github.io` |
| `QUIZGO_SECRET_KEY` | Token 簽章密鑰（建議於正式環境設定隨機長字串；若未設定則由伺服器自動產生隨機金鑰並存於 SQLite） | 由伺服器自動產生 |

---

## 三、公開部署說明（統一網址與 GitHub Pages 入口）

1. **為何不能只靠 GitHub Pages 呼叫 `/api/auth/register`？**
   GitHub Pages（`https://tuki0527.github.io/QuizGo/`）為靜態檔案託管，收到 `POST /api/...` 會回傳 `405 Method Not Allowed` HTML。
2. **建議方式：開啟統一後端服務網址**
   將本專案部署為單一 Node.js Web Service（支援 `render.yaml`、`Dockerfile` 或 AI Studio Share/Deploy），掛載持久磁碟並設定 `QUIZGO_SQLITE_PATH` 後，玩家直接開啟該服務網址即可遊玩、註冊、建房與跨裝置共用資料。
3. **GitHub Pages 入口連線方式**
   `templates/index.html` 已支援：
   - 透過網址參數 `?api=https://你的正式後端網址` 自動連線；或
   - 於靜態入口畫面輸入正式後端網址連線；或
   - 在 `templates/index.html` 設定 `DEFAULT_PUBLIC_API_BASE` 常數並同步到 `tuki0527/QuizGo`。

---

## 四、自動化測試與檢查

```bash
npm run lint
npm run build
QUIZGO_SQLITE_PATH=/tmp/quizgo_verify.db TEST_PORT=3101 npx tsx scripts/verify_all.ts
```

完整開發盤點與測試紀錄請見 `AI_Work_Log/`。
