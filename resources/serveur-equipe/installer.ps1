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
  Dossier d'un disque de cette machine où copier les données chaque nuit à 2 h, dans un sous-dossier « Project OS Serveur » que seuls les
  administrateurs lisent. Un disque entier convient (D:\). Un autre dossier doit être réservé aux administrateurs, sinon quelqu'un pourrait le
  remplacer par le sien. Sans ce réglage, aucune copie n'est faite.
.PARAMETER Reprendre
  À donner quand ces dossiers existent déjà alors que le serveur n'est pas installé : réinstallation, ou données remises depuis une copie. Ne le
  donnez pas pour un dossier que vous ne connaissez pas : quelqu'un d'autre a pu le préparer.
#>
[CmdletBinding()]
param(
  [string]$Adresse = '',
  [ValidateRange(0, 65535)][int]$Port = 0,
  [string]$Donnees = (Join-Path $env:ProgramData 'Project OS Serveur'),
  [string]$Sauvegarde = '',
  [switch]$Reprendre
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
function Chemin([string]$texte, [switch]$disqueAussi) {
  $plein = [IO.Path]::GetFullPath($texte).TrimEnd('\')
  if ($disqueAussi -and $plein -match '^[A-Za-z]:$') { return "$plein\" }
  if ($plein -notmatch '^[A-Za-z]:\\') { throw "Choisissez un dossier d'un disque de cette machine, ni un disque entier ni un partage : $texte" }
  return $plein
}
$Donnees = Chemin $Donnees
$copies = if ($Sauvegarde -ne '') { Join-Path (Chemin $Sauvegarde -disqueAussi) $nom } else { '' }

function Regler([string]$quoi) {
  & icacls.exe @args /C /L /Q | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Les accès du dossier $quoi n'ont pas pu être réglés." }
}
# Seuls le système, les administrateurs et le compte de service LOCAL SERVICE y entrent (donnés par leur identifiant : leur nom change avec la langue).
function Proteger([string]$dossier, [string]$tache) {
  $deja = Get-ScheduledTask -TaskName $tache -ErrorAction SilentlyContinue
  $connu = $deja -and $deja.Actions[0].Arguments.Contains("`"$dossier`"")
  if (Test-Path -LiteralPath $dossier) {
    if (-not $connu -and -not $Reprendre) { throw "Le dossier $dossier existe déjà. S'il vient de vous (réinstallation, copie remise), relancez avec -Reprendre. Sinon, choisissez-en un autre." }
    $lien = @(Get-Item -Force -LiteralPath $dossier) + @(Get-ChildItem -Recurse -Force -LiteralPath $dossier) | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint } | Select-Object -First 1
    if ($lien) { throw "Le dossier $dossier contient un lien vers ailleurs : $($lien.FullName). Retirez-le d'abord." }
  }
  else { New-Item -ItemType Directory -Path $dossier | Out-Null }
  if (-not $connu) {
    # Ni le propriétaire d'avant, ni des accès donnés avant, ne restent.
    Regler $dossier $dossier /setowner '*S-1-5-32-544' /T
    Regler $dossier $dossier /reset
  }
  Regler $dossier $dossier /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-19:(OI)(CI)M'
  if (-not $connu -and (Get-ChildItem -Force -LiteralPath $dossier | Select-Object -First 1)) { Regler $dossier (Join-Path $dossier '*') /reset /T }
}
if ($Port -eq 0) {
  $Port = 8743
  $gardes = Join-Path $Donnees 'serveur\reglages.json'
  if (Test-Path -LiteralPath $gardes) { $Port = (Get-Content -Raw -LiteralPath $gardes | ConvertFrom-Json).port }
}

# Tout ce qui peut être refusé l'est avant d'arrêter le serveur en place.
Proteger $Donnees $nom
if ($copies -ne '') { Proteger $copies "$nom - sauvegarde" }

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
  Register-ScheduledTask -Force -TaskName "$nom - sauvegarde" -Description 'Copie des données du petit serveur d''équipe' `
    -Action (New-ScheduledTaskAction -Execute $node -Argument "`"$serveur`" sauvegarder `"$copies`" --donnees `"$Donnees`"" -WorkingDirectory $programme) `
    -Trigger (New-ScheduledTaskTrigger -Daily -At '02:00') `
    -Principal (New-ScheduledTaskPrincipal -UserId 'S-1-5-19' -LogonType ServiceAccount -RunLevel Limited) `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries) | Out-Null
}

Get-NetFirewallRule -DisplayName $nom -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $nom -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Program $node -Profile Domain, Private | Out-Null

Start-ScheduledTask -TaskName $nom
# Tant qu'il ne répond pas, la commande le dit sur la sortie des erreurs : ce n'est pas un échec du script.
$ErrorActionPreference = 'Continue'
$repond = $false
for ($i = 0; $i -lt 30 -and -not $repond; $i++) {
  Start-Sleep -Seconds 1
  & $node $serveur verifier --donnees $Donnees --port $Port 2>&1 | Out-Null
  $repond = $LASTEXITCODE -eq 0
}
$ErrorActionPreference = 'Stop'
if (-not $repond) {
  throw "Le serveur est installé mais ne répond pas. Pour lire pourquoi, lancez : & `"$node`" `"$serveur`" demarrer $reglages"
}

Write-Host ''
Write-Host 'Le serveur est installé et répond. Il redémarrera avec cette machine.'
Write-Host 'Adresse à coller dans Project OS (Équipe). Avec un code, elle ouvre une équipe neuve : ne la donnez qu''à la personne qui la crée.'
Write-Host ''
& $node $serveur lien --donnees $Donnees
if ($LASTEXITCODE -ne 0) { throw 'L''adresse n''a pas pu être lue.' }
