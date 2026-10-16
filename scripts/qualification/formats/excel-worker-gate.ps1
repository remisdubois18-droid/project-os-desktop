# Recette Excel/XLSB (FMT.recette-excel-vm) : échanges entre observateur et superviseur, avant l'activation COM et avant
# l'ouverture de tout classeur. JAMAIS exécuté à ce jour : relu seulement.
Set-StrictMode -Version Latest
function Read-Gate([string]$Path) {
  $item=Get-Item -LiteralPath $Path -Force
  if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $item.Length -gt 4096){throw 'SUPERVISOR_GATE_INVALID'}
  $stream=[IO.File]::Open($Path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
  try {
    if($stream.Length -le 0 -or $stream.Length -gt 4096){throw 'SUPERVISOR_GATE_INVALID'}
    $bytes=[byte[]]::new([int]$stream.Length);$stream.ReadExactly($bytes)
    $text=[Text.UTF8Encoding]::new($false,$true).GetString($bytes)
  } finally {$stream.Dispose()}
  $value=$text|ConvertFrom-Json
  if((($value|ConvertTo-Json -Compress -Depth 4)+"`n") -cne $text){throw 'SUPERVISOR_GATE_INVALID'}
  return $value
}
function Write-Gate([string]$Directory,[string]$Name,[object]$Value) {
  $text=($Value|ConvertTo-Json -Compress -Depth 4)+"`n"
  $path=Join-Path $Directory $Name;$temp=$path+'.pending'
  $bytes=[Text.UTF8Encoding]::new($false).GetBytes($text)
  $stream=[IO.File]::Open($temp,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
  [IO.File]::Move($temp,$path)
}
function Wait-ExcelSupervisor([string]$Directory) {
  $timer=[Diagnostics.Stopwatch]::StartNew();$path=Join-Path $Directory 'start.json'
  while(-not (Test-Path -LiteralPath $path)) {
    if($timer.ElapsedMilliseconds -ge 10000){throw 'SUPERVISOR_GATE_TIMEOUT'}
    Start-Sleep -Milliseconds 25
  }
  $value=Read-Gate $path
  if(((@($value.PSObject.Properties.Name)|Sort-Object) -join ',') -cne 'schema,token' -or $value.schema -ne 1 -or $value.token -notmatch '^[0-9a-f]{32}$'){throw 'SUPERVISOR_GATE_INVALID'}
  return [string]$value.token
}
function Register-ExcelInstance([string]$Directory,[string]$Token,[object]$Application) {
  Add-Type -Path (Join-Path $PSScriptRoot 'excel-lifetime.cs')
  $hwnd=[long]$Application.Hwnd
  $pair=[ProjectOsExcelV1.Native]::WindowIdentity($hwnd).Split(':')
  $pidValue=[long]$pair[0];$created=$pair[1]
  Write-Gate $Directory 'excel.json' ([ordered]@{schema=1;token=$Token;hwnd=[string]$hwnd;pid=$pidValue;created=$created})
  $path=Join-Path $Directory 'accepted.json';$timer=[Diagnostics.Stopwatch]::StartNew()
  while(-not (Test-Path -LiteralPath $path)) {
    if($timer.ElapsedMilliseconds -ge 10000){throw 'SUPERVISOR_IDENTITY_TIMEOUT'}
    Start-Sleep -Milliseconds 25
  }
  $ack=Read-Gate $path
  if(((@($ack.PSObject.Properties.Name)|Sort-Object) -join ',') -cne 'created,pid,schema,token' -or $ack.schema -ne 1 -or
    $ack.token -cne $Token -or $ack.pid -ne $pidValue -or $ack.created -cne $created){throw 'SUPERVISOR_IDENTITY_INVALID'}
}
