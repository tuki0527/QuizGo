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

## 三之一、部署到 Azure App Service + Azure SQL Database

專案支援兩種資料庫，啟動時依環境變數自動選擇：

| 環境變數 | 使用的資料庫 | 適用情境 |
| :--- | :--- | :--- |
| 有設定 `AZURE_SQL_CONNECTION_STRING` | Azure SQL Database | Azure App Service 等雲端平台 |
| 沒有設定 | SQLite（`QUIZGO_SQLITE_PATH`） | 本機開發、`start_sqlite.bat` |

兩種模式都會在第一次啟動時自動建立 8 張資料表，不需要手動執行 SQL。

> App Service 的持久儲存是網路磁碟，SQLite 放在上面會有檔案鎖問題，所以部署到 App Service 時請使用 Azure SQL。

**App Service 設定（Linux、Node 22 LTS、B1 以上）**

1. 「設定」→「環境變數」新增：
   - `AZURE_SQL_CONNECTION_STRING`：Azure SQL 資料庫「連接字串」頁面的 ADO.NET 字串（`{your_password}` 要換成真正的密碼）
   - `QUIZGO_SECRET_KEY`：任意一串長亂碼（登入 token 簽章用）
   - `SCM_DO_BUILD_DURING_DEPLOYMENT`：`true`（部署時自動執行 `npm install` 與 `npm run build`）
2. 「設定」→「一般設定」：開啟 **Web 通訊端（WebSockets）** 與 **Always On**。
3. Azure SQL 伺服器「網路」：勾選「允許 Azure 服務和資源存取此伺服器」。
4. 啟動命令保持空白（會執行 `npm start`）。部署後開啟 `https://你的網址/health`，`db` 欄位應顯示 `mssql`。

**實作說明**

- `src/db.ts` 提供共用的非同步 `DbClient` 介面，SQL 一律以 `?` 為參數，Azure SQL 模式自動轉成 `@p0`、`@p1`…。
- 所有資料庫操作經由 `runExclusive()` 依序執行，保留原本同步 SQLite 版本「一次只處理一個操作」的行為（單一伺服器執行個體）。
- 遊戲引擎的狀態以記憶體快取為準，事件、作答、結算與狀態保存透過 `enqueueWrite()` 依序在背景寫入；伺服器啟動時以 `GameEngine.hydrate()` 從資料庫載入進行中的對局，收到 SIGTERM 時會先寫完佇列再關閉。
- 只支援單一執行個體（不要把 App Service 擴展到 2 台以上），因為房間計時器與對局快取都在程序記憶體中。

## 四、自動化測試與檢查

```bash
npm run lint
npm run build
QUIZGO_SQLITE_PATH=/tmp/quizgo_verify.db TEST_PORT=3101 npx tsx scripts/verify_all.ts
```

完整開發盤點與測試紀錄請見 `AI_Work_Log/`。

## QuizGo V2.1 — Stability & Security Update

Phase 0 審查與測試基線文件：

- [Audit](docs/v2.1/AUDIT.md)
- [Phase 1–9 implementation plan](docs/v2.1/IMPLEMENTATION_PLAN.md)
- [Test baseline report](docs/v2.1/TEST_REPORT.md)
- [Known issues](docs/v2.1/KNOWN_ISSUES.md)

此階段只建立審查、計畫及基線文件，未修正 V2.1 功能或安全問題。基線中的 build、lint 與隔離 SQLite HTTP smoke 通過；`npm audit` 回報 2 high，既有 regression runner 最終因 Windows SQLite teardown `EBUSY` 失敗；MSSQL adapter、Azure SQL 與 Browser E2E 未執行。完整狀態以測試報告為準；Phase 1 尚待 Phase 0 人工驗收。
