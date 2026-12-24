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
foreach ($tache in @($nom, "$nom - sauvegarde")) {
  if (Get-ScheduledTask -TaskName $tache -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $tache
    Unregister-ScheduledTask -TaskName $tache -Confirm:$false
  }
}
Get-NetFirewallRule -DisplayName $nom -ErrorAction SilentlyContinue | Remove-NetFirewallRule
for ($i = 0; (Test-Path -LiteralPath $programme); $i++) {
  try { Remove-Item -Recurse -Force -LiteralPath $programme }
  catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 500 }
}
Write-Host 'Le serveur est retiré. Les données de l''équipe sont toujours là (par défaut dans C:\ProgramData\Project OS Serveur) : effacez-les vous-même si elles ne servent plus.'
