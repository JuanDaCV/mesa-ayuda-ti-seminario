@echo off
cd /d "%~dp0"
git config --global credential.helper manager
git push -u origin main
echo.
echo ---- Si arriba dice "main -> main" ya quedo subido ----
pause
