@echo off
chcp 65001 >nul
rem Chantier M, mission 3 - trousse de mesure de la transcription locale (R-34). Aucun droit d'administrateur requis.
setlocal
cd /d "%~dp0"
set "PY=%~dp0travail\python\tools\python.exe"
set "PYTHONNOUSERSITE=1"
set "PYTHONUTF8=1"
set "PIP_CONFIG_FILE=NUL"
if not exist "%PY%" (
  echo Lancez d'abord 1-preparer.
  goto erreur
)
"%PY%" trousse\essai_manuel.py %*
if errorlevel 1 goto erreur
echo.
echo Terminé.
if not defined TROUSSE_SANS_PAUSE pause
exit /b 0
:erreur
echo.
echo Arrêt sur erreur (message ci-dessus). Relancer ce fichier reprend là où il s'est arrêté.
if not defined TROUSSE_SANS_PAUSE pause
exit /b 1
