@echo off
chcp 65001 >nul
cd /d "%~dp0"
start "" "%~dp0desktop\node_modules\electron\dist\electron.exe" "%~dp0desktop"
