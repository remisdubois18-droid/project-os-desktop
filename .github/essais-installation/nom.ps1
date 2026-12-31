# Compte Windows ordinaire (sans droits d'administrateur) au nom difficile : pose, ouverture, mise à jour, retrait.
. "$PSScriptRoot/commun.ps1"
$Nom = "Zoé d'Arc"; $Mot = 'E' + [guid]::NewGuid().ToString('N').Substring(0, 14) + '!a'; $Sec = ConvertTo-SecureString $Mot -AsPlainText -Force
New-LocalUser -Name $Nom -Password $Sec -AccountNeverExpires | Out-Null; Add-LocalGroupMember -Group Users -Member $Nom -EA SilentlyContinue
$Cred = [pscredential]::new(".\$Nom", $Sec); $Zone = 'C:\essai-nom'; New-Item -ItemType Directory $Zone -Force | Out-Null; icacls $Zone /grant '*S-1-5-32-545:(OI)(CI)M' | Out-Null
$Prefixe = @'
$u = (Get-CimInstance Win32_UserProfile | Where-Object SID -eq ([Security.Principal.WindowsIdentity]::GetCurrent().User.Value)).LocalPath
$env:USERPROFILE = $u; $env:APPDATA = "$u\AppData\Roaming"; $env:LOCALAPPDATA = "$u\AppData\Local"; $env:TEMP = $env:TMP = "$u\AppData\Local\Temp"; $env:HOMEPATH = $u.Substring(2); $env:USERNAME = [Environment]::UserName
New-Item -ItemType Directory $env:TEMP -Force | Out-Null; $PC = "$env:LOCALAPPDATA\Programs\Project OS"
function Dire($t) { "[essai] $t" }
'@
function ParElle([string]$quoi, [string]$script, [int]$sec = 240) {
  $f = "$Zone\s.ps1"; $l = "$Zone\s.txt"; Remove-Item $l, "$l.fini" -EA SilentlyContinue
  [IO.File]::WriteAllText($f, "$Prefixe`n& {`n$script`n} *>&1 | Out-File '$l' -Encoding utf8`nSet-Content '$l.fini' x", [Text.UTF8Encoding]::new($true))
  Dire "-- $quoi"; $p = Start-Process powershell.exe -Credential $Cred -LoadUserProfile -WorkingDirectory $Zone -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File $f" -PassThru
  for ($i = 0; $i -lt $sec -and -not (Test-Path "$l.fini"); $i++) { Start-Sleep 1 }
  $t = Get-Content $l -Encoding utf8 -EA SilentlyContinue; $t | ForEach-Object { Write-Host $_ }; ($t -join "`n")
}
Scenario 'N1 compte ordinaire au nom difficile' {
  $pose = { param($e) "`$p = Start-Process '$e' -ArgumentList '/S /currentuser' -PassThru -Wait; Dire `"code `$(`$p.ExitCode) ; dossier `$PC : `$(Test-Path -LiteralPath `"`$PC\Project OS.exe`")  version `$((Get-Item -LiteralPath `"`$PC\Project OS.exe`" -EA SilentlyContinue).VersionInfo.ProductVersion)`"" }
  $t = ParElle 'pose la 0.10.11' (& $pose $V10); Verifier 'pose' ($t -match 'code 0 .*True\s+version 0\.10\.11')
  $t = ParElle 'ouvre' @'
Start-Process "$PC\Project OS.exe" -WorkingDirectory $env:TEMP; Start-Sleep 30
$q = @(Get-Process 'Project OS' -EA SilentlyContinue); Dire "processus $($q.Count) ; fenêtre « $(($q | Where-Object MainWindowTitle | Select-Object -First 1).MainWindowTitle) »"
Get-ChildItem "$env:APPDATA\Project OS" -EA SilentlyContinue | ForEach-Object { Dire "  $($_.Name)" }
Get-ChildItem "$env:APPDATA\Project OS" -Recurse -File -Filter *.log -EA SilentlyContinue | ForEach-Object { Dire "  journal $($_.Name)"; Get-Content $_.FullName -Tail 15 }
Dire "Run : $((Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run -EA SilentlyContinue).'Project OS')"
'@
  Verifier 'ouverte' ($t -match 'fenêtre « .+ »')
  $t = ParElle 'pose la 0.10.12, application ouverte' (& $pose $V11); Verifier 'mise à jour' ($t -match 'code 0 .*True\s+version 0\.10\.12')
  $t = ParElle 'retire' @'
$c = (Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall | Get-ItemProperty | Where-Object DisplayName -like 'Project OS*').QuietUninstallString; Dire "commande $c"
$null = (New-Object -ComObject WScript.Shell).Run($c, 0, $true); for ($i = 0; $i -lt 60 -and (Test-Path -LiteralPath "$PC\Project OS.exe"); $i++) { Start-Sleep 1 }; Start-Sleep 3
Dire "reste programme : $(Test-Path -LiteralPath $PC) ; Run : [$((Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run -EA SilentlyContinue).'Project OS')] ; inscrite : $(@(Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall -EA SilentlyContinue).Count)"
'@
  Verifier 'retirée' ($t -match 'reste programme : False ; Run : \[\] ; inscrite : 0')
}
Bilan
