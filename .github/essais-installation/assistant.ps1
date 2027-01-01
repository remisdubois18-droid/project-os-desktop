. "$PSScriptRoot/commun.ps1"
function Choisir([string]$dossier) { $e = @((Boite).C | Where-Object { $_.Classe -eq 'Edit' })[0]; [Win]::Ecrire($e.H, $dossier); Start-Sleep 1 }
Dire "langue : $((Get-UICulture).Name) ; documents : $Docs"
Scenario 'A1 poste neuf, « Documents » choisi, puis nouvelle version par-dessus, application ouverte' {
  $p = "$Docs\Project OS (programme)"
  PoserDonnees "$Docs\Project OS\Espace"
  Assistant $V11
  Page 'a1-mode' 'Pour mon compte seulement'
  $null = Cliquer 1; Page 'a1-dossier' 'pas celui de vos Espaces de travail'
  Choisir $Docs; $null = Cliquer 1; Page 'a1-refus' 'Le programme aura son propre dossier'
  $null = Cliquer 1; AttendreFin; Page 'a1-fin' 'Fermer'
  $null = Cliquer 1; Verifier 'application ouverte par la case de fin' (Ouverte $p)
  Verifier 'programme dans son dossier' ((Inscrit).Dossier -eq $p) (Inscrit).Dossier
  Assistant $V12
  Page 'a1b-mode' 'sera remplacée'
  $null = Cliquer 1; Page 'a1b-annonce' 'Project OS 0.10.13 est déjà installé'
  $null = Cliquer 1; Page 'a1b-dossier'
  $null = Cliquer 1; Start-Sleep 4; Page 'a1b-ouverte' 'est ouvert'
  $null = Cliquer 1; AttendreFin; Page 'a1b-fin'
  $null = Cliquer 1; Start-Sleep 5
  Verifier 'version inscrite' ((Inscrit).Version -eq '0.10.14')
  Verifier 'données entières' ((Donnees "$Docs\Project OS\Espace") -eq 6)
  FermerAppli
  Assistant $V11; Start-Sleep 2; $null = Cliquer 1; Page 'a1c-plus-ancienne' 'plus ancienne'
  $null = Cliquer 2; Start-Sleep 3
  Verifier 'annulé sans rien changer' ($script:Dernier.HasExited -and (Inscrit).Version -eq '0.10.14')
  ArreterAssistant
}
Scenario 'A2 édition complète puis légère : annoncé' {
  Poser $V10C '/S /currentuser' 0 600
  Assistant $V11; Start-Sleep 2; $null = Cliquer 1; Page 'a2-legere' 'édition légère'
  $null = Cliquer 2; Start-Sleep 2; ArreterAssistant
}
Scenario 'A3 fichier tenu, dans l assistant' {
  Poser $V10 '/S /currentuser'; $avant = Empreinte $ParCompte
  $f = Tenir "$ParCompte\resources\app.asar"
  Assistant $V11; Start-Sleep 2; $null = Cliquer 1; Start-Sleep 2; $null = Cliquer 1; Start-Sleep 2; $null = Cliquer 1; AttendreFin; Page 'a3-tenu' 'un autre logiciel tient ce fichier'
  Verifier 'Annuler proposé' (Cliquer 2); Start-Sleep 5
  Verifier 'ancienne version identique' ((Empreinte $ParCompte) -eq $avant)
  $f.Close(); ArreterAssistant
}
Scenario 'A4 installation pour tous en place, « pour mon compte » demandé, puis deux installations et désinstallation' {
  Poser $V11 '/S /allusers'
  Assistant $V12; Page 'a4-mode'
  $null = CliquerTexte 'Pour mon compte'; Start-Sleep 1; $null = Cliquer 1; Page 'a4-deux' 'un second Project OS'
  ArreterAssistant
  Poser $V11 '/S /currentuser'
  New-Item -ItemType Directory -Force "$env:APPDATA\Project OS" | Out-Null; Set-Content "$env:APPDATA\Project OS\temoin.txt" 'x'
  Assistant "$ParCompte\Uninstall Project OS.exe"; Page 'a4-ret-accueil'
  $null = Cliquer 1; Page 'a4-ret-laquelle' 'Laquelle voulez-vous retirer'
  $null = CliquerTexte 'Pour mon compte'; Start-Sleep 1; $null = Cliquer 1; Page 'a4-ret-reglages' 'Effacer aussi les réglages'
  $c = @((Boite).C | Where-Object { $_.Texte -match 'Effacer aussi' })[0]; if ($c) { [Win]::Clic($c.H); Start-Sleep 1 }
  $null = Cliquer 1; AttendreFin 120; Page 'a4-ret-fin'; $null = Cliquer 1; Start-Sleep 4
  Verifier 'celle du compte retirée, l autre entière' ((-not (Test-Path $ParCompte)) -and (VersionDe $Tous) -like '0.10.13*')
  Verifier 'réglages effacés' (-not (Test-Path "$env:APPDATA\Project OS\temoin.txt"))
}
Bilan
