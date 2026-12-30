. "$PSScriptRoot/commun.ps1"
function Page([string]$nom, [bool]$image = $true) { Start-Sleep 2; Dire "-- page $nom"; Fenetres; if ($image) { Image $nom } }
function Assistant([string]$exe, [string]$options = '') { Dire "> $(Split-Path $exe -Leaf) $options"; $script:Dernier = if ($options) { Start-Process $exe -ArgumentList $options -PassThru } else { Start-Process $exe -PassThru }; $null = $script:Dernier.Handle; for ($i = 0; $i -lt 60; $i++) { Start-Sleep 1; if (Boite) { break } } }
function AttendreFin([int]$sec = 240) { for ($i = 0; $i -lt $sec; $i++) { Start-Sleep 1; $b = Boite; if (-not $b) { return }; $n = @($b.C | Where-Object { $_.Id -eq 1 })[0]; if ($n -and $n.Actif -and $n.Texte -notmatch 'Install|Next') { return } } }
$docs = [Environment]::GetFolderPath('MyDocuments')
Dire "langue : $((Get-UICulture).Name) ; documents : $docs"
Scenario 'D1 assistant, poste neuf, dossier Documents choisi' {
  Assistant $Avant
  Page 'd1-mode'
  $null = Cliquer 1; Page 'd1-dossier'
  $b = Boite; $e = @($b.C | Where-Object { $_.Classe -eq 'Edit' })[0]
  if ($e) { [Win]::Ecrire($e.H, $docs); Page 'd1-dossier-choisi' }
  $null = Cliquer 1; AttendreFin; Page 'd1-fin'
  $case = @((Boite).C | Where-Object { $_.Classe -eq 'Button' -and $_.Texte -match 'Run|Lancer|Ex' })[0]
  if ($case) { Dire "  case de lancement : « $($case.Texte) » cochée=$($case.Etat)" }
  $null = Cliquer 1; Start-Sleep 25
  Etat 'après l assistant' @("$docs\Project OS", $docs)
}
Scenario 'D2 assistant par-dessus, données rangées dans Documents\Project OS' {
  PoserDonnees "$docs\Project OS\Mon Espace de travail"
  Assistant $Apres
  Page 'd2-avertissement'
  $null = Cliquer 1; Page 'd2-mode'
  $null = Cliquer 1; Page 'd2-dossier'
  $null = Cliquer 1; AttendreFin; Page 'd2-fin'
  $null = Cliquer 1; Start-Sleep 5
  Dire "  données après la mise à jour par l'assistant : $(CompterDonnees "$docs\Project OS\Mon Espace de travail")"
  FermerAppli
}
Scenario 'D3 assistant de désinstallation, case cochée' {
  PoserDonnees "$docs\Project OS\Mon Espace de travail"
  PoserDonnees "$docs\Autre dossier\Mon Espace de travail"
  Assistant "$docs\Project OS\Uninstall Project OS.exe"
  Page 'd3-accueil' $false
  $null = Cliquer 1; Page 'd3-reglages'
  $c = @((Boite).C | Where-Object { $_.Texte -match 'Effacer aussi' })[0]; if ($c) { [Win]::Clic($c.H); Start-Sleep 1 }
  $null = Cliquer 1; Page 'd3-suite' $false
  AttendreFin 120; Page 'd3-fin' $false; $null = Cliquer 1; Start-Sleep 5
  Dire "  réglages encore là : $(Test-Path "$env:APPDATA\Project OS")"
  Dire "  données dans le dossier du programme : $(CompterDonnees "$docs\Project OS\Mon Espace de travail")"
  Dire "  données ailleurs : $(CompterDonnees "$docs\Autre dossier\Mon Espace de travail")"
  Traces 'après l assistant de désinstallation'
}
Scenario 'D4 assistant lancé avec /allusers, rien d installé' {
  Assistant $Apres '/allusers'
  Page 'd4-premiere'
  $null = Cliquer 2; Start-Sleep 3; Page 'd4-apres-annuler' $false
  $script:Dernier | Stop-Process -Force -EA SilentlyContinue
}
Scenario 'D5 installation du compte et installation pour tous : retrait par l assistant' {
  $null = Lancer $Apres '/S /currentuser'; $null = Lancer $Apres '/S /allusers'; $null = Lancer $Apres '/S /currentuser'
  $tous = "$env:ProgramFiles\Project OS"
  Etat 'les deux' @($ParCompte, $tous)
  Assistant $Apres
  Page 'd5-avertissement' $false
  $null = Cliquer 1; Page 'd5-mode'
  $script:Dernier | Stop-Process -Force -EA SilentlyContinue; Start-Sleep 2
  New-Item -ItemType Directory -Force "$env:APPDATA\Project OS" | Out-Null; Set-Content "$env:APPDATA\Project OS\temoin.txt" 'x'
  Assistant "$ParCompte\Uninstall Project OS.exe"
  Page 'd5-ret-accueil' $false
  $null = Cliquer 1; Page 'd5-ret-1'
  $c = @((Boite).C | Where-Object { $_.Texte -match 'Effacer aussi' })[0]; if ($c) { [Win]::Clic($c.H); Start-Sleep 1; Dire '  case cochée' }
  $null = Cliquer 1; Page 'd5-ret-2'
  $null = CliquerTexte 'all users|tous|Anyone'; Start-Sleep 1; Page 'd5-ret-tous' $false
  $null = Cliquer 1; AttendreFin 120; Page 'd5-ret-fin' $false; $null = Cliquer 1; Start-Sleep 5
  Etat 'après' @($ParCompte, $tous)
  Dire "  réglages encore là : $(Test-Path "$env:APPDATA\Project OS\temoin.txt")"
}
