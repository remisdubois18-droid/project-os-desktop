# Recette Excel/XLSB (FMT.recette-excel-vm, décision 12B) : superviseur de qualification seulement. Aucune installation
# d'Office, aucune modification du registre, aucune fin de processus par son nom. À lancer dans un compte STANDARD
# interactif dédié ; il ne confère aucun droit d'automatisation d'Office. JAMAIS exécuté à ce jour : relu seulement.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$PreparedDirectory,
  [Parameter(Mandatory=$true)][string]$EvidenceDirectory,
  [Parameter(Mandatory=$true)][string]$NodeExecutable,
  [Parameter(Mandatory=$true)][string]$ExcelExecutable,
  [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-f]{64}$')][string]$ExcelSha256,
  [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-f]{64}$')][string]$ManifestSha256,
  [ValidateRange(10,300)][int]$TimeoutSeconds=120,
  [switch]$DisposableSessionConfirmed,
  [switch]$OfficeUseAuthorized
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$excelFileLock=$null;$worker=$null;$lifetime=$null;$outDrain=$null;$errDrain=$null;$evidence=$null
$activationAttempted=$false;$tracked=$false;$stopOk=$false;$exitCode=3
$workerExited=$false;$excelExited=$false;$jobEmpty=$false;$jobClosed=$false;$unknownExcel=$true
$state='PRECHECK';$identity=$null;$clock=$null;$workerCode=$null;$outputHash=$null
$result=[ordered]@{schema='project-os-excel-supervision/1';manifestSha256=$ManifestSha256;
  status='FAILED';reason='PRECHECK_FAILED';excelExecutableSha256=$null;timeoutSeconds=$TimeoutSeconds;timedOut=$false;
  workerExitCode=$null;activationAttempted=$false;excelIdentityVerified=$false;excelAssignedToJob=$false;excelPid=$null;excelCreationTime=$null;
  workerExited=$false;excelExited=$false;jobEmpty=$false;jobClosed=$false;untrackedActivationPossible=$false;
  unexpectedExcelPresent=$true;cleanupSucceeded=$false;observationSha256=$null;
  windowsExecuted=$false;productWindowsQualified=$false}
