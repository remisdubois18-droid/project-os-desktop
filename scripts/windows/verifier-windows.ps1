<#
.SYNOPSIS
  Vérification de Project OS sur un vrai poste Windows (remplace une CI Windows).

.DESCRIPTION
  Exécute, dans l'ordre : installation des dépendances, contrôle des types, frontières d'architecture,
  tests unitaires et d'intégration, parcours de bout en bout sur les sources, récupération des modèles du
  moteur de transcription local (téléchargement, empreintes épinglées), construction de
  l'installateur, installation silencieuse (profil utilisateur, sans droits administrateur) puis
  parcours de bout en bout sur l'application réellement installée.
  Un rapport est écrit dans verification-windows.txt à la racine du dépôt.

.PARAMETER SansInstallateur
  Ne construit ni n'installe l'application (vérification des sources uniquement).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1
#>
param([switch]$SansInstallateur, [switch]$CompteJetable, [ValidatePattern('^[0-9a-fA-F]{40}$')][string]$RevisionAttendue)

$ErrorActionPreference = 'Stop'
if (-not $SansInstallateur -and -not $CompteJetable) { throw 'Installation refusée : utilisez un compte Windows jetable ou une VM dédiée et indiquez -CompteJetable. PROJECT_OS_* est ignoré par le binaire installé et ne protège pas les dossiers connus ni le registre du compte.' }
$racine = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $racine
# Une session ouverte avant l'installation de Node peut avoir un PATH ancien.
$nodeInstalle = Join-Path $env:ProgramFiles 'nodejs'
if ((-not (Get-Command npm -ErrorAction SilentlyContinue)) -and (Test-Path (Join-Path $nodeInstalle 'npm.cmd'))) {
  $env:PATH = "$nodeInstalle;$env:PATH"
}
# Les essais HTTPS et de sauvegarde utilisent les outils livrés avec Git pour Windows.
$gitCommande = Get-Command git -ErrorAction SilentlyContinue
if ($gitCommande) {
  $gitOutils = Join-Path (Split-Path (Split-Path $gitCommande.Source -Parent) -Parent) 'usr\bin'
  if (Test-Path (Join-Path $gitOutils 'openssl.exe')) { $env:PATH = "$gitOutils;$env:PATH" }
}
$rapport = Join-Path $racine 'verification-windows.txt'
$resultats = New-Object System.Collections.Generic.List[string]

# Le rapport est publié (recette de nuit) : le dossier du profil n'y figure jamais en clair.
function SansProfil([string]$chemin) {
  [regex]::Replace($chemin, [regex]::Escape($env:USERPROFILE), '%USERPROFILE%', 'IgnoreCase')
}

function Ecrire([string]$texte) {
  Write-Host $texte
  Add-Content -Path $rapport -Value $texte -Encoding UTF8
}

function Etape([string]$nom, [scriptblock]$bloc) {
  Ecrire ''
  Ecrire "=== $nom ==="
  $debut = Get-Date
  try {
    $global:LASTEXITCODE = 0
    & $bloc
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "code de sortie $LASTEXITCODE" }
    $duree = [int]((Get-Date) - $debut).TotalSeconds
    $resultats.Add("OK     $nom ($duree s)")
    Ecrire "-> OK ($duree s)"
  } catch {
    $message = SansProfil $_.Exception.Message
    $resultats.Add("ÉCHEC  $nom : $message")
    Ecrire "-> ÉCHEC : $message"
    Resume
    exit 1
  }
}

# Étape d'essais (recette de nuit du 2026-10-05 : un échec sans détail) : sortie complète gardée sur le poste dans
# verification-windows-<nom>.log, jamais publiée ; en cas d'échec, les lignes qui nomment les essais en échec et leur
# cause sont recopiées au rapport (au plus 56 : 20 noms, 30 causes, 6 lignes de résumé), qui n'est publié que masqué (anonymiser.ps1). `cmd /c … 2>&1` : la
# sortie d'erreur de l'outil ne devient pas une erreur PowerShell (ErrorActionPreference = Stop).
function Essais([string]$nom, [string]$commande) {
  $journal = Join-Path $racine "verification-windows-$nom.log"
  $encodage = [Console]::OutputEncoding
  try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
  try { cmd /c "$commande 2>&1" | Tee-Object -FilePath $journal | Out-Host }
  finally { try { [Console]::OutputEncoding = $encodage } catch { } }
  $code = $LASTEXITCODE
  if ($code -ne 0) {
    $echap = [string][char]27
    # Séquences de terminal retirées ; noms des essais en échec (au plus 20), causes (au plus 30), puis le résumé final,
    # toujours gardé (revues MC78-CO-5, MC79-CO-6).
    $propres = @(Get-Content -LiteralPath $journal | ForEach-Object { $_ -replace ($echap + '\[[0-9;?]*[A-Za-z]'), '' })
    $noms = '^\s*(×\s|\d+\) )'
    $causes = '^\s*(FAIL\s|[A-Za-z]*Error:|Expected:|Received:)'
    $resume = '^\s*(Test Files\s|Tests\s+\d|\d+ (failed|flaky|passed|skipped)\b)'
    $lignes = @($propres | Where-Object { $_ -match $noms } | Select-Object -First 20) + @($propres | Where-Object { $_ -match $causes } | Select-Object -First 30) + @($propres | Where-Object { $_ -match $resume } | Select-Object -Last 6)
    Ecrire "Essais en échec (extrait, $($lignes.Count) lignes ; sortie complète gardée sur le poste : verification-windows-$nom.log) :"
    foreach ($ligne in $lignes) { Ecrire (SansProfil $ligne) }
  }
  $global:LASTEXITCODE = $code
}

