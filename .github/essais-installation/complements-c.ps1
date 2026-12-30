. "$PSScriptRoot/commun.ps1"
$script:Raser = $true
function Page([string]$nom, [bool]$image = $true) { Start-Sleep 2; Dire "-- page $nom"; Fenetres; if ($image) { Image $nom } }
function Assistant([string]$exe, [string]$options = '') { Dire "> $(Split-Path $exe -Leaf) $options"; $script:Dernier = if ($options) { Start-Process $exe -ArgumentList $options -PassThru } else { Start-Process $exe -PassThru }; $null = $script:Dernier.Handle; for ($i = 0; $i -lt 60; $i++) { Start-Sleep 1; if (Boite) { break } } }
function AttendreFin([int]$sec = 240) { for ($i = 0; $i -lt $sec; $i++) { Start-Sleep 1; $b = Boite; if (-not $b) { return }; if ($b.C | Where-Object { $_.Classe -eq 'Button' -and $_.Texte -match 'Retry|^OK$' }) { return }; $n = @($b.C | Where-Object { $_.Id -eq 1 })[0]; if ($n -and $n.Actif -and $n.Texte -notmatch 'Install|Next') { return } }; Dire '  attente dépassée'; Fenetres }
function Disque([int]$reste) {
  $script:V = "C:\disque-$reste.vhdx"
  Set-Content C:\d.txt "create vdisk file=$($script:V) maximum=$(550 + $reste + 40) type=expandable`nattach vdisk`ncreate partition primary`nformat fs=ntfs quick`nassign letter=V"
  diskpart /s C:\d.txt | Out-Null
  $null = Lancer $Avant '/S /currentuser /D=V:\Project OS'; New-Item -ItemType Directory -Force V:\Temp | Out-Null
  Dire "  place libre : $([int]((Get-PSDrive V).Free/1MB)) Mio, dossier temporaire sur le même disque"
}
function Bilan {
  Dire "  place libre à la fin : $([int]((Get-PSDrive V).Free/1MB)) Mio"
  Etat 'après' @('V:\Project OS')
  Dire "  fichiers absents : $(@('Project OS.exe','ffmpeg.dll','icudtl.dat','resources.pak','v8_context_snapshot.bin','resources\app.asar') | Where-Object { -not (Test-Path "V:\Project OS\$_") })"
  FermerAppli; if (Test-Path 'V:\Project OS\Project OS.exe') { OuvrirAppli 'V:\Project OS' 40 }; Fenetres; FermerAppli
}
function Detacher {
  if (Test-Path 'V:\Project OS\Uninstall Project OS.exe') { $null = Desinstaller 'V:\Project OS' }
  Set-Content C:\d.txt "select vdisk file=$($script:V)`ndetach vdisk"; diskpart /s C:\d.txt | Out-Null
  Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall | Where-Object { (Get-ItemProperty $_.PSPath).DisplayName -like 'Project OS*' } | ForEach-Object { Remove-Item "HKCU:\Software\$($_.PSChildName)" -Recurse -EA SilentlyContinue; Remove-Item $_.PSPath -Recurse }
}
foreach ($reste in 100, 420) {
  Scenario "G1 mise à jour silencieuse, tout sur le même disque, environ $reste Mio libres" {
    Disque $reste
    $t = $env:TEMP; $env:TEMP = 'V:\Temp'; $env:TMP = 'V:\Temp'
    $null = Lancer $Apres '/S --updated /currentuser' 240; $env:TEMP = $t; $env:TMP = $t
    Bilan; Detacher
  }
}
Scenario 'G2 assistant, tout sur le même disque, environ 600 Mio libres' {
  Disque 580
  $t = $env:TEMP; $env:TEMP = 'V:\Temp'; $env:TMP = 'V:\Temp'
  Assistant $Apres; $env:TEMP = $t; $env:TMP = $t
  Start-Sleep 2; $null = Cliquer 1; Start-Sleep 3; $null = Cliquer 1; Page 'g2-dossier' $false
  $null = Cliquer 1; AttendreFin 120; Page 'g2-suite'
  for ($k = 0; $k -lt 3; $k++) { if (CliquerTexte 'Retry') { AttendreFin 120; Page "g2-apres-reessayer-$k" } else { break } }
  if (CliquerTexte 'Finish') { Start-Sleep 15 }
  Bilan; Detacher
}
