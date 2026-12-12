@echo off
setlocal
powershell.exe -NoLogo -NoProfile -STA -File "%~dp0StudioConnect.ps1"
if errorlevel 1 (
  echo.
  echo Studio Connect could not open. You can use TGG OS Home.url instead.
  pause
  exit /b 1
)
