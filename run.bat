@echo off
rem AgroNex AI - start the backend and open the app (Windows). Double-click this file.
setlocal
cd /d "%~dp0backend"

rem Stable JWT secret, generated once and kept out of git (backend\.jwt_secret).
if not exist .jwt_secret (
  powershell -NoProfile -Command "([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')) | Set-Content -NoNewline .jwt_secret"
)
set /p AGRONEX_JWT_SECRET=<.jwt_secret

rem Open the app a few seconds after the server starts.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 5; Start-Process '%~dp0index.html'"

echo Starting AgroNex AI backend on http://127.0.0.1:8000  (API docs: /docs)  -  press Ctrl+C to stop
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
pause
