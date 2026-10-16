<#
.SYNOPSIS
  Installation unique (environ 10 minutes) de la vérification nocturne sur ce poste.
.DESCRIPTION
  Vérifie Node.js, Git et l'accès au dépôt, puis crée la tâche planifiée « ProjectOS-Recette »
  qui lance nuit.ps1 chaque nuit (2 h par défaut), en réveillant le poste s'il est en veille.
  JDK 21 : facultatif, recommandé pour éprouver le lecteur Access ; sans lui, la recette de nuit continue et son
  rapport écrit « Composant Access non préparé (JDK 21 introuvable) : essais Access non exécutés ».
  Aucun droit administrateur requis (refusé sous un jeton administrateur). Retrait : Unregister-ScheduledTask ProjectOS-Recette
  Révision épinglée par défaut (revue du 2026-10-14 zone 4) : la tâche vérifie chaque nuit le SHA donné par
  -RevisionAttendue ; pour une nouvelle révision, relancez l'installation avec le nouveau SHA. -SuivreLaPointe fait
  vérifier la pointe mouvante de la branche, sur choix explicite : quiconque peut pousser sur la branche exécute
  alors du code sur ce poste chaque nuit.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\windows\installer-nuit.ps1 -Branche <branche> -RevisionAttendue <SHA complet> -CompteJetable
#>
param(
  [string]$Heure = '02:00',
  [Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._/-]*$')][string]$Branche,
  [ValidatePattern('^[0-9a-fA-F]{40}$')][string]$RevisionAttendue,
  [switch]$SuivreLaPointe,
  [switch]$CompteJetable,
  [switch]$PublierRapport
)
$ErrorActionPreference = 'Stop'
if (-not $CompteJetable) { throw 'La tâche doit être créée dans un compte Windows jetable ou une VM dédiée ; indiquez -CompteJetable après cette préparation.' }
if (-not $RevisionAttendue -and -not $SuivreLaPointe) { throw "Révision non épinglée : indiquez -RevisionAttendue <SHA complet> (recommandé), ou -SuivreLaPointe pour accepter explicitement qu'une révision mouvante soit exécutée chaque nuit sur ce poste." }
if ($RevisionAttendue -and $SuivreLaPointe) { throw 'Choisissez -RevisionAttendue ou -SuivreLaPointe, pas les deux.' }
$principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Installation refusée sous un jeton administrateur : créez la tâche depuis le compte jetable, compte standard non élevé.' }
foreach ($outil in 'node', 'npm', 'git') {
  if (-not (Get-Command $outil -ErrorAction SilentlyContinue)) {
    throw "Prérequis manquant : $outil. Installez Node.js 24 LTS (https://nodejs.org) et Git (https://git-scm.com), puis relancez."
  }
}
# JDK 21 : jamais bloquant ici. verifier-windows.ps1 le cherche à chaque recette (PROJECT_OS_BUILD_JAVA, JAVA_HOME, PATH, dossiers
# d'installation usuels) et lit sa version ; ce repérage-ci n'est qu'indicatif.
if (-not $env:PROJECT_OS_BUILD_JAVA -and -not $env:JAVA_HOME -and -not (Get-Command javac -ErrorAction SilentlyContinue)) {
  Write-Host "JDK 21 non repéré (facultatif, recommandé pour éprouver le lecteur Access) : la recette de nuit continuera sans lui et son rapport dira « Composant Access non préparé (JDK 21 introuvable) ». Pour l'éprouver, installez un JDK 21 (Eclipse Temurin, Microsoft Build of OpenJDK…) accessible à ce compte, ou désignez son java.exe par la variable d'environnement PROJECT_OS_BUILD_JAVA de ce compte."
}
$racine = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $racine
git check-ref-format --branch $Branche | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Nom de branche invalide.' }
git ls-remote --exit-code --heads origin $Branche | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Le dépôt GitHub n'est pas joignable depuis ce poste (connexion Git à configurer)." }

$script = Join-Path $racine 'scripts\windows\nuit.ps1'
$publication = if ($PublierRapport) { ' -PublierRapport' } else { '' }
$revision = if ($RevisionAttendue) { " -RevisionAttendue $RevisionAttendue" } else { ' -SuivreLaPointe' }
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$script`" -Branche `"$Branche`"$revision -CompteJetable$publication" -WorkingDirectory $racine
$declencheur = New-ScheduledTaskTrigger -Daily -At $Heure
$reglages = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 3)
Register-ScheduledTask -TaskName 'ProjectOS-Recette' -Action $action -Trigger $declencheur -Settings $reglages | Out-Null
$cible = if ($RevisionAttendue) { "révision $RevisionAttendue" } else { 'pointe mouvante (choix explicite)' }
Write-Host "Tâche « ProjectOS-Recette » créée : chaque nuit à $Heure, branche $Branche, $cible."
Write-Host "Essai immédiat : Start-ScheduledTask ProjectOS-Recette   |   Retrait : Unregister-ScheduledTask ProjectOS-Recette"
