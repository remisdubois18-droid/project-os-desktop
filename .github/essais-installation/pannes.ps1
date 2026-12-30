. "$PSScriptRoot/commun.ps1"
Scenario 'C1 un autre programme tient un fichier ouvert pendant une installation silencieuse' {
  $null = Lancer $Avant '/S /currentuser'
  $f = [IO.File]::Open("$ParCompte\resources\app.asar", 'Open', 'Read', 'Read')
  $r = Lancer $Apres '/S /currentuser' 150
  Image 'c1-fichier-tenu'
  if ($r -eq 'BLOQUE') {
    $null = Cliquer 1; if (-not $script:Dernier.WaitForExit(20000)) { $null = Cliquer 2; $null = $script:Dernier.WaitForExit(20000) }
    if ($script:Dernier.HasExited) { Dire "  après « OK » : code=$($script:Dernier.ExitCode)" } else { Dire '  toujours là après « OK »'; Fenetres }
  }
  Etat 'fichier tenu'
  $f.Close()
  Get-Process | Where-Object { $_.ProcessName -like 'Project-OS-Setup*' -or $_.ProcessName -like 'old-uninst*' } | Stop-Process -Force
  OuvrirAppli $ParCompte 40
}
Scenario 'C2 même chose avec les vraies options de la mise à jour' {
  FermerAppli
  $f = [IO.File]::Open("$ParCompte\resources\app.asar", 'Open', 'Read', 'Read')
  $r = Lancer $Apres '/S --updated /currentuser --force-run' 150
  $f.Close()
  if ($r -eq 'BLOQUE') { $null = Cliquer 1; $null = $script:Dernier.WaitForExit(30000); if ($script:Dernier.HasExited) { Dire "  après « OK » : code=$($script:Dernier.ExitCode)" } }
  Start-Sleep 10
  Etat 'fichier tenu, mise à jour'
  Get-Process | Where-Object { $_.ProcessName -like 'Project-OS-Setup*' -or $_.ProcessName -like 'old-uninst*' } | Stop-Process -Force
}
Scenario 'C3 disque presque plein' {
  $s = [int]((Get-ChildItem -LiteralPath $ParCompte -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)
  $i = [int]((Get-Item $Apres).Length / 1MB)
  Dire "  programme installé : $s Mio ; installateur : $i Mio"
  $null = Desinstaller $ParCompte
  foreach ($reste in 100, ($i + 150)) {
    $m = $s + $reste + 40
    Set-Content C:\d.txt "create vdisk file=C:\disque-$reste.vhdx maximum=$m type=expandable`nattach vdisk`ncreate partition primary`nformat fs=ntfs quick`nassign letter=V"
    diskpart /s C:\d.txt | Select-Object -Last 3 | ForEach-Object { Dire "  diskpart : $_" }
    $d = 'V:\Project OS'
    $null = Lancer $Avant "/S /currentuser /D=$d"
    New-Item -ItemType Directory -Force V:\Temp | Out-Null
    Dire "  place libre avant la mise à jour : $([int]((Get-PSDrive V).Free/1MB)) Mio"
    Etat 'avant' @($d)
    $t = $env:TEMP; $env:TEMP = 'V:\Temp'; $env:TMP = 'V:\Temp'
    $r = Lancer $Apres '/S --updated /currentuser --force-run' 240
    if ($r -eq 'BLOQUE') { $null = Cliquer 1; Start-Sleep 5; $null = Cliquer 2; $null = $script:Dernier.WaitForExit(20000); if ($script:Dernier.HasExited) { Dire "  code=$($script:Dernier.ExitCode)" } }
    $env:TEMP = $t; $env:TMP = $t
    Start-Sleep 10
    Etat "après, reste $reste Mio" @($d)
    Dire "  place libre après : $([int]((Get-PSDrive V).Free/1MB)) Mio"
    FermerAppli
    if (Test-Path -LiteralPath "$d\Project OS.exe") { OuvrirAppli $d 40; FermerAppli } else { Dire '  PLUS DE PROGRAMME' }
    Get-Process | Where-Object { $_.ProcessName -like 'Project-OS-Setup*' -or $_.ProcessName -like 'old-uninst*' } | Stop-Process -Force
    Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Where-Object { (Get-ItemProperty $_.PSPath).DisplayName -like 'Project OS*' } | ForEach-Object { Remove-Item "HKCU:\Software\$($_.PSChildName)" -Recurse -EA SilentlyContinue; Remove-Item $_.PSPath -Recurse }
    Set-Content C:\d.txt "select vdisk file=C:\disque-$reste.vhdx`ndetach vdisk"; diskpart /s C:\d.txt | Out-Null
  }
}
Scenario 'C4 dossier avec une apostrophe, application ouverte' {
  $d = "C:\Logiciels de l'équipe\Project OS"
  $null = Lancer $Avant "/S /currentuser /D=$d"
  OuvrirAppli $d
  $avantPid = @(Get-Process 'Project OS' -EA SilentlyContinue).Id
  $r = Lancer $Apres '/S --updated /currentuser --force-run' 180
  Start-Sleep 20
  Etat 'après' @($d)
  $restes = @(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object { $avantPid -contains $_.Id }); Dire "  processus de l'ancienne version encore là : $($restes.Count) sur $($avantPid.Count)"
  if ($r -eq 'BLOQUE') { $null = Cliquer 1; $null = $script:Dernier.WaitForExit(20000) }
  FermerAppli
  $null = Desinstaller $d
  Etat 'retiré' @($d)
}
Scenario 'C5 dossier voisin dont le nom commence pareil' {
  $d = 'C:\Outils\Project OS'; $v = 'C:\Outils\Project OS sauvegardes'
  New-Item -ItemType Directory -Force $v | Out-Null; Copy-Item (Get-Command node.exe).Source "$v\autre-programme.exe"
  $null = Lancer $Avant "/S /currentuser /D=$d"
  $p = Start-Process "$v\autre-programme.exe" -ArgumentList '-e setInterval(Date.now,1000)' -PassThru -WindowStyle Hidden
  Start-Sleep 2; Dire "  autre programme en marche : $(-not $p.HasExited)"
  $null = Lancer $Apres '/S /currentuser'
  Dire "  autre programme encore en marche après l'installation : $(-not $p.HasExited)"
  $null = Desinstaller $d
}
Scenario 'C6 dossier long et accentué' {
  $d = 'C:\' + ('Dossier très long numéro 12345 ' * 4).Trim() + '\Éléments & données (2026) 100 %\Project OS'
  Dire "  longueur du dossier : $($d.Length)"
  $null = Lancer $Apres "/S /currentuser /D=$d"
  Etat 'après' @($d)
  if (Test-Path -LiteralPath "$d\Project OS.exe") { OuvrirAppli $d; Etat 'ouverte' @($d); FermerAppli; $null = Desinstaller $d; Etat 'retiré' @($d) }
}
Scenario 'C7 temps d attente d un partage injoignable, lecture directe' {
  foreach ($p in '\\\\192.0.2.1\\versions\\avis.json', '\\\\serveur-absent-essai\\versions\\avis.json') {
    node -e "const {existsSync}=require('fs');for(let i=0;i<2;i++){const t=Date.now();const r=existsSync('$p');console.log('[essai]   existsSync ('+'$p'+') = '+r+' en '+(Date.now()-t)+' ms')}"
  }
}
