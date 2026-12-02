#Requires -RunAsAdministrator
# Instalador del agente de impresion Nahitan para la PC de la caja.
# - Instala Node.js si falta
# - Copia el agente a C:\NahitanImpresora
# - Crea la impresora "POS-80" sobre el puerto USB de la termica
# - Deja el agente arrancando solo con Windows (sin ventanas)
# - Crea el acceso directo "Nahitan Caja" en el escritorio
# Uso: doble clic en instalar.bat
param(
  [string]$PrinterName = 'POS-80',
  [string]$Port,
  [string]$AppUrl = 'https://nahitan-pos.vercel.app/caja'
)
$ErrorActionPreference = 'Stop'
$Dest = 'C:\NahitanImpresora'
$Src = $PSScriptRoot
$TaskName = 'Nahitan Impresora'

function Paso($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }

try {
  # ---------------------------------------------------------------- Node.js
  Paso 'Node.js'
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) {
    Write-Host 'Instalando Node.js LTS (puede tardar unos minutos)...'
    winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $node = (Get-Command node -ErrorAction SilentlyContinue).Source
    if (-not $node) { throw 'No se pudo instalar Node.js. Instalarlo desde https://nodejs.org (LTS) y volver a ejecutar.' }
  }
  Write-Host "Node: $node ($(& $node -v))"

  # ---------------------------------------------------------------- Archivos
  Paso "Copiando el agente a $Dest"
  # Si ya estaba instalado, frenar el agente viejo antes de pisar archivos.
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -match 'server\.js' -and $_.CommandLine -notmatch 'next' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

  if ($Src -ne $Dest) {
    New-Item -ItemType Directory -Force $Dest | Out-Null
    $teniaConfig = Test-Path "$Dest\config.json"
    Get-ChildItem $Src -Exclude 'out', 'config.json', 'agent.log' |
      Copy-Item -Destination $Dest -Recurse -Force
    if (-not $teniaConfig) { Copy-Item "$Src\config.json" $Dest }
    else { Write-Host 'Se conserva el config.json que ya estaba instalado.' }
  }

  # ---------------------------------------------------------------- Impresora
  Paso 'Impresora'
  $existente = Get-Printer -Name $PrinterName -ErrorAction SilentlyContinue
  if ($existente) {
    Write-Host "Ya existe la impresora '$PrinterName' (puerto $($existente.PortName))."
  } else {
    if (-not $Port) {
      $usados = @(Get-Printer | ForEach-Object PortName)
      $libres = @(Get-PrinterPort | Where-Object { $_.Name -like 'USB*' -and $usados -notcontains $_.Name })
      if ($libres.Count -eq 0) {
        throw 'No se encontro la impresora USB. Conectarla, encenderla, esperar 10 segundos y volver a ejecutar.'
      }
      if ($libres.Count -gt 1) {
        $libres | Format-Table Name, Description -AutoSize | Out-Host
        $Port = Read-Host 'Hay varios puertos USB libres. Escribi el de la impresora (ej: USB001)'
      } else {
        $Port = $libres[0].Name
      }
    }
    Add-PrinterDriver -Name 'Generic / Text Only'
    Add-Printer -Name $PrinterName -DriverName 'Generic / Text Only' -PortName $Port
    Write-Host "Impresora '$PrinterName' creada en $Port."
  }

  # Modo Windows + nombre de impresora en config.json
  & $node -e "const f=process.argv[1];const c=JSON.parse(require('fs').readFileSync(f,'utf8').replace(/^﻿/,''));c.mode='windows';c.windowsPrinterName=process.argv[2];require('fs').writeFileSync(f,JSON.stringify(c,null,2)+'\n')" "$Dest\config.json" $PrinterName
  if ($LASTEXITCODE) { throw 'No se pudo actualizar config.json' }

  # ---------------------------------------------------------------- Inicio automatico
  Paso 'Inicio automatico con Windows'
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  $action = New-ScheduledTaskAction -Execute 'cmd.exe' `
    -Argument "/c `"`"$node`" server.js >> agent.log 2>&1`"" -WorkingDirectory $Dest
  $alIniciar = New-ScheduledTaskTrigger -AtStartup
  # Cada 5 minutos revisa: si el agente se cayo, lo vuelve a abrir (si esta andando no hace nada).
  $vigilante = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
  $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $alIniciar, $vigilante `
    -Principal $principal -Settings $settings | Out-Null
  Start-ScheduledTask -TaskName $TaskName

  $ok = $false
  for ($i = 0; $i -lt 20 -and -not $ok; $i++) {
    Start-Sleep 1
    try { Invoke-RestMethod http://localhost:9123/health -TimeoutSec 2 | Out-Null; $ok = $true } catch {}
  }
  if (-not $ok) { throw "El agente no arranco. Revisar $Dest\agent.log" }
  Write-Host 'Agente funcionando en http://localhost:9123'

  # ---------------------------------------------------------------- Acceso directo
  Paso 'Acceso directo en el escritorio'
  $navegador = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($navegador) {
    $ws = New-Object -ComObject WScript.Shell
    $lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Nahitan Caja.lnk'))
    $lnk.TargetPath = $navegador
    $lnk.Arguments = "--app=$AppUrl"
    if (Test-Path "$Dest\nahitan.ico") { $lnk.IconLocation = "$Dest\nahitan.ico" }
    $lnk.Save()
    Write-Host 'Creado "Nahitan Caja" en el escritorio.'
  } else {
    Write-Host "No se encontro Chrome ni Edge. Abrir a mano: $AppUrl" -ForegroundColor Yellow
  }

  # ---------------------------------------------------------------- Prueba
  Paso 'Imprimiendo pagina de prueba'
  Invoke-RestMethod http://localhost:9123/print/test -Method Post -Body '{}' -ContentType 'application/json' | Out-Null
  Write-Host "`nLISTO. Deberia haber salido un ticket de PRUEBA." -ForegroundColor Green
  Write-Host "Datos del local (nombre, direccion, telefono): editar $Dest\config.json y reiniciar la PC."
} catch {
  Write-Host "`nERROR: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
