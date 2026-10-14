<#
.SYNOPSIS
  Vérification d'une branche explicitement choisie, dans un compte Windows jetable.
  Le rapport reste local sauf -PublierRapport. Aucune branche historique n'est implicite.
.DESCRIPTION
  Révision épinglée par défaut (revue du 2026-10-14 zone 4) : -RevisionAttendue <SHA complet> est exigée, car la
  recette exécute le code de la révision récupérée (npm ci, construction, installation). Suivre la pointe mouvante
  de la branche demande un choix explicite, -SuivreLaPointe : toute personne qui peut pousser sur la branche exécute
  alors du code sur ce poste. Refus sous un jeton administrateur (le compte jetable doit être un compte standard).
#>
param(
  [Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._/-]*$')][string]$Branche,
  [ValidatePattern('^[0-9a-fA-F]{40}$')][string]$RevisionAttendue,
  [switch]$SuivreLaPointe,
  [switch]$CompteJetable,
  [switch]$PublierRapport
)
$ErrorActionPreference = 'Stop'
if (-not $CompteJetable) { throw 'Recette installée : utilisez un compte Windows jetable ou une VM dédiée et indiquez -CompteJetable. Les variables PROJECT_OS_* ne protègent pas le binaire installé.' }
if (-not $RevisionAttendue -and -not $SuivreLaPointe) { throw "Révision non épinglée : indiquez -RevisionAttendue <SHA complet> (recommandé), ou -SuivreLaPointe pour accepter explicitement d'exécuter la pointe de la branche (toute personne qui peut pousser sur la branche exécute alors du code sur ce poste)." }
if ($RevisionAttendue -and $SuivreLaPointe) { throw 'Choisissez -RevisionAttendue ou -SuivreLaPointe, pas les deux.' }
$principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Recette refusée sous un jeton administrateur : lancez-la depuis le compte jetable, compte standard non élevé.' }
$racine = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $racine
function Invoke-RecipeGit([string[]]$GitArguments) {
  $sortie = & git @GitArguments
  if ($LASTEXITCODE -ne 0) { throw "Git a échoué ($LASTEXITCODE) : $($GitArguments[0]). Recette arrêtée." }
  return $sortie
}
Invoke-RecipeGit -GitArguments @('check-ref-format', '--branch', $Branche) | Out-Null
if (Invoke-RecipeGit -GitArguments @('status', '--porcelain')) { throw 'Le clone contient des modifications : utilisez un clone réservé à la recette. Rien ne sera écrasé.' }
Invoke-RecipeGit -GitArguments @('fetch', 'origin', $Branche) | Out-Null
$commit = (Invoke-RecipeGit -GitArguments @('rev-parse', '--verify', 'FETCH_HEAD^{commit}')).Trim()
if ($commit -notmatch '^[0-9a-f]{40}$') { throw 'Révision complète introuvable.' }
if ($RevisionAttendue -and $commit -ne $RevisionAttendue) { throw "Révision récupérée différente de celle attendue : $commit." }
Invoke-RecipeGit -GitArguments @('checkout', '--detach', $commit) | Out-Null
# Le SHA attendu est également vérifié par le script réellement présent dans cette révision.
& powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1 -CompteJetable -RevisionAttendue $commit
$code = $LASTEXITCODE
if (-not $PublierRapport) { Write-Host "Rapport local : verification-windows.txt ; révision $commit."; exit $code }

$date = Get-Date -Format 'yyyy-MM-dd-HHmmss'
$dossier = Join-Path $env:TEMP ('pos-rapports-' + [guid]::NewGuid().ToString('N'))
$anonyme = Join-Path $env:TEMP ('pos-verification-' + [guid]::NewGuid().ToString('N') + '.txt')
try {
  & powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\anonymiser.ps1 verification-windows.txt $anonyme
  if ($LASTEXITCODE -ne 0) { throw 'Masquage du rapport en échec : aucune publication.' }
  $origine = Invoke-RecipeGit -GitArguments @('remote', 'get-url', 'origin')
  Invoke-RecipeGit -GitArguments @('clone', '--quiet', '--branch', 'claude/recette-windows', $origine, $dossier) | Out-Null
  New-Item -ItemType Directory -Force (Join-Path $dossier 'rapports') | Out-Null
  Copy-Item $anonyme (Join-Path $dossier "rapports\$date-$commit.txt")
  Copy-Item $anonyme (Join-Path $dossier 'DERNIER.txt')
  Push-Location $dossier
  try {
    Invoke-RecipeGit -GitArguments @('add', '-A') | Out-Null
    $etat = if ($code -eq 0) { 'OK' } else { 'ÉCHEC' }
    Invoke-RecipeGit -GitArguments @('-c', 'user.name=Recette Windows', '-c', 'user.email=recette-windows@invalid', 'commit', '-qm', "Recette Windows $date sur $commit : $etat") | Out-Null
    Invoke-RecipeGit -GitArguments @('push', 'origin', 'claude/recette-windows') | Out-Null
  } finally { Pop-Location }
} finally {
  if (Test-Path $anonyme) { Remove-Item -LiteralPath $anonyme -Force }
  if (Test-Path $dossier) { Remove-Item -LiteralPath $dossier -Recurse -Force }
}
exit $code
