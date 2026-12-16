# QuizGo AI Work Log

> Append-only 工作紀錄；不得刪除或竄改既有歷史。

## 2026-12-15 22:29:45 +08:00

- Session ID：`qg-20261215-222945`
- Agent：Copilot SDK in VS Code
- Task ID：`QG-LOG-001`
- 操作類型：Repository 驗證與紀錄規劃
- 操作目的：確認實際 Repository 身分、開發分支、技術架構與既有工作紀錄，再建立永久 Agent 開發規範。
- 執行狀態：STARTED
- 相關檔案：`AGENTS.md`、`.github/copilot-instructions.md`、`AI_Work_Log/*`
- 執行指令：`Get-Location`; `git rev-parse --show-toplevel`; `git remote -v`; `git branch --show-current`; `git status --short --branch`; `git log -1 --oneline`; `node --version`
- 修改摘要：尚未修改檔案；已確認正確 Repository 與既有紀錄結構。
- 執行結果：成功找到 `C:\Users\jessi\Downloads\QuizGo`，remote 指向 `https://github.com/tuki0527/QuizGo.git`；分支為 `fix/stability-security-v2.1`；工作樹乾淨；Node.js 為 v22.17.0；確認 Express、Socket.IO、TypeScript、SQLite、server.ts 與 templates/index.html 架構。
- 問題與風險：起始工作目錄 `C:\Users\jessi\Downloads\QuizGo-azure` 無 Git Repository 且其巢狀目錄同樣不是 Repository，未在該資料夾修改；實際專案已切換至已驗證的正確 Repository。
- 下一步：建立或整合永久規範與全部必需工作紀錄文件，不執行 V2.1 功能重構或部署。

## 2026-12-15 22:30:30 +08:00

- Session ID：`qg-20261215-222945`
- Agent：Copilot SDK in VS Code
- Task ID：`QG-LOG-002` / `QG-LOG-003` / `QG-LOG-004`
- 操作類型：新增文件與既有紀錄整合
- 操作目的：建立永久 Agent 開發規範、GitHub Copilot 指令及所有必需 AI 工作紀錄文件。
- 執行狀態：SUCCESS
- 相關檔案：`AGENTS.md`、`.github/copilot-instructions.md`、`AI_Work_Log/README.md`、`AI_Work_Log/CURRENT_STATUS.md`、`AI_Work_Log/WORK_LOG.md`、`AI_Work_Log/TASKS.md`、`AI_Work_Log/DECISIONS.md`、`AI_Work_Log/ISSUES.md`、`AI_Work_Log/TEST_LOG.md`、`AI_Work_Log/CHANGELOG.md`、`AI_Work_Log/HANDOVER.md`
- 執行指令：使用 `apply_patch` 新增與更新文件
- 修改摘要：新增永久規範與 7 個缺少的紀錄文件；保留既有批次紀錄、TASKS、DECISIONS 與 README，僅追加本次治理內容。
- 執行結果：規範與主要紀錄已建立，未修改 V2.1 功能程式、未 Push、未 Merge、未部署、未操作正式資料庫或 Azure 資源。
- 問題與風險：需確認所有必需文件確實存在及最終 diff 是否只包含本階段文件。
- 下一步：執行文件存在性、內容摘要、敏感資訊與 Git status/diff 驗證。

## 2026-12-15 22:32:08 +08:00

- Session ID：`qg-20261215-222945`
- Agent：Copilot SDK in VS Code
- Task ID：`QG-LOG-005`
- 操作類型：文件驗證與進度更新
- 操作目的：驗證永久規範、工作紀錄結構、敏感資訊風險與最終 Git 範圍。
- 執行狀態：SUCCESS
- 相關檔案：`AGENTS.md`、`.github/copilot-instructions.md`、全部必需 `AI_Work_Log/*` 文件
- 執行指令：`Test-Path` 必需文件檔案檢查；`git diff --stat`；`git diff --name-only`；`git status --short --branch`
- 修改摘要：將 QG-LOG-005 驗證為完成條件，更新 TEST_LOG、CURRENT_STATUS 與 HANDOVER。
- 執行結果：11 個必需規範／紀錄交付路徑全部存在；工作分支為 `fix/stability-security-v2.1`；Git 狀態僅包含本階段文件變更與新增；未修改功能程式、未 Push、未 Merge、未部署；未寫入密碼、Connection String、Token 或 API Key。
- 問題與風險：無未解決的本階段阻礙。既有正式環境 SQLite/部署人工驗收仍為專案既有待辦，不屬本次建立紀錄機制範圍。
- 下一步：由下一個 Agent 繼續依 `TASKS.md` 處理使用者授權的下個開發任務；不得先行重構 V2.1 或部署正式環境。

## 2026-12-15 22:41:48 +08:00

- Session ID：`qg-20261215-224148`
- Agent：Copilot SDK in VS Code
- Task ID：`QG-V21-PHASE0`
- 操作類型：Phase 0 啟動與規格盤點
- 操作目的：依使用者授權開始 V2.1 完整開發規格的 Phase 0；先確認 Repository、讀取永久規範及必要交接紀錄，並找出完整規格與 Phase 0 驗收條件。
- 執行狀態：STARTED
- 預計項目：解析專案內規格來源及 Phase 0 範圍；記錄決策、風險與必要驗收；依規格推進本機工作。未授權 Push、Merge main、正式部署或修改正式 Azure／資料庫。
- 相關檔案：`AGENTS.md`、`.github/copilot-instructions.md`、`AI_Work_Log/*`、`public/assets/aistudio/*.pdf`
- 執行指令：`Get-Location`; `git rev-parse --show-toplevel`; `git remote -v`; `git branch --show-current`; `git status --short --branch`; `git log -1 --oneline`
- 修改摘要：目前僅追加本次工作啟動紀錄；尚未修改程式碼。
- 執行結果：Repository 為 `tuki0527/QuizGo`，分支 `fix/stability-security-v2.1`，工作樹乾淨，HEAD 為 `8d33e35`。已讀取 `AGENTS.md`、`.github/copilot-instructions.md`、必要工作紀錄與既有批次 6 摘要；發現 `CURRENT_STATUS.md`／`HANDOVER.md` 記載的最近 Commit `aa487b5` 落後目前 HEAD，須以實際 Git 狀態校正。規格檔尚未確認，根目錄及記錄文件未找到含「V2.1」或「Phase 0」的明確規格；專案 `public/assets/aistudio/` 有四份 PDF，待讀取確認。
- 問題與風險：Phase 0 具體範圍與「完整開發規格」目前不明；`AGENTS.md` 留有針對前一個工作紀錄任務「不得進行 V2.1 功能重構」的範圍文字，本次使用者已明確授權新任務，需依完整規格判定是否涉及相衝突的受限操作。不得自行推送、合併、部署或觸碰正式環境。
- 下一步：讀取專案四份需求 PDF，確認 Phase 0 的明確驗收項與工作順序，再更新 CURRENT_STATUS/TASKS 及逐項工作紀錄。

