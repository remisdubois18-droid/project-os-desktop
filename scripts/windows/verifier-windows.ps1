<#
.SYNOPSIS
  Vérification de Project OS sur un vrai poste Windows (remplace une CI Windows).

.DESCRIPTION
  Exécute, dans l'ordre : préparation du lecteur Access facultatif si un JDK 21 est déjà installé (Jackcess
  téléchargé une fois et vérifié par empreinte ; sans JDK 21, la recette continue, le rapport le dit et les essais
  Access s'ignorent avec motif), installation des dépendances, contrôle des types, frontières
  d'architecture, tests unitaires et d'intégration, parcours de bout en bout sur les sources, récupération des
  modèles du moteur de transcription local (téléchargement, empreintes épinglées), construction de
  l'installateur, installation silencieuse (profil utilisateur, sans droits administrateur) puis
  parcours de bout en bout sur l'application réellement installée.
  Les lecteurs OneNote (.one) et ODF Base (.odb) sont actifs sous Linux x64 seulement à cette révision : ils ne sont pas
  préparés ici, leurs essais sont ignorés avec motif et le rapport les signale comme non éprouvés sur cette plate-forme.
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
# Étape facultative en échec (vérification incomplète) et composants non éprouvés sur ce poste : jamais présentés comme réussis.
$script:incomplete = $false
$script:nonEprouve = New-Object System.Collections.Generic.List[string]
$script:etatAccess = 'Lecteur Access : état non établi.'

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

# Étape d'un composant facultatif : son échec n'arrête pas la recette (le diagnostic des étapes suivantes est gardé), mais il est
# consigné au rapport et rend la vérification incomplète (code de sortie 1 à la fin). Rend $true si l'étape a réussi.
function EtapeFacultative([string]$nom, [scriptblock]$bloc) {
  Ecrire ''
  Ecrire "=== $nom ==="
  $debut = Get-Date
  try {
    $global:LASTEXITCODE = 0
    & $bloc | Out-Host
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "code de sortie $LASTEXITCODE" }
    $duree = [int]((Get-Date) - $debut).TotalSeconds
    $resultats.Add("OK     $nom ($duree s)")
    Ecrire "-> OK ($duree s)"
    return $true
  } catch {
    $message = SansProfil $_.Exception.Message
    $resultats.Add("ÉCHEC  $nom : $message (étape facultative, recette poursuivie)")
    Ecrire "-> ÉCHEC : $message (étape facultative : la recette continue, la vérification sera déclarée incomplète)"
    $script:incomplete = $true
    $global:LASTEXITCODE = 0
    return $false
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

# Interroge un java.exe candidat (`-XshowSettings:properties -version`, options JVM ambiantes retirées comme le fait le produit) :
# rend sa version majeure (forme historique « 1.8 » = Java 8 comprise) et le dossier réel du runtime qu'il annonce (`java.home`), ou
# $null. Les deux flux sont lus en tâche de fond AVANT l'attente : la borne de 10 s s'applique réellement (un ReadToEnd synchrone
# attendrait la fin du processus sans limite) ; un java.exe qui ne rend pas la main est arrêté et écarté.
function InterrogerJava([string]$chemin) {
  $demande = New-Object System.Diagnostics.ProcessStartInfo
  $demande.FileName = $chemin
  # Flux en UTF-8 des deux côtés (Java 19+ écrit un flux redirigé dans son encodage natif, la console .NET lit la page OEM) :
  # un `java.home` sous un profil non ASCII (C:\Users\Hélène\…) est relu tel quel (relecture du 2026-10-16 ; non exécuté sous Windows).
  $demande.Arguments = '-Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -XshowSettings:properties -version'
  $demande.UseShellExecute = $false
  $demande.CreateNoWindow = $true
  $demande.RedirectStandardOutput = $true
  $demande.RedirectStandardError = $true
  $demande.StandardOutputEncoding = [System.Text.Encoding]::UTF8
  $demande.StandardErrorEncoding = [System.Text.Encoding]::UTF8
  foreach ($variable in 'JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS', '_JAVA_OPTIONS', 'CLASSPATH') { $demande.EnvironmentVariables.Remove($variable) }
  try { $processus = [System.Diagnostics.Process]::Start($demande) } catch { return $null }
  try {
    $sortie = $processus.StandardOutput.ReadToEndAsync()
    $erreurs = $processus.StandardError.ReadToEndAsync()
    if (-not $processus.WaitForExit(10000)) {
      try { $processus.Kill() } catch { }
      return $null
    }
    if (-not [System.Threading.Tasks.Task]::WaitAll([System.Threading.Tasks.Task[]]@($sortie, $erreurs), 5000)) { return $null }
    $texte = $erreurs.Result + "`n" + $sortie.Result
  } finally { $processus.Dispose() }
  if (-not ($texte -match '(?:openjdk|java) version "(\d+)(?:\.(\d+))?')) { return $null }
  $majeure = if ($Matches[1] -eq '1' -and $Matches[2]) { [int]$Matches[2] } else { [int]$Matches[1] }
  if (-not ($texte -match '(?m)^\s*java\.home = (.+?)\s*$')) { return $null }
  return [pscustomobject]@{ Majeure = $majeure; Dossier = $Matches[1] }
}

# JDK 21 minimum (java.exe et javac.exe) pour préparer le lecteur Access facultatif : la passerelle est compilée à la préparation.
# Candidats par ordre de préférence (PROJECT_OS_BUILD_JAVA, machine hébergée, JAVA_HOME, PATH, installations usuelles). La version
# est lue sur la sortie du candidat, jamais déduite d'un nom de dossier. Le JDK retenu est le dossier réel que le candidat annonce
# (`java.home`), pas le dossier du candidat : un raccourci comme `Common Files\Oracle\Java\javapath` (copies de java.exe hors du JDK,
# MSI d'Oracle) n'est donc jamais pris pour JAVA_HOME. Rend le JDK (java.exe, dossier, version), ou $null.
function TrouverJdk21 {
  $candidats = New-Object System.Collections.Generic.List[string]
  if ($env:PROJECT_OS_BUILD_JAVA) { $candidats.Add($env:PROJECT_OS_BUILD_JAVA) }
  foreach ($jdk in @($env:JAVA_HOME_21_X64, $env:JAVA_HOME)) { if ($jdk) { $candidats.Add((Join-Path $jdk 'bin\java.exe')) } }
  $dansPath = Get-Command java -ErrorAction SilentlyContinue
  if ($dansPath) { $candidats.Add($dansPath.Source) }
  foreach ($editeur in "$env:ProgramFiles\Eclipse Adoptium", "$env:ProgramFiles\Microsoft", "$env:ProgramFiles\Java", "$env:ProgramFiles\Amazon Corretto", "$env:ProgramFiles\Zulu", "$env:LOCALAPPDATA\Programs\Eclipse Adoptium") {
    if (Test-Path -LiteralPath $editeur) {
      foreach ($dossier in (Get-ChildItem -LiteralPath $editeur -Directory | Sort-Object Name -Descending)) { $candidats.Add((Join-Path $dossier.FullName 'bin\java.exe')) }
    }
  }
  foreach ($chemin in ($candidats | Select-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $chemin -PathType Leaf)) { continue }
    # Lecture directe des flux : la sortie d'erreur de java ne devient pas une erreur PowerShell (ErrorActionPreference = Stop).
    $runtime = InterrogerJava $chemin
    if (-not $runtime -or $runtime.Majeure -lt 21) { continue }
    $java = Join-Path $runtime.Dossier 'bin\java.exe'
    if (-not (Test-Path -LiteralPath $java -PathType Leaf) -or -not (Test-Path -LiteralPath (Join-Path $runtime.Dossier 'bin\javac.exe') -PathType Leaf)) { continue }
    return [pscustomobject]@{ Java = $java; Dossier = $runtime.Dossier; Majeure = $runtime.Majeure }
  }
  return $null
}

