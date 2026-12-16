@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\devin-local.ps1" -Action Verification
set "DEVIN_EXIT_CODE=%ERRORLEVEL%"
if not "%DEVIN_EXIT_CODE%"=="0" pause
exit /b %DEVIN_EXIT_CODE%
