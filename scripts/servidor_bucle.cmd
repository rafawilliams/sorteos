@echo off
rem Mantiene arriba el servidor: si servir.py termina (caída, proceso matado), lo vuelve a lanzar a los 5 s.
rem Lo ejecuta la tarea «Loteria-Servidor» (ver tarea_servidor.ps1). El «reiniciar si falla» del Programador de
rem tareas no sirve aquí: no actúa cuando un programa termina con código de error.
rem (Se espera con ping y no con timeout: timeout falla sin consola, que es como corre la tarea.)
cd /d "%~dp0.."
if not exist logs mkdir logs
:inicio
".venv\Scripts\python.exe" servir.py >> "logs\servidor.log" 2>&1
echo [%date% %time%] servir.py termino con codigo %errorlevel%; se reinicia en 5 s >> "logs\servidor.log"
ping -n 6 127.0.0.1 >nul
goto inicio
