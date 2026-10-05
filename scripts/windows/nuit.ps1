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
# Seule une copie masquée quitte le poste (nom du compte et du poste remplacés, R-49).
$anonyme = Join-Path $env:TEMP 'pos-verification-anonyme.txt'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\anonymiser.ps1 verification-windows.txt $anonyme
$masque = ($LASTEXITCODE -eq 0)
if (-not $masque) {
  Set-Content -Path $anonyme -Encoding UTF8 -Value "Recette Windows nocturne $date sur $commit : rapport gardé sur le poste (absent, ou masquage du nom du compte, du poste ou du domaine en échec). Rien d'autre n'est publié."
}
$dossier = Join-Path $env:TEMP 'pos-rapports'
if (Test-Path $dossier) { Remove-Item -Recurse -Force $dossier }
$origine = git remote get-url origin
git clone --quiet --branch claude/recette-windows $origine $dossier 2>$null
if ($LASTEXITCODE -ne 0) {
  git clone --quiet $origine $dossier
  Push-Location $dossier; git checkout -q --orphan claude/recette-windows; git rm -rfq .; Pop-Location
}
New-Item -ItemType Directory -Force (Join-Path $dossier 'rapports') | Out-Null
Copy-Item $anonyme (Join-Path $dossier "rapports\$date-$commit.txt")
Copy-Item $anonyme (Join-Path $dossier 'DERNIER.txt')
Remove-Item $anonyme
Push-Location $dossier
git add -A
$etat = if (-not $masque) { 'BLOQUÉ (masquage)' } elseif ($code -eq 0) { 'OK' } else { 'ÉCHEC' }
# Identité neutre : ni le nom ni l'adresse configurés sur le poste dans l'historique publié.
git -c "user.name=Recette Windows" -c "user.email=recette-windows@invalid" commit -qm "Recette Windows nocturne $date sur $commit : $etat"
git push -q origin claude/recette-windows
Pop-Location
exit $code
