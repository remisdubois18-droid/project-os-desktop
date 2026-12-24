<#
.SYNOPSIS
  Retire le petit serveur d'équipe de Project OS. Les données de l'équipe restent sur le disque, où qu'elles soient.
#>
$ErrorActionPreference = 'Stop'
$nom = 'Project OS Serveur'
$programme = Join-Path $env:ProgramFiles $nom
$moi = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $moi.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Ouvrez PowerShell « en tant qu''administrateur », puis relancez ce script.'
}
$donnees = ''
$copie = ''
foreach ($tache in @($nom, "$nom - sauvegarde")) {
  $posee = Get-ScheduledTask -TaskName $tache -ErrorAction SilentlyContinue
  if ($posee) {
    $lu = [regex]::Match([string]$posee.Actions[0].Arguments, '--donnees "([^"]+)"')
    if ($lu.Success) { $donnees = $lu.Groups[1].Value }
    $vers = [regex]::Match([string]$posee.Actions[0].Arguments, 'sauvegarder "([^"]+)"').Groups[1].Value
    if ($vers -ne '') {
      # installer.ps1 ajoute lui-même le dernier dossier à ce qu'on donne à -Sauvegarde. Sans -Donnees, il chercherait l'équipe ailleurs.
      $dossier = if ($donnees -ne '') { "-Donnees `"$donnees`" " } else { '' }
      $copie = "La copie de nuit vers $vers est arrêtée. Pour la reprendre à la réinstallation, redonnez $dossier-Sauvegarde `"$([IO.Path]::GetDirectoryName($vers))`" -Reprendre."
      if ($posee.State -eq 'Running') { $copie += ' Elle était en cours : cette dernière copie est incomplète.' }
    }
    Stop-ScheduledTask -TaskName $tache
    Unregister-ScheduledTask -TaskName $tache -Confirm:$false
  }
}
Get-NetFirewallRule -DisplayName $nom -ErrorAction SilentlyContinue | Remove-NetFirewallRule
# Dit avant la suite, qui peut échouer : les tâches parties, plus rien d'autre ne dit où sont les données et leur copie.
$ou = if ($donnees -eq '') { "Aucune tâche ne dit où sont les données de l'équipe. Par défaut : $(Join-Path $env:ProgramData $nom)." }
elseif (Test-Path -LiteralPath $donnees) { "Les données de l'équipe sont toujours là ($donnees) : effacez-les vous-même si elles ne servent plus." }
else { "Le dossier des données de l'équipe est introuvable : $donnees. Ce script n'efface jamais de données." }
Write-Host "Le serveur est arrêté. $ou"
if ($copie -ne '') { Write-Host $copie }
# Lancé depuis le dossier à retirer, ce script le tiendrait lui-même.
Set-Location -LiteralPath $env:SystemRoot
[Environment]::CurrentDirectory = $env:SystemRoot
# Seulement les fichiers posés par installer.ps1, un par un : les données d'une équipe peuvent être dans ce dossier, sous ce nom ou par un lien.
foreach ($fichier in @('node.exe', 'serveur.js', 'LICENCES.txt', 'LICENCE-NODE.txt', 'desinstaller.ps1', 'LISEZ-MOI.txt')) {
  $pose = Join-Path $programme $fichier
  # Windows garde parfois le programme un instant après son arrêt.
  for ($i = 0; $i -le 20 -and (Test-Path -LiteralPath $pose -PathType Leaf); $i++) {
    try { Remove-Item -Force -LiteralPath $pose }
    catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 500 }
  }
}
# Puis le dossier, s'il est vide : `Delete` refuse un dossier qui contient quelque chose.
for ($i = 0; (Test-Path -LiteralPath $programme); $i++) {
  try { [IO.Directory]::Delete($programme) }
  catch {
    if ($i -ge 20) {
      if (Get-ChildItem -Force -LiteralPath $programme | Select-Object -First 1) { Write-Host "Le dossier $programme contient autre chose que le programme : il reste en place, avec ce qu'il contient." }
      else { Write-Host "Le dossier $programme est vide, mais une fenêtre ouverte le tient encore. Fermez-la, puis effacez ce dossier." }
      break
    }
    Start-Sleep -Milliseconds 500
  }
}
Write-Host 'Le serveur est retiré.'
