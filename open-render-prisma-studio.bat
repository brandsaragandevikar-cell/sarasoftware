@echo off
cd /d "%~dp0saraappbackend"
node scripts\render-prisma-studio.js %*
if errorlevel 1 (
    echo.
    pause
)
