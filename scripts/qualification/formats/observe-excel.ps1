# Recette Excel/XLSB (FMT.recette-excel-vm, décision 12B) : observateur lancé par supervise-excel.ps1 seulement, dans
# une session Windows INTERACTIVE jetable où un Excel sous licence est déjà installé. Ce n'est ni un service Office côté
# serveur, ni un convertisseur de production, ni le lanceur du compte standard. JAMAIS exécuté à ce jour (ni Windows, ni
# Excel) : relu seulement.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$PreparedDirectory,
  [Parameter(Mandatory=$true)][string]$EvidenceFile,
  [Parameter(Mandatory=$true)][string]$NodeExecutable,
  [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-f]{64}$')][string]$ManifestSha256,
  [Parameter(Mandatory=$true)][string]$SupervisorDirectory,
  [switch]$DisposableSessionConfirmed
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$exitCode=3
$excel=$null; $workbooks=$null; $functions=$null; $book=$null
$manifestStream=$null
$locked=[Collections.Generic.List[IO.FileStream]]::new()
$results=[Collections.Generic.List[object]]::new()
$report=$null; $cleanupSucceeded=$true; $instanceApproved=$false
function Release-Com([object]$Value) {
  if ($null -ne $Value -and [Runtime.InteropServices.Marshal]::IsComObject($Value)) {
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($Value)
  }
}
function Stream-Hash([IO.FileStream]$Stream) {
  $Stream.Position=0; $algorithm=[Security.Cryptography.SHA256]::Create()
  try { return [Convert]::ToHexString($algorithm.ComputeHash($Stream)).ToLowerInvariant() }
  finally { $algorithm.Dispose(); $Stream.Position=0 }
}
function Assert-OrdinaryPath([string]$Path,[bool]$Directory) {
  $entry=Get-Item -LiteralPath $Path -Force
  if (($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $entry.PSIsContainer -ne $Directory) { throw 'INPUT_INVALID' }
  $parent=if($Directory){$entry.Parent}else{$entry.Directory}
  while($null -ne $parent) {
    if (($parent.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'INPUT_INVALID' }
    $parent=$parent.Parent
  }
}
try {
  # Le superviseur (processus distinct) doit détenir ce processus dans son Job avant toute création d'Excel.
  . (Join-Path $PSScriptRoot 'excel-worker-gate.ps1')
  $supervisorToken=Wait-ExcelSupervisor ([IO.Path]::GetFullPath($SupervisorDirectory))
  $prepared=[IO.Path]::GetFullPath($PreparedDirectory)
  $output=[IO.Path]::GetFullPath($EvidenceFile)
  if (Test-Path -LiteralPath $output) { throw 'NEW_EVIDENCE_REQUIRED' }
  if (-not [IO.Path]::IsPathRooted($NodeExecutable)) { throw 'EXPLICIT_NODE_REQUIRED' }
  Assert-OrdinaryPath $NodeExecutable $false
  foreach($name in @('NODE_OPTIONS','NODE_PATH','ELECTRON_RUN_AS_NODE')) {
    if (-not [string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($name))) { throw 'CLOSED_NODE_ENVIRONMENT_REQUIRED' }
  }
  Assert-OrdinaryPath $prepared $true
  $manifestPath=Join-Path $prepared 'manifest.json'; Assert-OrdinaryPath $manifestPath $false
  $manifestStream=[IO.File]::Open($manifestPath,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
  if ($manifestStream.Length -gt 16384 -or (Stream-Hash $manifestStream) -cne $ManifestSha256) { throw 'INPUT_INVALID' }
  # Le validateur commun contrôle noms des cas, identités des sources, tailles et empreintes. Il ne lance pas Excel.
  $preflight=& $NodeExecutable (Join-Path $PSScriptRoot 'verify-excel.mjs') --prepared $prepared --manifest-sha $ManifestSha256
  if ($LASTEXITCODE -ne 0) { throw 'INPUT_INVALID' }
  $manifest=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
  $report=[ordered]@{schema='project-os-excel-observation/1';sourceSha=$manifest.sourceSha;manifestSha256=$ManifestSha256;
    status='FAILED';reason='INPUT_INVALID';excelVersion=$null;excelBuild=$null;results=@();cleanupSucceeded=$true;policy=$null}
  # Chaque flux interdit écriture, suppression et renommage pendant qu'Excel ouvre en lecture seule ce même fichier.
  foreach($item in $manifest.cases) {
    $path=Join-Path $prepared $item.file; Assert-OrdinaryPath $path $false
    $stream=[IO.File]::Open($path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
    $locked.Add($stream)
    if ($stream.Length -ne $item.bytes -or (Stream-Hash $stream) -cne $item.sha256) { throw 'INPUT_INVALID' }
  }
  if (-not $IsWindows) { $report.status='UNAVAILABLE';$report.reason='WINDOWS_REQUIRED';$exitCode=2 }
  elseif (-not $DisposableSessionConfirmed) { $report.status='UNAVAILABLE';$report.reason='DISPOSABLE_SESSION_REQUIRED';$exitCode=2 }
  elseif (-not [Environment]::UserInteractive) { $report.status='UNAVAILABLE';$report.reason='INTERACTIVE_DESKTOP_REQUIRED';$exitCode=2 }
  elseif ($null -eq [type]::GetTypeFromProgID('Excel.Application',$false)) { $report.status='UNAVAILABLE';$report.reason='EXCEL_NOT_INSTALLED';$exitCode=2 }
  else {
    $report.reason='EXCEL_READ_FAILED'
    # Notre propre instance : jamais de rattachement par GetActiveObject, jamais de fin de processus par nom ou PID.
    Write-Gate $SupervisorDirectory 'activation.json' ([ordered]@{schema=1;token=$supervisorToken})
    $excel=New-Object -ComObject Excel.Application
    # Instance contenant déjà un classeur : refusée AVANT tout enregistrement, réglage ou Quit.
    $existingBooks=$null
    try{$existingBooks=$excel.Workbooks;if($existingBooks.Count -ne 0){throw 'EXCEL_INSTANCE_NOT_EMPTY'}}
    finally{Release-Com $existingBooks}
    # Aucun classeur ouvert avant que le superviseur ait vérifié et retenu le handle natif de cette instance précise.
    Register-ExcelInstance $SupervisorDirectory $supervisorToken $excel
    $instanceApproved=$true
    $excel.Visible=$false; $excel.DisplayAlerts=$false; $excel.EnableEvents=$false
    $excel.AskToUpdateLinks=$false; $excel.IgnoreRemoteRequests=$true
    $excel.AutomationSecurity=3 # msoAutomationSecurityForceDisable ; pas une défense contre toute macro Excel 4.
    $report.excelVersion=[string]$excel.Version; $report.excelBuild=[string]$excel.Build
    $workbooks=$excel.Workbooks; $functions=$excel.WorksheetFunction
    for($index=0;$index -lt $manifest.cases.Count;$index++) {
      $item=$manifest.cases[$index]; $path=Join-Path $prepared $item.file
      $excel.AutomationSecurity=3
      $report.policy=[ordered]@{macroSecurity=[int]$excel.AutomationSecurity;eventsEnabled=[bool]$excel.EnableEvents;
        updateLinksArgument=0;ignoreRemoteRequests=[bool]$excel.IgnoreRemoteRequests}
      if($report.policy.macroSecurity -ne 3 -or $report.policy.eventsEnabled -or -not $report.policy.ignoreRemoteRequests){throw 'EXCEL_READ_FAILED'}
      $missing=[Type]::Missing
      # UpdateLinks=0, ReadOnly=true, aucune demande de mot de passe, pas de MRU, ni réparation ni RefreshAll.
      $book=$workbooks.Open($path,0,$true,$missing,'NO_PASSWORD_FOR_SYNTHETIC_INPUT','NO_PASSWORD_FOR_SYNTHETIC_INPUT',$true,$missing,$missing,$false,$false,$missing,$false,$false,0)
      $sheets=$null; $allSheets=$null; $connections=$null; $names=$null
      try {
        $sheets=$book.Worksheets; $allSheets=$book.Sheets; $connections=$book.Connections; $names=$book.Names
        if ($sheets.Count -ne 2 -or $allSheets.Count -ne 2 -or -not $book.ReadOnly -or [int]$book.FileFormat -ne 50) { throw 'EXCEL_READ_FAILED' }
        $snapshots=[Collections.Generic.List[object]]::new()
        for($s=1;$s -le 2;$s++) {
          $sheet=$null; $used=$null; $rows=$null; $columns=$null; $cellCollection=$null
          try {
            $sheet=$sheets.Item($s); $used=$sheet.UsedRange; $rows=$used.Rows; $columns=$used.Columns
            if($rows.Count -gt 5 -or $columns.Count -gt 4 -or $used.Row -ne 1 -or $used.Column -ne 1){throw 'EXCEL_READ_FAILED'}
            $range=[string]$used.Address($false,$false,1,$false)
            $visibility=switch([int]$sheet.Visible){-1{'visible'} 0{'hidden'} 2{'veryHidden'} default{throw 'EXCEL_READ_FAILED'}}
            $cellCollection=$sheet.Cells
            $cells=[Collections.Generic.List[object]]::new(); $merges=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
            $height=if($s -eq 1){5}else{3};$width=if($s -eq 1){4}else{1}
            for($r=1;$r -le $height;$r++){for($c=1;$c -le $width;$c++){
              $cell=$null;$area=$null
              try {
                $cell=$cellCollection.Item($r,$c);$value=$cell.Value2
                # Cellule vide : Value2 rend Empty (VT_EMPTY, $null dans PowerShell) ; une chaîne vide rend "" et reste du
                # texte (cellule A2 de l'oracle). WorksheetFunction n'a PAS de méthode IsBlank (absente de la liste des
                # membres de la documentation Microsoft) : son appel levait une exception au premier relevé, donc
                # EXCEL_READ_FAILED. CountA (qui compte "" mais pas une cellule vide) doit concorder, sinon lecture refusée.
                $empty=($null -eq $value)
                if($empty -ne ([double]$functions.CountA($cell) -eq 0)){throw 'EXCEL_READ_FAILED'}
                if($empty){$kind='blank';$value=$null}
                elseif($functions.IsText($cell)){$kind='text';$value=[string]$value}
                elseif($functions.IsLogical($cell)){$kind='boolean';$value=[bool]$value}
                elseif($functions.IsNumber($cell)){$kind='number';$value=[double]$value}
                else{throw 'EXCEL_READ_FAILED'}
                $cells.Add([ordered]@{address=[string]$cell.Address($false,$false,1,$false);kind=$kind;value=$value;
                  hasFormula=[bool]$cell.HasFormula;numberFormat=[string]$cell.NumberFormat})
                if($cell.MergeCells){$area=$cell.MergeArea;[void]$merges.Add([string]$area.Address($false,$false,1,$false))}
              } finally {Release-Com $area;Release-Com $cell}
            }}
            $snapshots.Add([ordered]@{name=[string]$sheet.Name;visibility=$visibility;usedRange=$range;merges=@($merges | Sort-Object);cells=$cells.ToArray()})
          } finally {Release-Com $cellCollection;Release-Com $columns;Release-Com $rows;Release-Com $used;Release-Com $sheet}
        }
        $linkCount=0
        foreach($kind in @(1,2)){$links=$book.LinkSources($kind);if($null -ne $links){$linkCount+=@($links).Count}}
        $row=[ordered]@{id=$item.id;inputSha256=(Stream-Hash $locked[$index]);afterSha256=$null;
          readOnly=[bool]$book.ReadOnly;hasVbaProject=[bool]$book.HasVBProject;connectionCount=[int]$connections.Count;
          linkCount=$linkCount;nameCount=[int]$names.Count;sheetCount=[int]$allSheets.Count;fileFormat=[int]$book.FileFormat;
          workbook=[ordered]@{date1904=[bool]$book.Date1904;sheets=$snapshots.ToArray()}}
      } finally {Release-Com $names;Release-Com $connections;Release-Com $allSheets;Release-Com $sheets}
      $book.Close($false);Release-Com $book;$book=$null
      $row.afterSha256=Stream-Hash $locked[$index];$results.Add($row)
    }
    $report.status='OBSERVED';$report.reason=$null;$exitCode=0
  }
} catch {
  # Ni texte d'erreur COM, ni secret, ni contenu du document, ni chemin dans le diagnostic.
  [Console]::Error.WriteLine('FORMAT_EXCEL_OBSERVATION_FAILED')
  if($null -ne $report){$report.status='FAILED'}
  $exitCode=3
} finally {
  if($null -ne $book){try{$book.Close($false)}catch{$cleanupSucceeded=$false};try{Release-Com $book}catch{$cleanupSucceeded=$false}}
  foreach($value in @($functions,$workbooks)){try{Release-Com $value}catch{$cleanupSucceeded=$false}}
  if($null -ne $excel){
    # Une instance COM refusée ou non identifiée ne reçoit JAMAIS Quit de cet observateur.
    if($instanceApproved){try{$excel.Quit()}catch{$cleanupSucceeded=$false}}
    else{$cleanupSucceeded=$false}
    try{Release-Com $excel}catch{$cleanupSucceeded=$false}
  }
  foreach($stream in $locked){try{$stream.Dispose()}catch{$cleanupSucceeded=$false}}
  if($null -ne $manifestStream){$manifestStream.Dispose()}
  if($null -ne $report){
    $report.results=$results.ToArray();$report.cleanupSucceeded=$cleanupSucceeded
    if(-not $cleanupSucceeded){$report.status='FAILED';$report.reason='CLEANUP_FAILED';$exitCode=3}
    try {
      $bytes=[Text.UTF8Encoding]::new($false).GetBytes(($report | ConvertTo-Json -Depth 10 -Compress)+"`n")
      if($bytes.Length -gt 131072){throw 'EVIDENCE_TOO_LARGE'}
      $file=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
      try{$file.Write($bytes,0,$bytes.Length)}finally{$file.Dispose()}
    } catch {[Console]::Error.WriteLine('FORMAT_EXCEL_EVIDENCE_WRITE_FAILED');$exitCode=3}
  }
}
# Une observation réussie signifie seulement que les lectures ont abouti : la comparaison est une commande DISTINCTE et
# obligatoire. Même concordante, elle n'atteste ni le compte standard ni une qualification Windows ou de l'interface.
exit $exitCode
