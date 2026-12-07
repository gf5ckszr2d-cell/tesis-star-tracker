@echo off
setlocal
set "G5_SCRIPT=%~dp0Star_Tracker_FPGA\Star_Tracker_Oficial\Generadores\Generador_cielo_G5\operar_banco.py"
if exist "%G5_SCRIPT%" goto python
echo No se encontro el programa del banco G5 en este clon.
pause
exit /b 1
:python
py -3 -c "import sys" >nul 2>&1
if not errorlevel 1 goto launch_py
python -c "import sys" >nul 2>&1
if not errorlevel 1 goto launch_python
echo Instala Python 3 para Windows y vuelve a abrir BANCO_G5.cmd.
pause
exit /b 1
:launch_py
py -3 -B "%G5_SCRIPT%" %*
goto done
:launch_python
python -B "%G5_SCRIPT%" %*
:done
set "G5_RESULT=%errorlevel%"
if not "%G5_RESULT%"=="0" pause
exit /b %G5_RESULT%
