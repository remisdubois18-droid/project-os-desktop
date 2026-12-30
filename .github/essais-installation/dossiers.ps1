. "$PSScriptRoot/commun.ps1"
$docs = [Environment]::GetFolderPath('MyDocuments')
Traces 'machine neuve'
Scenario 'A1 installation par compte, application ouverte une fois' {
  $null = Lancer $Avant '/S /currentuser'
  Etat 'après installation'
  OuvrirAppli $ParCompte
  Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' 'Project OS' "`"$ParCompte\Project OS.exe`" --background"
  Etat 'application ouverte'
}
Scenario 'A2 vraies options de la mise à jour, application ouverte' {
  OuvrirAppli $ParCompte
  $null = Lancer $Apres '/S --updated /currentuser --force-run'
  Start-Sleep 25
  Etat 'après mise à jour (relance attendue)'
  Get-CimInstance Win32_Process -Filter "Name='Project OS.exe'" | Where-Object { $_.CommandLine -notmatch '--type=' } | ForEach-Object { Dire "  ligne de commande : $($_.CommandLine)" }
}
Scenario 'A3 raccourci du Bureau effacé par la personne, puis nouvelle installation à la main' {
  Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Project OS.lnk') -EA SilentlyContinue
  Etat 'raccourci effacé'
  $null = Lancer $Apres '/S --updated /currentuser'
  Etat 'après une mise à jour intégrée'
  $null = Lancer $Apres '/S /currentuser'
  Etat 'après une installation à la main'
}
Scenario 'A4 version plus ancienne par-dessus' {
  $null = Lancer $Avant '/S /currentuser'
  Etat 'après retour'
  $null = Lancer $Apres '/S /currentuser'
}
Scenario 'A5 désinstallation silencieuse, application ouverte, commande du registre' {
  OuvrirAppli $ParCompte
  $q = (Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Get-ItemProperty | Where-Object DisplayName -like 'Project OS*').QuietUninstallString
  Dire "  commande : $q"
  cmd /c "`"$q`""; Dire "  code=$LASTEXITCODE"
  for ($i = 0; $i -lt 120; $i++) { if (-not (Get-Process | Where-Object { $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' })) { break }; Start-Sleep 1 }
  Start-Sleep 5
  Etat 'après désinstallation'
  Traces 'après désinstallation'
}
Scenario 'A6 dossier choisi = Documents\Project OS, données rangées après, puis mise à jour' {
  $d = "$docs\Project OS"
  $null = Lancer $Avant "/S /currentuser /D=$d"
  Etat 'après installation' @($d)
  PoserDonnees "$d\Mon Espace de travail"
  $null = Lancer $Apres '/S --updated /currentuser --force-run'
  Start-Sleep 5
  Dire "  après mise à jour : $(CompterDonnees "$d\Mon Espace de travail")"
  Etat 'après mise à jour' @($d)
}
Scenario 'A7 dossier choisi = Documents\Project OS, données rangées après, puis désinstallation' {
  $d = "$docs\Project OS"
  if (-not (Test-Path "$d\Project OS.exe")) { $null = Lancer $Apres "/S /currentuser /D=$d" }
  PoserDonnees "$d\Mon Espace de travail"
  $null = Desinstaller $d
  Start-Sleep 5
  Dire "  après désinstallation : $(CompterDonnees "$d\Mon Espace de travail")"
  Etat 'après désinstallation' @($d)
}
Scenario 'A8 données déjà présentes dans Documents\Project OS avant une installation dans ce dossier' {
  $d = "$docs\Project OS"
  PoserDonnees "$d\Espace ancien"
  $null = Lancer $Apres "/S /currentuser /D=$d"
  Dire "  après installation : $(CompterDonnees "$d\Espace ancien")"
  $null = Desinstaller $d
  Start-Sleep 5
  Dire "  après désinstallation : $(CompterDonnees "$d\Espace ancien")"
  $dans = @(Get-ChildItem -LiteralPath "$env:SystemDrive\`$Recycle.Bin" -Recurse -Force -File -EA SilentlyContinue).Count; Dire "  fichiers dans la corbeille : $dans"
}
