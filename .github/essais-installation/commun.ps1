# Outils communs des essais d'installation (temporaires, données d'essai, machine jetable).
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
# PowerShell 7 lègue son chemin de modules aux programmes qu'il lance ; l'Explorateur, lui, donne celui de Windows.
$env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')
function Dire([string]$t) { Write-Host "[essai] $t" }
function Installateur([string]$motif) { (Get-ChildItem $env:ESSAI_DOSSIER -Recurse -Filter $motif -EA SilentlyContinue | Select-Object -First 1).FullName }
# La 0.10.11 refuse déjà Documents : ces départs se font avec la 0.10.10, qui l'acceptait.
$V9 = Installateur 'Project-OS-Setup-0.10.10.exe'
$V10 = Installateur 'Project-OS-Setup-0.10.11.exe'; $V10C = Installateur 'Project-OS-Setup-0.10.11-complet.exe'
$V11 = Installateur 'Project-OS-Setup-0.10.12.exe'; $V12 = Installateur 'Project-OS-Setup-0.10.13.exe'
$Tous = Join-Path $env:ProgramFiles 'Project OS'
$Docs = [Environment]::GetFolderPath('MyDocuments')
$Echecs = [Collections.Generic.List[string]]::new()
$EnCours = ''
function Verifier([string]$quoi, [bool]$bon, [string]$vu = '') { if ($bon) { Dire "  OUI  $quoi" } else { Dire "  NON  $quoi$(if ($vu) { " (vu : $vu)" })"; $script:Echecs.Add("$script:EnCours : $quoi $vu") } }
$ParCompte = Join-Path $env:LOCALAPPDATA 'Programs\Project OS'

