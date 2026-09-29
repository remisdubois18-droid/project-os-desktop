@echo off
chcp 65001 >nul
rem Chantier M, mission 3 - trousse de mesure de la transcription locale (R-34). Aucun droit d'administrateur requis.
setlocal
cd /d "%~dp0"
set "PY=%~dp0travail\python\tools\python.exe"
set "PYTHONNOUSERSITE=1"
set "PYTHONUTF8=1"
set "PIP_CONFIG_FILE=NUL"
set "PYVER=3.12.10"
set "PYSHA=0EB85C2DFCCCCF1B17352DE4C397F69194035B7D37149EACC16F1147D93DE3B8"
if exist "%PY%" goto paquets
if not exist travail mkdir travail
echo Téléchargement de Python %PYVER% (paquet officiel NuGet de python.org, 15 Mo, sans installation)...
curl.exe -L --fail --silent --show-error -o "travail\python.nupkg" "https://api.nuget.org/v3-flatcontainer/python/%PYVER%/python.%PYVER%.nupkg"
if errorlevel 1 goto erreur
set "GOT="
for /f "usebackq delims=" %%h in (`powershell -NoProfile -NonInteractive -Command "(Get-FileHash -Algorithm SHA256 -LiteralPath 'travail\python.nupkg').Hash"`) do set "GOT=%%h"
if /i not "%GOT%"=="%PYSHA%" (
  echo Empreinte de Python inattendue : %GOT% ; fichier supprimé, rien n'est utilisé.
  del "travail\python.nupkg"
  goto erreur
)
echo Empreinte SHA-256 de Python : conforme.
mkdir "travail\python"
tar.exe -xf "travail\python.nupkg" -C "travail\python"
if errorlevel 1 goto erreur
del "travail\python.nupkg"
:paquets
if exist "travail\python\paquets.ok" goto preparer
echo Installation des paquets Python de mesure dans travail\python (empreintes contrôlées)...
"%PY%" -m pip install --disable-pip-version-check --no-cache-dir --no-deps --only-binary=:all: --require-hashes -r requirements-windows.txt
if errorlevel 1 goto erreur
echo ok> "travail\python\paquets.ok"
:preparer
"%PY%" trousse\preparer.py %*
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
