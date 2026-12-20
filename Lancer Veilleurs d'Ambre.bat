@echo off
chcp 65001 >nul
cd /d "%~dp0game"
if not exist node_modules (
  echo Premiere installation, patientez...
  call npm install
)
echo Lancement de Veilleurs d'Ambre sur http://localhost:5173 ...
call npm run dev -- --open --port 5173
pause
