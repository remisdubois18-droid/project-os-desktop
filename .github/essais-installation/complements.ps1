. "$PSScriptRoot/commun.ps1"
function Page([string]$nom, [bool]$image = $true) { Start-Sleep 2; Dire "-- page $nom"; Fenetres; if ($image) { Image $nom } }
function Assistant([string]$exe, [string]$options = '') { Dire "> $(Split-Path $exe -Leaf) $options"; $script:Dernier = if ($options) { Start-Process $exe -ArgumentList $options -PassThru } else { Start-Process $exe -PassThru }; $null = $script:Dernier.Handle; for ($i = 0; $i -lt 60; $i++) { Start-Sleep 1; if (Boite) { break } } }
function AttendreFin([int]$sec = 240) { for ($i = 0; $i -lt $sec; $i++) { Start-Sleep 1; $b = Boite; if (-not $b) { return }; $n = @($b.C | Where-Object { $_.Id -eq 1 })[0]; if ($n -and $n.Actif -and $n.Texte -notmatch 'Install|Next') { return } } }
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
Scenario 'F1 édition complète, puis édition légère par-dessus' {
  $complet = (Get-ChildItem $env:ESSAI_AVANT -Recurse -Filter '*-complet.exe' | Select-Object -First 1).FullName
  $null = Lancer $complet '/S /currentuser'
  $m = "$ParCompte\resources\engine\models"
  Etat 'édition complète'
  Dire "  modèle de transcription : $([int]((Get-ChildItem $m -Recurse -File -EA SilentlyContinue | Measure-Object Length -Sum).Sum/1MB)) Mio"
  $null = Lancer $Apres '/S /currentuser'
  Dire "  modèle après l'édition légère : $([int]((Get-ChildItem $m -Recurse -File -EA SilentlyContinue | Measure-Object Length -Sum).Sum/1MB)) Mio"
  $null = Desinstaller $ParCompte
  Get-ChildItem "$env:LOCALAPPDATA\project-os-desktop-updater" -EA SilentlyContinue | ForEach-Object { Dire "  reste : $($_.FullName) $([int]($_.Length/1MB)) Mio" }
}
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
Scenario 'F4 assistant, disque presque plein' {
  $reste = 100; $m = 550 + $reste + 40
  Set-Content C:\d.txt "create vdisk file=C:\disque-a.vhdx maximum=$m type=expandable`nattach vdisk`ncreate partition primary`nformat fs=ntfs quick`nassign letter=V"
  diskpart /s C:\d.txt | Out-Null
  $d = 'V:\Project OS'
  $null = Lancer $Avant "/S /currentuser /D=$d"; New-Item -ItemType Directory -Force V:\Temp | Out-Null
  Dire "  place libre : $([int]((Get-PSDrive V).Free/1MB)) Mio"
  $t = $env:TEMP; $env:TEMP = 'V:\Temp'; $env:TMP = 'V:\Temp'
  Assistant $Apres; $env:TEMP = $t; $env:TMP = $t
  Start-Sleep 2; $null = Cliquer 1; Start-Sleep 3; $null = Cliquer 1; Page 'f4-dossier'
  $null = Cliquer 1; AttendreFin; Page 'f4-fin'
  $null = Cliquer 1; Start-Sleep 15; Page 'f4-apres' $false
  Etat 'après' @($d)
  $e = Start-Process "$d\Project OS.exe" -PassThru -EA SilentlyContinue; if ($e) { $null = $e.Handle; $null = $e.WaitForExit(20000); Dire "  lancement : terminé=$($e.HasExited) code=$($e.ExitCode)" } else { Dire '  lancement impossible' }
  Fenetres
  Dire "  fichiers manquants à la racine : $(@('ffmpeg.dll','icudtl.dat','resources.pak','v8_context_snapshot.bin','resources\app.asar') | Where-Object { -not (Test-Path "$d\$_") })"
}
Scenario 'A5bis désinstallation silencieuse par la commande du registre, application ouverte' {
  $null = Lancer $Apres '/S /currentuser'
  OuvrirAppli $ParCompte
  $q = (Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Get-ItemProperty | Where-Object DisplayName -like 'Project OS*').QuietUninstallString
  Dire "  commande : $q"
  $r = (New-Object -ComObject WScript.Shell).Run($q, 0, $true); Dire "  code=$r"
  for ($i = 0; $i -lt 120; $i++) { if (-not (Get-Process | Where-Object { $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' })) { break }; Start-Sleep 1 }
  Start-Sleep 5
  Etat 'après désinstallation'
  Traces 'après désinstallation'
}