function Assert-LocalOrdinary([string]$Path,[bool]$Directory) {
  $full=[IO.Path]::GetFullPath($Path)
  if($full -notmatch '^[A-Za-z]:\\'){throw 'LOCAL_DRIVE_REQUIRED'}
  $entry=Get-Item -LiteralPath $full -Force
  if($entry.PSIsContainer -ne $Directory){throw 'ORDINARY_PATH_REQUIRED'}
  while($null -ne $entry){
    if(($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'ORDINARY_PATH_REQUIRED'}
    $entry=if($entry.PSIsContainer){$entry.Parent}else{$entry.Directory}
  }
}
function Write-NewJson([string]$Path,[object]$Value) {
  $bytes=[Text.UTF8Encoding]::new($false).GetBytes(($Value|ConvertTo-Json -Compress -Depth 8)+"`n")
  if($bytes.Length -gt 16384){throw 'RECEIPT_TOO_LARGE'}
  $temporary=$Path+'.pending'
  $stream=[IO.File]::Open($temporary,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
  [IO.File]::Move($temporary,$Path)
}
function Read-Handshake([string]$Path) {
  Assert-LocalOrdinary $Path $false
  $stream=[IO.File]::Open($Path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
  try {
    if($stream.Length -le 0 -or $stream.Length -gt 4096){throw 'HANDSHAKE_INVALID'}
    $bytes=[byte[]]::new([int]$stream.Length);$stream.ReadExactly($bytes)
    $text=[Text.UTF8Encoding]::new($false,$true).GetString($bytes)
    $value=$text|ConvertFrom-Json
    if((($value|ConvertTo-Json -Compress -Depth 4)+"`n") -cne $text){throw 'HANDSHAKE_NONCANONICAL'}
    return $value
  } finally {$stream.Dispose()}
}
function Excel-Present([int]$Session) {
  # Détection seulement, jamais de fin de processus : une instance étrangère fait échouer la recette, par prudence.
  foreach($p in [Diagnostics.Process]::GetProcessesByName('EXCEL')) {
    try {if($p.SessionId -eq $Session){return $true}}finally{$p.Dispose()}
  }
  return $false
}
try {
  if($PSVersionTable.PSVersion -lt [version]'7.4'){throw 'POWERSHELL_74_REQUIRED'}
  if(-not $IsWindows -or -not [Environment]::Is64BitProcess){throw 'WINDOWS_REQUIRED'}
  if(-not $DisposableSessionConfirmed -or -not $OfficeUseAuthorized){throw 'EXPLICIT_RECIPE_RIGHTS_REQUIRED'}
  if(-not [Environment]::UserInteractive){throw 'INTERACTIVE_DESKTOP_REQUIRED'}
  $prepared=[IO.Path]::GetFullPath($PreparedDirectory);Assert-LocalOrdinary $prepared $true
  $output=[IO.Path]::GetFullPath($EvidenceDirectory)
  Assert-LocalOrdinary ([IO.Path]::GetDirectoryName($output)) $true
  if(Test-Path -LiteralPath $output){throw 'NEW_EVIDENCE_REQUIRED'}
  foreach($path in @($NodeExecutable,$ExcelExecutable,(Join-Path $PSHOME 'pwsh.exe'))){Assert-LocalOrdinary $path $false}
  if([IO.Path]::GetFileName($ExcelExecutable) -ine 'EXCEL.EXE'){throw 'EXCEL_PIN_MISMATCH'}
  # Exécutable exact gardé ouvert en lecture pendant l'observation : une mise à jour ne peut pas en changer les octets.
  $excelFileLock=[IO.File]::Open($ExcelExecutable,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
  $algorithm=[Security.Cryptography.SHA256]::Create()
  try{$actualExcelHash=[Convert]::ToHexString($algorithm.ComputeHash($excelFileLock)).ToLowerInvariant()}
  finally{$algorithm.Dispose()}
  if($actualExcelHash -cne $ExcelSha256){throw 'EXCEL_PIN_MISMATCH'}
  $result.excelExecutableSha256=$actualExcelHash
  Add-Type -Path (Join-Path $PSScriptRoot 'excel-lifetime.cs')
  [ProjectOsExcelV1.Native]::CheckCurrentStandard()
  $session=[Diagnostics.Process]::GetCurrentProcess().SessionId
  if(Excel-Present $session){throw 'EXCEL_ALREADY_OPEN'}
  [void](New-Item -ItemType Directory -Path $output -ErrorAction Stop);$evidence=$output
  # Échanges privés à la session. Le code d'essai du même compte est de confiance : cette ACL n'est pas un bac à sable.
  $acl=[Security.AccessControl.DirectorySecurity]::new();$acl.SetAccessRuleProtection($true,$false)
  foreach($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value,'S-1-5-18')) {
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
      [Security.Principal.SecurityIdentifier]::new($sid),'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
  }
  Set-Acl -LiteralPath $evidence -AclObject $acl
  $control=Join-Path $evidence 'control';[void][IO.Directory]::CreateDirectory($control)
  $token=[Guid]::NewGuid().ToString('N')
  $lifetime=[ProjectOsExcelV1.Lifetime]::new()
  $info=[Diagnostics.ProcessStartInfo]::new();$info.FileName=Join-Path $PSHOME 'pwsh.exe'
  $info.UseShellExecute=$false;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true
  $info.WorkingDirectory=$control;$info.Environment.Clear()
  foreach($name in @('SystemRoot','WINDIR','SystemDrive','COMSPEC','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','USERNAME','USERDOMAIN','PATHEXT')) {
    $value=[Environment]::GetEnvironmentVariable($name);if($null -ne $value){$info.Environment[$name]=$value}
  }
  $info.Environment['PATH']=Join-Path ([Environment]::GetFolderPath('Windows')) 'System32'
  $info.Environment['PSModulePath']=Join-Path $PSHOME 'Modules'
  foreach($argument in @('-NoLogo','-NoProfile','-NonInteractive','-STA','-File',(Join-Path $PSScriptRoot 'observe-excel.ps1'),
    '-PreparedDirectory',$prepared,'-EvidenceFile',(Join-Path $evidence 'observation.json'),
    '-NodeExecutable',$NodeExecutable,'-ManifestSha256',$ManifestSha256,'-SupervisorDirectory',$control,'-DisposableSessionConfirmed')) {
    $info.ArgumentList.Add($argument)
  }
  $state='WORKER_START';$clock=[Diagnostics.Stopwatch]::StartNew()
  $worker=[Diagnostics.Process]::new();$worker.StartInfo=$info
  if(-not $worker.Start()){throw 'WORKER_START_FAILED'}
  # L'observateur attend un signal AVANT toute activation COM. Un échec de rattachement au Job n'autorise jamais Excel.
  [void]$worker.SafeHandle;$earliest=$worker.StartTime.ToUniversalTime().ToFileTimeUtc()
  $lifetime.AddWorker($worker)
  $outDrain=[ProjectOsExcelV1.BoundedDrain]::new($worker.StandardOutput.BaseStream)
  $errDrain=[ProjectOsExcelV1.BoundedDrain]::new($worker.StandardError.BaseStream)
  Write-NewJson (Join-Path $control 'start.json') ([ordered]@{schema=1;token=$token})
  $state='OBSERVATION';$result.windowsExecuted=$true
  while($clock.ElapsedMilliseconds -lt ($TimeoutSeconds*1000)) {
    if($outDrain.Bytes -gt 131072 -or $errDrain.Bytes -gt 131072){throw 'CHILD_OUTPUT_LIMIT'}
    $activationAttempted=Test-Path -LiteralPath (Join-Path $control 'activation.json')
    if(-not $tracked -and (Test-Path -LiteralPath (Join-Path $control 'excel.json'))) {
      $identity=Read-Handshake (Join-Path $control 'excel.json')
      $names=@($identity.PSObject.Properties.Name)|Sort-Object
      if(($names -join ',') -cne 'created,hwnd,pid,schema,token' -or ($identity.schema -isnot [long] -and $identity.schema -isnot [int]) -or $identity.schema -ne 1 -or
        $identity.token -cne $token -or ($identity.pid -isnot [long] -and $identity.pid -isnot [int])){throw 'IDENTITY_INVALID'}
      if($identity.pid -lt 1 -or $identity.pid -gt [uint32]::MaxValue -or ($identity.created -isnot [string]) -or ($identity.hwnd -isnot [string]) -or $identity.created -notmatch '^[1-9][0-9]{0,18}$' -or
        $identity.hwnd -notmatch '^[1-9][0-9]{0,18}$'){throw 'IDENTITY_INVALID'}
      $state='IDENTITY'
      $lifetime.BindExcel([long]$identity.hwnd,[uint32]$identity.pid,[long]$identity.created,$earliest,$ExcelExecutable)
      $tracked=$true
      Write-NewJson (Join-Path $control 'accepted.json') ([ordered]@{schema=1;token=$token;pid=$identity.pid;created=$identity.created})
      $state='OBSERVATION'
    }
    if($worker.HasExited){$workerCode=$worker.ExitCode;break}
    Start-Sleep -Milliseconds 50
  }
  if(-not $worker.HasExited){$result.timedOut=$true;throw 'OBSERVATION_TIMEOUT'}
  if(-not $tracked -or $workerCode -ne 0){throw 'OBSERVATION_FAILED'}
  # Délai de grâce après le retour de Quit : aucun appel COM bloquant n'a lieu dans ce superviseur.
  $grace=[Diagnostics.Stopwatch]::StartNew()
  while(-not $lifetime.ExcelExited -and $grace.ElapsedMilliseconds -lt 5000 -and $clock.ElapsedMilliseconds -lt ($TimeoutSeconds*1000)){Start-Sleep -Milliseconds 25}
  if(-not $lifetime.ExcelExited){throw 'EXCEL_DID_NOT_EXIT'}
  $observation=Join-Path $evidence 'observation.json';Assert-LocalOrdinary $observation $false
  if((Get-Item -LiteralPath $observation).Length -gt 131072){throw 'OBSERVATION_TOO_LARGE'}
  $outputHash=(Get-FileHash -LiteralPath $observation -Algorithm SHA256).Hash.ToLowerInvariant()
  $result.status='OBSERVATION_COMPLETE';$result.reason=$null;$exitCode=0
} catch {
  # Étapes énumérées seulement : jamais de message d'exception, d'argument, de chemin, de handle ni d'environnement.
  $result.status='FAILED';$result.reason=switch($state){'PRECHECK'{'PRECHECK_FAILED'} 'IDENTITY'{'IDENTITY_FAILED'}
    'WORKER_START'{'WORKER_START_FAILED'} default{if($result.timedOut){'TIMEOUT'}else{'OBSERVATION_FAILED'}}}
  $exitCode=3
} finally {
  try {
    if($null -ne $lifetime){
      $stopOk=$lifetime.StopAndWait(5000);$jobEmpty=$lifetime.Empty
      $tracked=$lifetime.ExcelIdentified;$result.excelAssignedToJob=$lifetime.ExcelAssigned;$excelExited=$lifetime.ExcelExited
      if($tracked){$result.excelPid=[long]$lifetime.ExcelPid;$result.excelCreationTime=[string]$lifetime.ExcelCreation}
    }
    if($null -ne $outDrain -and -not $outDrain.Done.Wait(500)){$stopOk=$false}
    if($null -ne $errDrain -and -not $errDrain.Done.Wait(500)){$stopOk=$false}
    if(($null -ne $outDrain -and $outDrain.Bytes -gt 131072) -or ($null -ne $errDrain -and $errDrain.Bytes -gt 131072)) {
      $result.status='FAILED';$result.reason='OBSERVATION_FAILED';$exitCode=3
    }
    if($null -ne $worker){$workerExited=[ProjectOsExcelV1.Native]::KillHeld($worker);if($workerExited){$workerCode=$worker.ExitCode}}
    if($null -ne $lifetime){$lifetime.Dispose();$jobClosed=$lifetime.Closed}
    if($null -ne $evidence){
      $activationAttempted=Test-Path -LiteralPath (Join-Path $evidence 'control/activation.json')
      $unknownExcel=Excel-Present ([Diagnostics.Process]::GetCurrentProcess().SessionId)
    }
  } catch {$stopOk=$false}
  finally {
    if($null -ne $lifetime){try{$lifetime.Dispose();$jobClosed=$lifetime.Closed}catch{$stopOk=$false}}
    if($null -ne $worker){$worker.Dispose()}
    if($null -ne $excelFileLock){$excelFileLock.Dispose()}
  }
  $uncertain=$activationAttempted -and -not $tracked
  $cleanup=$stopOk -and $workerExited -and $jobEmpty -and $jobClosed -and -not $uncertain -and -not $unknownExcel -and (-not $tracked -or $excelExited)
  $result.workerExitCode=$workerCode;$result.activationAttempted=$activationAttempted
  $result.excelIdentityVerified=$tracked;$result.workerExited=$workerExited;$result.excelExited=$excelExited
  $result.jobEmpty=$jobEmpty;$result.jobClosed=$jobClosed;$result.untrackedActivationPossible=$uncertain
  $result.unexpectedExcelPresent=$unknownExcel;$result.cleanupSucceeded=[bool]$cleanup;$result.observationSha256=$outputHash
  if(-not $cleanup -and $null -ne $worker){$result.status='FAILED';$result.reason='CLEANUP_UNPROVEN';$exitCode=3}
  if($null -ne $evidence){
    try{Write-NewJson (Join-Path $evidence 'supervision.json') $result}
    catch{$exitCode=3;[Console]::Error.WriteLine('EXCEL_SUPERVISION_RECEIPT_FAILED')}
  }
}
if($null -eq $evidence){[Console]::Out.WriteLine(($result|ConvertTo-Json -Compress -Depth 8))}
if($exitCode -ne 0){[Console]::Error.WriteLine('EXCEL_SUPERVISION_FAILED')}
# Code 0 = observation et nettoyage suivi seulement. verify-supervised-excel.mjs doit AUSSI comparer le contenu.
exit $exitCode
