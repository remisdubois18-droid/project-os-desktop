# Installation arrêtée en pleine copie, et durée sans programme (vrais 0.10.11 puis 0.10.12).
. "$PSScriptRoot/commun.ps1"
$Exe = Join-Path $ParCompte 'Project OS.exe'; $Asar = Join-Path $ParCompte 'resources\app.asar'
function AttendreAbsence($p) { $t = [Diagnostics.Stopwatch]::StartNew(); while ((Test-Path -LiteralPath $Exe) -and -not $p.HasExited -and $t.Elapsed.TotalSeconds -lt 200) { Start-Sleep -Milliseconds 20 }; $t.Elapsed.TotalSeconds }
Scenario 'C1 durée sans programme pendant une mise à jour' {
  Poser $V10 '/S /currentuser'
  $p = Start-Process $V11 -ArgumentList '/S /currentuser' -PassThru; $null = $p.Handle
  $a = AttendreAbsence $p; $t = [Diagnostics.Stopwatch]::StartNew()
  while (-not (Test-Path -LiteralPath $Exe) -and -not $p.HasExited) { Start-Sleep -Milliseconds 20 }; $b = $t.Elapsed.TotalSeconds
  $p.WaitForExit(); Dire ("  MESURE : version en place retirée après {0:n1} s ; programme absent {1:n1} s ; fin {2:n1} s après le retrait ; code {3}" -f $a, $b, $t.Elapsed.TotalSeconds, $p.ExitCode)
}
Scenario 'C2 installateur arrêté pendant la copie' {
  Poser $V10 '/S /currentuser'
  $p = Start-Process $V11 -ArgumentList '/S /currentuser' -PassThru; $null = $p.Handle
  $null = AttendreAbsence $p; Start-Sleep -Milliseconds 700; $p | Stop-Process -Force; Start-Sleep 2
  Etat 'après l''arrêt'; Traces 'après l''arrêt'
  Verifier 'un programme complet est là' ((Test-Path -LiteralPath $Exe) -and (Test-Path -LiteralPath $Asar))
  Verifier 'encore dans la liste des applications' ([bool](Inscrit))
  Poser $V11 '/S /currentuser'; Verifier 'une seconde installation répare' ((VersionDe $ParCompte) -like '0.10.12*'); Etat 'réparée'
}
Bilan
