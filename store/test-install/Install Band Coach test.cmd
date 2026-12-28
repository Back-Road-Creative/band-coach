@echo off
setlocal
title Band Coach test install
set RC=2
if not exist "%~dp0package\install.ps1" (
  echo This was opened from inside the zip, so its other files are not here.
  echo Extract the whole zip first: right-click the zip, choose Extract All,
  echo then open the new folder and run this again.
  goto done
)
rem Started from PowerShell 7, Windows PowerShell would inherit its module
rem folders and fail to load its own. Unset, it uses its defaults.
set "PSModulePath="
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0package\install.ps1"
set RC=%ERRORLEVEL%
:done
echo.
if not defined BC_TEST_NO_PAUSE pause
exit /b %RC%
