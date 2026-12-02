@echo off
rem Quita el inicio automatico del agente de impresion (no borra la impresora ni los archivos).
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -Command "Stop-ScheduledTask -TaskName 'Nahitan Impresora' -ErrorAction SilentlyContinue; Unregister-ScheduledTask -TaskName 'Nahitan Impresora' -Confirm:$false -ErrorAction SilentlyContinue; Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -match 'NahitanImpresora|server\.js' -and $_.CommandLine -notmatch 'next' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; 'Agente detenido y quitado del inicio.'"
pause
