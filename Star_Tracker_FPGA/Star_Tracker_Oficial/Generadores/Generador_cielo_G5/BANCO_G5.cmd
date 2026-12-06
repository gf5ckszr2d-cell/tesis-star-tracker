@echo off
setlocal
set "PY_G5=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%PY_G5%" (
    "%PY_G5%" -B "%~dp0operar_banco.py" %*
) else (
    py -3 -B "%~dp0operar_banco.py" %*
)
if errorlevel 1 pause
