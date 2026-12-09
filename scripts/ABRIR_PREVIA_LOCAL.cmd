@echo off
setlocal
python "%~dp0previa_local.py" --abrir
if errorlevel 1 pause
