@echo off
setlocal
if not exist "%~dp0app\Band Coach Test.exe" (
  echo This was opened from inside the zip, so the app is not here.
  echo Extract the whole zip first: right-click the zip, choose Extract All,
  echo then open the new folder and run this again.
  echo.
  pause
  exit /b 2
)
start "" "%~dp0app\Band Coach Test.exe"
