<#
.SYNOPSIS
  Installation unique (environ 10 minutes) de la vérification nocturne sur ce poste.
.DESCRIPTION
  Vérifie Node.js, Git et l'accès au dépôt, puis crée la tâche planifiée « ProjectOS-Recette »
  qui lance nuit.ps1 chaque nuit (2 h par défaut), en réveillant le poste s'il est en veille.
  Aucun droit administrateur requis. Retrait : Unregister-ScheduledTask ProjectOS-Recette
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\windows\installer-nuit.ps1
#>
param([string]$Heure = '02:00')
$ErrorActionPreference = 'Stop'
foreach ($outil in 'node', 'npm', 'git') {
  if (-not (Get-Command $outil -ErrorAction SilentlyContinue)) {
    throw "Prérequis manquant : $outil. Installez Node.js 24 LTS (https://nodejs.org) et Git (https://git-scm.com), puis relancez."
  }
}
$racine = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $racine
git ls-remote --heads origin | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Le dépôt GitHub n'est pas joignable depuis ce poste (connexion Git à configurer)." }

$script = Join-Path $racine 'scripts\windows\nuit.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`"" -WorkingDirectory $racine
$declencheur = New-ScheduledTaskTrigger -Daily -At $Heure
$reglages = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 3)
Register-ScheduledTask -TaskName 'ProjectOS-Recette' -Action $action -Trigger $declencheur -Settings $reglages -Force | Out-Null
Write-Host "Tâche « ProjectOS-Recette » créée : chaque nuit à $Heure."
Write-Host "Essai immédiat : Start-ScheduledTask ProjectOS-Recette   |   Retrait : Unregister-ScheduledTask ProjectOS-Recette"
