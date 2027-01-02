<#
.SYNOPSIS
  Essais de l'installateur sur une machine jetable (recette Windows, part « installation ») : décision D-1428.
.DESCRIPTION
  Pose, met à jour et retire le vrai installateur, avec des données d'essai : pour un compte, pour tous les comptes, dans un autre
  dossier, avec les options exactes de la mise à jour depuis l'application, puis à la souris dans l'assistant. Après chaque geste :
  code de sortie, version et dossier inscrits, raccourcis, démarrage avec la session, et ce qui reste après une désinstallation.
  Aussi : le refus du démarrage avec Windows (D-1450), et l'installateur arrêté net en pleine copie (D-1451).
  Ce script RETIRE toute installation de Project OS de la machine : il refuse de tourner ailleurs que sur une machine de GitHub.
.PARAMETER Installateur
  Installateur de cette version.
.PARAMETER Suivant
  La même application sous le numéro suivant : c'est elle qui sert de mise à jour.
#>
param(
  [Parameter(Mandatory = $true)][string]$Installateur,
  [Parameter(Mandatory = $true)][string]$Suivant
)
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Machine jetable seulement : ce script retire Project OS de l''ordinateur.' }
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
# PowerShell 7 lègue son chemin de modules aux programmes qu'il lance ; l'Explorateur, lui, donne celui de Windows.
$env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')

$ParCompte = Join-Path $env:LOCALAPPDATA 'Programs\Project OS'
$PourTous = Join-Path $env:ProgramFiles 'Project OS'
$Run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$NomDe = { param($f) [regex]::Match((Split-Path $f -Leaf), '(\d+\.\d+\.\d+)').Value }
$Version = & $NomDe $Installateur; $VersionSuivante = & $NomDe $Suivant
if (-not $Version -or -not $VersionSuivante -or [version]$VersionSuivante -le [version]$Version) { throw "Versions inattendues : « $Version » puis « $VersionSuivante »" }
$MiseAJour = '/S --updated /currentuser --force-run'

$Echecs = [Collections.Generic.List[string]]::new()
$EnCours = ''
function Dire([string]$t) { Write-Host "[installation] $t" }
function Verifier([string]$quoi, [bool]$bon, [string]$vu = '') {
  if ($bon) { Dire "  OUI  $quoi"; return }
  Dire "  NON  $quoi$(if ($vu) { " (vu : $vu)" })"; Fenetres
  $script:Echecs.Add("$script:EnCours : $quoi$(if ($vu) { " (vu : $vu)" })")
}

