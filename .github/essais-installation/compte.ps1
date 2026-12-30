. "$PSScriptRoot/commun.ps1"
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
Scenario 'E1 poste neuf, ouverture, désinstallation par la commande du registre, application ouverte' {
  Poser $V11 '/S /currentuser'
  $i = Inscrit
  Verifier 'version 0.10.11 inscrite' ($i.Version -eq '0.10.11') $i.Version
  Verifier 'dossier proposé' ($i.Dossier -eq $ParCompte) $i.Dossier
  Etat 'après installation'
  Traces 'après installation'
  Verifier 'pas de copie de l installateur gardée' (-not (Test-Path "$env:LOCALAPPDATA\project-os-desktop-updater"))
  OuvrirAppli $ParCompte
  Verifier 'application ouverte' (Ouverte $ParCompte)
  Set-ItemProperty $run 'Project OS' "`"$ParCompte\Project OS.exe`" --background"
  Dire "  commande : $($i.Silencieuse)"
  $r = (New-Object -ComObject WScript.Shell).Run($i.Silencieuse, 0, $true); Dire "  code=$r"
  for ($n = 0; $n -lt 120; $n++) { if (-not (Get-Process | Where-Object { $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' })) { break }; Start-Sleep 1 }
  Start-Sleep 3
  Etat 'après désinstallation'; Traces 'après désinstallation'
  Verifier 'dossier du programme absent' (-not (Test-Path $ParCompte))
  Verifier 'plus rien d inscrit' ($null -eq (Inscrit))
  Verifier 'démarrage avec la session retiré' (-not (Get-ItemProperty $run -EA SilentlyContinue).'Project OS')
  Verifier 'application fermée' (-not (Get-Process 'Project OS' -EA SilentlyContinue))
}
Scenario 'E2 options de la mise à jour, application ouverte : 0.10.10, 0.10.11, 0.10.12' {
  Poser $V10 '/S /currentuser'
  $n = 0
  foreach ($v in $V11, $V12) {
    OuvrirAppli $ParCompte
    if ($n -eq 1) { Remove-Item (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Project OS.lnk') }
    Poser $v '/S --updated /currentuser --force-run'
    Verifier 'application rouverte' (Ouverte $ParCompte)
    Verifier 'version inscrite' ((Inscrit).Version -eq @('0.10.11', '0.10.12')[$n]) (Inscrit).Version
    $n++
  }
  Etat 'après deux mises à jour'
  Verifier 'raccourci effacé par la personne resté effacé' (-not (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Project OS.lnk')))
  Verifier 'contenu du programme' ((VersionDe $ParCompte) -like '0.10.11*') (VersionDe $ParCompte)
}
Scenario 'E3 programme et données dans Documents\Project OS : 0.10.10, 0.10.11, 0.10.12, désinstallation' {
  $d = "$Docs\Project OS"
  Poser $V10 "/S /currentuser /D=$d"
  PoserDonnees "$d\Mon Espace de travail"; Set-Content "$d\note.txt" 'à moi'
  foreach ($v in $V11, $V12) {
    Poser $v '/S --updated /currentuser'
    Verifier 'données entières' ((Donnees "$d\Mon Espace de travail") -eq 6) (CompterDonnees "$d\Mon Espace de travail")
    Verifier 'fichier à côté' (Test-Path "$d\note.txt")
    Etat 'après' @($d)
  }
  Retirer $d
  Verifier 'données entières après désinstallation' ((Donnees "$d\Mon Espace de travail") -eq 6) (CompterDonnees "$d\Mon Espace de travail")
  $reste = @(Get-ChildItem -LiteralPath $d -Recurse -File -Force | Where-Object { $_.FullName -notlike "$d\Mon Espace de travail\*" }).Name
  Verifier 'il ne reste que le fichier de la personne' ("$reste" -eq 'note.txt') "$reste"
  Remove-Item -LiteralPath $d -Recurse -Force
}
foreach ($depart in $V10, $V11) {
  Scenario "E4 fichier tenu par un autre logiciel, départ $(Split-Path $depart -Leaf)" {
    Poser $depart '/S /currentuser'
    $avant = Empreinte $ParCompte; $v = (Inscrit).Version
    $f = Tenir "$ParCompte\Uninstall Project OS.exe"
    Poser $V12 '/S /currentuser' 5
    Verifier 'désinstallateur tenu : ancienne version identique' ((Empreinte $ParCompte) -eq $avant)
    $f.Close()
    $f = Tenir "$ParCompte\resources\app.asar"
    Poser $V12 '/S /currentuser' 5
    Verifier 'ancienne version identique, fichier par fichier' ((Empreinte $ParCompte) -eq $avant)
    Verifier 'ancienne version inscrite' ((Inscrit).Version -eq $v) (Inscrit).Version
    Poser $V12 '/S --updated /currentuser --force-run' 5
    Verifier 'ancienne version identique' ((Empreinte $ParCompte) -eq $avant)
    $f.Close()
    Verifier 'ancienne version rouverte par l installateur' (Ouverte $ParCompte)
    FermerAppli
    Poser $V12 '/S /currentuser'
    Verifier 'ensuite, mise à jour faite' ((Inscrit).Version -eq '0.10.12') (Inscrit).Version
    Traces 'après'
  }
}
Scenario 'E5 dossiers refusés, dossier à part accepté' {
  New-Item -ItemType Directory -Force 'C:\Outils' | Out-Null; Set-Content 'C:\Outils\autre.txt' 'x'
  Poser $V11 '/S /currentuser /D=C:\Outils' 3
  Poser $V11 "/S /currentuser /D=$Docs\Project OS" 3
  Poser $V11 "/S /currentuser /D=$env:USERPROFILE\Project OS" 3
  Poser $V11 '/S /currentuser /D=Q:\Project OS' 3
  Poser $V11 "/S /currentuser /D=C:\$('d' * 80)\$('e' * 80)\$('f' * 60)\Project OS" 3
  Verifier 'aucun dossier laissé' (-not (Test-Path "C:\$('d' * 80)"))
  New-Item -ItemType Directory -Force 'C:\Vide' | Out-Null; Start-Sleep 2
  Poser $V11 '/S /allusers /D=C:\Vide\Un\Project OS' 3
  Verifier 'dossier vide de la personne gardé, les autres retirés' ((Test-Path 'C:\Vide') -and -not (Test-Path 'C:\Vide\Un'))
  Poser $V11 '/S /allusers /D=C:\Vide' 3
  Verifier 'dossier vide de la personne gardé' (Test-Path 'C:\Vide')
  Verifier 'rien d installé' (($null -eq (Inscrit)) -and -not (Test-Path "$Docs\Project OS") -and @(Get-ChildItem C:\Outils).Count -eq 1)
  Poser $V11 '/S /currentuser /D=C:\Applis\Project OS'
  Verifier 'installé dans son dossier' ((VersionDe 'C:\Applis\Project OS') -like '0.10.11*')
}
Scenario 'E6 un fichier laissé près du programme : désinstaller, puis réinstaller' {
  Poser $V11 '/S /currentuser'
  Set-Content "$ParCompte\debug.log" 'x'; Set-Content "$ParCompte\resources\java\bin\ajout.dll" 'x'
  Poser $V11 '/S /currentuser'
  Verifier 'fichier ajouté dans resources retiré par la réinstallation' (-not (Test-Path "$ParCompte\resources\java\bin\ajout.dll"))
  Retirer $ParCompte
  Verifier 'fichier de la personne gardé, seul' (@(Get-ChildItem -LiteralPath $ParCompte -Recurse -File).Name -join ',' -eq 'debug.log')
  Poser $V11 '/S /currentuser'
  Verifier 'réinstallée' ((VersionDe $ParCompte) -like '0.10.11*')
}
Scenario 'E7 licence et droits du programme remis' {
  Poser $V11 '/S /currentuser'
  Verifier 'licence jointe' (@(Get-ChildItem -LiteralPath $ParCompte -Recurse -Filter 'LICENCE-PROJECT-OS.txt').Count -ge 1)
  $l = (Get-Item -LiteralPath "$ParCompte\Project OS.exe").VersionInfo.LegalCopyright
  Dire "  droits : $l"
  Verifier 'droits inscrits dans les propriétés' ($l -match 'remisdubois18') $l
  Retirer $ParCompte
}
Bilan
