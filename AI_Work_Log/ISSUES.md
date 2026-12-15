# ISSUES

## ISSUE-001：起始資料夾不是 Git Repository

- Severity：Medium
- 問題描述：初始工作目錄 `C:\Users\jessi\Downloads\QuizGo-azure` 與巢狀目錄不是 Git Repository。
- Reproduction：執行 `git rev-parse --show-toplevel`，回傳 not a git repository。
- 錯誤訊息：`fatal: not a git repository (or any of the parent directories): .git`
- 可能原因：工作目標資料夾與實際 Repository 路徑分離或目錄為未初始化副本。
- 目前處理狀態：RESOLVED
- 修正方案：切換至已驗證的 `C:\Users\jessi\Downloads\QuizGo`，確認 remote 為 `tuki0527/QuizGo`。
- 驗證結果：已確認正確 Repository；未在錯誤資料夾執行任何修改。
