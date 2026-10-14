# Test-only shared Windows provisioning and lifetime management. Never loaded by Project OS.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
# Diagnostics carry only closed enums and numeric Win32 errors from our own launcher.
# Exception messages, invocation details, paths and environment values are never serialized.
function New-RecipeDiagnostic {
  param([string]$Stage,[Exception]$Failure,[string]$FallbackCode='PREPARATION_FAILED')
  $stages=@('PRECHECK','SOURCE','ACCOUNT','ACL','RUNTIME_COPY','HARNESS_BUILD','INPUTS','ENVIRONMENT','LAUNCH','REPORT','REPORT_VALIDATION','CLEANUP')
  $codes=@('PREPARATION_FAILED','JOB_CREATE_FAILED','JOB_CONFIG_FAILED','STANDARD_PROCESS_CREATE_FAILED','JOB_ASSIGN_FAILED','CHILD_START_FAILED','CHILD_WAIT_FAILED','CHILD_EXIT_QUERY_FAILED','JOB_CLOSE_FAILED','REPORT_READ_FAILED','REPORT_VALIDATION_FAILED','CLEANUP_FAILED')
  $nativeCodes=@('JOB_CREATE_FAILED','JOB_CONFIG_FAILED','STANDARD_PROCESS_CREATE_FAILED','JOB_ASSIGN_FAILED','CHILD_START_FAILED','CHILD_WAIT_FAILED','CHILD_EXIT_QUERY_FAILED','JOB_CLOSE_FAILED')
  if ($Stage -cnotin $stages -or $FallbackCode -cnotin $codes) { throw 'DIAGNOSTIC_CONTRACT_FAILED' }
  $code=$FallbackCode; $nativeError=$null; $cursor=$Failure
  for ($depth=0; $null -ne $cursor -and $depth -lt 4; $depth++) {
    if ($cursor.GetType().FullName -ceq 'X4DisposableProcess+NativeFailure') {
      if ($Stage -cne 'LAUNCH' -or $cursor.Code -cnotin $nativeCodes -or $cursor.NativeError -lt 0) { throw 'DIAGNOSTIC_CONTRACT_FAILED' }
      $code=$cursor.Code; $nativeError=$cursor.NativeError; break
    }
    $cursor=$cursor.InnerException
  }
  $value=[ordered]@{schemaVersion=1;status='INFRA_ERROR';stage=$Stage;code=$code;nativeOperations='NOT_TESTED'}
  if ($null -ne $nativeError) { $value.win32Error=$nativeError }
  return [pscustomobject]$value
}
function Write-RecipeDiagnostic {
  param([string]$Directory,[object]$Diagnostic)
  $allowed=@('schemaVersion','status','stage','code','nativeOperations','win32Error','cleanupFailed')
  $required=@('schemaVersion','status','stage','code','nativeOperations')
  if ($null -eq $Diagnostic) { throw 'DIAGNOSTIC_CONTRACT_FAILED' }
  $names=@($Diagnostic.PSObject.Properties.Name)
  if (@($names | Where-Object { $_ -notin $allowed }).Count -ne 0 -or @($required | Where-Object { $_ -notin $names }).Count -ne 0) { throw 'DIAGNOSTIC_CONTRACT_FAILED' }
  if ($Diagnostic.schemaVersion -isnot [int] -or $Diagnostic.schemaVersion -ne 1 -or $Diagnostic.status -cne 'INFRA_ERROR' -or $Diagnostic.nativeOperations -cne 'NOT_TESTED' -or $Diagnostic.stage -isnot [string] -or $Diagnostic.code -isnot [string]) { throw 'DIAGNOSTIC_CONTRACT_FAILED' }
  $closed=New-RecipeDiagnostic -Stage $Diagnostic.stage -FallbackCode $Diagnostic.code
  if ('win32Error' -in $names) {
    $nativeCodes=@('JOB_CREATE_FAILED','JOB_CONFIG_FAILED','STANDARD_PROCESS_CREATE_FAILED','JOB_ASSIGN_FAILED','CHILD_START_FAILED','CHILD_WAIT_FAILED','CHILD_EXIT_QUERY_FAILED','JOB_CLOSE_FAILED')
    if ($Diagnostic.win32Error -isnot [int] -or $Diagnostic.win32Error -lt 0 -or $Diagnostic.stage -cne 'LAUNCH' -or $Diagnostic.code -cnotin $nativeCodes) { throw 'DIAGNOSTIC_CONTRACT_FAILED' }
    $closed | Add-Member -NotePropertyName win32Error -NotePropertyValue $Diagnostic.win32Error
  }
  if ('cleanupFailed' -in $names) {
    if ($Diagnostic.cleanupFailed -isnot [bool]) { throw 'DIAGNOSTIC_CONTRACT_FAILED' }
    $closed | Add-Member -NotePropertyName cleanupFailed -NotePropertyValue $Diagnostic.cleanupFailed
  }
  $json=$closed | ConvertTo-Json -Depth 3 -Compress
  if ([Text.Encoding]::UTF8.GetByteCount($json) -gt 4096) { throw 'DIAGNOSTIC_SIZE_FAILED' }
  $json | Set-Content -LiteralPath (Join-Path $Directory 'infra-error.json') -Encoding utf8NoBOM
}
# Only canonical bootstrap fields can cross from the disposable child to uploaded evidence.
# Called after its Job has closed; no raw exception, rejected bytes or path is printed.
function Copy-RecipeBoot {
  param([string]$InputDirectory,[string]$WorkDirectory,[string]$EvidenceDirectory)
  $candidate=Join-Path $WorkDirectory 'boot.json'
  $item=Get-Item -LiteralPath $candidate -Force -ErrorAction SilentlyContinue
  if ($null -ne $item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'WIN_X4_BOOT_COLLECTION_FAILED' }
  $collector=@'
try {
  const fs = require('node:fs'), path = require('node:path');
  const [input, work, evidence] = process.argv.slice(1);
  const source = path.join(work, 'boot.json');
  let st;
  try { st = fs.lstatSync(source); } catch (e) { if (e && e.code === 'ENOENT') process.exit(4); throw e; }
  if (!st.isFile() || st.isSymbolicLink() || st.size > 4096) throw new Error();
  const { readBoundedFile } = require(path.join(input, 'bounded-file.cjs'));
  const { bootSchema } = require(path.join(input, 'boot-schema.cjs'));
  const value = bootSchema.parse(JSON.parse(readBoundedFile(source, 4096, 'Le marqueur', { noFollow: true, checkMtime: true }).toString('utf8')));
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  if (bytes.length > 4096) throw new Error();
  fs.writeFileSync(path.join(evidence, 'boot.json'), bytes, { flag: 'wx', mode: 0o600 });
  const sha256 = require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  process.stdout.write('WIN_X4_BOOT sha256=' + sha256 + ' ' + JSON.stringify(value) + '\n');
} catch { process.stderr.write('WIN_X4_BOOT_COLLECTION_FAILED\n'); process.exit(3); }
'@
  & node -e $collector $InputDirectory $WorkDirectory $EvidenceDirectory | ForEach-Object { [Console]::Out.WriteLine($_) }
  if ($LASTEXITCODE -eq 4) { return $false }
  if ($LASTEXITCODE -ne 0) { throw 'WIN_X4_BOOT_COLLECTION_FAILED' }
  return $true
}
function Read-RecipeIdentity {
  param([string]$InputDirectory,[string]$WorkDirectory)
  $item=Get-Item -LiteralPath (Join-Path $WorkDirectory 'identity.json') -Force -ErrorAction SilentlyContinue
  if ($null -ne $item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'WIN_STANDARD_IDENTITY_INVALID' }
  $reader=@'
try {
  const fs = require('node:fs'), path = require('node:path');
  const [input, work] = process.argv.slice(1), source = path.join(work, 'identity.json');
  let st; try { st = fs.lstatSync(source); } catch (e) { if (e && e.code === 'ENOENT') process.exit(4); throw e; }
  if (!st.isFile() || st.isSymbolicLink() || st.size > 16384) throw new Error();
  const { readBoundedFile } = require(path.join(input, 'bounded-file.cjs'));
  const { tokenSchema } = require(path.join(input, 'standard-protocol.cjs'));
  const token = tokenSchema.parse(JSON.parse(readBoundedFile(source, 16384, 'L’identité', { noFollow: true, checkMtime: true }).toString('utf8')));
  process.stdout.write(JSON.stringify(token));
} catch { process.stderr.write('WIN_STANDARD_IDENTITY_INVALID\n'); process.exit(3); }
'@
  $canonical=& node -e $reader $InputDirectory $WorkDirectory
  if ($LASTEXITCODE -eq 4) { return $null }
  if ($LASTEXITCODE -ne 0) { throw 'WIN_STANDARD_IDENTITY_INVALID' }
  return ($canonical | ConvertFrom-Json)
}

