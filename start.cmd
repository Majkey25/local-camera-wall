@echo off
setlocal
cd /d "%~dp0"
set "launcher=%LOCALAPPDATA%\Kamery\open.html"
set "dashboard=http://127.0.0.1:8476"

call :open_running
if not errorlevel 1 exit /b 0

call npm.cmd start
if not errorlevel 1 exit /b 0
set "startup_error=%errorlevel%"

call :open_running
if not errorlevel 1 exit /b 0
echo.
echo Local Camera Wall could not start. See the error above.
pause
exit /b %startup_error%

:open_running
if not defined LOCALAPPDATA exit /b 1
if not exist "%launcher%" exit /b 1
"%SystemRoot%\System32\curl.exe" -q --fail --silent --noproxy "*" --connect-timeout 1 --max-time 2 "%dashboard%/" | "%SystemRoot%\System32\findstr.exe" /L /C:"<title>Cameras</title>" >nul
if errorlevel 1 exit /b 1
"%SystemRoot%\System32\curl.exe" -q --fail --silent --noproxy "*" --connect-timeout 1 --max-time 2 "%dashboard%/video-rtc.js" | "%SystemRoot%\System32\findstr.exe" /B /L /C:"export class VideoRTC extends HTMLElement" >nul
if errorlevel 1 exit /b 1
start "" "%launcher%"
exit /b %errorlevel%
