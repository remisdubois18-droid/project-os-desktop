# Pilotage de l'application livrée par l'accessibilité de Windows, et relevés de ce qu'elle laisse (temporaire, données d'essai, machine jetable).
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$AE = [System.Windows.Automation.AutomationElement]; $TS = [System.Windows.Automation.TreeScope]
function Racine { $p = @(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })[0]; if ($p) { $AE::FromHandle($p.MainWindowHandle) } }
function Elements([string]$type = '') { $r = Racine; if (-not $r) { return @() }; $c = if ($type) { New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::$type) } else { [System.Windows.Automation.Condition]::TrueCondition }; try { @($r.FindAll($TS::Descendants, $c)) } catch { @() } }
function Trouver([string]$motif, [string]$type = 'Button', [int]$sec = 30) { $t = [Diagnostics.Stopwatch]::StartNew(); do { foreach ($e in Elements $type) { try { if ($e.Current.Name -match $motif) { return $e } } catch { } }; Start-Sleep -Milliseconds 700 } while ($t.Elapsed.TotalSeconds -lt $sec); Dire "  introuvable : $type /$motif/"; return $null }
function Presser([string]$motif, [string]$type = 'Button', [int]$sec = 30) {
  $e = Trouver $motif $type $sec; if (-not $e) { return $false }
  $p = $null
  foreach ($m in [System.Windows.Automation.InvokePattern], [System.Windows.Automation.TogglePattern], [System.Windows.Automation.ExpandCollapsePattern], [System.Windows.Automation.SelectionItemPattern]) {
    if ($e.TryGetCurrentPattern($m::Pattern, [ref]$p)) { try { switch ($m.Name) { 'InvokePattern' { $p.Invoke() } 'TogglePattern' { $p.Toggle() } 'ExpandCollapsePattern' { $p.Expand() } 'SelectionItemPattern' { $p.Select() } }; Dire "  pressé : $type « $($e.Current.Name) »"; return $true } catch { Dire "  refus de $($m.Name) : $_" } }
  }
  return $false
}
function Remplir([string]$motif, [string]$valeur, [int]$sec = 30) { $e = Trouver $motif 'Edit' $sec; if (-not $e) { return $false }; $p = $null; if ($e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$p)) { try { $e.SetFocus() } catch { }; $p.SetValue($valeur); Dire "  rempli : « $($e.Current.Name) »"; return $true }; return $false }
function Montrer([int]$max = 60) { $n = 0; foreach ($e in Elements) { try { $c = $e.Current; if ($c.Name.Trim() -and $c.ControlType.ProgrammaticName -match 'Button|Edit|Heading|Text|CheckBox|Hyperlink|ListItem|TabItem') { Dire ("    [{0}] {1}" -f ($c.ControlType.ProgrammaticName -replace 'ControlType\.', ''), ($c.Name -replace '\s+', ' ').Substring(0, [Math]::Min(140, ($c.Name -replace '\s+', ' ').Length))); $n++; if ($n -ge $max) { break } } } catch { } } }
function Ecran([string]$nom) {
  try { $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen(0, 0, 0, 0, $bmp.Size)
    $m = New-Object IO.MemoryStream; $bmp.Save($m, [System.Drawing.Imaging.ImageFormat]::Png); $t = [Convert]::ToBase64String($m.ToArray()); for ($i = 0; $i -lt $t.Length; $i += 3000) { Write-Host "[image $nom] $($t.Substring($i, [Math]::Min(3000, $t.Length - $i)))" } } catch { Dire "image impossible : $_" }
}
function Croix { $p = @(Get-Process 'Project OS' -EA SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })[0]; if ($p) { Dire "  croix de « $($p.MainWindowTitle) »"; $null = $p.CloseMainWindow() } else { Dire '  pas de fenêtre à fermer' } }
# Raccourcis Project OS de la machine, avec leur identité, et ce que l'application inscrit pour ses avis.
function Raccourcis([string]$titre) {
  Dire "--- raccourcis et inscriptions : $titre"
  $sh = New-Object -ComObject Shell.Application
  $lieux = @('C:\Users\Public\Desktop', 'C:\ProgramData\Microsoft\Windows\Start Menu') + @(Get-ChildItem C:\Users -Directory -EA SilentlyContinue | ForEach-Object { "$($_.FullName)\Desktop"; "$($_.FullName)\AppData\Roaming\Microsoft\Windows\Start Menu"; "$($_.FullName)\AppData\Roaming\Microsoft\Internet Explorer\Quick Launch" })
  foreach ($l in $lieux) { Get-ChildItem -LiteralPath $l -Recurse -Filter '*.lnk' -EA SilentlyContinue | Where-Object { $_.Name -match 'Project.?OS' } | ForEach-Object {
    $it = $sh.NameSpace($_.DirectoryName).ParseName($_.Name); $cible = $it.GetLink.Path; $d = $it.GetLink.Description
    Dire "  $($_.FullName) ($($_.LastWriteTime.ToString('HH:mm:ss'))) -> $cible $(if (-not (Test-Path -LiteralPath $cible)) { '[CIBLE ABSENTE]' }) ; aumid=$($it.ExtendedProperty('System.AppUserModel.ID')) ; clsid=$($it.ExtendedProperty('System.AppUserModel.ToastActivatorCLSID')) ; infobulle=$d" } }
  Get-ChildItem 'HKCU:\Software\Classes\CLSID' -EA SilentlyContinue | ForEach-Object { $s = (Get-ItemProperty "$($_.PSPath)\LocalServer32" -EA SilentlyContinue).'(default)'; $n = (Get-ItemProperty $_.PSPath -EA SilentlyContinue).'(default)'; if ("$s $n" -match 'Project OS|Electron') { Dire "  HKCU CLSID $($_.PSChildName) « $n » -> $s" } }
  foreach ($k in 'HKCU:\Software\Classes\project-os\shell\open\command', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\org.projectos.desktop', 'HKCU:\Software\Classes\AppUserModelId\org.projectos.desktop') { if (Test-Path $k) { Dire "  $k : $((Get-ItemProperty $k | Select-Object * -ExcludeProperty PS* | Out-String).Trim() -replace '\s+', ' ')" } }
  $r = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -EA SilentlyContinue).'Project OS'; if ($r) { Dire "  Run : $r" }
  try { Get-StartApps -EA Stop | Where-Object { $_.Name -match 'Project OS' } | ForEach-Object { Dire "  menu Démarrer (Get-StartApps) : $($_.Name) | $($_.AppID)" } } catch { Dire "  Get-StartApps : $_" }
}
function Inscriptions([string]$titre) {
  Dire "--- registre, toutes les mentions : $titre"
  foreach ($r in 'HKCU', 'HKLM\SOFTWARE', 'HKU\.DEFAULT') { foreach ($m in 'Project OS', 'project-os', 'projectos', 'd54e3c62-b791') { $cle = ''; reg.exe query $r /f $m /s 2>$null | Where-Object { $_ -match '\S' -and $_ -notmatch '^End of search' } | Select-Object -First 60 | ForEach-Object { Dire "  reg($r,$m) $($_.Substring(0, [Math]::Min(260, $_.Length)))" } } }
}
# Fichiers du profil et des dossiers communs, pour comparer avant et après.
function Fichiers { $h = @{}; foreach ($d in $env:USERPROFILE, 'C:\ProgramData', 'C:\Users\Public', $env:ProgramFiles, ${env:ProgramFiles(x86)}) { Get-ChildItem -LiteralPath $d -Recurse -File -Force -EA SilentlyContinue | Where-Object { $_.FullName -notmatch '\\(Microsoft\\(Windows\\(WebCache|INetCache|Notifications|Explorer)|EdgeUpdate|Edge|Diagnosis|Search|Windows Defender)|actions-runner|_diag|Temp\\runner)' } | ForEach-Object { $h[$_.FullName] = "$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" } }; $h }
function Nouveaux($avant, $apres, [string]$titre) { Dire "--- fichiers nouveaux ou changés : $titre"; $n = 0; foreach ($k in ($apres.Keys | Sort-Object)) { if ($avant[$k] -ne $apres[$k]) { $n++; if ($n -le 70) { Dire "  $(if ($avant.ContainsKey($k)) { 'changé ' } else { 'nouveau' }) $k ($(($apres[$k] -split '\|')[0]) octets)" } } }; Dire "  total : $n" }
