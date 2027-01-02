# Ce que l'installation, le premier lancement, la première fermeture et le retrait laissent dans Windows (installateur remis, données d'essai).
. "$PSScriptRoot/commun.ps1"
. "$PSScriptRoot/pilote.ps1"
$o = Get-CimInstance Win32_OperatingSystem; Dire "machine : $($o.Caption) $($o.Version) langue $($o.MUILanguages) ; explorateur : $(@(Get-Process explorer -EA SilentlyContinue).Count) ; $(query user 2>&1 | Out-String)"
function CreerEspace([string]$nom) {
  Verifier 'nom de l''espace rempli' (Remplir 'Nom de l.Espace de travail' $nom 60)
  $null = Remplir '^Votre nom' 'Essai Témoin' 5
  Verifier 'mot de passe' (Remplir '^Mot de passe de l.Espace' 'essai-chiffrement-2027' 5)
  Verifier 'confirmation' (Remplir 'Confirmer le mot de passe' 'essai-chiffrement-2027' 5)
  Verifier 'création demandée' (Presser 'Créer l.Espace de travail' 'Button' 10)
  $e = Trouver 'Créer mon premier projet|Ma journée' 'Button' 60
  Verifier 'espace ouvert' ($null -ne $e)
}
function Parcours([string]$mode, [string]$dir, [string]$retrait) {
  $avant = Fichiers; Raccourcis 'avant'
  Poser $V11 "/S $mode"; Raccourcis 'installée, jamais ouverte'
  OuvrirAppli $dir 90
  Montrer 50; Ecran "$($mode.Trim('/'))-accueil"
  Raccourcis 'ouverte, sans espace'
  CreerEspace 'Essai de traces'
  Montrer 40; Ecran "$($mode.Trim('/'))-espace"
  Croix; Start-Sleep 4; Ecran "$($mode.Trim('/'))-croix"; Start-Sleep 12
  Dire "  application en marche après la croix : $(@(Get-Process 'Project OS' -EA SilentlyContinue).Count) processus"
  Raccourcis 'après la première fermeture par la croix'
  FermerAppli
  Dire '-- la personne enlève le raccourci du menu Démarrer de son compte et celui du Bureau'
  $m = Join-Path ([Environment]::GetFolderPath('Programs')) 'Project OS.lnk'; $b = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Project OS.lnk'
  Remove-Item -LiteralPath $m, $b -Force -EA SilentlyContinue
  Poser $V11 "/S $mode"; Raccourcis 'enlevés, puis installée de nouveau'
  $r = Join-Path $env:APPDATA 'Project OS\settings.json'
  if (Test-Path $r) { $j = Get-Content $r -Raw | ConvertFrom-Json -AsHashtable; Dire "  réglages : $(($j.Keys | Sort-Object) -join ', ')"; Dire "  avis de fermeture déjà montré : $($j['backgroundNoticeShown'])"; $j['backgroundNoticeShown'] = $false; [IO.File]::WriteAllText($r, ($j | ConvertTo-Json -Depth 30)) }
  OuvrirAppli $dir 90
  $null = Remplir '^Mot de passe' 'essai-chiffrement-2027' 8; $null = Presser 'Ouvrir l.Espace de travail' 'Button' 5; $null = Trouver 'Ma journée|premier projet' 'Button' 40
  Croix; Start-Sleep 15
  Raccourcis 'raccourci enlevé, puis un avis de l''application'
  FermerAppli
  Desinstaller $dir $retrait | Out-Null; Start-Sleep 3
  Raccourcis 'retirée'; Inscriptions 'retirée'
  Nouveaux $avant (Fichiers) 'après le retrait'
  Dire "--- installée puis retirée une seconde fois"
  Poser $V11 "/S $mode"; if (Test-Path $r) { $j = Get-Content $r -Raw | ConvertFrom-Json -AsHashtable; $j['backgroundNoticeShown'] = $false; [IO.File]::WriteAllText($r, ($j | ConvertTo-Json -Depth 30)) }
  OuvrirAppli $dir 90; $null = Remplir '^Mot de passe' 'essai-chiffrement-2027' 8; $null = Presser 'Ouvrir l.Espace de travail' 'Button' 5; $null = Trouver 'Ma journée|premier projet' 'Button' 40; Croix; Start-Sleep 15; FermerAppli
  Desinstaller $dir $retrait | Out-Null; Start-Sleep 3
  Raccourcis 'retirée une seconde fois'
}
if ($env:ESSAI_MODE -eq 'tous') { Scenario 'T2 pour tous' { Parcours '/allusers' $Tous '/allusers /S' } } else { Scenario 'T1 compte' { Parcours '/currentuser' $ParCompte '/currentuser /S' } }
Bilan
