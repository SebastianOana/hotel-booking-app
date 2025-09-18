@echo off
echo Building Hotel Booking App Installer...
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Error: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

REM Install dependencies if node_modules doesn't exist
if not exist "node_modules" (
    echo Installing dependencies...
    npm install
    if %errorlevel% neq 0 (
        echo Error: Failed to install dependencies
        pause
        exit /b 1
    )
)

REM Build the installer
echo Building installer...
npm run build-win
if %errorlevel% neq 0 (
    echo Error: Failed to build installer
    pause
    exit /b 1
)

echo.
echo ✅ Build completed successfully!
echo Installer created in: dist/
echo.
pause