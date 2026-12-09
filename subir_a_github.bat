@echo off
chcp 65001 >nul
cd /d "%~dp0"
where git >nul 2>nul || (echo No tienes Git instalado. Descargalo de https://git-scm.com/download/win , instalalo con todo en Siguiente y vuelve a dar doble clic. & pause & exit /b)
if not exist .git git init
git config user.name >nul 2>nul || git config user.name "Juan David Carabali Velasco"
git config user.email >nul 2>nul || git config user.email "jdcarabali@estudiante.uniajc.edu.co"
git add .
git commit -m "Mesa de ayuda TI: base de datos, servidor MCP, flujo n8n y documentacion"
git branch -M main
git remote remove origin 2>nul
git remote add origin https://github.com/JuanDaCV/mesa-ayuda-ti-seminario.git
git push -u origin main
echo.
echo Si se abrio el navegador pidiendo iniciar sesion en GitHub, autoriza y listo.
pause
