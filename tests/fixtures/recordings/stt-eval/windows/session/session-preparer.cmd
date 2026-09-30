@echo off
rem Chantier M, mission 3 (M-8, TW5-3) - lanceur de la session Claude Code : aucun argument (tout argument est ignoré).
rem La préparation s'ouvre dans une fenêtre à part ; la session n'en lit pas la sortie et ne la relance jamais tant
rem que cette fenêtre est ouverte (verrou, TW5-4).
start "Préparation de la mesure" cmd /c ""%~dp0..\1-preparer.cmd""
exit /b 0
