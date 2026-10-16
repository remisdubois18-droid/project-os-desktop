# Diagnostic de la recette X4 (2026-10-15) : lancé avec le compte standard jetable, dans le même environnement fermé que le
# fils de la recette. Essaie trois lancements d'Electron sans toucher au produit ni au rapport et écrit leurs issues
# (code de sortie, premières lignes de sortie, nettoyées) dans work/probe.log. Aucun secret ni variable n'y est écrit.
param([Parameter(Mandatory=$true)][string]$Runtime, [Parameter(Mandatory=$true)][string]$InputDirectory, [Parameter(Mandatory=$true)][string]$Work)
$ErrorActionPreference = 'Continue'
$out = Join-Path $Work 'probe.log'
function Say([string]$text) { Add-Content -LiteralPath $out -Value $text -Encoding ASCII }
function Clean([string]$text) { if ($null -eq $text) { return @() } ; @($text -split "`r?`n" | Where-Object { $_.Trim().Length -gt 0 } | Select-Object -First 8 | ForEach-Object { $c = [regex]::Replace($_, '[^\x20-\x7e]', '?'); $c.Substring(0, [Math]::Min(180, $c.Length)) }) }
function Invoke-Electron([string]$Label, [string[]]$Arguments, [hashtable]$Environment, [int]$Seconds) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = Join-Path $Runtime 'electron.exe'
  $psi.Arguments = (@($Arguments | ForEach-Object { '"' + $_ + '"' }) -join ' ')
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
  $psi.WorkingDirectory = $Work
  foreach ($key in $Environment.Keys) { $psi.EnvironmentVariables[$key] = [string]$Environment[$key] }
  $process = New-Object System.Diagnostics.Process; $process.StartInfo = $psi
  try { $null = $process.Start() } catch { Say ($Label + ' start-failed ' + $_.Exception.GetType().Name); return }
  $stdout = $process.StandardOutput.ReadToEndAsync(); $stderr = $process.StandardError.ReadToEndAsync()
  if (-not $process.WaitForExit($Seconds * 1000)) { try { $process.Kill() } catch { }; Say ($Label + ' timeout'); return }
  $process.WaitForExit()
  Say ($Label + ' exit=' + $process.ExitCode)
  foreach ($line in (Clean $stdout.Result)) { Say ($Label + ' out> ' + $line) }
  foreach ($line in (Clean $stderr.Result)) { Say ($Label + ' err> ' + $line) }
}
Say ('whoami ' + [Security.Principal.WindowsIdentity]::GetCurrent().Name + ' session=' + [Diagnostics.Process]::GetCurrentProcess().SessionId)
try {
  Add-Type -Namespace X4 -Name Station -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr GetProcessWindowStation();
[DllImport("user32.dll")] public static extern IntPtr GetThreadDesktop(uint thread);
[DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
[DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern bool GetUserObjectInformationW(IntPtr handle,int index,System.Text.StringBuilder info,int length,out int needed);
'@
  $name = New-Object System.Text.StringBuilder 256; $needed = 0
  $null = [X4.Station]::GetUserObjectInformationW([X4.Station]::GetProcessWindowStation(), 2, $name, 256, [ref]$needed)
  $station = $name.ToString()
  $name = New-Object System.Text.StringBuilder 256
  $null = [X4.Station]::GetUserObjectInformationW([X4.Station]::GetThreadDesktop([X4.Station]::GetCurrentThreadId()), 2, $name, 256, [ref]$needed)
  Say ('station ' + ($station -replace '[^A-Za-z0-9_$.-]', '?') + ' desktop ' + ($name.ToString() -replace '[^A-Za-z0-9_$.-]', '?'))
} catch { Say ('station unavailable ' + $_.Exception.GetType().Name) }
foreach ($name in @('electron.exe', 'resources\default_app.asar', 'icudtl.dat', 'v8_context_snapshot.bin', 'chrome_100_percent.pak', 'ffmpeg.dll')) {
  $path = Join-Path $Runtime $name
  Say ('runtime ' + $name + ' ' + $(if (Test-Path -LiteralPath $path) { (Get-Item -LiteralPath $path).Length } else { 'absent' }))
}
# Chemin long et liste des dossiers parents (piste du profil administrateur non listable), puis création de fenêtres
# (piste du bureau) : deux causes possibles de l'arrêt immédiat d'Electron en mode normal, départagées ici.
try {
  Add-Type -Namespace X4 -Name Paths -MemberDefinition @'
[DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern uint GetLongPathNameW(string shortPath,System.Text.StringBuilder longPath,uint size);
[DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern IntPtr CreateWindowExW(int exStyle,string className,string windowName,int style,int x,int y,int width,int height,IntPtr parent,IntPtr menu,IntPtr instance,IntPtr param);
[DllImport("user32.dll")] public static extern bool DestroyWindow(IntPtr window);
'@
  $buffer = New-Object System.Text.StringBuilder 1024
  $length = [X4.Paths]::GetLongPathNameW((Join-Path $Runtime 'electron.exe'), $buffer, 1024)
  Say ('longpath ok=' + ($length -gt 0) + ' error=' + [Runtime.InteropServices.Marshal]::GetLastWin32Error())
  $folder = $Runtime
  while ($folder) {
    $listed = $false; try { $null = @([IO.Directory]::EnumerateFileSystemEntries($folder) | Select-Object -First 1); $listed = $true } catch { }
    Say ('list depth=' + ($folder.Split('\').Count - 1) + ' ok=' + $listed)
    $parent = Split-Path -Parent $folder; if ($parent -eq $folder) { break }; $folder = $parent
  }
  foreach ($variant in @(@{ Name='window'; Parent=[IntPtr]::Zero }, @{ Name='message-window'; Parent=[IntPtr]::new(-3) })) {
    $window = [X4.Paths]::CreateWindowExW(0, 'STATIC', 'x4', 0, 0, 0, 10, 10, $variant.Parent, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero)
    $lastError = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
    Say ('createwindow ' + $variant.Name + ' ok=' + ($window -ne [IntPtr]::Zero) + ' error=' + $lastError)
    if ($window -ne [IntPtr]::Zero) { $null = [X4.Paths]::DestroyWindow($window) }
  }
} catch { Say ('paths-window unavailable ' + $_.Exception.GetType().Name) }
foreach ($name in @('main.cjs', 'config.json')) {
  $path = Join-Path $InputDirectory $name
  $readable = $false; try { $stream = [IO.File]::OpenRead($path); $stream.Dispose(); $readable = $true } catch { }
  Say ('input ' + $name + ' readable=' + $readable)
}
Invoke-Electron 'version' @('--version') @{} 60
# Diagnostic seulement : `--version` n'exécute aucun code de l'application ; sert à savoir si le bac à sable de Chromium
# est en cause dans l'arrêt immédiat. Jamais utilisé pour le fils de la recette ni pour un essai de qualification.
Invoke-Electron 'version-nosandbox' @('--no' + '-sandbox', '--version') @{} 60
Invoke-Electron 'version-nogpu' @('--disable-gpu', '--enable-logging=stderr', '--version') @{} 60
Invoke-Electron 'asnode' @('-e', 'console.log(process.versions.electron)') @{ ELECTRON_RUN_AS_NODE = '1' } 60
