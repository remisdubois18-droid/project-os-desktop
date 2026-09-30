<#
.SYNOPSIS
  Vérification nocturne automatique de Project OS sur ce poste Windows.
.DESCRIPTION
  Récupère la dernière version de la branche de coordination, lance verifier-windows.ps1
  (tests, installateur, installation silencieuse, parcours sur l'application installée),
  puis publie le rapport sur la branche claude/recette-windows pour que les agents corrigent.
  Lancé par la tâche planifiée créée par installer-nuit.ps1 ; aucune action manuelle.
#>
param([string]$Branche = 'claude/cool-curie-c6snmd')
$ErrorActionPreference = 'Continue'
$racine = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $racine

git fetch origin $Branche
git checkout -f -B recette-locale "origin/$Branche"
$commit = git rev-parse --short HEAD

powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1
$code = $LASTEXITCODE

$date = Get-Date -Format 'yyyy-MM-dd-HHmm'
$dossier = Join-Path $env:TEMP 'pos-rapports'
if (Test-Path $dossier) { Remove-Item -Recurse -Force $dossier }
$origine = git remote get-url origin
git clone --quiet --branch claude/recette-windows $origine $dossier 2>$null
if ($LASTEXITCODE -ne 0) {
  git clone --quiet $origine $dossier
  Push-Location $dossier; git checkout -q --orphan claude/recette-windows; git rm -rfq .; Pop-Location
}
New-Item -ItemType Directory -Force (Join-Path $dossier 'rapports') | Out-Null
Copy-Item verification-windows.txt (Join-Path $dossier "rapports\$date-$commit.txt")
Copy-Item verification-windows.txt (Join-Path $dossier 'DERNIER.txt')
Push-Location $dossier
git add -A
$etat = if ($code -eq 0) { 'OK' } else { 'ÉCHEC' }
git commit -qm "Recette Windows nocturne $date sur $commit : $etat"
git push -q origin claude/recette-windows
Pop-Location
exit $code
