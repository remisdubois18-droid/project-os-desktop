. "$PSScriptRoot/commun.ps1"
$tous = Join-Path $env:ProgramFiles 'Project OS'
$zip = (Get-ChildItem $env:ESSAI_APRES -Recurse -Filter 'Project-OS-Serveur-equipe-*.zip' | Select-Object -First 1).FullName
function Serveur([string]$quand) {
  $p = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.ExecutablePath -like "$env:ProgramFiles\Project OS Serveur\*" })
  $t = Get-ScheduledTask -TaskName 'Project OS Serveur' -EA SilentlyContinue; $i = $t | Get-ScheduledTaskInfo -EA SilentlyContinue
  $r = try { (New-Object Net.Sockets.TcpClient).ConnectAsync('127.0.0.1', 8743).Wait(2000) } catch { $false }
  Dire "  serveur, $quand : processus=$($p.ProcessId -join ',') tâche=$($t.State) dernier résultat=$($i.LastTaskResult) port ouvert=$r"
}
Scenario 'E1bis application ouverte, petit serveur et application pour tous sur la même machine' {
  Expand-Archive $zip C:\serveur -Force
  $s = (Get-ChildItem C:\serveur -Recurse -Filter installer.ps1 | Select-Object -First 1).FullName
  powershell -NoProfile -ExecutionPolicy Bypass -File $s -Adresse localhost 2>&1 | Where-Object { $_ -notmatch 'https?:|pos-|equipe:' } | Select-Object -First 8 | ForEach-Object { Dire "  $_" }
  Serveur 'installé'
  $null = Lancer $Avant '/S /allusers'
  Serveur 'application installée, fermée'
  function Compte([string]$quand) { $n = powershell -NoProfile -NonInteractive -C "(Get-CimInstance -ClassName Win32_Process | ? {`$_.Path -and `$_.Path.StartsWith('C:\Program Files\Project OS', 'CurrentCultureIgnoreCase')}).Count"; Dire "  recherche de l'installateur, $quand : nombre rendu = « $n »" }
  Compte 'application fermée, serveur en marche'
  OuvrirAppli $tous
  Compte 'application ouverte, serveur en marche'
  $null = Lancer $Apres '/S /allusers'
  Serveur 'juste après la mise à jour, application ouverte'
  foreach ($m in 1, 2, 3, 4) { Start-Sleep 60; Serveur "$m min plus tard" }
  Start-ScheduledTask 'Project OS Serveur' -EA SilentlyContinue; Start-Sleep 8
  Serveur 'relancé à la main'
  OuvrirAppli $tous
  $null = Desinstaller $tous '/allusers /S'
  Serveur 'juste après la désinstallation, application ouverte'
}
