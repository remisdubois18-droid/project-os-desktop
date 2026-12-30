. "$PSScriptRoot/commun.ps1"
$script:Raser = $true
function Page([string]$nom, [bool]$image = $true) { Start-Sleep 2; Dire "-- page $nom"; Fenetres; if ($image) { Image $nom } }
function Assistant([string]$exe, [string]$options = '') { Dire "> $(Split-Path $exe -Leaf) $options"; $script:Dernier = if ($options) { Start-Process $exe -ArgumentList $options -PassThru } else { Start-Process $exe -PassThru }; $null = $script:Dernier.Handle; for ($i = 0; $i -lt 60; $i++) { Start-Sleep 1; if (Boite) { break } } }
function AttendreFin([int]$sec = 240) { for ($i = 0; $i -lt $sec; $i++) { Start-Sleep 1; $b = Boite; if (-not $b) { return }; if ($b.C | Where-Object { $_.Classe -eq 'Button' -and $_.Texte -match 'Retry|^OK$' }) { return }; $n = @($b.C | Where-Object { $_.Id -eq 1 })[0]; if ($n -and $n.Actif -and $n.Texte -notmatch 'Install|Next') { return } }; Dire '  attente dépassée'; Fenetres }
Scenario 'F1 édition complète, puis édition légère par-dessus' {
  $complet = (Get-ChildItem $env:ESSAI_AVANT -Recurse -Filter '*-complet.exe' | Select-Object -First 1).FullName
  $null = Lancer $complet '/S /currentuser' 600
  $m = "$ParCompte\resources\engine\models"
  Etat 'édition complète'
  Dire "  modèle de transcription : $([int]((Get-ChildItem $m -Recurse -File -EA SilentlyContinue | Measure-Object Length -Sum).Sum/1MB)) Mio"
  $null = Lancer $Apres '/S /currentuser'
  Dire "  modèle après l'édition légère : $([int]((Get-ChildItem $m -Recurse -File -EA SilentlyContinue | Measure-Object Length -Sum).Sum/1MB)) Mio"
  $null = Desinstaller $ParCompte
  Get-ChildItem "$env:LOCALAPPDATA\project-os-desktop-updater" -EA SilentlyContinue | ForEach-Object { Dire "  reste : $($_.FullName) $([int]($_.Length/1MB)) Mio" }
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
Scenario 'C5bis dossier voisin dont le nom commence pareil, application ouverte' {
  $d = 'C:\Outils\Project OS'; $v = 'C:\Outils\Project OS sauvegardes'
  New-Item -ItemType Directory -Force $v | Out-Null; Copy-Item (Get-Command node.exe).Source "$v\autre-programme.exe"
  $null = Lancer $Avant "/S /currentuser /D=$d"
  $p = Start-Process "$v\autre-programme.exe" -ArgumentList '-e setInterval(Date.now,1000)' -PassThru -WindowStyle Hidden
  $null = Lancer $Apres '/S /currentuser'
  Dire "  application fermée : autre programme encore en marche après la mise à jour : $(-not $p.HasExited)"
  OuvrirAppli $d
  $null = Lancer $Apres '/S /currentuser'
  Dire "  application ouverte : autre programme encore en marche après la mise à jour : $(-not $p.HasExited)"
}
Scenario 'C4 dossier avec une apostrophe, application ouverte' {
  $d = "C:\Logiciels de l'équipe\Project OS"
  $null = Lancer $Avant "/S /currentuser /D=$d"
  OuvrirAppli $d
  $avantPid = @(Get-Process 'Project OS' -EA SilentlyContinue).Id
  $r = Lancer $Apres '/S --updated /currentuser --force-run' 100
  Start-Sleep 20
  Etat 'après' @($d)
  $restes = @(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object { $avantPid -contains $_.Id }); Dire "  processus de l'ancienne version encore là : $($restes.Count) sur $($avantPid.Count)"
  if ($r -eq 'BLOQUE') { $null = Cliquer 2; $null = $script:Dernier.WaitForExit(20000) }
  FermerAppli
  $null = Desinstaller $d
  Etat 'retiré' @($d)
}
