@echo off
cd /d "%~dp0"
git add .
git commit -m "Flujo n8n probado de punta a punta, resultados de pruebas y seguridad"
git push
echo.
echo ---- Si dice main -^> main ya quedo actualizado ----
pause
