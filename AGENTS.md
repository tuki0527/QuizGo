# QuizGo AI Agent 永久開發規範

本文件適用於所有在 QuizGo 專案執行工作的 AI Agent。所有工作與交接資訊都以專案根目錄 `AI_Work_Log/` 為唯一持久紀錄來源。

## 1. 專案身分驗證

在任何程式碼修改、套件安裝、Git 操作、資料庫操作或其他具有副作用的行為前，必須執行：

```powershell
Get-Location
git rev-parse --show-toplevel
git remote -v
git branch --show-current
git status --short --branch
git log -1 --oneline
```

預期條件：

- Repository：`tuki0527/QuizGo`
- Runtime：Node.js 22
- Language：TypeScript
- Backend：Express
- Realtime：Socket.IO
- Local Database：SQLite
- Entry Point：`server.ts`
- Frontend：`templates/index.html`

若 Repository 不符、是 Flask/Python 架構、缺少預期 TypeScript 結構、位於錯誤資料夾、在 main 準備修改，或存在來源不明的未提交修改，立即停止修改並回報差異，不得改寫其他 Repository。

## 2. Git 操作限制

- 禁止直接修改或推送 main。
- 未經使用者授權不得 Push。
- 禁止 Force Push、合併 main、自動正式部署或修改正式 Azure 資源。
- Commit 前檢查 `git status`、`git diff`、必要測試、敏感資訊與 Commit 範圍。
- 相關程式修改與工作紀錄應一起提交；Commit 後將實際 Hash 記入 `AI_Work_Log/WORK_LOG.md`。
- 本任務不得進行 V2.1 功能重構、Push、Merge 或部署。

## 3. 工作紀錄要求

開始新任務時依序讀取：

1. `AGENTS.md`
2. `AI_Work_Log/CURRENT_STATUS.md`
3. `AI_Work_Log/TASKS.md`
4. `AI_Work_Log/HANDOVER.md`
5. 最近的 `AI_Work_Log/WORK_LOG.md`

建立唯一 Session ID，記錄工作目標與預計項目。所有時間使用 Asia/Taipei（UTC+8），完整格式為 `YYYY-MM-DD HH:mm:ss +08:00`。

執行重要操作前先記錄準備操作、目的、預計影響、風險與狀態；操作後立即補充實際修改、指令、結果、錯誤與下一步。純讀取可合併摘要，但副作用操作與測試須逐項紀錄；例行工作紀錄更新不必遞迴記錄。

不可將工作紀錄僅保留在聊天視窗。不得刪除、覆蓋或竄改既有歷史紀錄。

## 4. 正式環境保護

禁止修改正式資料庫資料、正式 Azure 資源、正式環境設定或執行正式部署。任何公開紀錄不得包含密碼、Connection String、Token、API Key、Cookie、個資或可直接利用的漏洞細節；敏感輸出必須遮蔽。

## 5. 測試與驗收

修改後執行最小必要且可重現的驗證。測試結果只能記錄實際執行結果；未執行測試標記 `NOT_RUN`；Mock 不可描述成 Azure SQL 真實整合測試。只有完成並通過必要驗證的任務才可標記 `DONE`。

## 6. 工作交接

任何 Agent 都要維持以下文件：

- `AI_Work_Log/CURRENT_STATUS.md`
- `AI_Work_Log/WORK_LOG.md`
- `AI_Work_Log/TASKS.md`
- `AI_Work_Log/DECISIONS.md`
- `AI_Work_Log/ISSUES.md`
- `AI_Work_Log/TEST_LOG.md`
- `AI_Work_Log/CHANGELOG.md`
- `AI_Work_Log/HANDOVER.md`

工作中斷或模型切換時，這些文件必須足以恢復未完成事項。不得虛構進度、測試或成功結果。
