@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "LOCAL=%~dp0node_modules\electron\dist\electron.exe"
if exist "%LOCAL%" (
  start "" "%LOCAL%" "%~dp0"
  exit /b
)
set "LEGACY=%~dp0..\..\..\halo-theme-github-static\desktop\node_modules\electron\dist\electron.exe"
if exist "%LEGACY%" (
  start "" "%LEGACY%" "%~dp0"
  exit /b
)
echo 没有找到 Electron 运行时。请在 desktop 目录执行 npm install 后重试。
pause