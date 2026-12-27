@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto :install
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 18 ? 0 : 1)"
if errorlevel 1 goto :install
node scripts\launch.mjs %*
if errorlevel 1 pause
exit /b %errorlevel%

:install
echo 请安装 Node.js 18 或更新版本，然后重新打开此文件。
pause
exit /b 1
