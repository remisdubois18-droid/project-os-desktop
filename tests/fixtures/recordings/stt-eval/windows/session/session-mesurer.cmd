@echo off
rem Chantier M, mission 3 (M-8, TW5-3) - lanceur de la session Claude Code : aucun argument (tout argument est ignoré).
rem La mesure s'ouvre dans une fenêtre à part, pose elle-même ses questions au propriétaire et attend qu'il coupe
rem le réseau (au plus 120 min) ; elle dure environ une journée et ne dépend pas de la session.
start "Mesure de la transcription locale" cmd /c ""%~dp0..\2-mesurer.cmd" --attendre-reseau-coupe 120"
exit /b 0
