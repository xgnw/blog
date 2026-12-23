@echo off
chcp 65001 >nul
setlocal
rem %~dp0 结尾自带反斜杠，直接拼进引号里会把引号转义掉（Electron 会收到 "...\desktop" 这种路径），这里先去掉结尾反斜杠
set "APPDIR=%~dp0"
set "APPDIR=%APPDIR:~0,-1%"

set "LOCAL=%APPDIR%\node_modules\electron\dist\electron.exe"
if exist "%LOCAL%" (
  start "" "%LOCAL%" "%APPDIR%"
  exit /b
)

set "LEGACY=%APPDIR%\..\..\..\halo-theme-github-static\desktop\node_modules\electron\dist\electron.exe"
if exist "%LEGACY%" (
  start "" "%LEGACY%" "%APPDIR%"
  exit /b
)

echo 没有找到 Electron 运行时。请在 desktop 目录执行 npm install 后重试。
pause
