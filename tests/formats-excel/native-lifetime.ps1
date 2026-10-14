# REAL Windows-only smoke recipe for the lifetime helper, with synthetic Node children; does not start Excel.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$NodeExecutable,[Parameter(Mandatory=$true)][string]$EvidenceFile)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=$null;$lifetime=$null;$worker=$null;$status='NOT_TESTED';$code=3
try {
  if(-not $IsWindows -or -not [Environment]::Is64BitProcess){throw 'WINDOWS_REQUIRED'}
  if(Test-Path -LiteralPath $EvidenceFile){throw 'NEW_EVIDENCE_REQUIRED'}
  Add-Type -Path (Join-Path $PSScriptRoot '../../scripts/qualification/formats/excel-lifetime.cs')
  [ProjectOsExcelV1.Native]::CheckCurrentStandard()
  if(-not [IO.Path]::IsPathRooted($NodeExecutable)){throw 'EXPLICIT_NODE_REQUIRED'}
  $root=Join-Path ([IO.Path]::GetTempPath()) ('pos-excel-lifetime-'+[Guid]::NewGuid().ToString('N'))
  [void](New-Item -ItemType Directory -Path $root)
  $main=Join-Path $root 'child.cjs'
  $source=@'
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=process.argv[2],deadline=Date.now()+10000;
const t=setInterval(()=>{
  if(Date.now()>deadline)process.exit(3);
  if(!fs.existsSync(path.join(root,'start')))return;
  clearInterval(t);
  const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',env:{SystemRoot:process.env.SystemRoot,WINDIR:process.env.WINDIR}});
  child.on('spawn',()=>fs.writeFileSync(path.join(root,'ready'),JSON.stringify({pid:child.pid})));
  setInterval(()=>{},1000);
},25);
'@
  [IO.File]::WriteAllText($main,$source,[Text.UTF8Encoding]::new($false))
  $lifetime=[ProjectOsExcelV1.Lifetime]::new()
  $p=[Diagnostics.ProcessStartInfo]::new();$p.FileName=$NodeExecutable;$p.UseShellExecute=$false
  $p.ArgumentList.Add($main);$p.ArgumentList.Add($root)
  $worker=[Diagnostics.Process]::new();$worker.StartInfo=$p
  if(-not $worker.Start()){throw 'CHILD_FAILED'}
  [void]$worker.SafeHandle;$lifetime.AddWorker($worker)
  [IO.File]::WriteAllText((Join-Path $root 'start'),'go')
  $sw=[Diagnostics.Stopwatch]::StartNew()
  while(-not (Test-Path -LiteralPath (Join-Path $root 'ready'))){
    if($worker.HasExited -or $sw.ElapsedMilliseconds -gt 10000){throw 'CHILD_FAILED'}
    Start-Sleep -Milliseconds 25
  }
  if($lifetime.ActiveCount -lt 2){throw 'JOB_DID_NOT_OBSERVE_CHILDREN'}
  if(-not $lifetime.StopAndWait(5000) -or -not $lifetime.Empty -or -not $worker.WaitForExit(5000)){throw 'JOB_CLEANUP_FAILED'}
  $status='PASSED_LIFETIME_ONLY';$code=0
} catch {$status='FAILED'}
finally {
  if($null -ne $lifetime){try{[void]$lifetime.StopAndWait(5000)}catch{$status='FAILED';$code=3};$lifetime.Dispose()}
  if($null -ne $worker){try{[void][ProjectOsExcelV1.Native]::KillHeld($worker)}catch{$status='FAILED';$code=3};$worker.Dispose()}
  if($null -ne $root){Remove-Item -LiteralPath $root -Recurse -Force}
  $receipt=@{schema='project-os-excel-lifetime-smoke/1';status=$status;excelExecuted=$false;productWindowsQualified=$false}
  $bytes=[Text.UTF8Encoding]::new($false).GetBytes(($receipt|ConvertTo-Json -Compress)+"`n")
  $f=[IO.File]::Open($EvidenceFile,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
}
exit $code
