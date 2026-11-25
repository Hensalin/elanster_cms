@echo off
title Elanster CMS - get Framer designs
cd /d "%~dp0backend"
echo Reading Framer Marketplace public pages (up to 2000 designs).
echo This takes about 30-60 minutes. You can close it and run it again later: it continues where it stopped.
echo.
call node scripts/sync-framer.mjs 2000
echo.
echo Done. Restart the CMS (START-CMS.bat) to see the designs.
pause
