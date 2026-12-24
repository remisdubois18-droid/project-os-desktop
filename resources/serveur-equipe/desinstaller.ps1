<#
.SYNOPSIS
  Retire le petit serveur d'équipe de Project OS. Les données de l'équipe restent sur le disque.
#>
$ErrorActionPreference = 'Stop'
$nom = 'Project OS Serveur'
$programme = Join-Path $env:ProgramFiles $nom
$moi = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $moi.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Ouvrez PowerShell « en tant qu''administrateur », puis relancez ce script.'
}
$donnees = 'par défaut dans C:\ProgramData\Project OS Serveur'
foreach ($tache in @($nom, "$nom - sauvegarde")) {
  $posee = Get-ScheduledTask -TaskName $tache -ErrorAction SilentlyContinue
  if ($posee) {
    $lu = [regex]::Match([string]$posee.Actions[0].Arguments, '--donnees "([^"]+)"')
    if ($lu.Success) { $donnees = $lu.Groups[1].Value }
    Stop-ScheduledTask -TaskName $tache
    Unregister-ScheduledTask -TaskName $tache -Confirm:$false
  }
}
Get-NetFirewallRule -DisplayName $nom -ErrorAction SilentlyContinue | Remove-NetFirewallRule
# Dit avant la suite, qui peut échouer : les tâches parties, plus rien d'autre ne dit où sont les données.
Write-Host "Le serveur est arrêté. Les données de l'équipe sont toujours là ($donnees) : effacez-les vous-même si elles ne servent plus."
# Lancé depuis le dossier à retirer, ce script le tiendrait lui-même.
Set-Location -LiteralPath $env:SystemRoot
[Environment]::CurrentDirectory = $env:SystemRoot
for ($i = 0; (Test-Path -LiteralPath $programme); $i++) {
  try { Remove-Item -Recurse -Force -LiteralPath $programme }
  catch {
    if ($i -ge 20) {
      if (Get-ChildItem -Force -LiteralPath $programme | Select-Object -First 1) { throw }
      Write-Host "Le dossier $programme est vide, mais une fenêtre ouverte le tient encore. Fermez-la, puis effacez ce dossier."
      break
    }
    Start-Sleep -Milliseconds 500
  }
}
Write-Host 'Le serveur est retiré.'
