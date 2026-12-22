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

New-SmbShare -Name 'pos' -Path $serveur -FullAccess $compte | Out-Null
New-SmbShare -Name 'pos-lecture' -Path $serveur -ReadAccess $compte | Out-Null
New-SmbShare -Name 'pos-petit' -Path $petit -FullAccess $compte | Out-Null

# Relais : 127.0.0.2, port 1445, devant le vrai serveur ; il vit jusqu'à la fin de la tâche.
$journal = Join-Path $env:RUNNER_TEMP 'relais.log'
Start-Process -FilePath (Get-Command node).Source -ArgumentList 'tests/reseau/relais.mjs', '1445', '1446' -WorkingDirectory (Get-Location) -RedirectStandardOutput $journal -RedirectStandardError "$journal.err" -WindowStyle Hidden
for ($i = 0; $i -lt 50 -and -not (Test-NetConnection 127.0.0.1 -Port 1446 -InformationLevel Quiet -WarningAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 200 }
New-SmbMapping -LocalPath 'P:' -RemotePath '\\127.0.0.2\pos' -TcpPort 1445 -Persistent $false | Out-Null

$adresses = @{
  POS_RESEAU_A = '\\localhost\pos'; POS_RESEAU_B = '\\127.0.0.1\pos'; POS_RESEAU_RELAYE = 'P:\'; POS_RESEAU_SERVEUR = $serveur
  POS_RESEAU_LECTURE = '\\localhost\pos-lecture'; POS_RESEAU_PETIT = '\\localhost\pos-petit'; POS_RESEAU_COMMANDE = 'http://127.0.0.1:1446'
}
foreach ($k in $adresses.Keys) { "$k=$($adresses[$k])" | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8 }

# Preuve que ce sont de vraies connexions SMB distinctes et que le lecteur passe par le relais.
foreach ($a in '\\localhost\pos', '\\127.0.0.1\pos', 'P:\') { Get-ChildItem $a | Out-Null }
Get-SmbConnection | Format-Table ServerName, ShareName, UserName, Dialect, NumOpens
Get-SmbSession | Format-Table ClientComputerName, ClientUserName, Dialect
$etat = Invoke-RestMethod 'http://127.0.0.1:1446/etat'
Write-Host "relais : $($etat | ConvertTo-Json -Compress)"
if ($etat.passees -lt 1) { throw 'Le lecteur P: ne passe pas par le relais : les coupures ne prouveraient rien.' }
Get-ComputerInfo -Property OsName, OsVersion | Format-List
