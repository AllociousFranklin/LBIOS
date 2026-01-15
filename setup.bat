@echo off
echo ==========================================
echo       LBIOS SYSTEM SETUP SCRIPTS
echo ==========================================

echo [1/4] Installing Backend Dependencies...
cd backend
call npm install
call npm install @google/generative-ai@latest

echo [2/4] Initializing Database...
call node init_db.js
cd ..

echo [3/4] Installing Playwright Browsers (Required for Scraping)...
cd backend
call npx playwright install
cd ..

echo [4/4] Installing Frontend Dependencies...
cd frontend
call npm install
cd ..

echo ==========================================
echo       SETUP COMPLETE!
echo ==========================================
echo You can now use start.bat to run the system.
pause
