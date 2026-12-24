<#
.SYNOPSIS
  Installe ou met à jour le petit serveur d'équipe de Project OS sur cette machine Windows.
.DESCRIPTION
  À lancer dans une fenêtre PowerShell ouverte « en tant qu'administrateur ». Relancer ce script d'une version plus récente met le serveur à
  jour : les données, l'adresse et le certificat restent. Aucun réglage n'est alors à redonner.
.PARAMETER Adresse
  Nom ou adresse IP par lequel les ordinateurs de l'équipe joignent cette machine. Sans ce réglage : celui déjà en place, sinon le nom de la machine.
.PARAMETER Port
  Port d'écoute. Sans ce réglage : celui déjà en place, sinon 8743.
.PARAMETER Donnees
  Dossier des données de l'équipe, sur un disque de cette machine. Une mise à jour garde celui du serveur en place.
.PARAMETER Sauvegarde
  Dossier d'un disque de cette machine où copier les données chaque nuit à 2 h, dans un sous-dossier « Project OS Serveur » que seuls les
  administrateurs lisent. Un disque entier convient (D:\). Un autre dossier doit être réservé aux administrateurs, sinon quelqu'un pourrait le
  remplacer par le sien. Jamais dans le dossier des données. Sans ce réglage, une copie déjà réglée continue ; sinon, aucune n'est faite.
.PARAMETER Reprendre
  À donner quand ces dossiers existent déjà alors que le serveur n'est pas installé : réinstallation, ou données remises depuis une copie. Donnez
  aussi -Donnees, sauf pour le dossier par défaut : sans équipe à y reprendre, le script refuse. Ne le donnez pas pour un dossier que vous ne
  connaissez pas : quelqu'un d'autre a pu le préparer.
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
# Toujours celui de ce paquet : celui d'une version d'avant, resté dans le dossier du programme, efface ce dossier avec tout ce qu'il contient.
$retrait = Join-Path $ici 'desinstaller.ps1'