function Resume {
  Ecrire ''
  Ecrire '=== Résumé ==='
  foreach ($r in $resultats) { Ecrire $r }
  # Composants actifs sous Linux x64 seulement à cette révision : leurs essais s'ignorent d'eux-mêmes ici, que la recette les
  # ait atteints ou non ; une absence n'est jamais un succès.
  Ecrire 'Non éprouvé sur cette plate-forme : lecteur OneNote (.one) et lecteur ODF Base (.odb), actifs sous Linux x64 seulement à cette révision ; essais ignorés avec motif, marques correspondantes de la matrice des formats non prouvées (docs/formats/COMPOSANTS_FACULTATIFS.md).'
  Ecrire $script:etatAccess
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

# Lecteur Access FACULTATIF (MDB/ACCDB). Avec un JDK 21 sur le poste, il est préparé avant `npm ci` (le script de préparation
# n'utilise que Node), puis exigé (PROJECT_OS_REQUIRE_ACCESS=1) : son absence ou son échec fait alors échouer les essais Access,
# sur les sources comme dans l'application installée. Java n'est jamais installé par la recette (compte standard) ; JAVA_HOME et
# PATH de ce processus désignent le JDK trouvé aux essais, le produit lisant JAVA_HOME avant le PATH. Sans JDK 21, la recette
# continue : le rapport le dit, les essais Access s'ignorent avec motif (jamais comptés comme réussis) et la case
# formats:accdb:import de la matrice des formats est « non éprouvée sur ce poste ». Une préparation en échec n'arrête pas la
# recette, mais la rend incomplète.
$composantAccess = Join-Path $racine 'build\access\component.json'
$jdk = TrouverJdk21
if ($jdk) {
  $script:etatAccess = 'Lecteur Access : préparation en échec, voir l''étape « Composant Access » ; vérification incomplète.'
  $prepare = EtapeFacultative 'Composant Access (JDK 21, Jackcess épinglé)' {
    Ecrire "JDK : $(SansProfil $jdk.Dossier) (Java $($jdk.Majeure))"
    $env:PROJECT_OS_BUILD_JAVA = $jdk.Java
    $env:JAVA_HOME = $jdk.Dossier
    $env:PATH = "$(Join-Path $jdk.Dossier 'bin');$env:PATH"
    Essais 'access' 'node scripts/prepare-access.mjs'
  }
  if ($prepare) {
    $env:PROJECT_OS_REQUIRE_ACCESS = '1'
    $script:etatAccess = 'Lecteur Access : composant préparé avec le JDK 21 de ce poste ; essais Access exigés (PROJECT_OS_REQUIRE_ACCESS=1).'
  } elseif (Test-Path -LiteralPath $composantAccess) {
    $script:etatAccess = 'Lecteur Access : préparation en échec ; le composant antérieur de build\access reste en place et ses essais s''exécutent ; vérification incomplète.'
  } else {
    $script:etatAccess = 'Lecteur Access : préparation en échec, composant absent : essais Access non exécutés (ignorés avec motif) ; vérification incomplète.'
  }
} else {
  Ecrire ''
  Ecrire '=== Composant Access (facultatif) ==='
  if (Test-Path -LiteralPath $composantAccess) {
    $script:etatAccess = 'Composant Access non préparé par cette recette (JDK 21 introuvable) ; le composant antérieur de build\access est éprouvé avec le Java du poste (Java 21 minimum, sinon ses essais échouent).'
  } else {
    $script:etatAccess = 'Composant Access non préparé (JDK 21 introuvable) : essais Access non exécutés.'
    $script:nonEprouve.Add('lecteur Access (JDK 21 introuvable)')
  }
  if ($env:PROJECT_OS_REQUIRE_ACCESS -eq '1') { $script:etatAccess += ' PROJECT_OS_REQUIRE_ACCESS=1 hérité de l''environnement : l''absence du composant fera échouer les essais Access.' }
  $resultats.Add("NON FAIT  Composant Access : JDK 21 introuvable")
  Ecrire "-> $($script:etatAccess)"
  Ecrire 'Pour l''éprouver : installez un JDK 21 (Eclipse Temurin, Microsoft Build of OpenJDK…) ou désignez son java.exe par PROJECT_OS_BUILD_JAVA, puis relancez.'
}
Etape 'Installation des dépendances (npm ci)' { npm ci --no-audit --no-fund }
Etape 'Contrôle des types' { npm run typecheck }
Etape 'Frontières d''architecture' { npm run lint:boundaries }
Etape 'Tests unitaires et d''intégration' { Essais 'unitaires' 'npm test' }
Etape 'Parcours de bout en bout (sources)' { Essais 'e2e-sources' 'npm run test:e2e' }

if (-not $SansInstallateur) {
  # Prérequis de `npm run dist:win` (scripts/fetch-local-stt.mjs) : modèles du moteur de transcription local, empreintes SHA-256
  # épinglées ; sans eux l'inspection du paquet refuse l'installateur (recette hébergée du 2026-10-15).
  Etape 'Moteur de transcription local (modèles épinglés)' { node scripts/fetch-local-stt.mjs }
  $debutConstruction = Get-Date
  # Paquet de recette (SEC-02) : seul le fusible du débogueur de Node y reste actif, pour que Playwright lance
  # l'application installée ; RunAsNode reste coupé. Ce paquet n'est jamais diffusé (construire sans POS_DIST_RECETTE).
  Etape 'Construction de l''installateur (paquet de recette)' {
    $env:POS_DIST_RECETTE = '1'
    try { npm run dist:win } finally { Remove-Item Env:POS_DIST_RECETTE -ErrorAction SilentlyContinue }
  }
  $script:exe = $null
  Etape 'Installation silencieuse (profil utilisateur)' {
    $version = (Get-Content -Raw (Join-Path $racine 'package.json') | ConvertFrom-Json).version
    # Nom distinct du paquet de recette (audit du 18/12/2026, chantier S6) : jamais confondu avec l'installateur remis.
    $setup = Get-Item (Join-Path $racine "release\Project-OS-Setup-$version-recette.exe")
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
if ($script:incomplete) {
  Ecrire 'Vérification incomplète : une étape facultative a échoué (voir le résumé) ; elle n''est pas comptée comme réussie.'
  exit 1
}
if ($script:nonEprouve.Count -gt 0) {
  Ecrire "Toutes les vérifications exécutées ont réussi. Non éprouvé sur ce poste : $($script:nonEprouve -join ' ; ')."
} else {
  Ecrire 'Toutes les vérifications ont réussi.'
}
