@echo off
setlocal
if exist "%~dp0release\win-unpacked\Bookworm Dutch.exe" (
  start "" "%~dp0release\win-unpacked\Bookworm Dutch.exe"
  exit /b 0
)
for %%F in ("%~dp0release\Bookworm-Dutch-*-windows-x64-portable.exe") do (
  if exist "%%~fF" (
    start "" "%%~fF"
    exit /b 0
  )
)
echo No Windows build found. Extract the Windows ZIP and launch Bookworm Dutch.exe.
echo To build from source: npm ci ^&^& npm run dist:win
pause
exit /b 1
