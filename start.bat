@echo off
echo Starting LBIOS Developer Kit...

echo Starting Backend API...
start "LBIOS Backend" cmd /k "cd backend && npm install && npm start"

echo Starting Worker Engine...
start "LBIOS Worker" cmd /k "cd backend && npm run worker"

echo Starting Frontend Dashboard...
start "LBIOS Frontend" cmd /k "cd frontend && npm install && npm run dev"

echo All services initiated. Check the opened windows for logs.
pause
