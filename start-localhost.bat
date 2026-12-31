@echo off
cd /d "%~dp0saraappbackend"
node scripts\localhost.js start
if errorlevel 1 (
    echo.
    pause
)