- 22:42 +08:00 操作前 WAL：準備檢查本機是否已有 PDF 文字擷取工具／Python 套件，以便本機讀取四份規格 PDF；目的為確認 Phase 0 範圍，預計影響僅為唯讀工具與本機檔案，無安裝套件、無網路傳輸、無程式碼或正式環境影響。狀態：PREPARED。
- 22:42 +08:00 操作後紀錄：已執行 `Get-Command pdftotext` 與 Python 模組可用性檢查；`pdftotext`、`pypdf`、`PyPDF2`、`fitz`、`pdfminer` 均不可用。未安裝任何套件、未修改檔案。下一步改用已可用的本機讀取方式；若文件無可讀文字，將明確記錄阻礙，不猜測規格。
- 22:43 +08:00 操作後紀錄：嘗試以整合瀏覽器開啟一份本機 PDF；PDF Viewer 可顯示頁面，但 `readPage`／頁面文字讀取為空，截圖文字尺度不足以可靠辨識規格，未取得可驗證文字。其餘三份 PDF 尚未讀取。未變更 Repository 文件或程式。
- 22:43 +08:00 操作前 WAL：準備唯讀檢查本機 OCR／PDF 工具是否存在，並辨識四份 PDF 的標題與文字可讀性；目的為使用現有能力完成規格核對，預計影響僅為本機唯讀檢查，不安裝工具、不呼叫外部服務、不改動原始 PDF。
- 22:43 +08:00 操作後紀錄：本機未安裝 `tesseract`、`mutool`、`qpdf`、Ghostscript、ImageMagick、Poppler (`pdftoppm`／`pdftohtml`) 或 `ocrmypdf`；四份 PDF 大小約 124–220 KB。沒有安裝工具或修改 PDF。
- 22:44 +08:00 操作前 WAL：準備用 Python 標準函式庫唯讀檢查 PDF 文字串流／metadata，嘗試不依賴第三方套件取出規格文字；目的為判斷檔案是否含可擷取文字，預計影響僅記憶體計算與唯讀檔案存取，不寫入檔案或連線外部服務。狀態：PREPARED。
- 22:44 +08:00 操作後紀錄：以 Python 標準函式庫檢查四份 PDF 的壓縮串流與 ToUnicode CMap，找到可讀 CMap，但簡易的 `Tj` 擷取器未抽出任何文字，尚不能確認頁面文字型態。未新增第三方套件或變更檔案；需再檢查內容運算子與 metadata，仍不可依猜測執行 V2.1 實作。
- 22:44 +08:00 操作前 WAL：準備第二次唯讀解析 PDF 結構，確認是否存在 `BT`/`Tj`/`TJ` 文字繪製指令或僅有頁面影像，並讀取標題 metadata；目的為判斷本地 PDF 的文字規格能否無依賴擷取，預計影響仍只有本機唯讀檔案存取與輸出，不寫入檔案。
- 22:44 +08:00 操作後紀錄：結構檢查確認四份 PDF 均含大量 `BT`／`TJ` 文字指令與 ToUnicode CMap，並非單純掃描圖片；先前擷取失敗是解析器未處理 `TJ` 陣列。未修改文件；下一步使用標準函式庫解析 `TJ` 字元碼與現成 CMap。
- 22:45 +08:00 操作後紀錄：Python 標準函式庫已從四份 PDF 擷取部分文字。可辨識內容是既有 P0/P1/P2 項目、決策選項與一份 NumPy／Matplotlib／AI 課程需求；中文因字型 CMap 對應不完整而破損。結合 PDF 檔案清單、全文搜尋及工作紀錄，目前找不到明確標示 V2.1 或 Phase 0 的完整規格文件，無法可靠還原 PDF 條文。未修改程式、未執行測試。
- 22:45 +08:00 操作前 WAL：準備把「規格缺失／解析不可靠、停止猜測實作」記錄為本 Session 的阻礙，更新 TASKS、ISSUES、CURRENT_STATUS、HANDOVER 及 TEST_LOG，並向使用者詢問規格來源／Phase 0 範圍；預計僅修改 AI_Work_Log，不改動功能程式或外部資源。狀態：PREPARED。
- 22:46 +08:00 操作後紀錄：嘗試批次更新狀態文件；CURRENT_STATUS 已成功更新為 BLOCKED，TASKS 的 patch 因舊有段落文字不完全相符而失敗，工具回報後續 ISSUES／TEST_LOG／HANDOVER 修改未執行。其他檔案未嘗試套用。下一步先讀取目標文件精確段落，再以窄範圍 patch 完成其餘紀錄，並核對 Git diff。
- 22:46 +08:00 操作後紀錄：已依文件實際內容更新 TASKS（新增 BLOCKED 的 QG-V21-PHASE0）、ISSUES（新增 ISSUE-002）、TEST_LOG（Phase 0 NOT_RUN）、HANDOVER（交接至待使用者確認）。與前次成功 patch 合計已更新 CURRENT_STATUS、TASKS、ISSUES、TEST_LOG、HANDOVER；未修改功能程式。
- 22:46 +08:00 操作前 WAL：準備唯讀執行 `git status --short --branch`、`git diff --stat` 及工作紀錄差異檢查，確認本 Session 只更動預期紀錄文件且工作樹無其他意外變更；不執行 commit、push 或其他 Git 寫入操作。
- 22:46 +08:00 操作後紀錄：`git status --short --branch` 確認仍在 `fix/stability-security-v2.1`，相對 `origin/main` ahead 1，僅 6 個預期 `AI_Work_Log` 文件為本次修改；`git diff --stat` 為 72 insertions／16 deletions；`git diff --check` 無錯誤。未執行程式測試、commit、push、merge、部署或正式環境操作。
- 下一步：等待使用者補充可讀的 V2.1 完整規格／Phase 0 驗收條件，或明確確認可採用的既有 TASKS／DECISIONS 範圍。

## 2026-12-15 22:58:57 +08:00

- Session ID：`qg-20261215-224148`
- Agent：Copilot SDK in VS Code
- Task ID：`QG-V21-PHASE0`
- 操作類型：收到權威規格後解除阻礙並啟動 Phase 0
- 操作目的：依使用者提供的完整《QuizGo V2.1 — Stability & Security Update》規格執行 Phase 0 審查與測試基線；此 Markdown 規格為本版本權威來源，舊 PDF 不作為 V2.1 規格。
- 執行狀態：STARTED
- 預計項目：重新驗證 Repo／Node 22／基礎 Commit；盤點 REST、Token、CORS、Socket、狀態機、計時器、DB 寫入、CI/CD 與測試；執行安全的本機 build/lint/測試及獨立 SQLite smoke test；新增 `docs/v2.1/` Phase 0 報告／計畫文件；完成 AI_Work_Log、檢查差異並建立本機開發分支 Commit。此階段不實作 Phase 1+ 功能，不連 Azure，不 Push／Merge／部署。
- 相關檔案：使用者本訊息規格、`AGENTS.md`、`.github/copilot-instructions.md`、`AI_Work_Log/*`、程式碼與測試、預計新增 `docs/v2.1/*`
- 操作前 WAL：準備重新執行規格要求的 Repo 身分及 Node 版本檢查，確認 `8d33e35` 在目前分支歷史，並辨識已存在的本 Session 紀錄變更；目的為確保開始任何進一步操作前環境正確，預計影響僅唯讀檢查。狀態：PREPARED。
- 規格狀態：使用者已在本訊息提供完整規格及 Phase 0 的逐項範圍／驗收；上一筆 ISSUE-002 的「缺少權威規格」阻礙解除。先前因 PDF 不可可靠解碼而暫停的歷史保留，不把該階段標成已執行功能工作。
- 身分驗證操作結果：`Get-Location`=`C:\Users\jessi\Downloads\QuizGo`；origin 為 `https://github.com/tuki0527/QuizGo.git`；分支 `fix/stability-security-v2.1`；HEAD `8d33e35 docs: establish AI agent instructions and persistent work logs`；基礎 Commit `8d33e35` 在本地歷史中（`git cat-file -t` 回傳 `commit`）；工作樹僅含本 Session 已知的 6 個 AI_Work_Log 文件修改；Node.js `v22.17.0`。結果：PASS。
- 操作前 WAL：準備唯讀盤點 server/REST、Token/CORS、Socket.IO、房間／遊戲狀態機、計時器、DB driver／background writes、前端 API URL、測試、package scripts／lockfile 與 workflow；目的為以最新程式碼建立 Phase 0 證據，不推定舊工作紀錄已涵蓋目前程式。預計影響：僅本機讀取，無程式修改與外部請求。
- 下一步：完成程式證據盤點後，先記錄基線結果再建立交付文件及測試計畫。

- 22:59 +08:00 靜態盤點結果（初步）：確認實際技術為 Node/TypeScript + Express + Socket.IO；SQLite／MSSQL 雙驅動在 `src/db.ts`。目前程式碼證據顯示需 Phase 1/2/3/4/5/6 覆核的高風險線索：REST 玩家識別碼可在無 Bearer 時退回 body `player_id`（`server.ts:174-187`，多個受保護操作呼叫）；`/api/games/:roomCode/roll` 接受 `fixed_steps` 並直傳 engine（`server.ts:663-669`、`src/gameEngine.ts:599-610`）；Socket 未見 handshake middleware，按 payload `player_id` 入房且先 `socket.join` 再檢查資料庫（`server.ts:826-858`）；GitHub Pages `?api=`／`?server=` 及 `window.QUIZGO_API_BASE` 在固定正式 API 前解析並覆蓋（`templates/index.html:3873-3905`）；註冊密碼目前最低 4 字元、未見 rate limit（`src/auth.ts:119-136` 與 auth routes）；`startGame` 檢查 ready/角色但未檢查 online（`src/roomManager.ts:~600`）；遊戲狀態／事件／答題背景寫入以 fire-and-forget queue，錯誤僅 console log（`src/db.ts:55-78`、`src/gameEngine.ts:310-371`）。以上僅是靜態風險線索，仍須驗證測試／上下文及定級，Phase 0 不修正功能。
- 確認現有 `scripts/verify_all.ts`、`npm run build`、`npm run lint`；`package.json` 未定義 `test` script；部署 workflow 僅觸發 main push／手動派送，未見 CI 測試 workflow。尚未執行任何程式測試。

