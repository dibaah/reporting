@echo off
rem Starts the report preview: updates the database, starts the server, opens the browser.
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto NOVENV
".venv\Scripts\python.exe" tools\run_preview.py %*
goto END
:NOVENV
echo Python environment (.venv) not found. Run  deploy\setup.ps1  once first, or:  python -m venv .venv  and  .venv\Scripts\pip install -r requirements.txt
:END
pause