function Resume {
  Ecrire ''
  Ecrire '=== Résumé ==='
  foreach ($r in $resultats) { Ecrire $r }
  Ecrire "Rapport : $(SansProfil $rapport)"
}

Set-Content -Path $rapport -Value "Vérification Project OS sur Windows — $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -Encoding UTF8
Ecrire "Système : $((Get-CimInstance Win32_OperatingSystem).Caption) $((Get-CimInstance Win32_OperatingSystem).Version)"
foreach ($outil in 'node', 'npm', 'git') {
  if (-not (Get-Command $outil -ErrorAction SilentlyContinue)) {
    Ecrire "Prérequis manquant : $outil. Installez Node.js 24 LTS (https://nodejs.org) et Git (https://git-scm.com)."
    exit 1
  }
}
Ecrire "Node : $(node --version) · npm : $(npm --version)"
$revision = git rev-parse --verify HEAD
if ($LASTEXITCODE -ne 0 -or $revision -notmatch '^[0-9a-f]{40}$') { throw 'Révision complète introuvable.' }
if ($RevisionAttendue -and $revision -ne $RevisionAttendue) { throw 'Le clone ne correspond pas à la révision attendue.' }
$modifications = git status --porcelain
if ($LASTEXITCODE -ne 0 -or $modifications) { throw 'La recette exige un clone propre ; aucune modification ne sera effacée.' }
Ecrire "Révision complète : $revision"
Ecrire "Compte de recette jetable déclaré : $CompteJetable"

Etape 'Installation des dépendances (npm ci)' { npm ci --no-audit --no-fund }
Etape 'Contrôle des types' { npm run typecheck }
Etape 'Frontières d''architecture' { npm run lint:boundaries }
Etape 'Tests unitaires et d''intégration' { Essais 'unitaires' 'npm test' }
Etape 'Parcours de bout en bout (sources)' { Essais 'e2e-sources' 'npm run test:e2e' }

if (-not $SansInstallateur) {
  # Prérequis de `npm run dist:win` (docs/DEVIN_LOCAL.md) : modèles du moteur de transcription local, empreintes SHA-256
  # épinglées ; sans eux l'inspection du paquet refuse l'installateur (recette hébergée du 2026-10-15).
  Etape 'Moteur de transcription local (modèles épinglés)' { node scripts/fetch-local-stt.mjs }
  $debutConstruction = Get-Date
  Etape 'Construction de l''installateur' { npm run dist:win }
  $script:exe = $null
  Etape 'Installation silencieuse (profil utilisateur)' {
    $version = (Get-Content -Raw (Join-Path $racine 'package.json') | ConvertFrom-Json).version
    $setup = Get-Item (Join-Path $racine "release\Project-OS-Setup-$version.exe")
    if ($setup.LastWriteTime -lt $debutConstruction) { throw 'Installateur antérieur à cette construction : refus de valider un ancien artefact.' }
    Ecrire "SHA-256 installateur : $((Get-FileHash $setup.FullName -Algorithm SHA256).Hash)"
    if (-not $setup) { throw 'installateur introuvable dans release\' }
    Ecrire "Installateur : $($setup.Name) ($([math]::Round($setup.Length / 1MB)) Mo)"
    $p = Start-Process -FilePath $setup.FullName -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "l'installateur a renvoyé $($p.ExitCode)" }
    $script:exe = Get-Item "$env:LOCALAPPDATA\Programs\Project OS\Project OS.exe"
    $asarConstruit = Join-Path $racine 'release\win-unpacked\resources\app.asar'
    $asarInstalle = Join-Path $script:exe.DirectoryName 'resources\app.asar'
    $hashConstruit = (Get-FileHash $asarConstruit -Algorithm SHA256).Hash
    $hashInstalle = (Get-FileHash $asarInstalle -Algorithm SHA256).Hash
    if ($hashConstruit -ne $hashInstalle) { throw 'Le code installé diffère du code construit : recette arrêtée.' }
    Ecrire "SHA-256 app.asar construit et installé : $hashInstalle"
    if (-not $script:exe) { throw 'application installée introuvable' }
    Ecrire "Installée : $(SansProfil $script:exe.FullName)"
    $global:LASTEXITCODE = 0
  }
  Etape 'Parcours de bout en bout (application installée)' {
    $env:PROJECT_OS_E2E_EXECUTABLE = $script:exe.FullName
    try { Essais 'e2e-installee' 'node scripts/run-e2e.mjs' } finally { Remove-Item Env:PROJECT_OS_E2E_EXECUTABLE -ErrorAction SilentlyContinue }
  }
}

Resume
Ecrire 'Toutes les vérifications ont réussi.'
