# CHANGELOG

## Unreleased

### Added
- 建立永久 `AGENTS.md` AI 開發規範。
- 建立 `.github/copilot-instructions.md`，讓 GitHub Copilot 自動取得並讀取根目錄規範。
- 建立永久 AI 工作紀錄機制所需的 CURRENT_STATUS、WORK_LOG、ISSUES、TEST_LOG、CHANGELOG 與 HANDOVER 文件。

### Changed
- `AI_Work_Log/TASKS.md` 與既有決策紀錄將保留歷史資料並新增本次治理任務。

### Fixed
- 無程式功能修正。

### Security
- 工作規範加入正式環境、敏感資訊及來源不明修改保護。

### Known Issues
- 正式環境 SQLite 持久化與公開網址人工驗收仍為既有待辦事項；本階段不進行部署。
