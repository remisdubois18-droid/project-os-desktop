@echo off
rem Chantier M, mission 3 (M-8, TW5-1) - démarre la session Claude Code de la trousse, en mode Manuel (chaque action
rem hors des deux lanceurs vous est demandée), avec pour seul autre dossier « travail\resultats ». Aucun argument.
cd /d "%~dp0"
if not exist "%~dp0..\travail\resultats" mkdir "%~dp0..\travail\resultats"
claude --permission-mode default --add-dir "%~dp0..\travail\resultats"
