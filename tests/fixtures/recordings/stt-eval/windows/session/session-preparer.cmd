@echo off
rem Chantier M, mission 3 (M-8, TW4-1) - lanceur pour la session Claude Code (dossier « session ») : sans pause finale.
set "TROUSSE_SANS_PAUSE=1"
call "%~dp0..\1-preparer.cmd"
exit /b %errorlevel%
