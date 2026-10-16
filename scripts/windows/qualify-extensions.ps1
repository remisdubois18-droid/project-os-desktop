# Manual, disposable Windows recipe. Product activation remains unchanged.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$EvidenceDirectory)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
# Diagnostic borné (2026-10-15) : l'étape courante et un code fermé (nos propres constantes, ou le nom du type de
# l'exception) sont écrits ; jamais le texte d'une exception, une ligne de commande, un secret ni une variable.
$script:Stage = 'START'
$script:Clock = [Diagnostics.Stopwatch]::StartNew()
function Get-SafeFailure($record) {
  $message = [string]$record.Exception.Message
  if ($message -cmatch '^[A-Z][A-Z0-9_]{2,63}$') { return $message }
  # Lanceur C# (2026-10-16, portage de PR #11) : PowerShell enveloppe son exception dans une MethodInvocationException
  # dont le message cite l'appel, et que le filtre ci-dessus écarte. L'exception interne est relue sur 4 niveaux au plus ;
  # son message n'est publié que s'il figure dans la liste fermée des codes que lève le lanceur, jamais un autre texte.
  $launcherCodes = @('INVALID_RECIPE_ARGUMENT','INVALID_TIMEOUT','JOB_CREATE_FAILED','JOB_CONFIG_FAILED','INVALID_ENVIRONMENT','STANDARD_PROCESS_CREATE_FAILED','JOB_ASSIGN_FAILED','CHILD_START_FAILED','CHILD_WAIT_FAILED','CHILD_EXIT_QUERY_FAILED')
  $inner = $record.Exception.InnerException
  for ($depth = 0; $null -ne $inner -and $depth -lt 4; $depth++) {
    if ($inner -is [InvalidOperationException] -and $launcherCodes -ccontains [string]$inner.Message) { return [string]$inner.Message }
    $inner = $inner.InnerException
  }
  return 'EXCEPTION_' + ($record.Exception.GetType().Name -creplace '[^A-Za-z0-9_]', '')
}
function Set-Stage([string]$name) {
  $script:Stage = $name
  [Console]::Out.WriteLine('[x4] ' + $name + ' +' + [int]$script:Clock.Elapsed.TotalSeconds + 's')
}
trap {
  [Console]::Error.WriteLine('WIN_X4_SCRIPT_ERROR:' + $script:Stage + ':' + (Get-SafeFailure $_))
  exit 1
}
if (-not $IsWindows -or -not [Environment]::Is64BitProcess) { throw 'WINDOWS_X64_REQUIRED' }
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$evidence = [IO.Path]::GetFullPath($EvidenceDirectory)
if (Test-Path $evidence) { throw 'NEW_EVIDENCE_DIRECTORY_REQUIRED' }
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'ACCOUNT_PREPARATION_REQUIRES_ADMIN' }
# Administration is limited to provisioning. The Electron child is created with the new standard account.
Set-Stage 'COMPILE_HELPER'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security;
using System.Text;
public static class X4DisposableProcess {
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct StartupInfo {
    public int cb; public string reserved; public string desktop; public string title;
    public uint x,y,xSize,ySize,xCount,yCount,fill,flags; public short show,reserved2;
    public IntPtr reservedPtr,input,output,error;
  }
  [StructLayout(LayoutKind.Sequential)] struct ProcessInfo { public IntPtr process,thread; public uint pid,tid; }
  [StructLayout(LayoutKind.Sequential)] struct BasicLimits {
    public long processTime,jobTime; public uint flags; public UIntPtr minSet,maxSet; public uint active;
    public UIntPtr affinity; public uint priority,scheduling;
  }
  [StructLayout(LayoutKind.Sequential)] struct IoCounters { public ulong a,b,c,d,e,f; }
  [StructLayout(LayoutKind.Sequential)] struct ExtendedLimits {
    public BasicLimits basic; public IoCounters io; public UIntPtr processMemory,jobMemory,peakProcess,peakJob;
  }
  [DllImport("advapi32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcessWithLogonW(
    string user,string domain,IntPtr password,uint logonFlags,string application,StringBuilder command,uint flags,
    IntPtr environment,string directory,ref StartupInfo startup,out ProcessInfo info);
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateJobObjectW(IntPtr attributes,string name);
  [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,int cls,ref ExtendedLimits limits,int size);
  [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
  [DllImport("kernel32.dll",SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
  [DllImport("kernel32.dll",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
  [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process,out uint code);
  [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr process,uint code);
  [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job,uint code);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  public sealed class Result { public uint pid; public uint exitCode; public bool timedOut; public bool jobClosed; }
  static string Quote(string s) { if(s.IndexOf('"')>=0 || s.EndsWith("\\")) throw new InvalidOperationException("INVALID_RECIPE_ARGUMENT"); return "\""+s+"\""; }
  public static Result Run(string user,SecureString password,string executable,string main,string config,string directory,Dictionary<string,string> env,uint timeout) {
    return RunCommandLine(user,password,executable,Quote(executable)+" "+Quote(main)+" "+Quote(config),directory,env,timeout);
  }
  // Same creation, containment and cleanup for any command line built by the recipe itself (never from external text).
  public static Result RunCommandLine(string user,SecureString password,string executable,string commandLine,string directory,Dictionary<string,string> env,uint timeout) {
    if(timeout==0 || timeout>900000) throw new InvalidOperationException("INVALID_TIMEOUT");
    IntPtr job=CreateJobObjectW(IntPtr.Zero,null), envp=IntPtr.Zero, secret=IntPtr.Zero; ProcessInfo pi=new ProcessInfo(); Result result=new Result();
    if(job==IntPtr.Zero) throw new InvalidOperationException("JOB_CREATE_FAILED");
    try {
      // Lifetime management only: no active-process, network, token or memory restriction is added by this outer Job.
      ExtendedLimits limits=new ExtendedLimits(); limits.basic.flags=0x2000; // KILL_ON_JOB_CLOSE only
      if(!SetInformationJobObject(job,9,ref limits,Marshal.SizeOf(typeof(ExtendedLimits)))) throw new InvalidOperationException("JOB_CONFIG_FAILED");
      // A null dictionary (diagnostic probe only) lets Windows build the account's own profile environment.
      uint creationFlags=0x08000004;
      if(env!=null) {
        var names=new List<string>(env.Keys); names.Sort(StringComparer.OrdinalIgnoreCase); var block=new StringBuilder();
        foreach(string name in names) { if(name.IndexOf('=')>=0 || name.IndexOf('\0')>=0 || env[name].IndexOf('\0')>=0) throw new InvalidOperationException("INVALID_ENVIRONMENT"); block.Append(name).Append('=').Append(env[name]).Append('\0'); }
        block.Append('\0'); envp=Marshal.StringToHGlobalUni(block.ToString()); creationFlags|=0x400;
      }
      secret=Marshal.SecureStringToGlobalAllocUnicode(password);
      StartupInfo si=new StartupInfo(); si.cb=Marshal.SizeOf(typeof(StartupInfo));
      var cmd=new StringBuilder(commandLine);
      // Suspended creation ensures all descendants inherit the cleanup Job before Electron can spawn. This is
      // ordinary creation of our own child, not process injection or remote code instrumentation.
      if(!CreateProcessWithLogonW(user,".",secret,1,executable,cmd,creationFlags,envp,directory,ref si,out pi)) throw new InvalidOperationException("STANDARD_PROCESS_CREATE_FAILED");
      if(!AssignProcessToJobObject(job,pi.process)) throw new InvalidOperationException("JOB_ASSIGN_FAILED");
      if(ResumeThread(pi.thread)==0xffffffff) throw new InvalidOperationException("CHILD_START_FAILED");
      // WAIT_FAILED (0xFFFFFFFF, portage de PR #11, issue #5) : l'attente elle-même a échoué et l'issue du fils est
      // inconnue. Échec fermé immédiat, avant TerminateJobObject : ni seconde attente ni lecture d'un code de sortie (3 ou
      // 259) qui ne serait pas le sien. Le finally termine quand même le fils et ferme le Job (KILL_ON_JOB_CLOSE).
      uint wait=WaitForSingleObject(pi.process,timeout);
      if(wait==0xffffffff) throw new InvalidOperationException("CHILD_WAIT_FAILED");
      bool timed=wait==258;
      if(wait!=0) { TerminateJobObject(job,3); WaitForSingleObject(pi.process,5000); }
      uint code; if(!GetExitCodeProcess(pi.process,out code)) throw new InvalidOperationException("CHILD_EXIT_QUERY_FAILED");
      result.pid=pi.pid; result.exitCode=code; result.timedOut=timed; return result;
    } finally {
      if(pi.process!=IntPtr.Zero) TerminateProcess(pi.process,3);
      result.jobClosed=CloseHandle(job); // Closes any remaining renderer/helper of this recipe, never a process selected by name.
      if(pi.thread!=IntPtr.Zero) CloseHandle(pi.thread); if(pi.process!=IntPtr.Zero) CloseHandle(pi.process);
      if(secret!=IntPtr.Zero) Marshal.ZeroFreeGlobalAllocUnicode(secret); if(envp!=IntPtr.Zero) Marshal.FreeHGlobal(envp);
    }
  }
}
'@
$runId = [Guid]::NewGuid().ToString('N')
$accountName = 'posx4' + $runId.Substring(0,12)
# Racine hors du profil de l'administrateur (2026-10-16) : sous %TEMP% de runneradmin (C:\Users\RUNNER~1\…), le compte
# standard traverse les dossiers sans pouvoir les lister ; Electron en mode normal sortait alors aussitôt avec le code 1
# (runs 38751264510 à 38753459215) alors que le mode Node réussissait. Hypothèse à confirmer par la sonde ci-dessous.
$root = Join-Path ([IO.Path]::GetPathRoot([Environment]::SystemDirectory)) ('project-os-win-x4-' + $runId)
$work = Join-Path $root 'work'
$inputDir = Join-Path $root 'input'
$runtime = Join-Path $root 'runtime'
$accountSid = $null
$password = $null
$child = $null
$scriptFailure = $false
$cleanupOk = $true
$reportCopied = $false
New-Item -ItemType Directory -Path $evidence | Out-Null
Set-Stage 'SOURCE'
try {
  $sourceSha = (& git -C $repo rev-parse HEAD).Trim()
  if ($LASTEXITCODE -ne 0 -or $sourceSha -notmatch '^[0-9a-f]{40}$') { throw 'SOURCE_SHA_UNAVAILABLE' }
  $dirty = & git -C $repo status --porcelain --untracked-files=no
  if ($dirty) { throw 'CLEAN_SOURCE_REQUIRED' }
  $lockSha = (Get-FileHash (Join-Path $repo 'package-lock.json') -Algorithm SHA256).Hash.ToLowerInvariant()
  $package = Get-Content (Join-Path $repo 'package.json') -Raw | ConvertFrom-Json
  $electronVersion = $package.devDependencies.electron
  if ($electronVersion -notmatch '^\d+\.\d+\.\d+$') { throw 'PINNED_ELECTRON_REQUIRED' }
  Set-Stage 'ACCOUNT'
  New-Item -ItemType Directory -Path $root,$work,$inputDir,$runtime | Out-Null
  $passwordBytes = [byte[]]::new(32); [Security.Cryptography.RandomNumberGenerator]::Fill($passwordBytes)
  $password = ConvertTo-SecureString ('X4!aA' + [Convert]::ToBase64String($passwordBytes)) -AsPlainText -Force
  [Array]::Clear($passwordBytes,0,$passwordBytes.Length)
  $user = New-LocalUser -Name $accountName -Password $password -Description 'Disposable Project OS synthetic qualification' -AccountNeverExpires
  $accountSid = $user.SID.Value
  $usersGroup = Get-LocalGroup -SID 'S-1-5-32-545'
  Add-LocalGroupMember -Group $usersGroup -Member $user
  $adminsGroup = Get-LocalGroup -SID 'S-1-5-32-544'
  if (Get-LocalGroupMember -Group $adminsGroup | Where-Object { $_.SID.Value -eq $accountSid }) { throw 'STANDARD_ACCOUNT_REQUIRED' }
  # Explicit DACL; only the disposable account can write work/. Runtime/input remain read-only for it.
  function Set-RecipeAcl([string]$Path,[bool]$Writable) {
    $acl = [Security.AccessControl.DirectorySecurity]::new(); $acl.SetAccessRuleProtection($true,$false)
    foreach ($sidText in @('S-1-5-18','S-1-5-32-544',$accountSid)) {
      $sid = [Security.Principal.SecurityIdentifier]::new($sidText)
      $rights = if ($sidText -eq $accountSid -and -not $Writable) { [Security.AccessControl.FileSystemRights]::ReadAndExecute } else { [Security.AccessControl.FileSystemRights]::FullControl }
      $rule = [Security.AccessControl.FileSystemAccessRule]::new($sid,$rights,[Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit',[Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow)
      $acl.AddAccessRule($rule)
    }
    Set-Acl -LiteralPath $Path -AclObject $acl
  }
  Set-Stage 'ACL_AND_RUNTIME'
  Set-RecipeAcl $root $false; Set-RecipeAcl $inputDir $false; Set-RecipeAcl $runtime $false; Set-RecipeAcl $work $true
  Copy-Item (Join-Path $repo 'node_modules/electron/dist/*') $runtime -Recurse
  Set-Stage 'HARNESS_BUILD'
  $main = Join-Path $inputDir 'main.cjs'
  & node (Join-Path $repo 'node_modules/esbuild/bin/esbuild') (Join-Path $repo 'tests/fixtures/extensions/windows-qualification/main.ts') --bundle --platform=node --format=cjs --target=node22 --external:electron "--outfile=$main" --log-level=warning
  if ($LASTEXITCODE -ne 0) { throw 'HARNESS_BUILD_FAILED' }
  Copy-Item (Join-Path $repo 'tests/fixtures/extensions/windows-qualification/native/inspect-token.ps1') $inputDir
  Copy-Item (Join-Path $repo 'tests/fixtures/extensions/windows-qualification/native/probe-electron.ps1') $inputDir
  New-Item -ItemType Directory -Path (Join-Path $inputDir 'security'),(Join-Path $inputDir 'tls') | Out-Null
  foreach ($name in @('hote','permissions','revocation','boucle','memoire','rafale','attente')) { Copy-Item (Join-Path $repo "tests/security/extensions/$name.js") (Join-Path $inputDir 'security') }
  Copy-Item (Join-Path $repo 'tests/fixtures/connectors/tls/serveur-essai.crt') (Join-Path $inputDir 'tls')
  Copy-Item (Join-Path $repo 'tests/fixtures/connectors/tls/serveur-essai.key') (Join-Path $inputDir 'tls')
  $configPath = Join-Path $inputDir 'config.json'
  @{schemaVersion=1;sourceSha=$sourceSha;lockSha256=$lockSha;electron=$electronVersion} | ConvertTo-Json -Compress | Set-Content -LiteralPath $configPath -Encoding utf8NoBOM
  $system = [Environment]::GetFolderPath('Windows')
  $testProfileDirectory = Join-Path $work 'profile'; $temp = Join-Path $work 'temp'
  foreach ($dir in @($testProfileDirectory,$temp,(Join-Path $testProfileDirectory 'AppData/Roaming'),(Join-Path $testProfileDirectory 'AppData/Local'))) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  $closedEnv = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
  $closedEnv['SystemRoot']=$system; $closedEnv['WINDIR']=$system; $closedEnv['SystemDrive']=[IO.Path]::GetPathRoot($system).TrimEnd('\')
  $closedEnv['COMSPEC']=Join-Path $system 'System32/cmd.exe'; $closedEnv['PATH']=(Join-Path $system 'System32')
  $closedEnv['TEMP']=$temp; $closedEnv['TMP']=$temp; $closedEnv['USERPROFILE']=$testProfileDirectory
  $closedEnv['APPDATA']=Join-Path $testProfileDirectory 'AppData/Roaming'; $closedEnv['LOCALAPPDATA']=Join-Path $testProfileDirectory 'AppData/Local'
  $closedEnv['USERNAME']=$accountName; $closedEnv['USERDOMAIN']=[Environment]::MachineName; $closedEnv['PATHEXT']='.COM;.EXE;.BAT;.CMD'
  $runtimeHash = (Get-FileHash (Join-Path $runtime 'electron.exe') -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Stage 'STANDARD_PROCESS'
  # Diagnostic borné (2026-10-15, run 38751264510 : le fichier d'entrée n'avait pas été exécuté, code 1) : la sortie du
  # fils est redirigée vers des fichiers de work/ par cmd.exe (les lignes en sont recopiées, filtrées, plus bas), et une
  # sonde préalable lance, avec le même compte, whoami, `electron --version` et la liste des entrées.
  function Assert-SafeArgument([string]$value) { if ($value.Contains('"') -or $value.EndsWith('\')) { throw 'INVALID_RECIPE_ARGUMENT' } }
  $electronExe = Join-Path $runtime 'electron.exe'
  $probeLog = Join-Path $work 'probe.log'; $childLog = Join-Path $work 'electron.log'
  foreach ($value in @($electronExe,$main,$configPath,$probeLog,$childLog,$inputDir,$closedEnv['COMSPEC'])) { Assert-SafeArgument $value }
  function Show-ChildLog([string]$label,[string]$path,[int]$maximum,[string]$pattern = '') {
    if (-not (Test-Path -LiteralPath $path)) { [Console]::Out.WriteLine('[x4] ' + $label + '> (absent)'); return }
    $shown = 0
    foreach ($line in (Get-Content -LiteralPath $path -TotalCount 400 -ErrorAction SilentlyContinue)) {
      if ($shown -ge $maximum) { [Console]::Out.WriteLine('[x4] ' + $label + '> (suite non affichée)'); break }
      $clean = [regex]::Replace([string]$line, '[^\x20-\x7e]', '?').Replace($root, '<racine>')
      if ($clean.Trim().Length -eq 0 -or ($pattern -and $clean -notmatch $pattern)) { continue }
      [Console]::Out.WriteLine('[x4] ' + $label + '> ' + $clean.Substring(0, [Math]::Min(200, $clean.Length))); $shown++
    }
  }
  # Référence : le même Electron, lancé par le compte administrateur de la machine hébergée (sans compte jetable).
  $baselineOut = Join-Path $root 'baseline.out'; $baselineErr = Join-Path $root 'baseline.err'
  $baseline = Start-Process -FilePath $electronExe -ArgumentList '--version' -RedirectStandardOutput $baselineOut -RedirectStandardError $baselineErr -PassThru -Wait -NoNewWindow
  [Console]::Out.WriteLine('[x4] baseline(admin) exit=' + $baseline.ExitCode + ' stdout=' + ((Get-Content -LiteralPath $baselineOut -TotalCount 2 -ErrorAction SilentlyContinue) -join '|') + ' session=' + $baseline.SessionId)
  $powershellExe = Join-Path $system 'System32/WindowsPowerShell/v1.0/powershell.exe'
  $probeScript = Join-Path $inputDir 'probe-electron.ps1'
  foreach ($value in @($powershellExe,$probeScript)) { Assert-SafeArgument $value }
  $probeLine = '"' + $powershellExe + '" -NoLogo -NoProfile -NonInteractive -File "' + $probeScript + '" -Runtime "' + $runtime + '" -InputDirectory "' + $inputDir + '" -Work "' + $work + '"'
  # Même sonde, trois environnements : fermé (celui de la recette), profil par défaut du compte, fermé + variables Windows usuelles.
  $extraEnv = [Collections.Generic.Dictionary[string,string]]::new($closedEnv, [StringComparer]::OrdinalIgnoreCase)
  foreach ($name in @('ProgramData','ALLUSERSPROFILE','ProgramFiles','ProgramFiles(x86)','CommonProgramFiles','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE','OS','windir')) {
    $value = [Environment]::GetEnvironmentVariable($name); if ($value) { $extraEnv[$name] = $value }
  }
  foreach ($variant in @(@{ Name='closed'; Env=$closedEnv }, @{ Name='profile'; Env=$null }, @{ Name='closed+usual'; Env=$extraEnv })) {
    Remove-Item -LiteralPath $probeLog -Force -ErrorAction SilentlyContinue
    $probe = [X4DisposableProcess]::RunCommandLine($accountName,$password,$powershellExe,$probeLine,$work,$variant.Env,240000)
    [Console]::Out.WriteLine('[x4] probe ' + $variant.Name + ' exit=' + $probe.exitCode + ' timedOut=' + $probe.timedOut + ' jobClosed=' + $probe.jobClosed)
    Show-ChildLog ('probe-' + $variant.Name) $probeLog 45
  }
  # Lancement direct, sans cmd.exe : cmd ajoutait PROMPT à l'environnement fermé (run 38866933786, ENVIRONMENT_NOT_CLOSED).
  # Le journal de Chromium va dans work/ ; seules ses lignes d'erreur et d'avertissement sont recopiées.
  $mainLine = '"' + $electronExe + '" --enable-logging=file "--log-file=' + $childLog + '" "' + $main + '" "' + $configPath + '"'
  $childStart = Get-Date
  $child = [X4DisposableProcess]::RunCommandLine($accountName,$password,$electronExe,$mainLine,$work,$closedEnv,900000)
  Show-ChildLog 'electron.log' $childLog 40 ':(ERROR|FATAL|WARNING):'
  try {
    foreach ($event in @(Get-WinEvent -FilterHashtable @{ LogName='Application'; StartTime=$childStart.AddSeconds(-5); Id=1000,1001 } -ErrorAction SilentlyContinue | Select-Object -First 3)) {
      $module = [regex]::Match([string]$event.Message, 'Faulting module name: (\S+?),').Groups[1].Value
      $exception = [regex]::Match([string]$event.Message, 'Exception code: (0x[0-9a-fA-F]+)').Groups[1].Value
      [Console]::Out.WriteLine('[x4] event id=' + $event.Id + ' module=' + ($module -replace '[^A-Za-z0-9_.-]','?') + ' exception=' + ($exception -replace '[^0-9a-fx]','?'))
    }
  } catch { [Console]::Out.WriteLine('[x4] event> (lecture impossible)') }
  # Diagnostic borné : issue du processus fils (nombres et booléens) puis suivi d'avancement qu'il a écrit lui-même
  # (codes fermés, voir main.ts), recopié ligne à ligne après filtrage ; rien d'autre du poste n'est publié.
  [Console]::Out.WriteLine('[x4] child exit=' + $child.exitCode + ' timedOut=' + $child.timedOut + ' jobClosed=' + $child.jobClosed)
  $progressFile = Join-Path $work 'progress.txt'
  if (Test-Path $progressFile) {
    foreach ($line in (Get-Content -LiteralPath $progressFile -TotalCount 80)) {
      [Console]::Out.WriteLine('[x4] child> ' + ([regex]::Replace([string]$line, '[^A-Za-z0-9_:./,=-]', '?')))
    }
  } else { [Console]::Out.WriteLine('[x4] child> (aucun suivi : le fichier d''entrée n''a pas été exécuté)') }
  [Console]::Out.WriteLine('[x4] work> ' + ((Get-ChildItem -LiteralPath $work -Force | ForEach-Object { $_.Name + $(if ($_.PSIsContainer) { '/' } else { ':' + $_.Length }) } | Select-Object -First 30) -join ' '))
  if (-not $child.jobClosed) { throw 'JOB_CLOSE_FAILED' }
  $candidate = Join-Path $work 'report.json'
  if (Test-Path $candidate) {
    if ((Get-Item $candidate).Length -gt 131072) { throw 'REPORT_TOO_LARGE' }
    Copy-Item $candidate (Join-Path $evidence 'report.json'); $reportCopied=$true
  }
  @{schemaVersion=1;sourceSha=$sourceSha;lockSha256=$lockSha;runtimeSha256=$runtimeHash;electron=$electronVersion;
    osVersion=[Environment]::OSVersion.Version.ToString();imageVersion=$env:ImageVersion;imageOS=$env:ImageOS;
    testAccountCreated=$true;testAccountAdministrator=$false;closedEnvironmentNames=@($closedEnv.Keys | Sort-Object);
    childPid=$child.pid;childExitCode=$child.exitCode;timedOut=$child.timedOut;jobClosed=$child.jobClosed;
    nativeOperations='NOT_TESTED';nativeReason='NO_RENDERER_NATIVE_INSTRUMENTATION_IN_AUTHORIZED_SCOPE'} |
    ConvertTo-Json -Depth 4 | Set-Content (Join-Path $evidence 'recipe.json') -Encoding utf8NoBOM
} catch {
  # No exception text, command line, credential or environment value enters the uploaded log.
  $scriptFailure=$true
  $failure = Get-SafeFailure $_
  [Console]::Error.WriteLine('WIN_X4_RECIPE_INFRA_ERROR:' + $script:Stage + ':' + $failure)
  @{schemaVersion=1;status='INFRA_ERROR';code='RECIPE_PREPARATION_OR_EXECUTION_FAILED';stage=$script:Stage;failure=$failure;nativeOperations='NOT_TESTED'} |
    ConvertTo-Json | Set-Content (Join-Path $evidence 'infra-error.json') -Encoding utf8NoBOM
} finally {
  Set-Stage 'CLEANUP'
  if ($null -ne $accountSid) {
    # The Job has already closed. Select a profile only by the SID created by this invocation. Processes killed by
    # KILL_ON_JOB_CLOSE and the profile hive are released asynchronously: retry the profile removal a few times, and
    # remove the account in its own block so a profile failure never leaves the local account behind (review of
    # 2026-10-14, zone 4). Any remaining failure is reported (cleanupOk=false, exit 3), never ignored.
    $profileRemoved=$false
    for ($attempt=1; $attempt -le 5 -and -not $profileRemoved; $attempt++) {
      try {
        Get-CimInstance Win32_UserProfile | Where-Object { $_.SID -eq $accountSid } | Remove-CimInstance
        $profileRemoved=$true
      } catch { Start-Sleep -Seconds (2 * $attempt) }
    }
    if (-not $profileRemoved) { $cleanupOk=$false }
    $userRemoved=$true
    try { Remove-LocalUser -SID ([Security.Principal.SecurityIdentifier]::new($accountSid)) } catch { $cleanupOk=$false; $userRemoved=$false }
  } else { $profileRemoved=$true; $userRemoved=$true }
  if ($null -ne $password) { $password.Dispose() }
  # Racine retirée avec quelques reprises : les processus tués par la fermeture du Job libèrent leurs fichiers de façon
  # asynchrone (run 38869080028 : cleanupOk=False). Le type de la dernière erreur est publié, jamais son texte.
  $rootFailure='-'
  # Le produit durcit les dossiers créés par le compte jetable (SEC-D-5 : ce compte et SYSTEM seulement, pas les
  # Administrateurs) : l'administrateur reprend d'abord la propriété de la racine qu'il a créée, puis réinitialise les ACL
  # (run 38869875945 : UnauthorizedAccessException). Seule la racine de cette invocation est concernée.
  if (Test-Path -LiteralPath $root) {
    & takeown.exe /F $root /R /D Y *> $null
    & icacls.exe $root /reset /T /C /Q *> $null
  }
  for ($attempt=1; $attempt -le 5 -and (Test-Path -LiteralPath $root); $attempt++) {
    try { Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction Stop }
    catch { $rootFailure = $_.Exception.GetType().Name -creplace '[^A-Za-z0-9_]', ''; Start-Sleep -Seconds (2 * $attempt) }
  }
  if (Test-Path -LiteralPath $root) { $cleanupOk=$false }
  [Console]::Out.WriteLine('[x4] cleanup profileRemoved=' + $profileRemoved + ' userRemoved=' + $userRemoved + ' rootRemoved=' + (-not (Test-Path -LiteralPath $root)) + ' lastRootError=' + $rootFailure)
  @{schemaVersion=1;accountRemoved=($null -eq $accountSid -or -not (Get-LocalUser -SID ([Security.Principal.SecurityIdentifier]::new($accountSid)) -ErrorAction SilentlyContinue));
    recipeRootRemoved=(-not (Test-Path $root));cleanupSucceeded=$cleanupOk} | ConvertTo-Json | Set-Content (Join-Path $evidence 'cleanup.json') -Encoding utf8NoBOM
}
[Console]::Out.WriteLine('[x4] reportCopied=' + $reportCopied + ' cleanupOk=' + $cleanupOk + ' scriptFailure=' + $scriptFailure)
if (-not $reportCopied -or -not $cleanupOk -or $scriptFailure) { exit 3 }
Set-Stage 'REPORT_CHECK'
# Validate the report and the ordinary guards using the existing test runner. This must fail qualification while
# native operations are NOT_TESTED. The workflow uploads evidence with always(), without continue-on-error.
$priorReport = [Environment]::GetEnvironmentVariable('POS_WIN_X4_REPORT_PATH')
try {
  $env:POS_WIN_X4_REPORT_PATH=Join-Path $evidence 'report.json'
  Push-Location $repo
  try { & node node_modules/vitest/vitest.mjs run tests/integration/windows-extension-qualification.test.ts --maxWorkers=1; $testExit=$LASTEXITCODE }
  finally { Pop-Location }
} finally { [Environment]::SetEnvironmentVariable('POS_WIN_X4_REPORT_PATH',$priorReport) }
[Console]::Out.WriteLine('[x4] childExit=' + $child.exitCode + ' timedOut=' + $child.timedOut + ' testExit=' + $testExit)
if ($child.timedOut -or $child.exitCode -ne 0 -or $testExit -ne 0) { exit 2 }
exit 0
