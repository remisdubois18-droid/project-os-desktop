. "$PSScriptRoot/commun.ps1"
$d = 'V:\Project OS'
Scenario 'D1 programme sur un autre disque, fichier tenu' {
  Disque 3000
  foreach ($depart in $V10, $V11) {
    Poser $depart "/S /currentuser /D=$d"
    $avant = Empreinte $d
    $f = Tenir "$d\resources\app.asar"
    Poser $V12 '/S /currentuser' 5
    Verifier 'ancienne version identique' ((Empreinte $d) -eq $avant)
    $f.Close()
    Poser $V12 '/S /currentuser'
    Verifier 'ensuite, mise à jour faite' ((Inscrit).Version -eq '0.10.14' -and (VersionDe $d) -like '0.10.13*')
    OuvrirAppli $d; Verifier 'application ouverte' (Ouverte $d); FermerAppli
    TableRase
  }
  Detacher
}
foreach ($reste in 100, 420) {
  Scenario "D2 tout sur le même disque, environ $reste Mio libres" {
    Disque (640 + $reste)
    Poser $V10 "/S /currentuser /D=$d"
    New-Item -ItemType Directory -Force V:\Temp | Out-Null
    Dire "  place libre : $([int]((Get-PSDrive V).Free/1MB)) Mio"
    $avant = Empreinte $d
    $t = $env:TEMP; $env:TEMP = 'V:\Temp'; $env:TMP = 'V:\Temp'
    Poser $V11 '/S --updated /currentuser --force-run' 4
    $env:TEMP = $t; $env:TMP = $t
    Verifier 'ancienne version identique' ((Empreinte $d) -eq $avant)
    Verifier 'ancienne version rouverte' (Ouverte $d)
    FermerAppli; TableRase; Detacher
  }
}
Scenario 'D3 juste assez de place, tout sur le même disque' {
  Disque 2900 # depuis la 0.10.13, l'ancienne version reste en place pendant la copie : environ 1 Go de plus
  Poser $V10 "/S /currentuser /D=$d"
  New-Item -ItemType Directory -Force V:\Temp | Out-Null
  $t = $env:TEMP; $env:TEMP = 'V:\Temp'; $env:TMP = 'V:\Temp'
  Dire "  place libre avant : $([int]((Get-PSDrive V).Free/1MB)) Mio"
  Poser $V11 '/S /currentuser'
  $env:TEMP = $t; $env:TMP = $t
  Dire "  place libre après : $([int]((Get-PSDrive V).Free/1MB)) Mio"
  Verifier 'mise à jour faite' ((Inscrit).Version -eq '0.10.13')
  TableRase; Detacher
}
Scenario 'D4 dossier avec une apostrophe, application ouverte, dossier voisin au nom proche' {
  $a = "C:\Logiciels de l'équipe\Project OS"; $v = "$a sauvegardes"
  New-Item -ItemType Directory -Force $v | Out-Null; Copy-Item (Get-Command node.exe).Source "$v\autre-programme.exe"
  $p = Start-Process "$v\autre-programme.exe" -ArgumentList '-e setInterval(Date.now,1000)' -PassThru -WindowStyle Hidden
  Poser $V10 "/S /currentuser /D=$a"
  foreach ($i in $V11, $V12) {
    OuvrirAppli $a
    $avant = @(Get-Process 'Project OS' -EA SilentlyContinue).Id
    Poser $i '/S /currentuser'
    Verifier 'ancienne version fermée' (@(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object { $avant -contains $_.Id }).Count -eq 0)
    Verifier 'programme voisin encore en marche' (-not $p.HasExited)
  }
  OuvrirAppli $a
  Retirer $a
  Verifier 'désinstallé, application fermée' ((-not (Test-Path -LiteralPath $a)) -and -not (Get-Process 'Project OS' -EA SilentlyContinue))
  Verifier 'programme voisin encore en marche' (-not $p.HasExited)
  $p | Stop-Process -Force
}
Scenario 'D5 dossier long et accentué' {
  $l = 'C:\' + ('Dossier très long numéro 1 ' * 4).Trim() + '\Éléments & données (2026) 100 %\Project OS'
  Poser $V10 "/S /currentuser /D=$l"
  Poser $V11 '/S /currentuser'
  OuvrirAppli $l; Verifier 'application ouverte' (Ouverte $l); FermerAppli
  Retirer $l
  Verifier 'retiré' (-not (Test-Path -LiteralPath $l))
}
Scenario 'D6 complète puis légère, puis retour en arrière et de nouveau en avant' {
  Poser $V10C '/S /currentuser' 0 600
  Poser $V11 '/S /currentuser'
  Verifier 'modèle de transcription retiré, comme annoncé' (-not (Test-Path "$ParCompte\resources\engine\models"))
  PoserDonnees "$ParCompte\Espace"
  Poser $V10 '/S /currentuser'
  Verifier 'retour en 0.10.12' ((Inscrit).Version -eq '0.10.12')
  Verifier 'données entières au retour' ((Donnees "$ParCompte\Espace") -eq 6)
  Poser $V12 '/S /currentuser'
  Verifier 'données entières ensuite' ((Donnees "$ParCompte\Espace") -eq 6)
  Verifier '0.10.14 en place' ((Inscrit).Version -eq '0.10.14')
}
Bilan