# Fenêtres de l'installateur : lues et cliquées par leurs messages Windows, sans dépendre de la taille de l'écran ni de la langue.
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class Controle { public IntPtr H; public int Id; public string Classe; public string Texte; public bool Coche; }
public class Fenetre { public uint Pid; public string Titre; public List<Controle> C = new List<Controle>(); }
public static class Ecran {
  delegate bool Rappel(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Rappel c, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, Rappel c, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Lire(IntPtr h, uint m, IntPtr w, StringBuilder l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll", EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Demander(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
  static string Texte(IntPtr h) { var s = new StringBuilder(4096); IntPtr r; Lire(h, 0x0D, (IntPtr)4096, s, 2, 1000, out r); return s.ToString(); }
  static string Classe(IntPtr h) { var s = new StringBuilder(256); GetClassNameW(h, s, 256); return s.ToString(); }
  public static List<Fenetre> Dialogues() {
    var l = new List<Fenetre>();
    EnumWindows((h, x) => {
      if (!IsWindowVisible(h) || Classe(h) != "#32770") return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      var f = new Fenetre { Pid = pid, Titre = Texte(h) };
      EnumChildWindows(h, (c, y) => {
        if (IsWindowVisible(c)) { IntPtr e; Demander(c, 0xF0, IntPtr.Zero, IntPtr.Zero, 2, 1000, out e); f.C.Add(new Controle { H = c, Id = GetDlgCtrlID(c), Classe = Classe(c), Texte = Texte(c), Coche = e.ToInt64() == 1 }); }
        return true; }, IntPtr.Zero);
      l.Add(f); return true; }, IntPtr.Zero);
    return l;
  }
  public static void Clic(IntPtr h) { PostMessageW(h, 0xF5, IntPtr.Zero, IntPtr.Zero); }
}
// Tient un fichier dès qu'il paraît, comme le fait parfois Windows ou un antivirus : il se lit et s'écrit, mais ne se supprime pas.
public static class Teneur {
  public static volatile bool Tenu; static volatile bool fini;
  public static void Guetter(string f, int ms) {
    Tenu = false; fini = false;
    var t = new System.Threading.Thread(() => { while (!fini) {
      if (System.IO.File.Exists(f)) { try { using (new System.IO.FileStream(f, System.IO.FileMode.Open, System.IO.FileAccess.Read, System.IO.FileShare.ReadWrite)) { Tenu = true; System.Threading.Thread.Sleep(ms); } return; } catch (System.IO.IOException) { } }
      System.Threading.Thread.Sleep(0); } });
    t.IsBackground = true; t.Start();
  }
  public static void Cesser() { fini = true; }
}
'@
$DesNotres = { $_.ProcessName -like 'Project-OS-Setup*' -or $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' -or $_.ProcessName -like 'Uninstall Project OS*' }
function Boite { @([Ecran]::Dialogues() | Where-Object { Get-Process -Id $_.Pid -EA SilentlyContinue | Where-Object $DesNotres })[0] }
function Fenetres { foreach ($f in [Ecran]::Dialogues()) { Dire "    fenêtre « $($f.Titre) » : $((@($f.C | ForEach-Object Texte | Where-Object { $_.Trim() }) -join ' | ') -replace '\s+', ' ')" } }
function TexteAffiche { $b = Boite; if ($b) { (@($b.C | ForEach-Object Texte) -join ' ') -replace '\s+', ' ' } else { '' } }
function Case([string]$motif) { $b = Boite; if ($b) { @($b.C | Where-Object { $_.Classe -eq 'Button' -and $_.Texte -match $motif })[0] } }
# Bouton 1 : « Suivant », « Installer », « Fermer » de l'assistant, ou « OK » d'un message ; 2 : « Annuler ».
function Cliquer([int]$id = 1) { $b = Boite; if ($b) { $c = @($b.C | Where-Object Id -eq $id)[0]; if ($c) { [Ecran]::Clic($c.H) } } }
function Page([string]$nom, [string]$attendu, [int]$sec = 30) {
  for ($i = 0; $i -lt $sec * 2; $i++) { $t = TexteAffiche; if ($t -match $attendu) { break }; Start-Sleep -Milliseconds 500 }
  Verifier "assistant, $nom : « $attendu »" ($t -match $attendu) $t
  Start-Sleep 1
}
function Assistant([string]$exe) { Dire "> $(Split-Path $exe -Leaf) (assistant)"; $script:Dernier = Start-Process $exe -PassThru; $null = $script:Dernier.Handle }

function Lancer([string]$exe, [string]$options, [int]$code = 0, [int]$sec = 420) {
  Dire "> $(Split-Path $exe -Leaf) $options"
  $t = [Diagnostics.Stopwatch]::StartNew()
  $p = Start-Process -FilePath $exe -ArgumentList $options -PassThru
  $null = $p.Handle
  $r = if ($p.WaitForExit($sec * 1000)) { "$($p.ExitCode)" } else { "pas fini après $sec s" }
  Dire ("  {0:n0} s" -f $t.Elapsed.TotalSeconds)
  Verifier "code de sortie $code" ($r -eq "$code") $r
  if (-not $p.HasExited) { $p | Stop-Process -Force -EA SilentlyContinue }
}
# Le désinstallateur se recopie dans le dossier temporaire et rend la main aussitôt : attendre la fin de la copie.
function AttendreRetrait([int]$sec = 180) {
  for ($i = 0; $i -lt $sec; $i++) { if (-not (Get-Process | Where-Object $DesNotres)) { Start-Sleep 2; return }; Start-Sleep 1 }
  Verifier 'désinstallation finie' $false "encore en cours après $sec s"
}
function Retirer([string]$dossier, [string]$options = '/S') { Lancer (Join-Path $dossier 'Uninstall Project OS.exe') $options; AttendreRetrait }
function Inscrit([string]$ruche = 'HKCU') {
  foreach ($k in Get-ChildItem "${ruche}:\Software\Microsoft\Windows\CurrentVersion\Uninstall" -EA SilentlyContinue) {
    $p = Get-ItemProperty $k.PSPath -EA SilentlyContinue
    if ($p.DisplayName -like 'Project OS*') {
      return [pscustomobject]@{ Cle = $k.PSPath; Reglages = "${ruche}:\Software\$($k.PSChildName)"; Version = $p.DisplayVersion; Silencieuse = $p.QuietUninstallString
        Dossier = (Get-ItemProperty "${ruche}:\Software\$($k.PSChildName)" -EA SilentlyContinue).InstallLocation }
    }
  }
}
function Raccourci([string]$ou) { Join-Path ([Environment]::GetFolderPath($ou)) 'Project OS.lnk' }
function Cible([string]$ou) { $f = Raccourci $ou; if (Test-Path -LiteralPath $f) { (New-Object -ComObject WScript.Shell).CreateShortcut($f).TargetPath } else { 'absent' } }
function VerifierPose([string]$dossier, [string]$version, [string]$ruche = 'HKCU', [string]$bureau = 'oui') {
  $i = Inscrit $ruche
  Verifier "version $version inscrite" ($i.Version -eq $version) $i.Version
  Verifier "dossier inscrit : $dossier" ($i.Dossier -eq $dossier) $i.Dossier
  Verifier 'programme et désinstallateur présents' ((Test-Path -LiteralPath "$dossier\Project OS.exe") -and (Test-Path -LiteralPath "$dossier\Uninstall Project OS.exe"))
  $b, $m = if ($ruche -eq 'HKLM') { 'CommonDesktopDirectory', 'CommonPrograms' } else { 'Desktop', 'Programs' }
  $attendu = if ($bureau -eq 'oui') { "$dossier\Project OS.exe" } else { 'absent' }
  Verifier "raccourci du Bureau : $attendu" ((Cible $b) -eq $attendu) (Cible $b)
  Verifier 'raccourci du menu Démarrer' ((Cible $m) -eq "$dossier\Project OS.exe") (Cible $m)
  $t = @(Get-ChildItem -LiteralPath $dossier -Directory -Filter '~pos-*' -EA SilentlyContinue).Name -join ', '
  Verifier 'aucun dossier de travail laissé' (-not $t) $t
}
function VerifierRetrait([string]$dossier, [string]$reste = '') {
  $f = if (Test-Path -LiteralPath $dossier) { @(Get-ChildItem -LiteralPath $dossier -Recurse -File -Force | ForEach-Object { $_.FullName.Substring($dossier.Length + 1) }) -join ', ' } else { '' }
  Verifier "fichiers restés dans le dossier : $(if ($reste) { $reste } else { 'aucun' })" ($f -eq $reste) $f
  if (-not $reste) { Verifier 'dossier du programme retiré' (-not (Test-Path -LiteralPath $dossier)) }
  foreach ($r in 'HKCU', 'HKLM') { Verifier "plus rien d'inscrit ($r)" ($null -eq (Inscrit $r)) }
  foreach ($r in 'Desktop', 'Programs', 'CommonDesktopDirectory', 'CommonPrograms') { Verifier "pas de raccourci ($r)" ((Cible $r) -eq 'absent') (Cible $r) }
  Verifier 'plus de démarrage avec la session' (-not (Get-ItemProperty $Run -EA SilentlyContinue).'Project OS')
  Verifier 'aucune copie de l''installateur gardée' (-not (Test-Path "$env:LOCALAPPDATA\project-os-desktop-updater"))
  Verifier 'application fermée' (-not (Get-Process 'Project OS' -EA SilentlyContinue))
}

function Fenetre([string]$dossier, [int]$sec = 90) {
  for ($i = 0; $i -lt $sec * 2; $i++) { $p = @(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object { $_.MainWindowTitle -and $_.Path -like "$dossier\*" })[0]; if ($p) { return $p }; Start-Sleep -Milliseconds 500 }
}
# Ouvre l'application et rend son programme principal, dont le code de sortie dira comment elle s'est fermée.
function Ouvrir([string]$dossier) {
  $p = Start-Process -FilePath "$dossier\Project OS.exe" -WorkingDirectory $env:TEMP -PassThru
  $null = $p.Handle
  Verifier 'application ouverte' ([bool](Fenetre $dossier))
  Start-Sleep 10
  return $p
}
# Arrêtée par l'installateur, elle rendrait 1 : 0 dit qu'elle s'est fermée elle-même, comme par « Quitter » (D-1425).
function VerifierFermetureSeule($p) { Verifier 'application fermée d''elle-même, sans être arrêtée' ($p.HasExited -and $p.ExitCode -eq 0) $(if ($p.HasExited) { "code $($p.ExitCode)" } else { 'encore ouverte' }) }
function FermerAppli { Get-Process 'Project OS' -EA SilentlyContinue | Stop-Process -Force -EA SilentlyContinue; Start-Sleep 3 }
function Empreinte([string]$dossier) { (Get-ChildItem -LiteralPath $dossier -Recurse -File -Force | Sort-Object FullName | ForEach-Object { "$($_.FullName)|$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" }) -join "`n" }

# Avant chaque essai : plus rien de l'essai précédent, même s'il a échoué en route.
function TableRase {
  Get-Process | Where-Object $DesNotres | Stop-Process -Force -EA SilentlyContinue
  FermerAppli
  foreach ($r in 'HKCU', 'HKLM') {
    $i = Inscrit $r; if (-not $i) { continue }
    $d = $i.Dossier; $u = Join-Path $d 'Uninstall Project OS.exe'
    if (Test-Path -LiteralPath $u) { Start-Process -FilePath $u -ArgumentList '/S' -Wait; for ($n = 0; $n -lt 120 -and (Get-Process | Where-Object $DesNotres); $n++) { Start-Sleep 1 } }
    if ($d -like '*Project OS*' -and (Test-Path -LiteralPath $d)) { Remove-Item -LiteralPath $d -Recurse -Force -EA SilentlyContinue }
    Remove-Item $i.Cle, $i.Reglages -Recurse -Force -EA SilentlyContinue
  }
  foreach ($r in 'Desktop', 'Programs', 'CommonDesktopDirectory', 'CommonPrograms') { Remove-Item -LiteralPath (Raccourci $r) -Force -EA SilentlyContinue }
  Remove-ItemProperty $Run 'Project OS' -EA SilentlyContinue
}
function Essai([string]$nom, [scriptblock]$b) {
  $script:EnCours = $nom
  Write-Host "::group::$nom"; TableRase; Dire "==== $nom"
  try { & $b } catch { Verifier "script : $_ $($_.InvocationInfo.PositionMessage)" $false }
  Write-Host '::endgroup::'
}

Dire "installateurs : $Version, puis $VersionSuivante"

Essai 'Poste neuf, pour un compte, puis désinstallation par Windows, application ouverte' {
  Lancer $Installateur '/S /currentuser'
  VerifierPose $ParCompte $Version
  $null = Ouvrir $ParCompte
  Set-ItemProperty $Run 'Project OS' "`"$ParCompte\Project OS.exe`" --background"
  Verifier 'démarrage avec la session inscrit' ([bool](Get-ItemProperty $Run -EA SilentlyContinue).'Project OS')
  # La commande que lance « Applications installées » de Windows.
  $c = (Inscrit).Silencieuse; Dire "  $c"
  $null = (New-Object -ComObject WScript.Shell).Run($c, 0, $true)
  AttendreRetrait
  VerifierRetrait $ParCompte
}

Essai 'Mise à jour avec les options de l''application, application ouverte, raccourci effacé' {
  Lancer $Installateur '/S /currentuser'
  $p = Ouvrir $ParCompte
  Remove-Item -LiteralPath (Raccourci 'Desktop')
  Lancer $Suivant $MiseAJour
  VerifierFermetureSeule $p
  Verifier 'application rouverte par l''installateur' ([bool](Fenetre $ParCompte))
  VerifierPose $ParCompte $VersionSuivante 'HKCU' 'non'
  FermerAppli
  # À la main non plus, le raccourci ne revient pas (D-1426).
  Lancer $Suivant '/S /currentuser'
  VerifierPose $ParCompte $VersionSuivante 'HKCU' 'non'
  # Le raccourci neuf tenu deux secondes par un autre programme : il finit retiré quand même (relevé une fois le 1/01/2027).
  [Teneur]::Guetter((Raccourci 'Desktop'), 2000)
  Lancer $Suivant '/S /currentuser'
  [Teneur]::Cesser()
  Dire "  raccourci neuf tenu pendant l'installation : $(if ([Teneur]::Tenu) { 'oui' } else { 'non, trop bref pour être saisi' })"
  VerifierPose $ParCompte $VersionSuivante 'HKCU' 'non'
  Retirer $ParCompte
  VerifierRetrait $ParCompte
}

# D-1450 : l'inscription se lit au registre, seul endroit qui dise ce que Windows fera.
Essai 'Démarrage avec Windows : désactivé dans Windows, puis refusé dans Project OS' {
  $ok = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
  $reglages = Join-Path $env:APPDATA 'Project OS\settings.json'
  function AuDemarrage { "$((Get-ItemProperty $Run -EA SilentlyContinue).'Project OS')" }
  Lancer $Installateur '/S /currentuser'
  $null = Ouvrir $ParCompte; FermerAppli
  Verifier 'inscrite à la première ouverture' ((AuDemarrage) -like "*$ParCompte\Project OS.exe*--background*") (AuDemarrage)
  if (-not (Test-Path $ok)) { New-Item $ok -Force | Out-Null }
  # Ce qu'écrit le Gestionnaire des tâches : 3, puis l'heure.
  New-ItemProperty $ok -Name 'Project OS' -PropertyType Binary -Force -Value ([byte[]](3, 0, 0, 0) + [BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc())) | Out-Null
  $null = Ouvrir $ParCompte; FermerAppli
  $o = (Get-ItemProperty $ok -EA SilentlyContinue).'Project OS'
  Verifier 'désactivée dans Windows : elle le reste après une ouverture' ($o -and $o[0] -eq 3) "$o"
  $s = if (Test-Path -LiteralPath $reglages) { Get-Content -LiteralPath $reglages -Raw | ConvertFrom-Json -AsHashtable } else { @{ version = 1 } }
  $s['backgroundMode'] = $false; [IO.File]::WriteAllText($reglages, ($s | ConvertTo-Json -Depth 20))
  $null = Ouvrir $ParCompte; FermerAppli
  Verifier 'refusée dans Project OS : plus inscrite après une ouverture' (-not (AuDemarrage)) (AuDemarrage)
  $s = Get-Content -LiteralPath $reglages -Raw | ConvertFrom-Json -AsHashtable
  Verifier 'réglage gardé' ($s['backgroundMode'] -eq $false)
  $s.Remove('backgroundMode'); [IO.File]::WriteAllText($reglages, ($s | ConvertTo-Json -Depth 20))
  # L'option d'electron-builder qui effacerait les réglages est sans effet (D-1453).
  Retirer $ParCompte '/S --delete-app-data'
  VerifierRetrait $ParCompte
  Verifier 'réglages du poste gardés' (Test-Path -LiteralPath $reglages)
  Remove-ItemProperty $ok 'Project OS' -EA SilentlyContinue
}

Essai 'Installateur arrêté net en pleine copie : l''ancienne version tient' {
  Lancer $Installateur '/S /currentuser'
  $avant = Empreinte $ParCompte
  $p = Start-Process -FilePath $Suivant -ArgumentList '/S /currentuser' -PassThru; $null = $p.Handle
  for ($i = 0; $i -lt 6000 -and -not (Test-Path -LiteralPath "$ParCompte\~pos-neuf\resources") -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 20 }
  Verifier 'copie commencée à côté' (Test-Path -LiteralPath "$ParCompte\~pos-neuf\resources")
  $p | Stop-Process -Force; Start-Sleep 2
  Verifier 'arrêté avant l''échange' (-not (Test-Path -LiteralPath "$ParCompte\~pos-avant"))
  $apres = (Empreinte $ParCompte).Split("`n") | Where-Object { $_ -notlike '*\~pos-neuf\*' }
  Verifier 'ancienne version entière, fichier par fichier' (($apres -join "`n") -eq $avant)
  Verifier "version $Version encore inscrite" ((Inscrit).Version -eq $Version) (Inscrit).Version
  $null = Ouvrir $ParCompte; FermerAppli
  Lancer $Suivant '/S /currentuser'
  VerifierPose $ParCompte $VersionSuivante
  Retirer $ParCompte
  VerifierRetrait $ParCompte
}

Essai 'Un autre dossier, des fichiers de la personne à côté' {
  $d = 'C:\Applis\Project OS'
  Lancer $Installateur "/S /currentuser /D=$d"
  VerifierPose $d $Version
  New-Item -ItemType Directory -Force "$d\Mes notes" | Out-Null; Set-Content -LiteralPath "$d\Mes notes\note.txt" 'à moi'
  Lancer $Suivant $MiseAJour
  Verifier 'application rouverte par l''installateur' ([bool](Fenetre $d))
  VerifierPose $d $VersionSuivante
  Verifier 'fichier de la personne gardé' ((Get-Content -LiteralPath "$d\Mes notes\note.txt") -eq 'à moi')
  FermerAppli
  Retirer $d
  VerifierRetrait $d 'Mes notes\note.txt'
  Remove-Item -LiteralPath $d -Recurse -Force
}

Essai 'Pour un compte, puis pour tous les comptes' {
  Lancer $Installateur '/S /currentuser'
  Set-ItemProperty $Run 'Project OS' "`"$ParCompte\Project OS.exe`" --background"
  Lancer $Installateur '/S /allusers'
  $r = "$((Get-ItemProperty $Run -EA SilentlyContinue).'Project OS')"
  Verifier 'le démarrage avec la session suit le programme' ($r -eq "`"$PourTous\Project OS.exe`" --background") $r
  VerifierPose $PourTous $Version 'HKLM'
  Verifier 'installation du compte remplacée' (($null -eq (Inscrit)) -and -not (Test-Path -LiteralPath $ParCompte) -and (Cible 'Desktop') -eq 'absent')
  $p = Ouvrir $PourTous
  Lancer $Suivant '/S /allusers'
  VerifierFermetureSeule $p
  VerifierPose $PourTous $VersionSuivante 'HKLM'
  Retirer $PourTous
  VerifierRetrait $PourTous
}

Essai 'Dossier occupé et fichier tenu : refus, rien n''a changé' {
  New-Item -ItemType Directory -Force 'C:\Occupe' | Out-Null; Set-Content 'C:\Occupe\autre.txt' 'x'
  Lancer $Installateur '/S /currentuser /D=C:\Occupe' 3
  Verifier 'rien d''installé' (($null -eq (Inscrit)) -and @(Get-ChildItem 'C:\Occupe').Count -eq 1)
  Lancer $Installateur '/S /currentuser'
  $avant = Empreinte $ParCompte
  $f = [IO.File]::Open("$ParCompte\resources\app.asar", 'Open', 'Read', 'Read')
  try { Lancer $Suivant '/S /currentuser' 5 } finally { $f.Close() }
  Verifier 'ancienne version entière, fichier par fichier' ((Empreinte $ParCompte) -eq $avant)
  VerifierPose $ParCompte $Version
}

Essai 'Assistant : première installation, puis nouvelle version par-dessus, application ouverte, raccourci remis' {
  Assistant $Installateur
  Page 'pour qui' 'Pour mon compte seulement'; Cliquer
  Page 'dossier' 'pas celui de vos Espaces de travail'; Cliquer
  Page 'fin' 'Lancer Project OS' 300
  Verifier 'case du raccourci absente d''une première installation' (-not (Case 'Remettre le raccourci'))
  $c = Case 'Lancer Project OS'; if ($c.Coche) { [Ecran]::Clic($c.H); Start-Sleep 1 }
  Cliquer; $null = $Dernier.WaitForExit(30000)
  VerifierPose $ParCompte $Version
  Remove-Item -LiteralPath (Raccourci 'Desktop')
  $p = Ouvrir $ParCompte
  Assistant $Suivant
  Page 'pour qui' 'Pour mon compte seulement'; Cliquer
  Page 'version en place' "$([regex]::Escape($Version)) est déjà installé"; Cliquer
  Page 'dossier' 'pas celui de vos Espaces de travail'; Cliquer
  Page 'application ouverte' 'est ouvert'; Cliquer
  Page 'fin' 'Lancer Project OS' 300
  VerifierFermetureSeule $p
  $c = Case 'Remettre le raccourci'
  Verifier 'case du raccourci proposée, non cochée' ($c -and -not $c.Coche)
  if ($c) { [Ecran]::Clic($c.H); Start-Sleep 1 }
  $c = Case 'Lancer Project OS'; if (-not $c.Coche) { [Ecran]::Clic($c.H); Start-Sleep 1 }
  Cliquer
  Verifier 'application ouverte par la case de fin' ([bool](Fenetre $ParCompte))
  VerifierPose $ParCompte $VersionSuivante
  FermerAppli
  Retirer $ParCompte
  VerifierRetrait $ParCompte
}

TableRase
Dire "BILAN : $($Echecs.Count) point(s) en échec"
$Echecs | ForEach-Object { Dire "  ÉCHEC $_" }
exit $(if ($Echecs.Count) { 1 } else { 0 })
