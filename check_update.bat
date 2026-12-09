@echo off
rem Run after every update: tells you in plain words if something is wrong.
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto NOVENV
".venv\Scripts\python.exe" -m pip install -q -r requirements.txt
".venv\Scripts\python.exe" tools\check_update.py
goto END
:NOVENV
echo Python environment (.venv) not found. Run  deploy\setup.ps1  once first.
:END
pause
