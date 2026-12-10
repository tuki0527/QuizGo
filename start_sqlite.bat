@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==================================================
echo   QuizGo - Node.js + SQLite 本機開發啟動工具
echo ==================================================

where node >nul 2>nul
if errorlevel 1 (
  echo [錯誤] 找不到 Node.js，請先安裝 Node.js v22 或以上版本：https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] 初次啟動，正在安裝 npm 套件...
  call npm install
  if errorlevel 1 (
    echo [錯誤] npm install 失敗，請確認網路與 Node.js 版本。
    pause
    exit /b 1
  )
)

if "%PORT%"=="" set PORT=3000
if "%QUIZGO_SQLITE_PATH%"=="" set QUIZGO_SQLITE_PATH=%~dp0quizgo.db

echo [2/2] 啟動 QuizGo 統一伺服器（網頁 + API + Socket.IO + SQLite）
echo       資料庫路徑：%QUIZGO_SQLITE_PATH%
echo       遊戲網址  ：http://127.0.0.1:%PORT%
echo.
call npm run dev
pause
