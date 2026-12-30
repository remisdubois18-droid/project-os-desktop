. "$PSScriptRoot/commun.ps1"
$script:Raser = $true
function Page([string]$nom, [bool]$image = $true) { Start-Sleep 2; Dire "-- page $nom"; Fenetres; if ($image) { Image $nom } }
function Assistant([string]$exe, [string]$options = '') { Dire "> $(Split-Path $exe -Leaf) $options"; $script:Dernier = if ($options) { Start-Process $exe -ArgumentList $options -PassThru } else { Start-Process $exe -PassThru }; $null = $script:Dernier.Handle; for ($i = 0; $i -lt 60; $i++) { Start-Sleep 1; if (Boite) { break } } }
function AttendreFin([int]$sec = 240) { for ($i = 0; $i -lt $sec; $i++) { Start-Sleep 1; $b = Boite; if (-not $b) { return }; if ($b.C | Where-Object { $_.Classe -eq 'Button' -and $_.Texte -match 'Retry|^OK$' }) { return }; $n = @($b.C | Where-Object { $_.Id -eq 1 })[0]; if ($n -and $n.Actif -and $n.Texte -notmatch 'Install|Next') { return } }; Dire '  attente dépassée'; Fenetres }
Scenario 'F2 assistant, dossier existant dont le nom contient celui du produit' {
  $d = 'C:\Dossier de suivi Project OS 2026'
  PoserDonnees $d
  Assistant $Apres; Start-Sleep 2; $null = Cliquer 1; Start-Sleep 2
  $e = @((Boite).C | Where-Object { $_.Classe -eq 'Edit' })[0]; [Win]::Ecrire($e.H, $d); Page 'f2-dossier' $false
  $null = Cliquer 1; AttendreFin; $null = Cliquer 1; Start-Sleep 20
  Etat 'après installation' @($d)
  Dire "  données : $(CompterDonnees $d)"
  FermerAppli
  $null = Desinstaller $d; Start-Sleep 3
  Dire "  après désinstallation : $(CompterDonnees $d)"
}
Scenario 'F3 assistant, application ouverte' {
  $null = Lancer $Avant '/S /currentuser'
  OuvrirAppli $ParCompte
  Assistant $Apres; Page 'f3-1' $false; $null = Cliquer 1; Start-Sleep 2; $null = Cliquer 1; Start-Sleep 2; $null = Cliquer 1; Start-Sleep 6
  Page 'f3-application-ouverte'
  $avantPid = @(Get-Process 'Project OS' -EA SilentlyContinue).Id
  $t = [Diagnostics.Stopwatch]::StartNew(); $null = Cliquer 1
  while ($t.Elapsed.TotalSeconds -lt 30 -and (Get-Process 'Project OS' -EA SilentlyContinue)) { Start-Sleep -Milliseconds 200 }
  Dire "  $($avantPid.Count) processus arrêtés $([math]::Round($t.Elapsed.TotalSeconds,1)) s après « OK »"
  $j = "$env:APPDATA\Project OS\logs\tech-log.jsonl"; if (Test-Path $j) { Get-Content $j -Tail 3 | ForEach-Object { Dire "  journal : $($_.Substring(0, [Math]::Min(220, $_.Length)))" } }
  AttendreFin; Page 'f3-fin' $false; $null = Cliquer 1; Start-Sleep 10
  OuvrirAppli $ParCompte; Get-Content $j -Tail 4 -EA SilentlyContinue | ForEach-Object { Dire "  journal ensuite : $($_.Substring(0, [Math]::Min(220, $_.Length)))" }
  FermerAppli; $null = Desinstaller $ParCompte
}
foreach ($reste in 100, 420) {
  Scenario "F4 assistant, tout sur le même disque, environ $reste Mio libres" {
    $m = 550 + $reste + 40; $v = "C:\disque-$reste.vhdx"
    Set-Content C:\d.txt "create vdisk file=$v maximum=$m type=expandable`nattach vdisk`ncreate partition primary`nformat fs=ntfs quick`nassign letter=V"
    diskpart /s C:\d.txt | Out-Null
    $d = 'V:\Project OS'
    $null = Lancer $Avant "/S /currentuser /D=$d"; New-Item -ItemType Directory -Force V:\Temp | Out-Null
    Dire "  place libre : $([int]((Get-PSDrive V).Free/1MB)) Mio"
    $t = $env:TEMP; $env:TEMP = 'V:\Temp'; $env:TMP = 'V:\Temp'
    Assistant $Apres; $env:TEMP = $t; $env:TMP = $t
    Start-Sleep 2; $null = Cliquer 1; Start-Sleep 3; $null = Cliquer 1; Page "f4-$reste-dossier" $false
    $null = Cliquer 1; AttendreFin; Page "f4-$reste-suite"
    for ($k = 0; $k -lt 4; $k++) { if (CliquerTexte 'Retry') { AttendreFin; Page "f4-$reste-apres-reessayer-$k" } else { break } }
    Dire "  place libre à la fin : $([int]((Get-PSDrive V).Free/1MB)) Mio"
    if (CliquerTexte 'Finish') { Start-Sleep 20 }
    Etat 'après' @($d); Fenetres
    Dire "  fichiers absents : $(@('Project OS.exe','ffmpeg.dll','icudtl.dat','resources.pak','v8_context_snapshot.bin','resources\app.asar') | Where-Object { -not (Test-Path "$d\$_") })"
    Get-Process | Where-Object { $_.ProcessName -like 'Project-OS-Setup*' } | Stop-Process -Force -EA SilentlyContinue; FermerAppli
    if (Test-Path "$d\Uninstall Project OS.exe") { $null = Desinstaller $d } 
    Set-Content C:\d.txt "select vdisk file=$v`ndetach vdisk"; diskpart /s C:\d.txt | Out-Null
    Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall | Where-Object { (Get-ItemProperty $_.PSPath).DisplayName -like 'Project OS*' } | ForEach-Object { Remove-Item "HKCU:\Software\$($_.PSChildName)" -Recurse -EA SilentlyContinue; Remove-Item $_.PSPath -Recurse }
  }
}
