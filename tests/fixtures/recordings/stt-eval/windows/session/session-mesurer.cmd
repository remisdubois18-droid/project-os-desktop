@echo off
rem Chantier M, mission 3 (M-8, TW4-1) - lanceur pour la session Claude Code (dossier « session »).
rem La mesure s'ouvre dans une fenêtre à part (elle dure environ une journée et survit à la session) ; elle attend
rem que le propriétaire coupe le réseau (au plus 120 min), puis mesure. Les arguments sont transmis à 2-mesurer.
start "Mesure de la transcription locale" cmd /c ""%~dp0..\2-mesurer.cmd" --attendre-reseau-coupe 120 %*"
exit /b %errorlevel%