Add-Type -TypeDefinition @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class Ctl { public IntPtr H; public int Id; public string Classe; public string Texte; public bool Actif; public long Etat; }
public class Fen { public IntPtr H; public uint Pid; public string Classe; public string Titre; public List<Ctl> C = new List<Ctl>(); }
public static class Win {
  delegate bool CB(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(CB c, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, CB c, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, StringBuilder l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll", CharSet=CharSet.Unicode, EntryPoint="SendMessageTimeoutW")] static extern IntPtr SendText(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW")] static extern IntPtr SendNum(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  public struct R { public int L, T, Ri, B; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  static string T(IntPtr h) { var s = new StringBuilder(4096); IntPtr r; SendMessageTimeoutW(h, 0x0D, (IntPtr)4096, s, 2, 1000, out r); return s.ToString(); }
  static string K(IntPtr h) { var s = new StringBuilder(256); GetClassNameW(h, s, 256); return s.ToString(); }
  public static List<Fen> Toutes() {
    var l = new List<Fen>();
    EnumWindows((h, x) => {
      if (!IsWindowVisible(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      var f = new Fen { H = h, Pid = pid, Classe = K(h), Titre = T(h) };
      if (f.Classe == "#32770") EnumChildWindows(h, (c, y) => {
        if (IsWindowVisible(c)) { IntPtr st; SendNum(c, 0xF0, IntPtr.Zero, IntPtr.Zero, 2, 1000, out st); f.C.Add(new Ctl { H = c, Id = GetDlgCtrlID(c), Classe = K(c), Texte = T(c), Actif = IsWindowEnabled(c), Etat = st.ToInt64() }); }
        return true; }, IntPtr.Zero);
      l.Add(f); return true; }, IntPtr.Zero);
    return l;
  }
  public static void Clic(IntPtr h) { PostMessageW(h, 0xF5, IntPtr.Zero, IntPtr.Zero); }
  public static void Ecrire(IntPtr h, string s) { IntPtr r; SendText(h, 0x0C, IntPtr.Zero, s, 2, 2000, out r); }
  public static int[] Cadre(IntPtr h) { SetForegroundWindow(h); R r; GetWindowRect(h, out r); return new[] { r.L, r.T, r.Ri - r.L, r.B - r.T }; }
}
'@

function Fenetres([string]$titre = '') {
  foreach ($f in [Win]::Toutes()) {
    $n = (Get-Process -Id $f.Pid -EA SilentlyContinue).ProcessName
    if ($f.Classe -ne '#32770' -and $n -notlike '*Project*') { continue }
    Dire "  fenêtre [$n] « $($f.Titre) » ($($f.Classe))"
    foreach ($c in $f.C) { if ($c.Texte.Trim() -ne '') { Dire ("    #{0} {1} actif={2} coché={3} : {4}" -f $c.Id, $c.Classe, $c.Actif, $c.Etat, ($c.Texte -replace "`r?`n", ' / ')) } }
  }
}
function Boite { @([Win]::Toutes() | Where-Object { $_.Classe -eq '#32770' -and (Get-Process -Id $_.Pid -EA SilentlyContinue).ProcessName -notlike 'SystemProperties*' })[0] }
function Cliquer([int]$id) { $b = Boite; if ($b) { $c = @($b.C | Where-Object { $_.Id -eq $id })[0]; if ($c) { [Win]::Clic($c.H); return $true } }; return $false }
function CliquerTexte([string]$motif) { $b = Boite; if ($b) { $c = @($b.C | Where-Object { $_.Texte -match $motif -and $_.Classe -eq 'Button' })[0]; if ($c) { [Win]::Clic($c.H); return $true } }; return $false }
function Image([string]$nom) {
  try {
    Add-Type -AssemblyName System.Drawing -EA SilentlyContinue
    $b = Boite; if (-not $b) { return }
    $r = [Win]::Cadre($b.H); Start-Sleep -Milliseconds 500
    $bmp = New-Object System.Drawing.Bitmap $r[2], $r[3]
    $g = [System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r[0], $r[1], 0, 0, $bmp.Size)
    $m = New-Object IO.MemoryStream; $bmp.Save($m, [System.Drawing.Imaging.ImageFormat]::Png)
    $t = [Convert]::ToBase64String($m.ToArray())
    for ($i = 0; $i -lt $t.Length; $i += 3000) { Write-Host "[image $nom] $($t.Substring($i, [Math]::Min(3000, $t.Length - $i)))" }
  } catch { Dire "image impossible : $_" }
}

# Lance un programme et attend au plus $sec secondes. Au-delà : fenêtres affichées, puis 'BLOQUE' (le processus reste).
function Lancer([string]$exe, [string]$options, [int]$sec = 300) {
  Dire "> $(Split-Path $exe -Leaf) $options"
  $t = [Diagnostics.Stopwatch]::StartNew()
  $p = if ($options) { Start-Process -FilePath $exe -ArgumentList $options -PassThru } else { Start-Process -FilePath $exe -PassThru }
  $null = $p.Handle
  $script:Dernier = $p
  if (-not $p.WaitForExit($sec * 1000)) { Dire "  BLOQUÉ : pas fini après $sec s"; Fenetres; return 'BLOQUE' }
  Dire ("  code={0} durée={1:n0} s" -f $p.ExitCode, $t.Elapsed.TotalSeconds)
  return $p.ExitCode
}
# Désinstallateur : il se recopie dans le dossier temporaire et rend la main aussitôt ; attendre la fin de la copie.
function Desinstaller([string]$dir, [string]$options = '/S', [int]$sec = 180) {
  $r = Lancer (Join-Path $dir 'Uninstall Project OS.exe') $options $sec
  for ($i = 0; $i -lt $sec; $i++) { if (-not (Get-Process | Where-Object { $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' })) { break }; Start-Sleep 1 }
  if ($i -ge $sec) { Dire '  BLOQUÉ : le désinstallateur tourne encore'; Fenetres }
  return $r
}
function Etat([string]$titre, [string[]]$dossiers = @($ParCompte)) {
  Dire "--- état : $titre"
  foreach ($h in 'HKCU', 'HKLM') {
    foreach ($k in Get-ChildItem "${h}:\Software\Microsoft\Windows\CurrentVersion\Uninstall" -EA SilentlyContinue) {
      $p = Get-ItemProperty $k.PSPath -EA SilentlyContinue
      if ($p.DisplayName -like 'Project OS*') {
        $l = (Get-ItemProperty "${h}:\Software\$($k.PSChildName)" -EA SilentlyContinue).InstallLocation
        Dire "  $h : « $($p.DisplayName) » version=$($p.DisplayVersion) éditeur=$($p.Publisher) taille=$([int]($p.EstimatedSize/1024)) Mio dossier=$l"
        Dire "       désinstallation : $($p.UninstallString)  |  silencieuse : $($p.QuietUninstallString)"
      }
    }
  }
  $w = New-Object -ComObject WScript.Shell
  foreach ($d in 'Desktop', 'CommonDesktopDirectory', 'Programs', 'CommonPrograms') {
    $f = Join-Path ([Environment]::GetFolderPath($d)) 'Project OS.lnk'
    if (Test-Path -LiteralPath $f) { $x = $w.CreateShortcut($f); Dire "  raccourci $d -> $($x.TargetPath) ; infobulle=$($x.Description)" }
  }
  $r = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -EA SilentlyContinue).'Project OS'; if ($r) { Dire "  démarrage avec la session : $r" }
  $c = (Get-ItemProperty 'HKCU:\Software\Classes\project-os\shell\open\command' -EA SilentlyContinue).'(default)'; if ($c) { Dire "  liens project-os: -> $c" }
  foreach ($d in $dossiers) {
    $e = Join-Path $d 'Project OS.exe'
    if (Test-Path -LiteralPath $e) { $v = (Get-Item -LiteralPath $e).VersionInfo; $n = @(Get-ChildItem -LiteralPath $d -Recurse -File -EA SilentlyContinue); Dire "  programme $d : version du fichier=$($v.FileVersion) produit=$($v.ProductVersion) société=$($v.CompanyName) ; $($n.Count) fichiers, $([int](($n | Measure-Object Length -Sum).Sum/1MB)) Mio ; description=$($v.FileDescription) ; droits=$($v.LegalCopyright)" }
    elseif ($d -and (Test-Path -LiteralPath $d)) { $n = @(Get-ChildItem -LiteralPath $d -Recurse -File -EA SilentlyContinue); Dire "  dossier $d : pas de programme, $($n.Count) fichiers" }
    else { Dire "  dossier $d : absent" }
  }
  $p = @(Get-Process 'Project OS' -EA SilentlyContinue); Dire "  application en marche : $($p.Count) processus $(($p | Where-Object MainWindowTitle | ForEach-Object { '« ' + $_.MainWindowTitle + ' »' }) -join ' ')"
}
function OuvrirAppli([string]$dir, [int]$sec = 60) {
  $t = [Diagnostics.Stopwatch]::StartNew()
  Start-Process -FilePath (Join-Path $dir 'Project OS.exe') -WorkingDirectory $env:TEMP
  while ($t.Elapsed.TotalSeconds -lt $sec) { Start-Sleep -Milliseconds 500; $q = @(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object MainWindowTitle)[0]; if ($q) { break } }
  if ($q) { Dire ("  application ouverte en {0:n0} s : « {1} » ({2})" -f $t.Elapsed.TotalSeconds, $q.MainWindowTitle, $q.Path) } else { Dire "  AUCUNE FENÊTRE après $sec s ; processus : $(@(Get-Process 'Project OS' -EA SilentlyContinue).Count)" }
  Start-Sleep 15
}
function FermerAppli { Get-Process 'Project OS' -EA SilentlyContinue | Stop-Process -Force -EA SilentlyContinue; Start-Sleep 3 }
# Faux Espace de travail : quelques fichiers dont on relève la présence.
function PoserDonnees([string]$dir) { New-Item -ItemType Directory -Force "$dir\files\documents" | Out-Null; 1..5 | ForEach-Object { Set-Content -LiteralPath "$dir\files\documents\note-$_.txt" -Value "donnée d'essai $_" }; Set-Content -LiteralPath "$dir\workspace.db" -Value ('x' * 5000); Dire "  données posées dans $dir : $(CompterDonnees $dir)" }
function CompterDonnees([string]$dir) { if (Test-Path -LiteralPath $dir) { "$(@(Get-ChildItem -LiteralPath $dir -Recurse -File).Count) fichiers sur 6" } else { 'DOSSIER DISPARU (0 fichier sur 6)' } }
function Traces([string]$titre) {
  Dire "--- traces : $titre"
  foreach ($b in $env:LOCALAPPDATA, "$env:LOCALAPPDATA\Programs", $env:APPDATA, $env:TEMP, $env:ProgramData, $env:ProgramFiles) {
    Get-ChildItem -LiteralPath $b -Force -EA SilentlyContinue | Where-Object { $_.Name -match 'project.?os' -or ($b -eq $env:TEMP -and $_.Name -match '^(ns|~nsu)') } | ForEach-Object {
      $s = if ($_.PSIsContainer) { (Get-ChildItem -LiteralPath $_.FullName -Recurse -File -Force -EA SilentlyContinue | Measure-Object Length -Sum).Sum } else { $_.Length }
      Dire ("  {0} : {1:n1} Mio" -f $_.FullName, ($s / 1MB))
      if ($_.PSIsContainer) { Get-ChildItem -LiteralPath $_.FullName -Force -EA SilentlyContinue | Select-Object -First 12 | ForEach-Object { Dire "      $($_.Name)" } }
    }
  }
  foreach ($r in 'HKCU\Software') { foreach ($m in 'Project OS', 'project-os', 'projectos') { reg.exe query $r /f $m /s 2>$null | Where-Object { $_ -match '\S' -and $_ -notmatch 'End of search' } | Select-Object -First 14 | ForEach-Object { Dire "  reg($m) $_" } } }
}
# Machine jetable : retire ce qu'un scénario précédent a laissé (installateur encore ouvert, installation).
function TableRase {
  Get-Process | Where-Object { $_.ProcessName -like 'Project-OS-Setup*' -or $_.ProcessName -in 'Un_A', 'old-uninstaller' } | Stop-Process -Force -EA SilentlyContinue
  FermerAppli
  foreach ($h in 'HKCU', 'HKLM') { foreach ($k in Get-ChildItem "${h}:\Software\Microsoft\Windows\CurrentVersion\Uninstall" -EA SilentlyContinue) { if ((Get-ItemProperty $k.PSPath).DisplayName -like 'Project OS*') { $d = (Get-ItemProperty "${h}:\Software\$($k.PSChildName)").InstallLocation; $null = Desinstaller $d; if (Test-Path -LiteralPath $d) { Remove-Item -LiteralPath $d -Recurse -Force -EA SilentlyContinue }; Remove-Item "${h}:\Software\$($k.PSChildName)", $k.PSPath -Recurse -EA SilentlyContinue } } }
}
function Scenario([string]$nom, [scriptblock]$b) { if ($env:ESSAI_SEULEMENT -and $nom -notlike "$($env:ESSAI_SEULEMENT)*") { return }; $script:EnCours = $nom; Write-Host "::group::$nom"; TableRase; Dire "==== $nom"; try { & $b } catch { Verifier "script : $_ $($_.InvocationInfo.PositionMessage)" $false }; FermerAppli; Write-Host '::endgroup::' }
function Bilan { Dire "BILAN : $($Echecs.Count) point(s) en échec"; $Echecs | ForEach-Object { Dire "  ÉCHEC $_" }; if ($Echecs.Count) { exit 1 } else { exit 0 } }

# Lectures pour les vérifications.
function Inscrit([string]$ruche = 'HKCU') {
  foreach ($k in Get-ChildItem "${ruche}:\Software\Microsoft\Windows\CurrentVersion\Uninstall" -EA SilentlyContinue) {
    $p = Get-ItemProperty $k.PSPath -EA SilentlyContinue
    if ($p.DisplayName -like 'Project OS*') { $l = Get-ItemProperty "${ruche}:\Software\$($k.PSChildName)" -EA SilentlyContinue; return [pscustomobject]@{ Version = $p.DisplayVersion; Dossier = $l.InstallLocation; Siens = $l.RetireSesFichiers; Silencieuse = $p.QuietUninstallString } }
  }
}
function VersionDe([string]$dir) { $e = Join-Path $dir 'Project OS.exe'; if (Test-Path -LiteralPath $e) { (Get-Item -LiteralPath $e).VersionInfo.ProductVersion } else { 'absent' } }
function Empreinte([string]$dir) { (Get-ChildItem -LiteralPath $dir -Recurse -File -Force -EA SilentlyContinue | Sort-Object FullName | ForEach-Object { "$($_.FullName.Substring($dir.Length))|$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" }) -join "`n" }
function Donnees([string]$dir) { @(Get-ChildItem -LiteralPath $dir -Recurse -File -EA SilentlyContinue).Count }
function Tenir([string]$f) { [IO.File]::Open($f, 'Open', 'Read', 'Read') }
function Poser([string]$exe, [string]$options, [int]$code = 0, [int]$sec = 300) { $r = Lancer $exe $options $sec; Verifier "code de sortie $code" ($r -eq $code) "$r"; if ($r -eq 'BLOQUE') { $script:Dernier | Stop-Process -Force -EA SilentlyContinue } }
function Retirer([string]$dir, [string]$options = '/S') { $null = Desinstaller $dir $options; Start-Sleep 2 }
function Ouverte([string]$dir, [int]$sec = 60) { for ($i = 0; $i -lt $sec * 2; $i++) { if (@(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object { $_.MainWindowTitle -and $_.Path -like "$dir\*" })[0]) { return $true }; Start-Sleep -Milliseconds 500 }; return $false }
# Disque à part (fichier VHDX), lettre V.
function Disque([int]$mo) { $script:Vhd = "C:\disque-$([guid]::NewGuid().ToString('N').Substring(0, 6)).vhdx"; Set-Content C:\d.txt "create vdisk file=$Vhd maximum=$mo type=expandable`nattach vdisk`ncreate partition primary`nformat fs=ntfs quick`nassign letter=V"; diskpart /s C:\d.txt | Out-Null; Dire "  disque V : $([int]((Get-PSDrive V).Free/1MB)) Mio libres" }
function Detacher { Set-Content C:\d.txt "select vdisk file=$Vhd`ndetach vdisk"; diskpart /s C:\d.txt | Out-Null }
# Assistant : page affichée, dite et photographiée.
function Page([string]$nom, [string]$attendu = '', [bool]$image = $true) { Start-Sleep 2; Dire "-- page $nom"; Fenetres; if ($image) { Image $nom }; if ($attendu) { $t = (@((Boite).C | ForEach-Object Texte) -join ' ') -replace '\s+', ' '; Verifier "page $nom : « $attendu »" ($t -match $attendu) } }
function Assistant([string]$exe, [string]$options = '') { Dire "> $(Split-Path $exe -Leaf) $options (assistant)"; $script:Dernier = if ($options) { Start-Process $exe -ArgumentList $options -PassThru } else { Start-Process $exe -PassThru }; $null = $script:Dernier.Handle; for ($i = 0; $i -lt 60; $i++) { Start-Sleep 1; if (Boite) { break } } }
function AttendreFin([int]$sec = 240) { for ($i = 0; $i -lt $sec; $i++) { Start-Sleep 1; $b = Boite; if (-not $b) { return }; if ($b.C | Where-Object { $_.Classe -eq 'Button' -and $_.Texte -match 'Retry|Réessayer|^OK$|^&?Fermer$' -and $_.Actif }) { return } }; Dire '  attente dépassée'; Fenetres }
function ArreterAssistant { Get-Process | Where-Object { $_.ProcessName -like 'Project-OS-Setup*' -or $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' } | Stop-Process -Force -EA SilentlyContinue; Start-Sleep 1 }
Dire "installateurs : $V10 | $V10C | $V11 | $V12"
Get-Process SystemPropertiesPerformance -EA SilentlyContinue | Stop-Process -Force
