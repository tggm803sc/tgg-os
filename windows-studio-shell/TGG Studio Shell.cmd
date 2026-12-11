@echo off
setlocal
powershell.exe -NoLogo -NoProfile -File "%~dp0Open-TGG-Studio.ps1" %*
if errorlevel 1 exit /b 1
