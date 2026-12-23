@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto nonode

if not exist node_modules\electron\package.json (
  echo First run: installing packages ...
  call npm install
)

call :ensure
if errorlevel 1 goto fail

call npm run dist
if errorlevel 1 goto fail
echo.
echo Done. Look in the release folder for GRBL-Plotter-portable.exe
pause
goto end

:nonode
echo.
echo Node.js is not installed. Download the LTS version from https://nodejs.org
echo then run this file again.
goto fail

:fail
echo.
echo Something went wrong - see the messages above.
echo If you see symbolic link errors: enable Developer Mode in Windows Settings
echo or run this file as Administrator.
echo If the Electron download failed: download the zip named in the messages
echo in a browser and put it into this folder, then run this file again.
pause
exit /b 1

:ensure
if exist node_modules\electron\dist\electron.exe if exist node_modules\electron\path.txt exit /b 0
echo.
echo Electron binary is missing - downloading it now ...
set NODE_USE_ENV_PROXY=1
set NODE_NO_WARNINGS=1
call node scripts\get-electron.js
if exist node_modules\electron\dist\electron.exe if exist node_modules\electron\path.txt exit /b 0
exit /b 1

:end
endlocal
