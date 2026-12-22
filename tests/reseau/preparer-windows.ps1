# Prépare, sur une machine jetable, de vrais partages SMB et le relais qui sert à les couper. Compte administrateur exigé.
# Client SMB sur un autre port que 445 (`-TcpPort`) : Windows Server 2025 ou Windows 11 24H2 au moins.
$ErrorActionPreference = 'Stop'
$racine = 'C:\partages'
$compte = "$env:COMPUTERNAME\$env:USERNAME"
$serveur = Join-Path $racine 'pos'
$petit = Join-Path $racine 'petit'
New-Item -ItemType Directory -Force $serveur, $petit | Out-Null

# Petit disque (64 Mo) pour l'essai « disque plein ».
$vhd = Join-Path $racine 'petit.vhd'
$commandes = @("create vdisk file=`"$vhd`" maximum=64 type=fixed", "select vdisk file=`"$vhd`"", 'attach vdisk', 'create partition primary', 'format fs=ntfs quick label=petit', "assign mount=`"$petit`"")
$fichier = Join-Path $env:RUNNER_TEMP 'diskpart.txt'
$commandes | Out-File -Encoding ascii $fichier
diskpart /s $fichier
if ($LASTEXITCODE -ne 0) { throw 'diskpart a échoué' }
New-Item -ItemType Directory (Join-Path $petit 'essai') | Out-Null

New-SmbShare -Name 'pos' -Path $serveur -FullAccess $compte | Out-Null
New-SmbShare -Name 'pos-lecture' -Path $serveur -ReadAccess $compte | Out-Null
New-SmbShare -Name 'pos-petit' -Path $petit -FullAccess $compte | Out-Null

# Relais sur le port 1445, devant le vrai serveur ; il vit jusqu'à la fin de la tâche. Il a son propre nom de serveur
# (« relaispos ») : Windows garde ainsi une connexion à part, que l'on coupe sans toucher aux deux autres. Constaté le
# 22/12/2026 : le port 1445 est accepté par un nom d'ordinateur ; les deux réglages ci-dessous permettent d'atteindre cette
# même machine sous un second nom.
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' } | Select-Object -First 1).IPAddress
Add-Content "$env:SystemRoot\System32\drivers\etc\hosts" "`n$ip relaispos"
New-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0' -Name BackConnectionHostNames -PropertyType MultiString -Value 'relaispos' -Force | Out-Null
Set-SmbServerConfiguration -EnableStrictNameChecking $false -Force
$journal = Join-Path $env:RUNNER_TEMP 'relais.log'
Start-Process -FilePath (Get-Command node).Source -ArgumentList 'tests/reseau/relais.mjs', '1445', '1446' -WorkingDirectory (Get-Location) -RedirectStandardOutput $journal -RedirectStandardError "$journal.err" -WindowStyle Hidden
for ($i = 0; ; $i++) {
  try { Invoke-RestMethod 'http://127.0.0.1:1446/etat' -TimeoutSec 2 | Out-Null; break } catch { if ($i -ge 60) { Get-Content "$journal.err"; throw 'Le relais ne démarre pas.' } }
  Start-Sleep -Milliseconds 500
}
New-SmbMapping -LocalPath 'P:' -RemotePath '\\relaispos\pos' -TcpPort 1445 -Persistent $false | Out-Null

$adresses = @{
  POS_RESEAU_A = '\\localhost\pos'; POS_RESEAU_B = "\\$env:COMPUTERNAME\pos"; POS_RESEAU_RELAYE = 'P:\'; POS_RESEAU_SERVEUR = $serveur
  POS_RESEAU_LECTURE = '\\localhost\pos-lecture'; POS_RESEAU_PETIT = '\\localhost\pos-petit\essai'; POS_RESEAU_COMMANDE = 'http://127.0.0.1:1446'
}
foreach ($k in $adresses.Keys) { Set-Item "env:$k" $adresses[$k]; "$k=$($adresses[$k])" | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8 }

# Preuve que ce sont de vraies connexions SMB distinctes et que le lecteur passe par le relais.
foreach ($a in '\\localhost\pos', "\\$env:COMPUTERNAME\pos", 'P:\') { Get-ChildItem $a | Out-Null }
Get-SmbConnection | Format-Table ServerName, ShareName, UserName, Dialect, NumOpens
Get-SmbSession | Format-Table ClientComputerName, ClientUserName, Dialect
$etat = Invoke-RestMethod 'http://127.0.0.1:1446/etat'
Write-Host "relais : $($etat | ConvertTo-Json -Compress)"
if ($etat.passees -lt 1) { throw 'Le lecteur P: ne passe pas par le relais : les coupures ne prouveraient rien.' }
Get-ComputerInfo -Property OsName, OsVersion | Format-List
