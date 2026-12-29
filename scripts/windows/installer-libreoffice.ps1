<#
.SYNOPSIS
  Recette Windows hébergée (D-227, point 3) : installe LibreOffice, version épinglée, sur l'ouvrier jetable, depuis
  l'installateur MSI officiel de The Document Foundation, après vérification de sa signature Authenticode.

.DESCRIPTION
  Le produit se sert de LibreOffice quand il est déjà installé sur le poste (src/backend/modules/documents/converter.ts :
  « soffice » du PATH, sinon %ProgramFiles%\LibreOffice\program\soffice.exe) ; il ne le livre jamais. Cette fonction est
  donc offerte sous Windows et doit y être éprouvée (décision D-227 du propriétaire, point 3).

  Licence : LibreOffice (MPL-2.0) est installé ici sur une machine de test jetable (GitHub Actions, windows-2022),
  détruite après la tâche ; il n'est ni redistribué, ni déposé en artefact, ni embarqué dans Project OS.

  Confiance : l'installateur est épinglé par son SHA-256 (D-233, décision du propriétaire du 2026-11-15, point 11 b de
  la section D-226 : empreinte relevée au run 43733136882, jamais devinée) ; une version sans empreinte écrite ici est
  refusée avant tout téléchargement. Avant toute installation, le script exige aussi une signature Authenticode
  « Valid » dont le certificat du signataire est au nom de The Document Foundation (CN et O), et échoue fermé sinon.
  L'empreinte du certificat du signataire est écrite au journal mais n'est pas épinglée (même décision : la version
  étant fixée par l'empreinte de l'MSI, un certificat renouvelé ne casserait rien) ; -EmpreinteCertificat l'exige quand
  elle est donnée. Avant toute installation encore, la base de l'MSI est ouverte en lecture seule
  (WindowsInstaller.Installer) : ProductVersion doit être la version demandée et Manufacturer The Document Foundation ;
  un autre MSI signé (autre version, publiée ou non) est refusé sans être installé.

  Après l'installation silencieuse (msiexec /qn), le script contrôle que soffice.exe est là où converter.ts le cherche
  (%ProgramFiles%\LibreOffice\program\soffice.exe), signé lui aussi par The Document Foundation, et que la version
  rendue par soffice.com --version est celle demandée (soffice.com absent ou sortie vide : refus, aucun repli). Le
  dossier « program » n'est ajouté au PATH des étapes suivantes qu'après tous ces contrôles
  (GITHUB_PATH) : les essais détectent LibreOffice par « soffice » du PATH (soffice.com puis soffice.exe, règle de
  libuv : tests/e2e/*.spec.ts, a2-ajout-document) ou par la recherche du produit (locateConverter : soffice.exe puis
  soffice.com de chaque dossier du PATH, puis Program Files) ; le produit voit alors le même LibreOffice.
  D-228 : sur la tâche « tests », l'étape du flux qui lance ce script écrit PROJECT_OS_REQUIRE_LIBREOFFICE=1 dans
  GITHUB_ENV une fois le script réussi (les essais LibreOffice échouent alors au lieu de s'ignorer) ; ce script n'écrit
  pas cette variable (les parcours la posent pour leur seule seconde passe, la passe principale devant voir l'absence).

.PARAMETER Version
  Version complète de l'archive de The Document Foundation (quatre nombres), 24.2.7.2 par défaut.

.PARAMETER Sha256Attendu
  Empreinte SHA-256 attendue de l'installateur, à donner pour une version qui n'a pas la sienne dans $empreintesEpinglees
  (sinon refus avant tout téléchargement) ; par défaut, celle de la table. Toute différence est un refus.

.PARAMETER EmpreinteCertificat
  Empreinte (Thumbprint, SHA-1, 40 caractères hexadécimaux) attendue du certificat du signataire de l'MSI (facultative) :
  quand elle est donnée, tout autre certificat est un refus, même valide et au nom de The Document Foundation.

.EXAMPLE
  pwsh -File scripts/windows/installer-libreoffice.ps1
#>
param(
  [ValidatePattern('^\d+\.\d+\.\d+\.\d+$')][string]$Version = '24.2.7.2',
  [ValidatePattern('^([0-9a-fA-F]{64})?$')][string]$Sha256Attendu = '',
  [ValidatePattern('^([0-9a-fA-F]{40})?$')][string]$EmpreinteCertificat = '',
  [ValidateRange(1, 60)][int]$MinutesInstallation = 12
)
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# D-233 (décision du propriétaire du 2026-11-15, point 11 b) : SHA-256 de l'installateur officiel par version, relevé au
# run 43733136882 (365 019 136 octets, archive de The Document Foundation). Une autre version n'a pas d'empreinte ici :
# refus avant tout téléchargement, jusqu'à ce qu'une personne relève puis écrive la sienne après revue (jamais pour faire
# passer une recette).
$empreintesEpinglees = @{ '24.2.7.2' = 'cd7cc555ccafcf42d571662fdc29c37c68b49d32d3f8f5b2a113e782145d59e6' }
if (-not $Sha256Attendu) {
  if (-not $empreintesEpinglees.ContainsKey($Version)) { throw "MSI_SHA256_NOT_PINNED : aucune empreinte épinglée pour LibreOffice $Version (à relever puis écrire après revue, ou -Sha256Attendu)" }
  $Sha256Attendu = $empreintesEpinglees[$Version]
}

$signataire = 'The Document Foundation'
$nom = "LibreOffice_$($Version)_Win_x86-64.msi"
# Adresse permanente de l'archive (les versions retirées des miroirs y restent) ; HTTPS seulement.
$url = "https://downloadarchive.documentfoundation.org/libreoffice/old/$Version/win/x86_64/$nom"
$temporaire = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { [IO.Path]::GetTempPath() }
$dossier = Join-Path $temporaire 'project-os-libreoffice'
$msi = Join-Path $dossier $nom
$journal = Join-Path $dossier 'msiexec.log'
$soffice = Join-Path $env:ProgramFiles 'LibreOffice\program\soffice.exe'

function Write-Recette([string]$texte) { Write-Host "[recette] LibreOffice : $texte" }

# Signature Authenticode exigée : statut Valid (chaîne de confiance de la machine, horodatage) et signataire nommé
# The Document Foundation dans le CN et dans le O du certificat ; empreinte du certificat exigée quand elle est épinglée
# (-EmpreinteCertificat, pour l'MSI seulement : -Epingle). Tout autre cas est un refus. Sujet, émetteur et empreinte sont
# écrits au journal (relevé pour l'épinglage, jamais deviné).
function Assert-SignatureTdf([string]$chemin, [switch]$Epingle) {
  $signature = Get-AuthenticodeSignature -LiteralPath $chemin
  $certificat = $signature.SignerCertificate
  $sujet = if ($certificat) { $certificat.Subject } else { '(aucun certificat)' }
  Write-Recette ("signature de {0} : statut={1} ; signataire={2} ; émetteur={3} ; empreinte du certificat={4} ; horodatée={5}" -f
    (Split-Path -Leaf $chemin), $signature.Status, $sujet, $(if ($certificat) { $certificat.Issuer } else { '-' }),
    $(if ($certificat) { $certificat.Thumbprint } else { '-' }), [bool]$signature.TimeStamperCertificate)
  if ($signature.Status -ne [System.Management.Automation.SignatureStatus]::Valid) { throw "SIGNATURE_NOT_VALID ($($signature.Status)) : $chemin" }
  $cn = $certificat.GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
  $organisations = @($certificat.SubjectName.Format($true) -split "`r?`n" | Where-Object { $_ -match '^O=' } | ForEach-Object { $_.Substring(2).Trim('"') })
  if ($cn -cne $signataire -or $organisations.Count -ne 1 -or $organisations[0] -cne $signataire) { throw "SIGNER_NOT_TDF : $sujet" }
  if ($Epingle -and $EmpreinteCertificat -and $certificat.Thumbprint -cne $EmpreinteCertificat.ToUpperInvariant()) {
    throw "SIGNER_CERTIFICATE_MISMATCH : $($certificat.Thumbprint), attendu $($EmpreinteCertificat.ToUpperInvariant())"
  }
}

# Propriétés de l'MSI lues dans sa base ouverte en LECTURE SEULE (mode 0 de OpenDatabase : aucune action, aucune
# installation) par l'objet COM de Windows Installer ; liaison tardive (InvokeMember) car cet objet ne publie pas ses
# types à PowerShell. Une propriété absente vaut $null ; un échec de lecture est un refus. Tous les objets COM (base,
# vues, enregistrements) sont libérés avant le retour : aucun descripteur ne reste ouvert sur l'MSI quand msiexec le lit
# puis quand le script le retire.
function Get-ProprietesMsi([string]$chemin, [string[]]$noms) {
  $objets = [System.Collections.Generic.List[object]]::new()
  $installer = New-Object -ComObject WindowsInstaller.Installer
  $objets.Add($installer)
  try {
    $base = $installer.GetType().InvokeMember('OpenDatabase', 'InvokeMethod', $null, $installer, @($chemin, 0))
    $objets.Add($base)
    $valeurs = @{}
    foreach ($nomPropriete in $noms) {
      $requete = 'SELECT `Value` FROM `Property` WHERE `Property` = ''{0}''' -f $nomPropriete
      $vue = $base.GetType().InvokeMember('OpenView', 'InvokeMethod', $null, $base, @($requete))
      $objets.Add($vue)
      $null = $vue.GetType().InvokeMember('Execute', 'InvokeMethod', $null, $vue, $null)
      $ligne = $vue.GetType().InvokeMember('Fetch', 'InvokeMethod', $null, $vue, $null)
      if ($null -ne $ligne) { $objets.Add($ligne) }
      $valeurs[$nomPropriete] = if ($null -ne $ligne) { [string]$ligne.GetType().InvokeMember('StringData', 'GetProperty', $null, $ligne, @(1)) } else { $null }
      $null = $vue.GetType().InvokeMember('Close', 'InvokeMethod', $null, $vue, $null)
    }
    return $valeurs
  } finally {
    for ($i = $objets.Count - 1; $i -ge 0; $i--) { $null = [Runtime.InteropServices.Marshal]::FinalReleaseComObject($objets[$i]) }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
  }
}

# Version et éditeur exigés AVANT msiexec : ProductVersion égale à la version demandée (ou à ses trois premiers nombres,
# forme que Windows Installer retient), Manufacturer The Document Foundation, ProductName LibreOffice…
function Assert-ProprietesMsi([string]$chemin) {
  try { $proprietes = Get-ProprietesMsi $chemin @('ProductVersion', 'Manufacturer', 'ProductName') }
  catch { throw "MSI_PROPERTIES_UNREADABLE : $($_.Exception.Message)" }
  Write-Recette ("propriétés de l'MSI : ProductVersion={0} ; Manufacturer={1} ; ProductName={2}" -f $proprietes['ProductVersion'], $proprietes['Manufacturer'], $proprietes['ProductName'])
  $versionCourte = (($Version -split '\.')[0..2]) -join '.'
  if ($proprietes['ProductVersion'] -cne $Version -and $proprietes['ProductVersion'] -cne $versionCourte) { throw "MSI_VERSION_MISMATCH : $($proprietes['ProductVersion']), attendu $Version" }
  if ($proprietes['Manufacturer'] -cne $signataire) { throw "MSI_MANUFACTURER_MISMATCH : $($proprietes['Manufacturer'])" }
  if (-not ("$($proprietes['ProductName'])" -clike 'LibreOffice*')) { throw "MSI_PRODUCT_MISMATCH : $($proprietes['ProductName'])" }
}

if (Test-Path -LiteralPath $soffice) { throw "LIBREOFFICE_ALREADY_PRESENT : $soffice existe déjà (version inconnue) ; la recette exige la version épinglée $Version." }
if (Test-Path -LiteralPath $dossier) { Remove-Item -LiteralPath $dossier -Recurse -Force }
New-Item -ItemType Directory -Path $dossier | Out-Null

# Téléchargement : trois essais en cas d'incident réseau ; chaque essai repart d'un fichier vide.
# L'archive limite parfois chaque liaison à 200 ko/s (29 décembre 2026) : 30 minutes au lieu de 30 secondes, d'où 40 minutes admises.
for ($essai = 1; $essai -le 3; $essai++) {
  try {
    $debut = Get-Date
    Invoke-WebRequest -Uri $url -OutFile $msi -UseBasicParsing -TimeoutSec 2400
    Write-Recette ("téléchargé en {0:N0} s : {1}" -f ((Get-Date) - $debut).TotalSeconds, $url)
    break
  } catch {
    Write-Recette "téléchargement, essai $essai en échec : $($_.Exception.Message)"
    if (Test-Path -LiteralPath $msi) { Remove-Item -LiteralPath $msi -Force }
    if ($essai -eq 3) { throw "DOWNLOAD_FAILED : $url" }
    Start-Sleep -Seconds (15 * $essai)
  }
}

$taille = (Get-Item -LiteralPath $msi).Length
$empreinte = (Get-FileHash -LiteralPath $msi -Algorithm SHA256).Hash.ToLowerInvariant()
# Nom, taille et SHA-256 au journal (relevé d'une nouvelle version avant revue) ; l'empreinte épinglée est exigée ci-dessous.
Write-Recette "installateur $nom ; $taille octets ; sha256=$empreinte ; attendu $($Sha256Attendu.ToLowerInvariant())"
if ($taille -lt 100MB -or $taille -gt 1GB) { throw "MSI_SIZE_UNEXPECTED : $taille octets" }
if ($empreinte -cne $Sha256Attendu.ToLowerInvariant()) { throw "MSI_SHA256_MISMATCH : $empreinte, attendu $($Sha256Attendu.ToLowerInvariant())" }
Assert-SignatureTdf $msi -Epingle
if (-not $EmpreinteCertificat) { Write-Recette 'empreinte du certificat du signataire relevée ci-dessus, non épinglée (D-233, point 11 b : l''MSI seul est épinglé).' }
Assert-ProprietesMsi $msi

# Installation silencieuse pour toute la machine (compte administrateur de l'ouvrier) : ni raccourci, ni association des
# formats Microsoft, ni recherche de mises à jour, ni démarrage rapide, ni redémarrage.
$arguments = @('/i', "`"$msi`"", '/qn', '/norestart', "/l*v `"$journal`"", 'ALLUSERS=1', 'CREATEDESKTOPLINK=0',
  'REGISTER_NO_MSO_TYPES=1', 'ISCHECKFORPRODUCTUPDATES=0', 'QUICKSTART=0', 'RebootYesNo=No')
$debut = Get-Date
$processus = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\msiexec.exe') -ArgumentList $arguments -PassThru -WindowStyle Hidden
$null = $processus.Handle  # garde le code de sortie lisible après la fin du processus
if (-not $processus.WaitForExit($MinutesInstallation * 60000)) {
  Stop-Process -Id $processus.Id -Force -ErrorAction SilentlyContinue
  throw "MSIEXEC_TIMEOUT : installation non terminée en $MinutesInstallation min"
}
$processus.WaitForExit()
$code = $processus.ExitCode
Write-Recette ("msiexec code={0} en {1:N0} s" -f $code, ((Get-Date) - $debut).TotalSeconds)
if ($code -ne 0 -and $code -ne 3010) {
  # Extrait borné du journal de msiexec (jamais déposé en artefact) : action en échec et fin du journal.
  if (Test-Path -LiteralPath $journal) {
    $lignes = @(Get-Content -LiteralPath $journal)
    $lignes | Where-Object { $_ -match 'Return value 3|Error \d+|error status' } | Select-Object -First 40 | ForEach-Object { Write-Host $_ }
    $lignes | Select-Object -Last 40 | ForEach-Object { Write-Host $_ }
  }
  throw "MSIEXEC_EXIT_$code"
}
Remove-Item -LiteralPath $msi -Force

# Emplacement cherché par le produit (converter.ts, chemins usuels de Windows) et signature du programme installé.
if (-not (Test-Path -LiteralPath $soffice -PathType Leaf)) { throw "SOFFICE_NOT_WHERE_THE_PRODUCT_LOOKS : $soffice absent après l'installation" }
Assert-SignatureTdf $soffice
$programme = Split-Path -Parent $soffice

# Version effectivement installée : soffice.com (programme console de LibreOffice, celui que « soffice » désigne d'abord
# pour les essais : .com avant .exe) --version, borné à 2 minutes, avec un profil jetable (le profil de l'utilisateur de
# l'ouvrier n'est pas créé ici). soffice.com absent, sortie vide ou autre version : refus, avant l'ajout au PATH. Variable
# distincte du paramètre $Version : PowerShell ignore la casse des noms de variables.
$console = Join-Path $programme 'soffice.com'
if (-not (Test-Path -LiteralPath $console -PathType Leaf)) { throw "SOFFICE_COM_MISSING : $console absent après l'installation" }
$profil = Join-Path $dossier 'profil-version'
$sortie = Join-Path $dossier 'version.txt'
$profilUrl = ([Uri](New-Item -ItemType Directory -Path $profil).FullName).AbsoluteUri
$sondeVersion = Start-Process -FilePath $console -ArgumentList @("-env:UserInstallation=$profilUrl", '--version') -PassThru -NoNewWindow -RedirectStandardOutput $sortie
$null = $sondeVersion.Handle
if (-not $sondeVersion.WaitForExit(120000)) { Stop-Process -Id $sondeVersion.Id -Force -ErrorAction SilentlyContinue; throw 'SOFFICE_VERSION_TIMEOUT' }
$lu = (Get-Content -LiteralPath $sortie -Raw -ErrorAction SilentlyContinue)
$lu = if ($lu) { $lu.Trim() } else { '' }
Write-Recette "soffice.com --version : « $lu » (code $($sondeVersion.ExitCode))"
if (-not $lu) { throw "SOFFICE_VERSION_UNREAD : sortie vide de soffice.com --version (code $($sondeVersion.ExitCode))" }
if ($lu -notmatch "^LibreOffice $([regex]::Escape($Version))(\s|$)") { throw "SOFFICE_VERSION_MISMATCH : « $lu », attendu LibreOffice $Version" }

if ($env:GITHUB_PATH) { $programme | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8 }
Write-Recette "installé et contrôlé : $soffice (PATH des étapes suivantes : $programme)"
