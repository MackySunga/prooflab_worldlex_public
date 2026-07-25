@echo off
setlocal
cd /d "%~dp0"
echo.
echo ProofLab: World Lexical Language Network - Phase C
echo Starting local web server on http://localhost:8000
echo Press Ctrl+C to stop the server.
echo.
py -3 -m http.server 8000
if errorlevel 1 python -m http.server 8000
endlocal