- 22:59 +08:00 操作結果補記：`scripts/verify_all.ts` 以 `QUIZGO_SQLITE_PATH` 指定 DB，啟停測試子行程，結尾僅刪除 DB、`-wal`、`-shm` 三個具體檔案，故測試將使用本 Session 專屬且事先確認不存在的暫存目錄。`package.json` 宣告 `mssql`，但 `package-lock.json` root `dependencies` 僅含 bcryptjs/express/socket.io，lockfile 不一致已核對。
- 22:59 +08:00 操作錯誤紀錄：一次嘗試追加盤點摘要至 WORK_LOG 的 patch 因舊行內容不同而失敗，未套用任何內容；已讀取 WORK_LOG 最新段落定位正確錨點，無其他檔案影響。
- 操作前 WAL：準備唯讀檢查 `node_modules` 及必要 Node 套件是否已可解析（不輸出環境變數值、不安裝套件），以決定在 `package.json`／`package-lock.json` 不一致時的安全測試流程；預計只讀取本機 package 狀態。
- 操作後紀錄：確認 `node_modules` 不存在，express/socket.io/bcryptjs/mssql/tsx/typescript 全部無法解析；npm 為 11.4.2；目前程序環境未設定 `AZURE_SQL_CONNECTION_STRING`（只記錄有無，不讀取或輸出值）。由於 `package.json`／lockfile root 不一致，`npm ci` 不符合規格前提，為執行 build/lint 與整合測試需做 lockfile-consistent 安裝。
- 操作錯誤紀錄：一次追加上述 dependency 檢查結果的 patch 因查找錨點不吻合而失敗，未套用；已讀取 WORK_LOG 尾端並用最後一行精確錨點補寫，沒有其他檔案影響。
- 操作前 WAL：準備於本地執行 `npm install --ignore-scripts`（避免執行第三方 install hooks），修復已證實的 manifest/lockfile 不一致並安裝 Phase 0 驗證所需依賴；預計影響 `node_modules/` 與 `package-lock.json`（加入 package.json 已宣告的 mssql 項目及其解析樹），不改 `package.json` 或程式碼。風險：npm 可能重解其他鎖定樹；安裝後立即檢查 Git diff，確認修改限於預期依賴鎖檔，否則停止並記錄。未連正式資料庫。
- 操作後紀錄：`npm install --ignore-scripts` 成功，206 packages added；安裝報告 2 high severity vulnerabilities。檢查顯示 package-lock root 現已含 `mssql: ^11.0.1`，六個 build/test 依賴均可解析；Git 僅新增預期 package-lock 差異（加入 mssql 依賴樹）及本 Session 工作紀錄，`git diff --check` 通過，未變更 package.json。Lockfile diff 約 926 行，為 mssql 及其依賴樹的新增內容。
- 操作錯誤紀錄：唯讀檢視 lockfile diff 時用 `Select-Object -First 80` 截斷原生 git 輸出，PowerShell 報 exit code -1（pipe 終止），不涉及安裝或檔案寫入失敗；已取得 status/stat/root dependency/module availability 和 diff-check 結果，後續不用再用該截斷方式。
- 操作前 WAL：準備執行 `npm ci --ignore-scripts`，使用修正後與 `package.json` 一致的 lockfile 做乾淨、可重現安裝，確認 lockfile 可供 CI/其他開發者還原；預計重建本機 `node_modules/`，不改 manifest/lockfile，避免第三方 install scripts，未連 Azure。若失敗記錄輸出與根因後再處理。
- 操作後紀錄：`npm ci --ignore-scripts` 成功，206 packages added；安裝後 audit 摘要仍為 2 high severity vulnerabilities。乾淨安裝 exit code 0，lockfile 可還原。下一步進行 TypeScript build、lint 與 npm audit 詳情檢查。
- 操作前 WAL：準備並行執行 `npm run build`、`npm run lint` 及 `npm audit --json`；build 可能寫入 `.gitignore` 排除的 `dist/`，lint 只做型別檢查，audit 僅送出依賴名稱／版本至 npm registry 取得公開 advisory、不傳送原始碼／憑證。目的為建立 Phase 0 基線，無正式服務或資料庫連線。
- 操作後紀錄：`npm run build` PASS（exit 0）；`npm run lint` PASS（exit 0）；`npm audit --json` exit 1，報告 2 high／0 critical：direct `mssql` 受影響範圍 `0.5.4 - 12.6.0`，transitive `tedious` 範圍 `<=20.4.0`，可辨識 advisory 為 `tedious: Infinite Loop in OutgoingMessageStream via ENVCHANGE PACKET_SIZE`。沒有執行 `npm audit fix`，不在 Phase 0 自動升級依賴；需後續查明實際解析版本與修正方案。測試總數尚未建立。
- 操作前 WAL：準備唯讀檢視 `verify_all.ts` 的 child-process 環境、清理範圍及本機 API 測試流程，並查詢實際安裝的 `mssql`／`tedious` 版本；不啟動服務、不連線任何 Azure 資源。
- 操作後紀錄：測試腳本使用 `QUIZGO_SQLITE_PATH`／`TEST_PORT`，直接建立本機 Express 子行程，結尾只刪除指定 DB、`-wal`、`-shm` 檔案；內含 `/health`、註冊／登入、多人房間、完整遊戲及重啟恢復測試，但多處以 `fixed_steps` 進行確定性測試。`npm ls` 顯示實際 `mssql@11.0.3`、`tedious@18.6.2`，符合 npm audit 高風險範圍。
- 操作前 WAL：準備使用本 Session 專屬、事先確認不存在的 `%TEMP%\\QuizGo-V2.1-Phase0-qg20261215-224148\\quizgo.db`、隨機本機測試簽章金鑰、空白 `AZURE_SQL_CONNECTION_STRING` 與本機專用測試埠執行 `scripts/verify_all.ts`。目的為完成獨立 SQLite/API/Socket 基線；影響限制於本機 `127.0.0.1` 及專屬 temp DB，測試結束腳本會清理 DB/WAL/SHM。不得傳入正式 URL、資料或憑證。
- 操作後紀錄：執行 `npm exec -- tsx scripts/verify_all.ts`（獨立 SQLite、`127.0.0.1:43127`、隨機本機測試金鑰、Azure 連線字串明確設空）。測試前 1–3 節的資料一致性／題庫／engine 矩陣完成，進入 Live HTTP + Socket 測試後 FAILED：`scripts/verify_all.ts:71` 直接 spawn `node_modules/.bin/tsx`，Windows 找不到無副檔名可執行檔（`ENOENT`）；此腳本沒有處理 child `error` 事件，測試程序以 exit 1 終止。正式 API/Azure 未被呼叫。尚需檢查臨時 DB/服務殘留，並用 Windows 相容的本機啟動方式完成 Phase 0 要求的基本 smoke。
- 操作後檢查：PID 49572 已結束、port 43127 無 listener；獨立 temp 目錄僅殘留本次測試建立的 `quizgo.db`、`quizgo.db-wal`、`quizgo.db-shm`。執行測試前已確認該唯一 Session 專屬目錄不存在。
- 操作前 WAL：準備清理上述三個具名測試 DB/WAL/SHM 檔案及其空目錄；目標僅為本 Session 建立、無既有資料的 `C:\\Users\\jessi\\AppData\\Local\\Temp\\QuizGo-V2.1-Phase0-qg20261215-224148`，不使用遞迴或 wildcard 刪除。完成後確認路徑不存在，再建立 Windows 相容的本機 smoke 測試。
- 操作後紀錄：已逐一刪除本次失敗測試遺留的三個具名 DB/WAL/SHM 檔案，移除空 temp 目錄並驗證路徑不存在；未觸及其他資料。
- 23:02 +08:00 操作前 WAL：準備在新且唯一的 `%TEMP%\\QuizGo-V2.1-Phase0-Smoke-qg20261215-224148` 目錄，以 `node_modules/tsx/dist/cli.mjs` 直接啟動本機伺服器，使用獨立 SQLite、隨機測試簽章 key、明確空白 Azure SQL connection string 及本機埠 43127；以有效 Bearer Token 執行 health、兩個測試帳號註冊、建房／加入、選角／準備／開始與隨機擲骰，最後使用具體 PID 停止服務並逐一清理本次 temp DB/日誌。目的：避開既有測試 runner 的 Windows `tsx` spawn bug，同時完成規格要求的本機最小整合 smoke。無正式 URL／Azure 呼叫。
- 操作後紀錄：Windows 相容的直接啟動 smoke PASS：`/health` 回報 `db=sqlite`；兩個測試帳號均經 Bearer Token 註冊；建房、加入、選角、雙方準備、2 人開局與不指定骰值的隨機擲骰均成功，遊戲 `seq` 從 1 推進到 2。伺服器以指定 PID 停止；DB/WAL/SHM 及日誌逐一清理，專屬 temp 目錄確認不存在。未觸及正式服務。
- 操作前 WAL：準備重新執行完整 `scripts/verify_all.ts`，針對其 Windows `spawn .bin/tsx` 既有相容性問題，僅透過 process-local `NODE_OPTIONS` preload 將該命令轉呼叫至同一安裝版本的 Node + `tsx/dist/cli.mjs`；不修改 repository 測試程式。使用新唯一 temp DB、空白 Azure SQL 連線設定、隨機本機測試金鑰與本機測試埠，驗收完整 HTTP/Socket/重啟 suite，測後檢查及清理指定臨時資料。若 preload 無法生效或測試失敗即保留實際結果，不降標。
- 操作後紀錄：Windows preload workaround 成功啟動測試伺服器；`scripts/verify_all.ts` 全部斷言完成並輸出 20 模組與 P0/P1/P2 suite pass（`game_results=6`、`answer_records=49`），但程序最終 exit 1：`finally` 清理 `quizgo.db` 時回傳 `EBUSY`，表示 SQLite 檔案仍由伺服器程序持有。故測試內容 assertions PASS、runner cleanup FAILED，不能將整個 suite 記為 PASS。需確認 server listener/PID 與殘留 temp DB，並依規定以具體 PID 停止服務後安全清理。
- 殘留檢查：test runner PID 49044 已退出，port 43128 無 listener；temp 目錄僅有本次測試的 DB/WAL/SHM。沒有證據顯示伺服器子行程仍運行；`EBUSY` 可能源自 runner 自身的 SQLite handle 在 finally cleanup 前仍開啟，需列為現有測試腳本 teardown 問題而非伺服器殘留。
- 操作前 WAL：準備清理上述唯一 temp 目錄中的三個具名測試 DB/WAL/SHM，runner 已退出且無 listener，檔案已可由本機操作；完成後移除空目錄並確認不存在。不可遞迴、不使用 wildcard、不碰 repository DB。
- 操作後紀錄：三個指定 SQLite 檔案與唯一 temp 目錄已刪除，路徑確認不存在；無背景服務殘留。
- Phase 0 測試累計：乾淨 `npm ci --ignore-scripts` PASS；`npm run build` PASS；`npm run lint` PASS；`npm audit` 有 2 high；手動 Windows 相容本機 API/2 人多人流程 smoke PASS；既有 `verify_all.ts` 的所有 assertion 輸出 PASS（20 模組、`game_results=6`、`answer_records=49`），但整體命令因 Windows 開啟中 DB 檔 teardown `EBUSY` exit 1，記為 runner FAIL/cleanup limitation；無 `npm test` script；MSSQL Mock/真實 SQL 整合未執行；Azure 未連線。
- 操作前 WAL：準備補齊 Phase 0 AUDIT 的精確程式行號及測試／workflow／migration 證據，唯讀核對安全風險上下文及 `npm audit` 修復可用性；目的為避免報告使用推測或錯誤位置，無程式修改與正式環境連線。
- 操作後紀錄：`npm audit --json` exit 1、2 high（mssql 直接依賴及 tedious 傳遞依賴）；可用修正指向 `mssql@12.8.4` 且為 semver major，實際安裝仍為 `mssql@11.0.3`／`tedious@18.6.2`。未執行自動修復； Phase 6 需評估 major 相容性並完成本機／Mock 驗證。行號已確認 REST identity fallback、game roll fixed steps、無 Socket handshake auth/room membership、GitHub Pages API override、弱密碼、未防 offline start、fire-and-forget DB writes、多分頁 disconnect、無 CI test workflow，以及 runner Windows cleanup 缺陷。
- 操作前 WAL：準備新增 Phase 0 交付文件 `docs/v2.1/AUDIT.md`、`IMPLEMENTATION_PLAN.md`、`TEST_REPORT.md`、`KNOWN_ISSUES.md`，內容僅包含經程式碼與實際測試支持的證據、嚴重度、local-only 驗收及 Phase 1–9 順序；不修改功能程式，不包含憑證、真實會員資料或正式環境操作指引。
- 操作前 WAL：在報告記錄 MSSQL 測試層級前，準備唯讀檢查本機是否有 `sqlcmd`、SQL Server 服務或本機 1433 listener；不連線、不登入、不查詢任何資料庫，也不觸碰正式 Azure。
- 操作後紀錄：找到 `sqlcmd`、本機 `MSSQL$SQLEXPRESS` Running 服務及 localhost:1433 listener；這表示本機 SQL Server 環境存在，尚未連線或操作資料庫，需再確認 Windows Integrated Authentication 是否可唯讀連線，才決定是否能安全執行獨立測試。
- 操作前 WAL：準備以 `sqlcmd` 對明確本機 `.\SQLEXPRESS` 執行唯讀版本／登入確認，僅查詢 SQL Server 版本與目前資料庫識別；不得建立、修改或刪除資料庫，連線失敗則記錄並停止該路徑。
- 操作後紀錄：`sqlcmd -S .\SQLEXPRESS -E ... SELECT @@SERVERNAME, DB_NAME(), @@VERSION` 成功，SQL Server 2022 Express 可透過目前 Windows 身分唯讀連線，預設資料庫為 `master`。專案目前只有 SQLite 回歸腳本，無 MSSQL Mock；Node `mssql` 連線需 connection string，未設定獨立 SQL 測試資料庫／應用程式整合登入。為避免碰觸既有本機 DB、建立／刪除使用者 DB 或改動登入設定，本 Phase 0 不跑 MSSQL 應用整合，精確標記 `NOT_RUN`；不連 Azure。
- 操作後紀錄：`npm install --ignore-scripts` 成功，新增 206 packages；npm 輸出 audit 摘要為 2 high severity vulnerabilities。未執行 install hooks、未讀取 Azure 連線字串。下一步檢查 lockfile diff，並以獨立 command 取得可記錄的漏洞摘要及執行 build/lint。
- 操作前 WAL：準備唯讀執行 Git status/diff 與 Node 模組解析檢查，確認 npm 對 lockfile 的變更範圍僅修正缺少的 `mssql` lock dependency，檢視是否存在其他非預期差異；不執行 Git 寫入。
- 操作後紀錄：唯讀檢查確認專案工作樹中的來源為預期 QuizGo 專案；npm install 新增 `mssql` 完整 lock dependency 樹，`package.json` 未變更。測試 runner failure 與 audit 結果均已保存於前文，並在 Phase 0 報告明確區分。
- 2026-12-15 23:11:00 +08:00 操作前 WAL：準備建立 Phase 0 報告文件，詳見 `docs/v2.1/AUDIT.md`、`IMPLEMENTATION_PLAN.md`、`TEST_REPORT.md`、`KNOWN_ISSUES.md`；並檢查本機 SQL Server 測試可用性，禁止正式環境連線。
- 2026-12-15 23:18:00 +08:00 操作後紀錄：已建立上述四份報告文件；本機 SQL Server 2022 Express 可由 `sqlcmd` 以目前 Windows 身分唯讀查詢 `master`，但未配置應用程式測試 DB／登入，故 adapter 整合 `NOT_RUN`，沒有建立或修改任何 DB。
- 2026-12-15 23:20:00 +08:00 操作前 WAL：準備讀取既有 `AI_Work_Log` 狀態、決策、問題、測試、變更與交接文件，並基於原內容追加 Phase 0 結果；目的為保留既有歷史、同步文件狀態，不覆寫或刪除舊紀錄。
- 操作後紀錄：已同步 `CURRENT_STATUS.md`、`TASKS.md`、`DECISIONS.md`、`ISSUES.md`、`TEST_LOG.md`、`CHANGELOG.md`、`README.md` 及 `HANDOVER.md`。Phase 0 仍標 IN_PROGRESS，尚未驗收或 commit；各測試 PASS／FAIL／NOT_RUN 狀態如實保留。需再檢查內容差異與交叉連結。
- 操作前 WAL：準備唯讀核對新報告引用的程式行號、檔案連結及工作樹差異，確認沒有功能程式修改、錯誤證據或敏感值；在檢查前不 commit。
- 操作後紀錄：Repo 身分再次符合 `tuki0527/QuizGo`／`fix/stability-security-v2.1`／Node 22；工作樹僅含預期 AI_Work_Log、`package-lock.json` 與新 `docs/`。`git diff --check` 無 whitespace error。初次行號搜尋確認 REST fallback、roll fixed steps、Pages API resolver、弱密碼、startGame、background writes、SQL workflows 與 runner spawn/teardown 證據；`verify_all.ts` 有 flushWrites 於流程中，但未見 closeDb 在 finally 清理前呼叫，報告已限定為可能原因。
- 操作前 WAL：準備進一步唯讀盤點 API/Auth/CORS/Socket、房間／遊戲狀態與計時器、資料庫 driver、部署與測試目錄，補齊 Phase 0 要求的系統範圍 inventory；同步核對 AUDIT 證據連結。只讀，不修改功能程式。
- 操作後紀錄：確認 Auth Token 以 HMAC-SHA256 簽署、有效期 7 日，前端 Token 在記憶體；CORS／Socket `allowRequest` 檢查 Origin，但不是身分授權；Socket client handshake 未附 Token。roomManager 狀態含 waiting／playing／closed，GameEngine 有 `wait_roll`、`phase_deadline`，背景 loop 每 2 秒執行房間 timer 與遊戲 timeout。正式 Pages API resolver 支援 query／window／localStorage 覆蓋；現有工作流程只見 main push／手動 deploy。
- 操作前 WAL：準備讀取 REST route inventory、timer／game phase、資料庫選擇／driver／transaction 及現有測試目錄的精確上下文，據此在 AUDIT 加入系統盤點摘要；僅讀取，不執行 DB／網路操作。
- 操作後紀錄：已核對 REST route 清單、Token HMAC／7 日 expiry、room/game phase 與 2 秒 background tick、DB client／transaction／driver 選擇、本機測試腳本及兩個 main push／手動部署 workflow；AUDIT 新增「系統盤點摘要」表格，涵蓋規格要求的全部盤點範圍。僅靜態讀取。
- 操作前 WAL：準備驗證 `docs/v2.1/` 中 Markdown 相對連結與程式行號是否存在，並對新增文件執行 whitespace／格式檢查；結果用於修正文檔引用，不改程式或依賴。
- 操作後紀錄：文件檢查發現 `AUDIT.md` 對 `templates/index.html` 的 AUD-11 引用 `L7146-L7267` 超出實際 6667 行；其餘連結／anchor／空白無錯誤。需先找出實際 API 操作 catch 區段並更正引用，再重跑驗證。
- 操作前 WAL：準備唯讀定位前端 API 操作的 catch／錯誤處理實際行號，修正 AUD-11 證據引用；不修改前端功能程式。
- 更正紀錄：進一步以 `rg` 找到前端 API 空 catch 位於 `templates/index.html:7146-7284`，確認先前 PowerShell `Measure-Object -Line` 對逐行字串錯誤計數，所報 6667 不是檔案行數；`L7146-L7267` anchor 有效，無需改 AUDIT。前一項檢查結果屬工具計數誤報，將以 `Get-Content .Count` 重驗。
- 操作前 WAL：準備修正唯讀 Markdown link/anchor 檢查器的行數計算方式（採用實際讀取行陣列 `.Count`），重跑所有 `docs/v2.1` 連結、anchor、空白檢查及 `git diff --check`；不修改任何文件內容。
- 操作後紀錄：修正檢查器後，`docs/v2.1` 所有相對連結目標及程式行號 anchor 存在，無尾端空白；`git diff --check` PASS。原 AUD-11 行號有效，沒有更動。
- 操作前 WAL：準備唯讀複核建房／加入與 `/api/me/*` 路由是否驗證 Token，避免 AUD-01 對 REST 身分／受保護端點的描述漏列或誇大；不呼叫服務、不修改程式。
- 操作後紀錄：確認 `/api/rooms` 與 `/api/rooms/join` 在無效／缺少 Token 時仍退回 body `player_id`／`player_name`；`/api/rooms/:roomCode` 未驗成員；`/api/me/history`、`/api/me/stats` 有 Bearer 驗證。另 `/api/questions/explanation` 不驗身份，依 prompt 回傳 explanation；需檢查題目是否前端公開並納入競賽保密限制。
- 操作前 WAL：準備唯讀搜尋前端題庫欄位與解說 API 使用時機，決定 AUDIT 是否增加公開題目／解說資訊風險；不測正式服務、不改功能程式。
- 操作後紀錄：確認前端單人答題 UI 明確呈現正確答案，並在答題後以 `city_id`／`prompt` 呼叫無 auth 的 `/api/questions/explanation` 取解析；API 不限制答題狀態。已確認公開題庫不能視為保密，需在 AUDIT 分開記錄 explanation endpoint 的先行揭露及單人／多人題目保密限制。
- 操作前 WAL：準備唯讀定位前端題目資料定義、多人 state 中答案欄位過濾及公開解說路由行號，以精確描述競賽資料保密界線；不改程式或測正式環境。
- 操作後紀錄：已在 `AUDIT.md` 增加題庫保密盤點、擴充 AUD-01 REST fallback 證據並新增 AUD-17；同一批 patch 後續因 `KNOWN_ISSUES.md` 項目上下文不符而停止，Known Issues 與 `AI_Work_Log/ISSUES.md` 該 hunk 未變更。需查看實際表格後分別補齊，沒有回滾已成功的 AUDIT 內容。
- 操作前 WAL：準備唯讀讀取 Known Issues／AI_Work_Log Issue table 尾端，取得精確上下文後追加 AUD-17 對照；先檢查 AUDIT 已套用內容，避免重複插入。
- 操作後紀錄：已根據實際表格格式，在 `docs/v2.1/KNOWN_ISSUES.md` 與 `AI_Work_Log/ISSUES.md` 新增 AUD-17；AUDIT 同時說明前端公開單人題庫無法保密、多人狀態會過濾答案欄位，而 `/api/questions/explanation` 未驗證作答狀態。個人 history/stats 已註明現有 Bearer 驗證，避免將問題泛化。
- 操作前 WAL：準備重跑 `docs/v2.1` 連結／anchor／空白檢查，核對 AUD-17 在 AUDIT、KNOWN_ISSUES、AI_Work_Log ISSUES 三處對應一致，並再檢查 diff；不執行 Git 寫入。
- 操作後紀錄：AUD-17 已在 AUDIT、KNOWN_ISSUES 及 AI_Work_Log ISSUES 三處一致；`docs/v2.1` 相對連結與程式 anchor 檢查 PASS，無尾端空白，`git diff --check` PASS。
- 操作前 WAL：準備讀取根目錄 `README.md`，判斷是否需加入僅描述已完成 Phase 0 報告的導覽連結；不宣稱任何尚未完成的功能修正或驗收。
- 操作後紀錄：根目錄 README 尚未提及 V2.1 Phase 0 報告或測試基線；準備只新增狀態／報告導覽段落，不變更現有部署說明，不宣稱功能安全修正或正式環境驗收。
- 操作前 WAL：準備更新根目錄 `README.md`，加入 V2.1 Phase 0 審查文件連結及實際 build／lint、audit、runner、MSSQL 狀態摘要；維持現有章節，不修改程式或部署設定。
- 操作後紀錄：根目錄 README 已新增 V2.1 Phase 0 文件導覽與實際基線摘要，明確指出功能／安全問題未修復、audit 2 high、runner teardown failure、MSSQL／Azure／Browser E2E 未執行；現有部署章節未改。
- 操作前 WAL：準備執行最後一次 Repository 身分確認、文件連結／anchor／whitespace 檢查、Git diff 範圍及敏感值檢查；確認 Phase 0 僅變更必要文件及 lockfile 後，才決定本機 commit 範圍。禁止 Push／Merge／部署。
- 操作後紀錄：Repo 身分確認正確；根 README／V2.1 docs relative link、anchor、whitespace PASS；對變更文件的 secret-pattern 搜尋無命中。差異範圍為 AI_Work_Log、根 README、package-lock 與新 docs。首次查看 lockfile diff 的管線因 `Select-Object -First` 提早截斷回傳 shell exit -1，故該複合 command 不採作最終 diff-check 結果；需以無管線命令獨立重跑 `git diff --check`／status。
- 操作前 WAL：準備執行不截斷輸出的 `git status --short --branch`、`git diff --check`、`git diff --stat` 獨立檢查，確認最終差異及 whitespace 結果；仍不進行 Git 寫入。
- 操作後紀錄：最終工作樹僅含預期文件／lockfile；`git diff --check` PASS。新增 `docs/` 已由獨立 link／whitespace 檢查涵蓋。尚未 staging 或 commit。
- 操作前 WAL：依本機 commit 流程先重新驗證 Repo／分支／工作樹，再唯讀檢視近期 commit 慣例、作者設定與未暫存差異；未確認範圍前不 staging。
- 操作後紀錄：身份仍為正確 Repo／`fix/stability-security-v2.1`／Node 22；HEAD `8d33e35`，分支相對 `origin/main` ahead 1，無 staged changes。近期訊息慣例 mixed，但 HEAD 使用 Conventional Commit `docs: ...`；預計採 `docs: add V2.1 Phase 0 audit baseline`。未發現額外使用者修改。
- 操作前 WAL：準備 `git add -A` 暫存目前已核對的全部 Phase 0 範圍（AI_Work_Log、根 README、`docs/v2.1/` 報告、lockfile metadata sync）；用途為建立本機 Phase 0 文件 commit。只提交開發分支，不 Push／Merge／部署；若 staging 暴露未預期檔案即停止。
- 操作後紀錄：`git add -A` 成功，暫存 15 個預期檔案（9 個 AI_Work_Log、根 README、4 份 V2.1 文件、package-lock），共 1592 insertions／23 deletions；未暫存改動尚待本次操作後 WAL 追加，需再次 staging。未出現程式原始碼或正式設定檔。
- 操作前 WAL：準備唯讀檢視 staged diff 範圍與內容（尤其 WorkLog／文件／lockfile root metadata）、執行 staged `git diff --check` 及 secret-pattern scan；若發現不符範圍則停止 commit，否則重新 stage 最後的 WAL 更新。
- 操作後紀錄：staged diff 範圍確認為 15 個預期文件，包含 4 份報告、README、AI_Work_Log 與 lockfile；無程式原始碼、workflow、環境設定或測試資料。`git diff --cached --check` PASS；報告完整審閱，Phase 1–9 順序／驗收與 AUD-01–17 對照齊全；lockfile diff 是新增 manifest 已宣告的 mssql dependency tree。此次掃描未發現疑似憑證／Token；只有 WORK_LOG 有本次 staging 後新增的 WAL 未 staged。
- 操作前 WAL：準備再次 staging 最後追加的 `AI_Work_Log/WORK_LOG.md`，然後檢查 index 與 worktree 是否一致、跑 staged diff whitespace／範圍檢查，確認後建立本機 Conventional Commit；不 Push／Merge／部署。
- 2026-12-15 23:28:12 +08:00 操作前 WAL：準備在已驗證的 `fix/stability-security-v2.1` 對已審閱的 Phase 0 15 檔案建立本機 Git Commit，預定訊息 `docs: add V2.1 Phase 0 audit baseline`，含必要 Co-authored-by trailer。目的：交付基線文件、工作紀錄與 lockfile sync；影響只限本機開發分支；風險為 pre-commit／簽章 hook 可能拒絕，若失敗如實記錄；不 Push、不 Merge、不部署。
- 操作後紀錄：commit command 成功輸出 `97b887b docs: add V2.1 Phase 0 audit baseline`，15 檔案、1597 insertions／23 deletions。未收到 hook 錯誤；沒有 Push、Merge 或部署。
- 操作前 WAL：準備唯讀執行 commit 後 `git status --short --branch`、`git log -1 --oneline` 及 `git show --stat --oneline HEAD`，驗證 commit hash、範圍及剩餘差異；不執行 remote 操作。
- 操作後紀錄（2026-12-15 23:29:31 +08:00）：確認 HEAD 為 `97b887b docs: add V2.1 Phase 0 audit baseline`，提交範圍 15 檔案如預期；分支相對 `origin/main` ahead 2。工作樹僅有 commit 後追加的 `AI_Work_Log/WORK_LOG.md` 記錄待同步，沒有其他未提交檔案；未執行 remote 操作。
- 操作前 WAL（2026-12-15 23:29:31 +08:00）：準備更新 `CURRENT_STATUS.md`、`TASKS.md`、`HANDOVER.md` 與本紀錄，將 Phase 0 文件／基線標為完成並註明 artifact commit `97b887b`，同時記錄 audit/runner 未解風險及等待使用者驗收；不進入 Phase 1。完成後將此純紀錄更新提交至本機分支，不 Push。
- 操作後紀錄（2026-12-16 16:48:08 +08:00）：`CURRENT_STATUS.md` 與 `TASKS.md` 已更新為 Phase 0 文件／基線完成並等待使用者驗收，記錄 artifact commit `97b887b`；更新 `HANDOVER.md` 時第一個 patch 因舊句子不匹配而未套用該檔，已讀取現況後精準修正，未刪除任何歷史記錄。需檢查這四個工作紀錄檔最終 diff，再建立純紀錄 follow-up 本機 commit。
- 操作前 WAL（2026-12-16 16:48:08 +08:00）：準備唯讀檢查 `CURRENT_STATUS.md`、`TASKS.md`、`HANDOVER.md` 及 staged／unstaged 差異，確認 Phase 0 狀態一致、風險如實、Phase 1 未開始；接著暫存僅上述工作紀錄更新並建立本機 Conventional Commit，不 Push。
- 操作後紀錄（2026-12-16 16:53:49 +08:00）：四份工作紀錄內容一致，Phase 0 標為文件／基線完成並等待人工驗收，P0/P1／audit／runner／NOT_RUN 風險均保留；`git diff --check` PASS。自 artifact commit 後僅 `CURRENT_STATUS.md`、`TASKS.md`、`HANDOVER.md`、`WORK_LOG.md` 有預期差異，無程式或設定檔變更。
- 操作前 WAL（2026-12-16 16:53:49 +08:00）：準備僅暫存上述四份 AI_Work_Log 文件，複查 staged 差異後建立 Conventional Commit 記錄 artifact hash 與交接狀態；只在本機分支，不 Push／Merge／部署。
- 操作後紀錄（2026-12-16 18:54:14 +08:00）：四份狀態／交接文件已 staged；`git diff --cached --check` PASS，摘要 4 個 AI_Work_Log 檔案、23 insertions／14 deletions。沒有程式碼或設定檔變更。
- 操作前 WAL（2026-12-16 18:54:14 +08:00）：準備將本次 staging 結果寫入此工作紀錄、再次 stage `WORK_LOG.md` 並確認 staged/worktree 一致；之後以 `docs: finalize V2.1 Phase 0 handover` 建立本機 follow-up commit（附 co-author trailer），不 Push。

