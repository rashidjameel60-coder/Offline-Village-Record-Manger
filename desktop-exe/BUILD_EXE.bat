@echo off
setlocal
title Village Record Manager - Windows EXE Builder

echo ============================================================
echo   Village Record Manager - Offline Windows EXE Builder
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this PC.
  echo Please download and install Node.js LTS from: https://nodejs.org
  echo After installing Node.js, double-click this file again.
  pause
  exit /b 1
)

echo [1/3] Building offline web app in root folder...
pushd "%~dp0.."
if not exist "node_modules" (
  echo Installing web dependencies first...
  call npm install
  if errorlevel 1 (
    popd
    echo [ERROR] Failed to install root dependencies.
    pause
    exit /b 1
  )
)
call npm run build
if errorlevel 1 (
  popd
  echo [ERROR] Web build failed.
  pause
  exit /b 1
)
popd

echo.
echo [2/3] Installing Windows EXE packager in desktop-exe...
pushd "%~dp0"
if not exist "node_modules" (
  call npm install
  if errorlevel 1 (
    popd
    echo [ERROR] Failed to install Electron dependencies.
    pause
    exit /b 1
  )
)

echo.
echo [3/3] Creating Windows Setup.exe and Portable.exe...
call npm run build:exe
if errorlevel 1 (
  popd
  echo [ERROR] Failed to build EXE.
  pause
  exit /b 1
)
popd

echo.
echo ============================================================
echo   SUCCESS! Your offline EXE installers are ready in:
echo   desktop-installer-output\
echo ============================================================
if exist "%~dp0..\desktop-installer-output" (
  explorer "%~dp0..\desktop-installer-output"
)
pause
