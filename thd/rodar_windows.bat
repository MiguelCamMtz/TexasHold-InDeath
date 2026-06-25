@echo off
cls
echo ==========================================
echo                 THD - Texas Hold'in Death
echo ==========================================
echo.
where python >nul 2>nul
if %errorlevel%==0 (
    set PYTHON_CMD=python
) else (
    set PYTHON_CMD=py
)
%PYTHON_CMD% -m pip install -r requirements.txt
%PYTHON_CMD% -m uvicorn main:app --host 0.0.0.0 --port 8000
pause
