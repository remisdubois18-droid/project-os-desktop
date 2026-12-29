# Première session (administrateur) : crée le compte standard de la personne, copie l'essai, puis redémarre dans ce compte.
$ErrorActionPreference = 'Continue'
$cd = $PSScriptRoot
$o = Get-Content -Raw (Join-Path $cd 'ordinateur.json') | ConvertFrom-Json
function Dire($t) { try { Invoke-RestMethod -Method Post -TimeoutSec 10 -Uri "http://10.78.0.1:7000/journal/$($o.role)" -Body ([Text.Encoding]::UTF8.GetBytes($t)) | Out-Null } catch { } }
Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private
Dire "première session : $((Get-CimInstance Win32_OperatingSystem).Caption) $([Environment]::OSVersion.Version)"
powercfg /change standby-timeout-ac 0; powercfg /change monitor-timeout-ac 0; powercfg /change hibernate-timeout-ac 0
# Au réveil, la session de la personne continue sans écran de verrouillage : l'essai doit pouvoir agir.
powercfg /setacvalueindex SCHEME_CURRENT SUB_NONE CONSOLELOCK 0; powercfg /setactive SCHEME_CURRENT
Dire "veilles possibles : $((powercfg /a) -join ' ')"
# Rien d'autre ne doit occuper la machine pendant l'essai.
foreach ($s in 'wuauserv', 'WSearch', 'SysMain', 'DiagTrack') { Stop-Service $s -Force; Set-Service $s -StartupType Disabled }
New-Item -ItemType Directory -Force C:\essai | Out-Null
Copy-Item -Recurse -Force "$cd\essai\*" C:\essai
Copy-Item "$cd\ordinateur.json" C:\essai
icacls C:\essai /grant '*S-1-5-32-545:(OI)(CI)M' /T /Q | Out-Null
$mdp = ConvertTo-SecureString $o.mdp -AsPlainText -Force
New-LocalUser -Name $o.compte -Password $mdp -PasswordNeverExpires | Out-Null
Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $o.compte
$w = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
Set-ItemProperty $w AutoAdminLogon '1'; Set-ItemProperty $w DefaultUserName $o.compte; Set-ItemProperty $w DefaultPassword $o.mdp; Set-ItemProperty $w DefaultDomainName $env:COMPUTERNAME
Remove-ItemProperty $w AutoLogonCount -ErrorAction SilentlyContinue
Set-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' EnableFirstLogonAnimation 0 -Type DWord
Set-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run' Essai 'powershell -NoProfile -ExecutionPolicy Bypass -File C:\essai\travail.ps1'
Dire 'compte standard créé, redémarrage'
Restart-Computer -Force
