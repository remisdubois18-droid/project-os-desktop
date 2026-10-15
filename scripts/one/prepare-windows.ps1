# CI preparation only. Downloads pinned official tools; the product never invokes this script.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$WorkDirectory,
  [Parameter(Mandatory=$true)][string]$EvidenceDirectory,
  [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-f]{40}$')][string]$SourceSha
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
# Barre de progression coupée : sans elle, `Invoke-WebRequest` ralentit fortement les gros téléchargements (2026-10-15).
$ProgressPreference = 'SilentlyContinue'
$script:Clock = [Diagnostics.Stopwatch]::StartNew()
$script:Failure = 'UNKNOWN'
# Durées écrites au journal (étapes et archives) : seule trace de l'endroit où les 12 minutes de la première exécution se sont passées.
function Mark([string]$what) { [Console]::Out.WriteLine('[one-prep] ' + $what + ' +' + [int]$script:Clock.Elapsed.TotalSeconds + 's') }
if (-not $IsWindows -or -not [Environment]::Is64BitProcess) { throw 'WINDOWS_X64_REQUIRED' }
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$work = [IO.Path]::GetFullPath($WorkDirectory)
$evidence = [IO.Path]::GetFullPath($EvidenceDirectory)
# Existing build.mjs passes this prefix through RUSTFLAGS. Reject ambiguous paths, do not rewrite its behavior.
if ($work -notmatch '^[A-Za-z]:\\[A-Za-z0-9_.\\-]+$' -or $work.Split('\') -contains '..') { throw 'ASCII_WORK_PATH_WITHOUT_SPACES_REQUIRED' }
if ((Test-Path -LiteralPath $work) -or (Test-Path -LiteralPath $evidence)) { throw 'NEW_DIRECTORIES_REQUIRED' }
New-Item -ItemType Directory -Path $work,$evidence | Out-Null
$stage = 'SOURCE'
$report = $null
Push-Location $repo
try {
  $head = (& git rev-parse HEAD).Trim()
  if ($LASTEXITCODE -ne 0 -or $head -cne $SourceSha) { throw 'SOURCE_SHA_MISMATCH' }
  $dirty = & git status --porcelain --untracked-files=no
  if ($LASTEXITCODE -ne 0 -or $dirty) { throw 'CLEAN_SOURCE_REQUIRED' }
  $metadataPath = Join-Path $PSScriptRoot 'windows-toolchain.json'
  $metadata = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
  # Use the same closed validator as the diagnostic; it never executes a native process when imported.
  & node (Join-Path $PSScriptRoot 'qualify-windows.mjs') --validate-toolchain $metadataPath
  if ($LASTEXITCODE -ne 0) { throw 'TOOLCHAIN_MANIFEST_INVALID' }
  $archives = Join-Path $work 'archives'; $unpacked = Join-Path $work 'unpacked'; $toolchain = Join-Path $work 'toolchain'
  New-Item -ItemType Directory -Path $archives,$unpacked,$toolchain | Out-Null
  $stage = 'OFFICIAL_ARCHIVES'
  # tar fourni avec Windows (bsdtar), sur archives .tar.gz qu'il décompresse lui-même. Le `tar` du PATH est souvent celui
  # de Git (GNU tar, qui prend « D: » pour un hôte distant) et, pour xz, bsdtar délègue à un `xz` externe : deux fois
  # 35 minutes bloquées sur la liste des membres (runs 38751269700, 38777564906, 2026-10-15). Chaque appel est désormais
  # borné dans le temps et son échec porte un code fermé.
  $tarExe = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (-not (Test-Path -LiteralPath $tarExe)) { throw 'WINDOWS_TAR_MISSING' }
  function Invoke-SystemTar([string[]]$Arguments, [int]$Seconds, [string]$Failure) {
    $info = [Diagnostics.ProcessStartInfo]::new($tarExe)
    foreach ($argument in $Arguments) { $info.ArgumentList.Add($argument) }
    $info.UseShellExecute = $false; $info.RedirectStandardOutput = $true; $info.RedirectStandardError = $true
    $process = [Diagnostics.Process]::Start($info)
    $stdout = $process.StandardOutput.ReadToEndAsync(); $null = $process.StandardError.ReadToEndAsync()
    if (-not $process.WaitForExit($Seconds * 1000)) { try { $process.Kill($true) } catch { }; throw ($Failure + '_TIMEOUT') }
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw $Failure }
    return $stdout.Result
  }
  foreach ($entry in $metadata.archives) {
    $archive = Join-Path $archives ($entry.archiveRoot + '.tar.gz')
    Mark ('archive ' + $entry.name + ' : téléchargement')
    Invoke-WebRequest -Uri $entry.url -OutFile $archive -TimeoutSec 120 -MaximumRedirection 0
    Mark ('archive ' + $entry.name + ' : empreinte')
    if ((Get-Item -LiteralPath $archive).Length -ne $entry.bytes -or
        (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -cne $entry.sha256) { throw 'OFFICIAL_ARCHIVE_INTEGRITY' }
    # Check the fixed archive prefix and traversal before asking the system tar to extract it.
    Mark ('archive ' + $entry.name + ' : liste des membres')
    $members = @((Invoke-SystemTar @('-tzf', $archive) 300 'OFFICIAL_ARCHIVE_LIST_FAILED') -split "`r?`n" | Where-Object { $_.Length -gt 0 })
    if ($members.Count -eq 0) { throw 'OFFICIAL_ARCHIVE_LIST_FAILED' }
    foreach ($member in $members) {
      if (($member -cne $entry.archiveRoot -and -not $member.StartsWith($entry.archiveRoot + '/', [StringComparison]::Ordinal)) -or
          $member -match '(^|/)\.\.(/|$)|[:\\]') { throw 'OFFICIAL_ARCHIVE_PATH_INVALID' }
    }
    # Seul le dossier du composant est extrait, directement dans la chaîne d'outils (`--strip-components=2` : racine de
    # l'archive et nom du composant) : plus de seconde copie récursive de milliers de fichiers, la lenteur suspectée de la
    # première exécution (analyse antivirus de chaque fichier copié). `manifest.in` du composant n'est pas gardé.
    Mark ('archive ' + $entry.name + ' : extraction')
    $null = Invoke-SystemTar @('-xzf', $archive, '-C', $toolchain, '--strip-components=2', ($entry.archiveRoot + '/' + $entry.component)) 600 'OFFICIAL_ARCHIVE_EXTRACT_FAILED'
    Remove-Item -LiteralPath (Join-Path $toolchain 'manifest.in') -Force -ErrorAction SilentlyContinue
    Mark ('archive ' + $entry.name + ' : terminée')
  }
  $rustc = Join-Path $toolchain 'bin/rustc.exe'; $cargo = Join-Path $toolchain 'bin/cargo.exe'
  $rustVersion = (& $rustc --version).Trim()
  if ($LASTEXITCODE -ne 0 -or $rustVersion -cne $metadata.rustc) { throw 'RUSTC_VERSION_MISMATCH' }
  $rustDetails = @(& $rustc -vV)
  if ($LASTEXITCODE -ne 0 -or -not ($rustDetails -ccontains ('host: ' + $metadata.triple))) { throw 'RUSTC_TRIPLE_MISMATCH' }
  $cargoVersion = (& $cargo --version).Trim()
  if ($LASTEXITCODE -ne 0 -or $cargoVersion -cne $metadata.cargo) { throw 'CARGO_VERSION_MISMATCH' }
  $notice = Join-Path $toolchain 'share/doc/rust/COPYRIGHT-library.html'
  $noticeHash = (Get-FileHash -LiteralPath $notice -Algorithm SHA256).Hash.ToLowerInvariant()
  $shippedNotice = Join-Path $repo 'scripts/components/one/licenses/rust-std-1.90.0/COPYRIGHT-library.html'
  if ($noticeHash -cne $metadata.stdlibNoticeSha256 -or
      (Get-FileHash -LiteralPath $shippedNotice -Algorithm SHA256).Hash.ToLowerInvariant() -cne $noticeHash) { throw 'STDLIB_NOTICE_MISMATCH' }
  $stage = 'MSVC'
  Mark 'chaîne d''outils vérifiée'
  $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
  if (-not (Test-Path -LiteralPath $vswhere)) { throw 'PREINSTALLED_MSVC_REQUIRED' }
  $visualStudio = (& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath).Trim()
  if ($LASTEXITCODE -ne 0 -or -not $visualStudio) { throw 'PREINSTALLED_MSVC_REQUIRED' }
  $env:VSCMD_SKIP_SENDTELEMETRY = '1'
  Import-Module (Join-Path $visualStudio 'Common7/Tools/Microsoft.VisualStudio.DevShell.dll')
  Enter-VsDevShell -VsInstallPath $visualStudio -SkipAutomaticLocation -DevCmdArguments '-arch=x64 -host_arch=x64' | Out-Null
  Mark 'environnement MSVC chargé'
  # Éditeur de liens pris dans le dossier des outils MSVC chargé, jamais par le PATH : Git pour Windows fournit aussi un
  # link.exe (GNU coreutils) dans usr\bin, et plusieurs résultats font échouer la lecture de version (run 38794321635).
  if (-not $env:VCToolsInstallDir) { throw 'MSVC_TOOLS_DIRECTORY_MISSING' }
  $link = Join-Path $env:VCToolsInstallDir 'bin\Hostx64\x64\link.exe'
  if (-not (Test-Path -LiteralPath $link -PathType Leaf)) { throw 'MSVC_LINKER_MISSING' }
  $pathLink = @(Get-Command link.exe -CommandType Application -ErrorAction SilentlyContinue)[0]
  if (-not $pathLink -or [IO.Path]::GetFullPath($pathLink.Source) -ne [IO.Path]::GetFullPath($link)) { throw 'MSVC_LINKER_NOT_FIRST_IN_PATH' }
  $linkInfo = [Diagnostics.FileVersionInfo]::GetVersionInfo($link)
  $linkVersion = [version]::new($linkInfo.FileMajorPart,$linkInfo.FileMinorPart,$linkInfo.FileBuildPart,$linkInfo.FilePrivatePart).ToString()
  $stage = 'OFFLINE_BUILD'
  Mark 'MSVC prêt'
  $build = Join-Path $work 'build'; $output = Join-Path $work 'component'
  & node (Join-Path $PSScriptRoot 'build.mjs') --work $build --cargo $cargo --rustc $rustc --out $output 2>&1 | Tee-Object -FilePath (Join-Path $evidence 'build.log')
  if ($LASTEXITCODE -ne 0) { throw 'OFFLINE_BUILD_FAILED' }
  $stage = 'TEST_BINARY'
  Mark 'compilation terminée'
  & node (Join-Path $PSScriptRoot 'test-native.mjs') --work $build --cargo $cargo --rustc $rustc --stage build 2>&1 | Tee-Object -FilePath (Join-Path $evidence 'native-build.log')
  if ($LASTEXITCODE -ne 0) { throw 'NATIVE_TEST_BUILD_FAILED' }
  $manifest = Get-Content -LiteralPath (Join-Path $output 'manifest.json') -Raw | ConvertFrom-Json
  if ($manifest.target.platform -cne 'win32' -or $manifest.target.arch -cne 'x64' -or
      $manifest.target.triple -cne $metadata.triple -or $manifest.target.qualified -ne $false) { throw 'UNQUALIFIED_WINDOWS_TARGET_REQUIRED' }
  $stage = 'DEPENDENCIES'
  Mark 'binaire de test construit'
  & (Join-Path (Split-Path $link) 'dumpbin.exe') /dependents (Join-Path $output 'project-os-one.exe') *> (Join-Path $evidence 'binary-dependencies.log')
  if ($LASTEXITCODE -ne 0) { throw 'BINARY_DEPENDENCY_INSPECTION_FAILED' }
  $imageVersion = [string]$env:ImageVersion; $imageOS = [string]$env:ImageOS
  if ($imageVersion.Length -gt 160 -or $imageVersion -match '[^A-Za-z0-9._-]' -or
      $imageOS.Length -gt 160 -or $imageOS -match '[^A-Za-z0-9._-]' -or
      $linkVersion.Length -gt 160 -or $linkVersion -match '[^0-9. ]') { throw 'HOST_VERSION_INVALID' }
  $report = [ordered]@{
    schema='project-os-one-windows-preparation/1'; status='PREPARED_UNQUALIFIED'; sourceSha=$SourceSha
    toolchainManifestSha256=(Get-FileHash -LiteralPath $metadataPath -Algorithm SHA256).Hash.ToLowerInvariant()
    compiler=@{rustc=$rustVersion;cargo=$cargoVersion;triple=$metadata.triple}; stdlibNoticeSha256=$noticeHash
    archives=@($metadata.archives | ForEach-Object { @{name=$_.name;sha256=$_.sha256;bytes=$_.bytes} })
    manifestSha256=(Get-FileHash -LiteralPath (Join-Path $output 'manifest.json') -Algorithm SHA256).Hash.ToLowerInvariant()
    binarySha256=(Get-FileHash -LiteralPath (Join-Path $output 'project-os-one.exe') -Algorithm SHA256).Hash.ToLowerInvariant()
    testBinarySha256=(Get-FileHash -LiteralPath (Join-Path $build 'target-test/release/project-os-one.exe') -Algorithm SHA256).Hash.ToLowerInvariant()
    host=@{imageVersion=$imageVersion;imageOS=$imageOS;osVersion=[Environment]::OSVersion.Version.ToString();linkerVersion=$linkVersion}
    rustUnitTestsPassed=$true; productWindowsQualified=$false
  }
} catch {
  # Preserve command logs, but no environment dump or exception containing arbitrary input enters the report.
  # Code fermé : nos propres constantes, sinon le nom du type de l'exception (jamais son texte).
  $message = [string]$_.Exception.Message
  $code = if ($message -cmatch '^[A-Z][A-Z0-9_]{2,63}$') { $message } else { 'EXCEPTION_' + ($_.Exception.GetType().Name -creplace '[^A-Za-z0-9_]', '') }
  $report = @{schema='project-os-one-windows-preparation/1';status='FAILED';sourceSha=$SourceSha;stage=$stage;failure=$code;productWindowsQualified=$false}
  # Ligne du script et type de l'exception interne : nombres et noms de types seulement, jamais de texte libre.
  $inner = if ($_.Exception.InnerException) { $_.Exception.InnerException.GetType().Name -creplace '[^A-Za-z0-9_]', '' } else { '-' }
  [Console]::Error.WriteLine('ONE_WINDOWS_PREPARATION_FAILED:' + $stage + ':' + $code + ':L' + [int]$_.InvocationInfo.ScriptLineNumber + ':' + $inner)
} finally {
  Pop-Location
  $report | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $evidence 'preparation.json') -Encoding utf8NoBOM
}
if ($report.status -ne 'PREPARED_UNQUALIFIED') { exit 1 }
exit 0