$moi = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $moi.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Ouvrez PowerShell « en tant qu''administrateur », puis relancez ce script.'
}
$fichiers = @('node.exe', 'serveur.js', 'LICENCES.txt', 'LICENCE-NODE.txt', 'desinstaller.ps1', 'LISEZ-MOI.txt')
foreach ($fichier in $fichiers) {
  if (-not (Test-Path -LiteralPath (Join-Path $ici $fichier) -PathType Leaf)) {
    throw "Le paquet est incomplet : $fichier manque dans $ici. Décompressez-le de nouveau en entier, puis relancez. Si ce fichier disparaît encore, un antivirus le retire peut-être."
  }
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
# Vrai pour un même dossier, ou l'un dans l'autre. Windows ne distingue pas les majuscules.
function SeMelent([string]$un, [string]$autre) {
  $regle = [StringComparison]::OrdinalIgnoreCase
  return "$un\".StartsWith("$autre\", $regle) -or "$autre\".StartsWith("$un\", $regle)
}
# Réglage écrit dans une tâche par un lancement d'avant ; vide s'il n'y est pas.
function Relu($tache, [string]$motif) {
  if (-not $tache) { return '' }
  return [regex]::Match([string]$tache.Actions[0].Arguments, $motif).Groups[1].Value
}
$Donnees = Chemin $Donnees
$ancienne = Get-ScheduledTask -TaskName $nom -ErrorAction SilentlyContinue
# Le retrait ôte aussi la copie de nuit : il faut la redonner.
$suite = 'puis relancez avec -Donnees, -Reprendre et, pour garder une copie de nuit, -Sauvegarde.'
if ($ancienne) {
  # Mise à jour : le serveur garde son dossier. En prendre un autre mettrait un serveur vide à la place de celui de l'équipe.
  $lu = Relu $ancienne '--donnees "([^"]+)"'
  if ($lu -eq '') { throw "La tâche « $nom » est en place, mais son dossier de données ne s'y lit pas. Lancez $retrait (les données restent), $suite" }
  $enPlace = Chemin $lu
  # Un installateur d'avant l'acceptait.
  if (SeMelent $enPlace $programme) {
    throw "Le serveur en place garde ses données dans le dossier du programme : $enPlace. Lancez $retrait : il les laisse en place. Copiez-les dans un autre dossier, $suite"
  }
  if ($PSBoundParameters.ContainsKey('Donnees') -and $Donnees -ne $enPlace) {
    throw "Le serveur en place garde ses données dans $enPlace. Pour le mettre à jour, relancez sans -Donnees. Pour changer de dossier, lancez d'abord $retrait : les données restent. Copiez-les dans le nouveau dossier, $suite"
  }
  if (-not (Test-Path -LiteralPath $enPlace -PathType Container)) { throw "Le dossier des données du serveur en place est introuvable : $enPlace. Rebranchez son disque ou remettez une sauvegarde, puis relancez." }
  $Donnees = $enPlace
}
$copies = if ($Sauvegarde -ne '') { [IO.Path]::Combine((Chemin $Sauvegarde -disqueAussi), $nom) } else { '' }
if ($copies -ne '' -and (SeMelent $copies $Donnees)) {
  throw "La copie de nuit irait dans $copies, et les données sont dans $Donnees. Donnez à -Sauvegarde un dossier en dehors des données."
}
foreach ($dossier in @($Donnees, $copies)) {
  if ($dossier -ne '' -and (SeMelent $dossier $programme)) { throw "Le dossier $programme est celui du programme. Choisissez-en un autre que $dossier." }
}

function Regler([string]$quoi) {
  & icacls.exe @args /C /L /Q | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Les accès du dossier $quoi n'ont pas pu être réglés." }
}
function EstConnu([string]$dossier, [string]$tache) {
  $deja = Get-ScheduledTask -TaskName $tache -ErrorAction SilentlyContinue
  return [bool]($deja -and $deja.Actions[0].Arguments.IndexOf("`"$dossier`"", [StringComparison]::OrdinalIgnoreCase) -ge 0)
}
# La clé du serveur est dans toute équipe installée ici et dans toute sauvegarde finie. Derrière un relais qui chiffre, il n'y a que les réglages.
function AUneEquipe([string]$dossier) {
  return (Test-Path -LiteralPath "$dossier\serveur\cle.pem") -or (Test-Path -LiteralPath "$dossier\serveur\reglages.json")
}
$aReprendre = AUneEquipe $Donnees
# Dossiers absents au contrôle, puis dossiers créés par ce lancement et pas encore confiés à une tâche.
$absents = New-Object System.Collections.Generic.List[string]
$crees = New-Object System.Collections.Generic.List[string]
# Dit tout ce qui empêche de prendre ce dossier, sans rien créer ni changer.
function Controler([string]$dossier, [string]$tache) {
  $disque = [IO.Path]::GetPathRoot($dossier)
  if (-not (New-Object IO.DriveInfo $disque).IsReady) { throw "Le disque $disque est absent ou vide. Donnez un dossier d'un disque en place." }
  if (-not (Test-Path -LiteralPath $dossier)) { $absents.Add($dossier); return }
  if (-not (EstConnu $dossier $tache) -and -not $Reprendre) {
    # Un serveur neuf ne se sert pas des copies d'un autre : la commande « sauvegarder » refuserait chaque nuit d'y écrire.
    if (-not $aReprendre) { throw "Le dossier $dossier existe déjà. Pour une équipe neuve, choisissez-en un autre. Pour reprendre une équipe sauvegardée, relancez avec -Reprendre." }
    throw "Le dossier $dossier existe déjà. S'il vient de vous (réinstallation, copie remise), relancez avec -Reprendre. Sinon, choisissez-en un autre."
  }
  $lien = @(Get-Item -Force -LiteralPath $dossier) + @(Get-ChildItem -Recurse -Force -LiteralPath $dossier) | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint } | Select-Object -First 1
  if ($lien) { throw "Le dossier $dossier contient un lien vers ailleurs : $($lien.FullName). Retirez-le d'abord." }
}
# Seuls le système, les administrateurs et le compte de service LOCAL SERVICE y entrent (donnés par leur identifiant : leur nom change avec la langue).
function Proteger([string]$dossier, [string]$tache) {
  $connu = EstConnu $dossier $tache
  # Absent au contrôle et là maintenant : quelqu'un d'autre vient de le créer, et la commande le refuse.
  if ($absents.Contains($dossier)) { New-Item -ItemType Directory -Path $dossier | Out-Null; $crees.Add($dossier) }
  if (-not $connu) {
    # Ni le propriétaire d'avant, ni des accès donnés avant, ne restent.
    Regler $dossier $dossier /setowner '*S-1-5-32-544' /T
    Regler $dossier $dossier /reset
  }
  Regler $dossier $dossier /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-19:(OI)(CI)M'
  if (-not $connu -and (Get-ChildItem -Force -LiteralPath $dossier | Select-Object -First 1)) { Regler $dossier (Join-Path $dossier '*') /reset /T }
}

# Ce qui se voit d'avance est refusé avant de créer un dossier et d'arrêter le serveur en place.
Controler $Donnees $nom
if ($Reprendre -and -not $aReprendre) {
  $conseil = if ($ancienne) { 'Copiez-y la sauvegarde entière, puis relancez.' } else { 'Donnez avec -Donnees le dossier où sont les données de l''équipe, ou leur sauvegarde (celui qui contient le dossier serveur).' }
  # Copiée avec son propre dossier, la sauvegarde est un dossier plus bas. Ou bien elle est restée dans celui des copies.
  foreach ($autre in @(Get-ChildItem -Directory -Force -LiteralPath $Donnees -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }) + $copies) {
    if ($autre -ne '' -and (AUneEquipe $autre)) { $conseil = "Une équipe est dans $autre : copiez dans $Donnees tout ce que ce dossier contient, puis relancez." }
  }
  # Après un retrait, les données à jour sont souvent encore là : la copie de la nuit d'avant ne doit pas prendre leur place.
  if (-not $ancienne -and $copies -ne '' -and (AUneEquipe $copies)) {
    $conseil = "Si les données de l'équipe existent encore, donnez leur dossier avec -Donnees. Seulement si elles sont perdues, reprenez leur copie de nuit : copiez dans $Donnees tout ce que contient $copies, puis relancez."
  }
  throw "Rien à reprendre dans $Donnees. $conseil"
}
if ($copies -ne '') { Controler $copies "$nom - sauvegarde" }
# La copie de nuit tient node.exe, que la mise à jour remplace. Coupée en route, elle resterait incomplète jusqu'à la suivante.
$deNuit = Get-ScheduledTask -TaskName "$nom - sauvegarde" -ErrorAction SilentlyContinue
if ($deNuit -and $deNuit.State -eq 'Running') {
  throw "La copie de nuit est en cours. Relancez quand elle est finie : d'ici là, le serveur de l'équipe continue. Pour ne pas attendre, coupez-la : Stop-ScheduledTask -TaskName '$nom - sauvegarde'. La copie suivante la complétera."
}

# Réglages non donnés : ceux de la tâche, donc les derniers demandés, même si ce démarrage a raté. Sinon ceux du dernier démarrage réussi, qui
# peuvent venir d'une autre machine avec une sauvegarde. Le serveur y relit seul son adresse.
if ($Port -eq 0) { $Port = Relu $ancienne '" --port (\d+)' }
if ($Adresse -eq '') { $Adresse = Relu $ancienne '" --port \d+ --adresse "([^"]+)"' }
$gardes = "$Donnees\serveur\reglages.json"
if ($Port -eq 0 -and (Test-Path -LiteralPath $gardes)) { $Port = (Get-Content -Raw -LiteralPath $gardes | ConvertFrom-Json).port }
if ($Port -eq 0) { $Port = 8743 }

$coupe = $false
try {
  Proteger $Donnees $nom
  if ($copies -ne '') { Proteger $copies "$nom - sauvegarde" }

  # Arrêt de la version en place, le temps de remplacer ses fichiers.
  if ($ancienne) {
    Stop-ScheduledTask -TaskName $nom
    $coupe = $true
    for ($i = 0; $i -lt 50 -and (Get-ScheduledTask -TaskName $nom).State -eq 'Running'; $i++) { Start-Sleep -Milliseconds 200 }
  }
  New-Item -ItemType Directory -Force -Path $programme | Out-Null
  foreach ($fichier in $fichiers) {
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
  [void]$crees.Remove($Donnees)

  if ($copies -ne '') {
    Register-ScheduledTask -Force -TaskName "$nom - sauvegarde" -Description 'Copie des données du petit serveur d''équipe' `
      -Action (New-ScheduledTaskAction -Execute $node -Argument "`"$serveur`" sauvegarder `"$copies`" --donnees `"$Donnees`"" -WorkingDirectory $programme) `
      -Trigger (New-ScheduledTaskTrigger -Daily -At '02:00') `
      -Principal (New-ScheduledTaskPrincipal -UserId 'S-1-5-19' -LogonType ServiceAccount -RunLevel Limited) `
      -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries) | Out-Null
    [void]$crees.Remove($copies)
  }

  Get-NetFirewallRule -DisplayName $nom -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName $nom -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Program $node -Profile Domain, Private | Out-Null

  Start-ScheduledTask -TaskName $nom
  $coupe = $false
}
finally {
  # Arrêt en route : un dossier créé ici et resté vide repart, sinon le lancement suivant le refuserait. `Delete` refuse un dossier qui contient quelque chose.
  foreach ($dossier in $crees) { try { [IO.Directory]::Delete($dossier) } catch { } }
  if ($coupe) {
    Write-Host 'La mise à jour n''est pas allée au bout, et le serveur de l''équipe est arrêté. Ses données n''ont pas changé.' -ForegroundColor Yellow
    Write-Host 'Relancez-la quand la cause ci-dessous est réglée. Pour redémarrer le serveur en attendant :'
    Write-Host "  Start-ScheduledTask -TaskName '$nom'"
  }
}

# Tant qu'il ne répond pas, la commande le dit sur la sortie des erreurs : ce n'est pas un échec du script.
$ErrorActionPreference = 'Continue'
$repond = $false
for ($i = 0; $i -lt 30 -and -not $repond; $i++) {
  Start-Sleep -Seconds 1
  & $node $serveur verifier --donnees $Donnees 2>&1 | Out-Null
  $repond = $LASTEXITCODE -eq 0
}
$ErrorActionPreference = 'Stop'
if (-not $repond) {
  throw "Le serveur est installé mais ne répond pas. Relancer ce script garde le port et l'adresse demandés : pour en changer, redonnez -Port ou -Adresse. Pour lire pourquoi il ne répond pas, lancez : & `"$node`" `"$serveur`" demarrer $reglages"
}

# Le port n'est ouvert que sur les réseaux d'entreprise et privés. Un réseau n'est jamais reclassé d'office : cela ouvre aussi le reste de la machine.
foreach ($reseau in @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' })) {
  Write-Host ''
  Write-Host "Attention : Windows classe le réseau « $($reseau.Name) » comme public. Les autres ordinateurs n'y joindront pas ce serveur." -ForegroundColor Yellow
  Write-Host 'Si c''est bien le réseau de l''équipe, et un réseau sûr, lancez dans cette fenêtre :'
  Write-Host "  Set-NetConnectionProfile -InterfaceIndex $($reseau.InterfaceIndex) -NetworkCategory Private"
}

Write-Host ''
Write-Host 'Le serveur est installé et répond. Il redémarrera avec cette machine.'
if ($copies -eq '') { $copies = Relu $deNuit 'sauvegarder "([^"]+)"' }
if ($copies -ne '') { Write-Host "Copie de nuit : vers $copies" }
else { Write-Host 'Copie de nuit : aucune. Pour en avoir une, relancez avec -Sauvegarde.' }
Write-Host 'Adresse à coller dans Project OS (Équipe). Avec un code, elle ouvre une équipe neuve : ne la donnez qu''à la personne qui la crée.'
Write-Host ''
& $node $serveur lien --donnees $Donnees
if ($LASTEXITCODE -ne 0) { throw 'L''adresse n''a pas pu être lue.' }