function Invoke-StandardRecipe {
  [CmdletBinding()]
  param([Parameter(Mandatory=$true)][ValidateSet('Extensions','Formats','One')][string]$Recipe,
    [Parameter(Mandatory=$true)][string]$Repository,[Parameter(Mandatory=$true)][string]$PreparationDirectory,
    [Parameter(Mandatory=$true)][string]$EvidenceDirectory)
  # Non-connected modes refuse before resolving inputs, compiling native code or creating an account.
  if ($Recipe -cne 'Extensions') { throw 'STANDARD_RECIPE_NOT_CONNECTED' }
$stage='PRECHECK'
$evidenceReady=$false
try {
if (-not $IsWindows -or -not [Environment]::Is64BitProcess) { throw 'WINDOWS_X64_REQUIRED' }
$repo = (Resolve-Path -LiteralPath $Repository).Path
$prepared = (Resolve-Path -LiteralPath $PreparationDirectory).Path
# Extensions currently prepares the same fixed repository inputs; other layouts are not connected.
if (-not [string]::Equals($repo,$prepared,[StringComparison]::OrdinalIgnoreCase)) { throw 'RECIPE_PREPARATION_MISMATCH' }
$evidence = [IO.Path]::GetFullPath($EvidenceDirectory)
if (Test-Path $evidence) { throw 'NEW_EVIDENCE_DIRECTORY_REQUIRED' }
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'ACCOUNT_PREPARATION_REQUIRES_ADMIN' }
New-Item -ItemType Directory -Path $evidence | Out-Null
$evidenceReady=$true
# Administration is limited to provisioning. The Electron child is created with the new standard account.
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
  public sealed class NativeFailure : Exception {
    public readonly string Code; public readonly int NativeError;
    public NativeFailure(string code,int nativeError) : base("RECIPE_NATIVE_CALL_FAILED") { Code=code; NativeError=nativeError; }
  }
  // Called immediately after a failed P/Invoke, before any other native call or cleanup.
  static NativeFailure Failure(string code) { return new NativeFailure(code,Marshal.GetLastWin32Error()); }
  static string Quote(string s) { if(s.IndexOf('"')>=0 || s.EndsWith("\\")) throw new InvalidOperationException("INVALID_RECIPE_ARGUMENT"); return "\""+s+"\""; }
  public static Result Run(string user,SecureString password,string executable,string main,string config,string directory,Dictionary<string,string> env,uint timeout) {
    if(timeout==0 || timeout>900000) throw new InvalidOperationException("INVALID_TIMEOUT");
    IntPtr job=CreateJobObjectW(IntPtr.Zero,null), envp=IntPtr.Zero, secret=IntPtr.Zero; ProcessInfo pi=new ProcessInfo(); Result result=new Result();
    if(job==IntPtr.Zero) throw Failure("JOB_CREATE_FAILED");
    try {
      // Lifetime management only: no active-process, network, token or memory restriction is added by this outer Job.
      ExtendedLimits limits=new ExtendedLimits(); limits.basic.flags=0x2000; // KILL_ON_JOB_CLOSE only
      if(!SetInformationJobObject(job,9,ref limits,Marshal.SizeOf(typeof(ExtendedLimits)))) throw Failure("JOB_CONFIG_FAILED");
      var names=new List<string>(env.Keys); names.Sort(StringComparer.OrdinalIgnoreCase); var block=new StringBuilder();
      foreach(string name in names) { if(name.IndexOf('=')>=0 || name.IndexOf('\0')>=0 || env[name].IndexOf('\0')>=0) throw new InvalidOperationException("INVALID_ENVIRONMENT"); block.Append(name).Append('=').Append(env[name]).Append('\0'); }
      block.Append('\0'); envp=Marshal.StringToHGlobalUni(block.ToString()); secret=Marshal.SecureStringToGlobalAllocUnicode(password);
      StartupInfo si=new StartupInfo(); si.cb=Marshal.SizeOf(typeof(StartupInfo));
      var cmd=new StringBuilder(Quote(executable)+" "+Quote(main)+" "+Quote(config));
      // Suspended creation ensures all descendants inherit the cleanup Job before Electron can spawn. This is
      // ordinary creation of our own child, not process injection or remote code instrumentation.
      if(!CreateProcessWithLogonW(user,".",secret,1,executable,cmd,0x08000404,envp,directory,ref si,out pi)) throw Failure("STANDARD_PROCESS_CREATE_FAILED");
      if(!AssignProcessToJobObject(job,pi.process)) throw Failure("JOB_ASSIGN_FAILED");
      if(ResumeThread(pi.thread)==0xffffffff) throw Failure("CHILD_START_FAILED");
      uint wait=WaitForSingleObject(pi.process,timeout);
      if(wait==0xffffffff) throw Failure("CHILD_WAIT_FAILED");
      bool timed=wait==258;
      if(wait!=0) { TerminateJobObject(job,3); WaitForSingleObject(pi.process,5000); }
      uint code; if(!GetExitCodeProcess(pi.process,out code)) throw Failure("CHILD_EXIT_QUERY_FAILED");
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
$root = Join-Path ([IO.Path]::GetTempPath()) ('project-os-win-x4-' + $runId)
$work = Join-Path $root 'work'
$inputDir = Join-Path $root 'input'
$runtime = Join-Path $root 'runtime'
$accountSid = $null
$password = $null
$child = $null
$scriptFailure = $false
$cleanupOk = $true
$reportCopied = $false
$bootCaptured = $false
$observedChildToken = $null
$provisionedStandard = $false
$accountRemoved = $false
} catch {
  # Preconditions/compilation can fail before a disposable account exists.
  try {
    if ($evidenceReady) { Write-RecipeDiagnostic -Directory $evidence -Diagnostic (New-RecipeDiagnostic -Stage 'PRECHECK' -Failure $_.Exception) }
  } catch { [Console]::Error.WriteLine('WIN_X4_DIAGNOSTIC_UNAVAILABLE') }
  [Console]::Error.WriteLine('WIN_X4_RECIPE_PRECHECK_FAILED')
  return [pscustomobject]@{ExitCode=3;EvidenceDirectory=$EvidenceDirectory;Repository=$Repository}
}
$firstFailure=$null
$diagnosticImpossible=$false
$failureCode='PREPARATION_FAILED'
try {
  $stage='SOURCE'
  $sourceSha = (& git -C $repo rev-parse HEAD).Trim()
  if ($LASTEXITCODE -ne 0 -or $sourceSha -notmatch '^[0-9a-f]{40}$') { throw 'SOURCE_SHA_UNAVAILABLE' }
  $dirty = & git -C $repo status --porcelain --untracked-files=no
  if ($dirty) { throw 'CLEAN_SOURCE_REQUIRED' }
  $lockSha = (Get-FileHash (Join-Path $repo 'package-lock.json') -Algorithm SHA256).Hash.ToLowerInvariant()
  $package = Get-Content (Join-Path $repo 'package.json') -Raw | ConvertFrom-Json
  $electronVersion = $package.devDependencies.electron
  if ($electronVersion -notmatch '^\d+\.\d+\.\d+$') { throw 'PINNED_ELECTRON_REQUIRED' }
  New-Item -ItemType Directory -Path $root,$work,$inputDir,$runtime | Out-Null
  $stage='ACCOUNT'
  $passwordBytes = [byte[]]::new(32); [Security.Cryptography.RandomNumberGenerator]::Fill($passwordBytes)
  $password = ConvertTo-SecureString ('X4!aA' + [Convert]::ToBase64String($passwordBytes)) -AsPlainText -Force
  [Array]::Clear($passwordBytes,0,$passwordBytes.Length)
  $user = New-LocalUser -Name $accountName -Password $password -Description 'Disposable Project OS synthetic qualification' -AccountNeverExpires
  $accountSid = $user.SID.Value
  $usersGroup = Get-LocalGroup -SID 'S-1-5-32-545'
  Add-LocalGroupMember -Group $usersGroup -Member $user
  $adminsGroup = Get-LocalGroup -SID 'S-1-5-32-544'
  if (Get-LocalGroupMember -Group $adminsGroup | Where-Object { $_.SID.Value -eq $accountSid }) { throw 'STANDARD_ACCOUNT_REQUIRED' }
  $provisionedStandard=$true
  $stage='ACL'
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
  Set-RecipeAcl $root $false; Set-RecipeAcl $inputDir $false; Set-RecipeAcl $runtime $false; Set-RecipeAcl $work $true
  $stage='RUNTIME_COPY'
  Copy-Item (Join-Path $repo 'node_modules/electron/dist/*') $runtime -Recurse
  # Reuse the workflow-installed Node; no download, dependency or environment inheritance.
  $nodeSource = (Get-Command node.exe -CommandType Application -ErrorAction Stop).Source
  $nodeVersion = (& $nodeSource --version).Trim()
  if ($LASTEXITCODE -ne 0 -or $nodeVersion -cnotmatch '^v[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$') { throw 'STARTUP_NODE_VERSION_INVALID' }
  $nodeVersion = $nodeVersion.Substring(1)
  $startupNode = Join-Path $runtime 'project-os-startup-node.exe'
  if (Test-Path -LiteralPath $startupNode) { throw 'STARTUP_NODE_DESTINATION_EXISTS' }
  Copy-Item -LiteralPath $nodeSource -Destination $startupNode
  $nodeHash = (Get-FileHash -LiteralPath $startupNode -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($nodeHash -cne (Get-FileHash -LiteralPath $nodeSource -Algorithm SHA256).Hash.ToLowerInvariant()) { throw 'STARTUP_NODE_COPY_INVALID' }
  foreach ($name in @('startup-probe.cjs','collect-startup.cjs')) {
    Copy-Item -LiteralPath (Join-Path $repo ('tests/fixtures/windows-qualification/' + $name)) -Destination $inputDir
  }
  $stage='HARNESS_BUILD'
  $main = Join-Path $inputDir 'main.cjs'
  & node (Join-Path $repo 'node_modules/esbuild/bin/esbuild') (Join-Path $repo 'tests/fixtures/extensions/windows-qualification/main.ts') --bundle --platform=node --format=cjs --target=node22 --external:electron "--outfile=$main" --log-level=warning | ForEach-Object { [Console]::Out.WriteLine($_) }
  if ($LASTEXITCODE -ne 0) { throw 'HARNESS_BUILD_FAILED' }
  & node (Join-Path $repo 'node_modules/esbuild/bin/esbuild') (Join-Path $repo 'tests/fixtures/extensions/windows-qualification/report.ts') --bundle --platform=node --format=cjs --target=node22 "--outfile=$(Join-Path $inputDir 'boot-schema.cjs')" --log-level=warning | ForEach-Object { [Console]::Out.WriteLine($_) }
  if ($LASTEXITCODE -ne 0) { throw 'HARNESS_BUILD_FAILED' }
  & node (Join-Path $repo 'node_modules/esbuild/bin/esbuild') (Join-Path $repo 'src/backend/util/bounded-file.ts') --bundle --platform=node --format=cjs --target=node22 "--outfile=$(Join-Path $inputDir 'bounded-file.cjs')" --log-level=warning | ForEach-Object { [Console]::Out.WriteLine($_) }
  if ($LASTEXITCODE -ne 0) { throw 'HARNESS_BUILD_FAILED' }
  & node (Join-Path $repo 'node_modules/esbuild/bin/esbuild') (Join-Path $repo 'tests/fixtures/windows-qualification/protocol.ts') --bundle --platform=node --format=cjs --target=node22 "--outfile=$(Join-Path $inputDir 'standard-protocol.cjs')" --log-level=warning | ForEach-Object { [Console]::Out.WriteLine($_) }
  if ($LASTEXITCODE -ne 0) { throw 'HARNESS_BUILD_FAILED' }
  $stage='INPUTS'
  Copy-Item (Join-Path $repo 'tests/fixtures/extensions/windows-qualification/native/inspect-token.ps1') $inputDir
  New-Item -ItemType Directory -Path (Join-Path $inputDir 'security'),(Join-Path $inputDir 'tls') | Out-Null
  foreach ($name in @('hote','permissions','revocation','boucle','memoire','rafale','attente')) { Copy-Item (Join-Path $repo "tests/security/extensions/$name.js") (Join-Path $inputDir 'security') }
  Copy-Item (Join-Path $repo 'tests/fixtures/connectors/tls/serveur-essai.crt') (Join-Path $inputDir 'tls')
  Copy-Item (Join-Path $repo 'tests/fixtures/connectors/tls/serveur-essai.key') (Join-Path $inputDir 'tls')
  $configPath = Join-Path $inputDir 'config.json'
  @{schemaVersion=1;sourceSha=$sourceSha;lockSha256=$lockSha;electron=$electronVersion} | ConvertTo-Json -Compress | Set-Content -LiteralPath $configPath -Encoding utf8NoBOM
  $stage='ENVIRONMENT'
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
  $stage='LAUNCH'
  # Distinguish the native runtime from Electron and from the full qualification harness.
  # Two bounded starts using the SAME disposable account, closed environment and cleanup Job.
  # A probe is not token attestation and never substitutes for any of the 37 qualification cases.
  $startupOk=$true
  foreach ($probeKind in @('Node','Electron')) {
    $probeExe=if($probeKind -ceq 'Node'){$startupNode}else{Join-Path $runtime 'electron.exe'}
    $probeVersion=if($probeKind -ceq 'Node'){$nodeVersion}else{$electronVersion}
    $probeHash=if($probeKind -ceq 'Node'){$nodeHash}else{$runtimeHash}
    [Console]::Out.WriteLine('WIN_X4_STARTUP_ENTERED ' + $probeKind)
    $probe=[X4DisposableProcess]::Run($accountName,$password,$probeExe,(Join-Path $inputDir 'startup-probe.cjs'),$probeKind,$work,$closedEnv,20000)
    if (-not $probe.jobClosed) { $failureCode='JOB_CLOSE_FAILED'; throw 'JOB_CLOSE_FAILED' }
    $launch=[ordered]@{schema='project-os-startup-launch/1';kind=$probeKind;sourceSha=$sourceSha;runtimeSha256=$probeHash;
      expectedVersion=$probeVersion;pid=$probe.pid;exitCode=$probe.exitCode;timedOut=$probe.timedOut;jobClosed=$probe.jobClosed} | ConvertTo-Json -Compress
    # Only the canonical bounded diagnostic is printed; it survives an artefact download failure.
    $launch | & $nodeSource (Join-Path $inputDir 'collect-startup.cjs') $work | ForEach-Object { [Console]::Out.WriteLine($_) }
    $collectExit=$LASTEXITCODE
    if ($collectExit -ne 0) { $startupOk=$false }
  }
  if (-not $startupOk) { throw 'STARTUP_PROBE_INCOMPLETE' }
  $child = [X4DisposableProcess]::Run($accountName,$password,(Join-Path $runtime 'electron.exe'),$main,$configPath,$work,$closedEnv,900000)
  if (-not $child.jobClosed) { $failureCode='JOB_CLOSE_FAILED'; throw 'JOB_CLOSE_FAILED' }
  $stage='REPORT'; $failureCode='REPORT_READ_FAILED'
  $bootCaptured=Copy-RecipeBoot -InputDirectory $inputDir -WorkDirectory $work -EvidenceDirectory $evidence
  $observedChildToken=Read-RecipeIdentity -InputDirectory $inputDir -WorkDirectory $work
  $candidate = Join-Path $work 'report.json'
  if (Test-Path $candidate) {
    if ((Get-Item $candidate).Length -gt 131072) { throw 'REPORT_TOO_LARGE' }
    Copy-Item $candidate (Join-Path $evidence 'report.json'); $reportCopied=$true
  } else {
    $firstFailure=New-RecipeDiagnostic -Stage 'REPORT' -FallbackCode 'REPORT_READ_FAILED'
  }
  @{schemaVersion=1;sourceSha=$sourceSha;lockSha256=$lockSha;runtimeSha256=$runtimeHash;electron=$electronVersion;
    osVersion=[Environment]::OSVersion.Version.ToString();imageVersion=$env:ImageVersion;imageOS=$env:ImageOS;
    testAccountCreated=$true;testAccountAdministrator=$false;closedEnvironmentNames=@($closedEnv.Keys | Sort-Object);
    childPid=$child.pid;childExitCode=$child.exitCode;timedOut=$child.timedOut;jobClosed=$child.jobClosed;bootCaptured=$bootCaptured;
    nativeOperations='NOT_TESTED';nativeReason='NO_RENDERER_NATIVE_INSTRUMENTATION_IN_AUTHORIZED_SCOPE'} |
    ConvertTo-Json -Depth 4 | Set-Content (Join-Path $evidence 'recipe.json') -Encoding utf8NoBOM
} catch {
  # No exception text, command line, credential or environment value enters the uploaded log.
  $scriptFailure=$true
  [Console]::Error.WriteLine('WIN_X4_RECIPE_INFRA_ERROR')
  try { if ($null -eq $firstFailure) { $firstFailure=New-RecipeDiagnostic -Stage $stage -Failure $_.Exception -FallbackCode $failureCode } }
  catch { $diagnosticImpossible=$true; [Console]::Error.WriteLine('WIN_X4_DIAGNOSTIC_UNAVAILABLE') }
} finally {
  # The existing cleanup actions and lookup below are unchanged; only capture an outer diagnostic.
  try {
  if ($null -ne $accountSid) {
    try {
      # The Job has already closed. Select a profile only by the SID created by this invocation.
      Get-CimInstance Win32_UserProfile | Where-Object { $_.SID -eq $accountSid } | Remove-CimInstance
      Remove-LocalUser -SID ([Security.Principal.SecurityIdentifier]::new($accountSid))
    } catch { $cleanupOk=$false }
  }
  if ($null -ne $password) { $password.Dispose() }
  try { if (Test-Path $root) { Remove-Item -LiteralPath $root -Recurse -Force } } catch { $cleanupOk=$false }
  @{schemaVersion=1;accountRemoved=($null -eq $accountSid -or -not (Get-LocalUser -SID ([Security.Principal.SecurityIdentifier]::new($accountSid)) -ErrorAction SilentlyContinue));
    recipeRootRemoved=(-not (Test-Path $root));cleanupSucceeded=$cleanupOk} | ConvertTo-Json | Set-Content (Join-Path $evidence 'cleanup.json') -Encoding utf8NoBOM
  $cleanupReceipt=Get-Content -LiteralPath (Join-Path $evidence 'cleanup.json') -Raw | ConvertFrom-Json
  $accountRemoved=$cleanupReceipt.accountRemoved -eq $true
  } catch { $cleanupOk=$false }
  if (-not $cleanupOk) {
    try {
      if ($null -eq $firstFailure) { $firstFailure=New-RecipeDiagnostic -Stage 'CLEANUP' -FallbackCode 'CLEANUP_FAILED' }
      else { $firstFailure | Add-Member -NotePropertyName cleanupFailed -NotePropertyValue $true }
    } catch { $diagnosticImpossible=$true; [Console]::Error.WriteLine('WIN_X4_DIAGNOSTIC_UNAVAILABLE') }
  }
}
if ($null -ne $firstFailure) {
  try { Write-RecipeDiagnostic -Directory $evidence -Diagnostic $firstFailure }
  catch { $diagnosticImpossible=$true; [Console]::Error.WriteLine('WIN_X4_DIAGNOSTIC_UNAVAILABLE') }
}
if ($null -ne $child -and $provisionedStandard) {
  # constructed only from native launcher results, the exact token schema and observed cleanup booleans.
  $pidMatches=$null -ne $observedChildToken -and $observedChildToken.pid -eq $child.pid
  $standardObserved=$pidMatches -and -not $observedChildToken.admin -and -not $observedChildToken.elevated -and $observedChildToken.integrity -eq 8192 -and $observedChildToken.inJob
  $status=if($standardObserved){'OBSERVED'}else{'INCOMPLETE'}
  $receipt=[ordered]@{protocol='project-os-standard-recipe/1';qualificationOnly=$true;recipe='Extensions';sourceSha=$sourceSha;lockSha256=$lockSha;runtimeSha256=$runtimeHash;
    observedPreparerAdmin=$true;provisionedAccountAdministrator=$false;launchedPid=$child.pid;observedChildToken=$observedChildToken;
    identity=@{pidMatchesLaunched=[bool]$pidMatches;parentCreationTimeCompared=$false};childExitCode=$child.exitCode;timedOut=$child.timedOut;jobClosed=$child.jobClosed;
    cleanupSucceeded=$cleanupOk;recipeRootRemoved=(-not (Test-Path $root));accountRemoved=[bool]$accountRemoved;status=$status}
  $json=$receipt | ConvertTo-Json -Depth 5 -Compress
  if ([Text.Encoding]::UTF8.GetByteCount($json) -gt 16384) { $diagnosticImpossible=$true }
  else { $json | Set-Content -LiteralPath (Join-Path $evidence 'standard-recipe.json') -Encoding utf8NoBOM }
  if (-not $standardObserved) { $scriptFailure=$true }
}
$exitCode=if($diagnosticImpossible -or -not $reportCopied -or -not $cleanupOk -or $scriptFailure){3}elseif($child.timedOut -or $child.exitCode -ne 0){2}else{0}
if($exitCode -eq 3){return [pscustomobject]@{ExitCode=3;EvidenceDirectory=$evidence;Repository=$repo}}
# Validate the report and the ordinary guards using the existing test runner. This must fail qualification while
# native operations are NOT_TESTED. The workflow uploads evidence with always(), without continue-on-error.
$stage='REPORT_VALIDATION'
$priorReport = [Environment]::GetEnvironmentVariable('POS_WIN_X4_REPORT_PATH')
try {
  $env:POS_WIN_X4_REPORT_PATH=Join-Path $evidence 'report.json'
  Push-Location $repo
  try { & node node_modules/vitest/vitest.mjs run tests/integration/windows-extension-qualification.test.ts --maxWorkers=1 | ForEach-Object { [Console]::Out.WriteLine($_) }; $testExit=$LASTEXITCODE }
  finally { Pop-Location }
} catch {
  try { Write-RecipeDiagnostic -Directory $evidence -Diagnostic (New-RecipeDiagnostic -Stage $stage -Failure $_.Exception -FallbackCode 'REPORT_VALIDATION_FAILED') }
  catch { [Console]::Error.WriteLine('WIN_X4_DIAGNOSTIC_UNAVAILABLE') }
  return [pscustomobject]@{ExitCode=3;EvidenceDirectory=$evidence;Repository=$repo}
} finally { [Environment]::SetEnvironmentVariable('POS_WIN_X4_REPORT_PATH',$priorReport) }
if ($child.timedOut -or $child.exitCode -ne 0 -or $testExit -ne 0) { return [pscustomobject]@{ExitCode=2;EvidenceDirectory=$evidence;Repository=$repo} }
return [pscustomobject]@{ExitCode=0;EvidenceDirectory=$evidence;Repository=$repo}

}
Export-ModuleMember -Function Invoke-StandardRecipe
