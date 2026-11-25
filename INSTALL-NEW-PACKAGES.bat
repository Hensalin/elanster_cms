@echo off
title Elanster CMS - install new packages
setlocal
cd /d "%~dp0"
echo ============================================================
echo  1/3  Install frontend packages (gsap, lenis)
echo ============================================================
cd frontend
call npm install --no-audit --no-fund || goto :fail
cd ..
echo ============================================================
echo  2/3  Install backend packages
echo ============================================================
cd backend
call npm install --no-audit --no-fund || goto :fail
echo ============================================================
echo  3/3  Update the database (adds template tables, safe to repeat)
echo ============================================================
call npm run db:update || goto :fail
cd ..
echo.
echo  Done. Close the CMS window, start START-CMS.bat again, then open localhost:3000/templates
pause
exit /b 0
:fail
echo.
echo  Something failed. Read the red message above and send a screenshot.
pause
exit /b 1
