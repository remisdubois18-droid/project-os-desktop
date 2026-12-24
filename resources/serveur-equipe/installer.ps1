<#
.SYNOPSIS
  Installe ou met à jour le petit serveur d'équipe de Project OS sur cette machine Windows.
.DESCRIPTION
  À lancer dans une fenêtre PowerShell ouverte « en tant qu'administrateur ». Relancer ce script d'une version plus récente met le serveur à
  jour : les données, l'adresse et le certificat restent.
.PARAMETER Adresse
  Nom ou adresse IP par lequel les ordinateurs de l'équipe joignent cette machine. Sans ce réglage : le nom de la machine.
.PARAMETER Port
  Port d'écoute. Sans ce réglage : celui déjà en place, sinon 8743.
.PARAMETER Donnees
  Dossier des données de l'équipe, sur un disque de cette machine.
.PARAMETER Sauvegarde
  Dossier où copier les données chaque nuit à 2 h. Sans ce réglage, aucune copie n'est faite.
#>
[CmdletBinding()]
param(
  [string]$Adresse = '',
  [ValidateRange(0, 65535)][int]$Port = 0,
  [string]$Donnees = (Join-Path $env:ProgramData 'Project OS Serveur'),
  [string]$Sauvegarde = ''
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2

$nom = 'Project OS Serveur'
$programme = Join-Path $env:ProgramFiles $nom
$ici = Split-Path -Parent $MyInvocation.MyCommand.Path

$moi = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $moi.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Ouvrez PowerShell « en tant qu''administrateur », puis relancez ce script.'
}
foreach ($valeur in @($Adresse, $Donnees, $Sauvegarde)) {
  if ($valeur -match '["\r\n]') { throw 'Un réglage contient un guillemet ou un retour à la ligne.' }
}
$Donnees = [IO.Path]::GetFullPath($Donnees).TrimEnd('\')
if ($Donnees.StartsWith('\\')) { throw 'Le dossier des données doit être sur un disque de cette machine, pas sur un partage.' }
if ($Port -eq 0) {
  $Port = 8743
  $gardes = Join-Path $Donnees 'serveur\reglages.json'
  if (Test-Path -LiteralPath $gardes) { $Port = (Get-Content -Raw -LiteralPath $gardes | ConvertFrom-Json).port }
}

# Arrêt de la version en place, le temps de remplacer ses fichiers.
$ancienne = Get-ScheduledTask -TaskName $nom -ErrorAction SilentlyContinue
if ($ancienne) {
  Stop-ScheduledTask -TaskName $nom
  for ($i = 0; $i -lt 50 -and (Get-ScheduledTask -TaskName $nom).State -eq 'Running'; $i++) { Start-Sleep -Milliseconds 200 }
}
New-Item -ItemType Directory -Force -Path $programme | Out-Null
foreach ($fichier in @('node.exe', 'serveur.js', 'LICENCES.txt', 'LICENCE-NODE.txt', 'desinstaller.ps1', 'LISEZ-MOI.txt')) {
  # Windows garde parfois l'ancien programme un instant après son arrêt.
  for ($i = 0; ; $i++) {
    try { Copy-Item -Force -LiteralPath (Join-Path $ici $fichier) -Destination $programme; break }
    catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 500 }
  }
  Unblock-File -LiteralPath (Join-Path $programme $fichier)
}

# Données : le système, les administrateurs et le compte de service LOCAL SERVICE seulement (noms donnés par leur identifiant : ils changent avec la langue).
New-Item -ItemType Directory -Force -Path $Donnees | Out-Null
& icacls.exe $Donnees /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-19:(OI)(CI)M' /Q | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Les accès du dossier $Donnees n'ont pas pu être réglés." }

$node = Join-Path $programme 'node.exe'
$serveur = Join-Path $programme 'serveur.js'
$reglages = "--donnees `"$Donnees`" --port $Port"
if ($Adresse -ne '') { $reglages += " --adresse `"$Adresse`"" }

$sansFin = New-TimeSpan -Seconds 0
$options = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit $sansFin
Register-ScheduledTask -Force -TaskName $nom -Description 'Petit serveur d''équipe de Project OS' `
  -Action (New-ScheduledTaskAction -Execute $node -Argument "`"$serveur`" demarrer $reglages" -WorkingDirectory $programme) `
  -Trigger (New-ScheduledTaskTrigger -AtStartup) `
  -Principal (New-ScheduledTaskPrincipal -UserId 'S-1-5-19' -LogonType ServiceAccount -RunLevel Limited) `
  -Settings $options | Out-Null

if ($Sauvegarde -ne '') {
  $Sauvegarde = [IO.Path]::GetFullPath($Sauvegarde).TrimEnd('\')
  Register-ScheduledTask -Force -TaskName "$nom - sauvegarde" -Description 'Copie des données du petit serveur d''équipe' `
    -Action (New-ScheduledTaskAction -Execute $node -Argument "`"$serveur`" sauvegarder `"$Sauvegarde`" --donnees `"$Donnees`"" -WorkingDirectory $programme) `
    -Trigger (New-ScheduledTaskTrigger -Daily -At '02:00') `
    -Principal (New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount) `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) | Out-Null
}

Get-NetFirewallRule -DisplayName $nom -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $nom -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Program $node -Profile Domain, Private | Out-Null

Start-ScheduledTask -TaskName $nom
$repond = $false
for ($i = 0; $i -lt 30 -and -not $repond; $i++) {
  Start-Sleep -Seconds 1
  & $node $serveur verifier --donnees $Donnees --port $Port 2>&1 | Out-Null
  $repond = $LASTEXITCODE -eq 0
}
if (-not $repond) {
  throw "Le serveur est installé mais ne répond pas. Pour lire pourquoi, lancez : & `"$node`" `"$serveur`" demarrer $reglages"
}

Write-Host ''
Write-Host 'Le serveur est installé et répond. Il redémarrera avec cette machine.'
Write-Host 'Adresse à coller dans Project OS (Équipe). Avec un code, elle ouvre une équipe neuve : ne la donnez qu''à la personne qui la crée.'
Write-Host ''
& $node $serveur lien --donnees $Donnees
if ($LASTEXITCODE -ne 0) { throw 'L''adresse n''a pas pu être lue.' }