## 2026-12-16 19:34:59 +08:00

- Session ID：`qg-v21-phase1-20261216-193459`
- Agent：Copilot SDK in VS Code
- Task ID：`QG-V21-PHASE1`
- 操作類型：Phase 1 安全與遊戲公平性改善
- 操作目的：在 Phase 0 條件式人工驗收授權後，修正 P0 REST 身分／成員授權、Socket.IO handshake／房間訂閱授權、正式 GitHub Pages API 固定及客戶端指定骰子結果問題；新增正向／負向本機隔離測試，調查 Phase 0 兩項 high dependency advisories 與 SQLite EBUSY runner failure。
- 基礎驗證：工作目錄 `C:\Users\jessi\Downloads\QuizGo`；origin `https://github.com/tuki0527/QuizGo.git`；分支 `fix/stability-security-v2.1`；Node.js `v22.17.0`；Phase 0 commits `97b887b`、`59a26a1` 及基礎 `8d33e35` 均在目前分支歷史；開始時工作樹乾淨。
- 權威文件：`AGENTS.md`、`.github/copilot-instructions.md`、使用者本輪 Phase 1 指示及此前提供的 V2.1 Markdown 規格、`docs/v2.1/AUDIT.md`、`IMPLEMENTATION_PLAN.md`、`KNOWN_ISSUES.md`、`TEST_REPORT.md`、`AI_Work_Log/` 狀態／測試／交接紀錄。
- 預計影響：`server.ts`、`src/gameEngine.ts`、`templates/index.html`、隔離安全測試與舊測試相容性、`AI_Work_Log/` Phase 1 紀錄及相關 docs；必要時只調整 lockfile-independent npm scripts。避免其他 Phase 重構及正式環境。
- 風險：登入要求會令舊匿名多人客戶端不再可用；Socket disconnect／room switch 需保留既有流程；題庫供離線使用而不能保密；依賴 advisory 修復可能需 major upgrade，Phase 1 不盲目升級；測試必須使用唯一 SQLite、臨時簽章 key／port；不得連 Azure、Push、Merge 或部署。
- 執行狀態：STARTED。
- 操作後／下一步：先完成身份／路由／Socket／前端／runner 的證據檢視，決定向後相容的授權設計，再進入程式修改與隔離測試；Phase 1 驗收後停下等待使用者確認，不開始 Phase 2。
- 操作後紀錄：Phase 1 前置檢視確認 `/api/rooms`、join 及所有 room/game routes 現有匿名 body-ID fallback；`/api/me/history`、stats 有驗證；Socket 未設 handshake auth，join event 先入 room 且允許客戶端指定身份；前端 WebSocket 未攜 Token；已有 `getPublicState` 過濾 pending answer/explanation。確定性骰子也用於 `scripts/verify_all.ts` 的單元測試，因此需隔離內部 local-test flag，REST 永不接受客戶指定骰值。
- 操作前 WAL：準備執行 `npm audit --json` 的唯讀依賴 advisory 查詢，抽取受影響套件、直接／傳遞路徑、受影響版本範圍、CVSS／URL 及修補建議；目的為調查兩項 High 風險，不自動修復、不讀取環境秘密。
- 操作後紀錄：首次嘗試用 Node `spawnSync('npm', ...)` 查詢失敗，Windows 無 `npm` extensionless executable（`spawnSync npm ENOENT`），未執行 audit；不能視為 audit 結果。下一步透過 PowerShell 的 npm shim 直接執行並解析 JSON。
- 操作前 WAL：準備使用本機 PowerShell npm shim 執行 `npm audit --json`，只輸出 advisory metadata／版本範圍／CVSS／修補版本，不輸出連線設定或 credentials；自動修復保持禁用。
- 操作後紀錄：`npm audit --json` 真正執行，exit 1；當前 lock 版本下兩筆 high：直接依賴 `mssql` 的受影響範圍 `0.5.4–12.6.0`，沿 `tedious`；傳遞依賴 `tedious@18.6.2` 受影響範圍 `<=20.4.0`，advisory 題名為 `Infinite Loop in OutgoingMessageStream via ENVCHANGE PACKET_SIZE`（GHSA-2mw9-3rwf-qwcg，CWE-1284）。npm 修補建議 `mssql@12.8.4`，標記 semver major；JSON 未回 CVSS baseScore。沒有執行 audit fix。下一步查閱 advisory 的影響描述並做相容性風險註記。
- 操作前 WAL：準備唯讀取得 GHSA-2mw9-3rwf-qwcg 官方 advisory 描述，僅提取受影響元件／可能影響與修正版本；不查找 PoC／攻擊步驟、不連任何 QuizGo 服務。
- 操作前 WAL：準備修改 `server.ts` REST/Socket 認證與成員檢查、`src/gameEngine.ts` 本機明確骰子測試開關、`templates/index.html` 固定 Pages API 和 Token Socket handshake；新增 `scripts/phase1_security.ts` 正負向隔離測試，必要更新舊測試 token／Socket 格式。目的：直接修正 P0，保留離線單機與合法登入多人流程。風險：後端拒絕匿名舊客戶端；Socket 房間狀態／離房需保持相容。暫不修改依賴版本、房間狀態重構或其他 Phase。
- 操作後紀錄：已查閱官方 GHSA-2mw9-3rwf-qwcg；其描述的影響是受影響 Tedious 在 SQL Server 對端回傳不合法 packet size 時可能同步卡住 Node event loop，造成連線該 DB 的應用程式可用性中斷；修補版 Tedious 20.4.1。若連線端點可信且 TLS 憑證驗證開啟可降低網路冒充風險；本次不盲目升級 mssql major，也未對任何 DB 發送請求。`mssql@12.8.4` 是 npm audit 提議的 major 修復路徑，後續需先確認其 Tedious 解析版本及 mssql adapter 相容性再決策。另確認 `scripts/verify_all.ts` 在同一進程 `initDb()` 後，`finally` 直接 unlink SQLite 主檔與 WAL/SHM，沒有呼叫 `closeDb()`；這是 Windows `EBUSY` 的直接可疑成因，尚未重跑驗證。第一批程式修改已開始，範圍為 `server.ts`、`src/gameEngine.ts`、`templates/index.html`；尚未 build/test，不能視為完成。
- 操作前 WAL：準備建立 `scripts/phase1_security.mjs` 隔離驗收測試並新增 npm script；測試子程序使用唯一 OS 暫存目錄中的 SQLite、隨機測試簽章 key 和本機可用埠，不連 Azure／正式 API／資料庫。測試將覆蓋 REST 正負向認證及成員授權、Socket handshake／房間訂閱授權、正式 Pages API URL 抗 query/window/localStorage 覆寫、正式 HTTP 骰子拒絕客戶指定值及正常隨機擲骰；期望結果逐項斷言，清理僅限本測試已解析的專屬暫存目錄。風險：Windows Socket.IO WebSocket 握手與子程序停止須明確處理；失敗需保留真實非 PASS 狀態。
- 操作後紀錄：新增 `scripts/phase1_security.mjs` 及 `test:phase1` npm script，使用 OS 暫存隔離 SQLite 與隨機測試 key。第一輪 Build/Lint PASS；測試先因 Windows EBUSY 清理而退出 1，調整成等待 Socket close／子程序 exit 並有限重試後，測試揭露 resolver 測試擷取區間錯誤，修正測試擷取起點後重跑成功。最新 `npm run build` PASS、`npm run lint` PASS、`npm run test:phase1` PASS（10 個分組檢查；含註冊／登入、REST 認證與成員、Socket 認證與頻道、固定骰子拒絕、隨機骰子、Pages URL 覆寫拒絕及本機覆寫允許）。以上失敗已記錄，非最終通過結果；重跑後隔離資料目錄清理成功。
- 操作前 WAL：準備以唯一暫存 SQLite、臨時測試簽章 key 執行既有 `scripts/verify_all.ts` 的單元段落（`SKIP_SERVER_TESTS=1`），明確將 `NODE_ENV=test` 與 `QUIZGO_ENABLE_TEST_DICE=1` 限於此程序，以驗證確定骰子 hook 仍供測試使用。此命令不啟動 Live server、不連正式服務；目標資料庫在子程序結束後才清理。Live runner 的舊匿名 API／未認證 Socket 假設不在此指令驗收範圍，既有 Windows EBUSY 根因已從 teardown 程式碼確認但尚未修改。
- 操作後紀錄：舊單元／引擎矩陣在隔離 SQLite 與明確 test-only dice flag 下執行，輸出三大區塊全部通過，runner exit 0；Live server 子套件刻意 skip，不代表舊整體 suite 通過。舊 `verify_all.ts` 的 Windows `EBUSY` 程式碼根因仍僅確認為 teardown 在 `finally` 直接 unlink 已由父測試程序開啟的 DB/WAL/SHM，沒有 `closeDb()`；此項仍留 Phase 8 修復，未改動舊 runner。
- 操作前 WAL：準備補強 Socket Token 過期處置：handshake 成功後由已簽章 Token payload 的 expiry 設定 disconnect timer，確保已訂閱頻道的閒置連線不會在 Token 到期後繼續接收廣播；disconnect 時清除 timer。目的為完成 Phase 1 Socket 過期授權邊界；預計僅修改 `server.ts`，並重跑 Build/Lint 與本機專用 security tests。風險：timer 清理避免 handle 殘留；Token 解碼只在 `verifyToken` 成功後執行。
- 操作後紀錄：已在 handshake 驗證簽章成功後安排 Token expiry disconnect timer，disconnect 清除 timer。最新 `npm run build` PASS、`npm run lint` PASS、`npm run test:phase1` PASS（10 組，含匿名握手拒絕、兩名合法成員可訂閱、非成員訂閱拒絕、玩家 claim 冒名拒絕及 REST 正負向、固定骰拒絕與伺服器骰、resolver 覆寫）。未等待 7 日 expiry timer 實際觸發；expiry timer 本身有 build 覆蓋，但逾期時間邊界屬未即時測得。
- 操作後紀錄：legacy unit regression 使用 Windows PowerShell 設定隔離暫存 SQLite 與臨時 signing key，命令 `node node_modules/tsx/dist/cli.mjs scripts/verify_all.ts`，程序旗標 `SKIP_SERVER_TESTS=1`、`NODE_ENV=test`、`QUIZGO_ENABLE_TEST_DICE=1`；輸出單元／矩陣三個主區塊通過，exit 0；Live server 子套件跳過。一次專用 Phase 1 測試首次執行全部核心斷言成功後在測試清理遭 `EBUSY`，並另有 resolver extractor 測試定位錯誤；調整專用 runner 等待 Socket close/server graceful exit、有限清理重試並修正 extractor 後重跑成功。這些失敗與修正均未刪除歷史，最終只將重跑結果標 PASS。
- 操作前 WAL：準備更新 `docs/v2.1/AUDIT.md` 將 AUD-01–04 狀態改為 FIXED（限本機隔離驗收），更新計畫、已知問題、Phase 1 測試報告與 changelog，並同步 AI_Work_Log 的狀態、決策、問題、任務、測試及交接。目的為讓現有交付紀錄反映實際修改與實測，不宣稱正式環境已驗證。預計影響僅文件；保留 AUD-12 release blocker、AUD-16 未修復、NOT_RUN 項目。
- 操作後紀錄：Phase 1 文件已更新；AUD-01–04 依隔離驗收列為 FIXED，不代表 Browser E2E／正式部署驗證。補充 GHSA-2mw9-3rwf-qwcg 的高層次影響、修補版本與 major upgrade 風險；AUD-12 保持 release blocker。Windows EBUSY 原因確認於舊 runner teardown 沒有關閉 parent SQLite；舊 runner 未修改，列 Phase 8。下一步進行最終 diff／secret／測試文件一致性檢查及本機 commit。
- 操作前 WAL：準備最終重跑 `npm run build`、`npm run lint`、`npm run test:phase1` 並檢查工作樹／diff；測試僅啟動本機隔離 SQLite server，無正式連線，Build 可能更新被忽略的 `dist/`。確認無意外產物或敏感值後才考慮本機 commit。
- 操作後紀錄：最終重跑 Build PASS、Lint PASS、Phase 1 security suite 10/10 PASS；新增 Socket invalid-token handshake 負向斷言（與 anonymous 同組）。本機 test script 已清理其獨立暫存資料。仍需檢查完整 diff、`git diff --check`、狀態與 sensitive patterns；尚未 commit。
- 操作後紀錄：為確認「兩項 High」是否不同 advisory，重新唯讀解析 `npm audit --json` 的兩個 package entries：`mssql` direct affected range `0.5.4–12.6.0`，`tedious` transitive `<=20.4.0`，兩筆均沿 `tedious`／同一 GHSA-2mw9-3rwf-qwcg；目前 audit fixAvailable 建議 `mssql@12.8.5`（semver major）。Phase 0 記錄的 `12.8.4` 是當時輸出，已在 Phase 1 文件更新註明版本建議演進。官方 advisory patched Tedious `20.4.1`。未執行修復或安裝；資料層 High 仍為 release blocker。
- 操作前 WAL：準備對本 Session 已核對的程式、測試、Phase 1 文件及 AI_Work_Log 執行 `git add -A` 暫存，隨即查看 staged status、diff、`git diff --cached --check` 與敏感資訊掃描；目的為建立精確本機 commit 範圍。已知工作樹初始乾淨，所有變更由本 Session 產生；不 Push、不 Merge、不部署。狀態：STARTED，預計涉及 18 個檔案（實際以 staged diff 核對）。
- 操作後紀錄：第一次 staging 結果正好 18 個預期檔案（`AI_Work_Log/` 8、`docs/v2.1/` 5、package/test/frontend/backend 共 5）；`git diff --cached --check` PASS，無額外 build artifact 或 lockfile 漂移。完整 staged diff 已分批檢視；credential pattern scan 唯一命中為隔離測試程式中的固定合成測試密碼 `LocalTestPass!123`（供三個臨時用戶註冊／登入），不是任何真實帳密；無 Token、connection string 或憑證寫入。commit style 依歷史 `docs:` Conventional subject，使用 `fix: secure multiplayer identity and dice flow`。因後續修正交接文字與更新最新 audit advice，將再次 stage 並重查 cache。
- 操作後紀錄：第二次 staging 仍僅 18 個預期檔案，統計 829 insertions／133 deletions，`git diff --cached --check` PASS；無未暫存差異。Repo identity 再驗為本機 `C:\Users\jessi\Downloads\QuizGo`、origin `tuki0527/QuizGo`、分支 `fix/stability-security-v2.1`、Node `v22.17.0`、HEAD `59a26a1`，branch 顯示 ahead 3；不會 push。
- 操作前 WAL：準備執行本機 `git commit`，提交目前完整 staged 範圍；主旨 `fix: secure multiplayer identity and dice flow`，說明 REST／Socket 身分授權、Pages API 固定、骰子由伺服器決定及隔離測試；附 Copilot Co-authored-by trailer。預期只寫入目前本機 `fix/stability-security-v2.1` commit history；禁止 push／merge／部署。測試／Build／Lint 均已通過，staged diff 與敏感資訊已檢查；若 hooks 修改或拒絕，立即檢查並記錄，不跳過 hooks。
- 操作後紀錄：本機 commit 成功：`76a50ef4901e779ff9568cb7f916e2b5acd69471`，subject `fix: secure multiplayer identity and dice flow`；提交 18 個檔案，831 insertions／133 deletions。commit 前 `git diff --cached --check` PASS；hook 未回報修改或失敗。Commit 後 `git status --short --branch` 顯示乾淨，分支 `fix/stability-security-v2.1` ahead 4，HEAD 為上述 hash；無 push／merge／deploy。
- 操作後紀錄：依永久紀錄要求，於本次工作紀錄寫入 Phase 1 commit hash，並將 QG-V21-PHASE1 標為 DONE（等待使用者人工驗收）；更新 CURRENT_STATUS／HANDOVER 指向 Phase 1 acceptance gate。Build、Lint、`npm run test:phase1` 10/10 及 legacy unit regression 測試實際結果已記錄。Phase 2–9 尚未開始。
- 操作前 WAL：準備提交上述 commit hash 與 Phase 1 完成／交接狀態更新，僅包含 `AI_Work_Log/WORK_LOG.md`、`TASKS.md`、`CURRENT_STATUS.md`、`HANDOVER.md`；建立第二個本機文件紀錄 commit 以維持工作紀錄與交付一致，不執行 Push／Merge／部署。第一個實作 commit 為 `76a50ef4901e779ff9568cb7f916e2b5acd69471`。
- 操作後紀錄（2026-12-16 20:19:12 +08:00）：第二個本機紀錄 commit 成功：`8c9cbcd docs: record Phase 1 completion and handover`，4 個 AI_Work_Log 檔案變更；`git status --short --branch` 乾淨，分支 `fix/stability-security-v2.1` ahead 5。實作 Commit `76a50ef` 已寫入本紀錄；這筆最終紀錄 commit 的 hash 不再觸發遞迴 commit。未 Push／Merge／部署。下一步等待使用者 Phase 1 人工驗收，不進入 Phase 2。
- 操作前 WAL：準備只提交本檔新增的第二個紀錄 commit 成功結果，subject `docs: finalize Phase 1 work log`，附 Copilot Co-authored-by trailer。目的為將重要 Git 操作結果持久保存；不再遞迴追記本最終紀錄 commit hash，避免無限 commit。只操作本機開發分支，不 Push／Merge／部署。
