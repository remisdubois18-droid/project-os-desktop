# 0.10.12 réellement remise, puis 0.10.13 de la branche (données d'essai, machine jetable).
. "$PSScriptRoot/commun.ps1"
$V13 = $V12; $V12 = $V11 # noms de commun.ps1 : $V11 = 0.10.12 remise, $V12 = 0.10.13
$o = Get-CimInstance Win32_OperatingSystem; Dire "machine : $($o.Caption) $($o.Version) $($env:PROCESSOR_ARCHITECTURE)"
$CleRun = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; $CleOk = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
$Reglages = Join-Path $env:APPDATA 'Project OS\settings.json'
$Exe = Join-Path $ParCompte 'Project OS.exe'; $Neuf = Join-Path $ParCompte '~pos-neuf'; $Range = Join-Path $ParCompte '~pos-avant'
function EnReg { $r = (Get-ItemProperty $CleRun -EA SilentlyContinue).'Project OS'; $a = (Get-ItemProperty $CleOk -EA SilentlyContinue).'Project OS'; Dire "  Run = [$r] ; approbation = [$(if ($a) { ($a | ForEach-Object { '{0:X2}' -f $_ }) -join ' ' })]"; [pscustomobject]@{ Run = $r; Ok = $a } }
function Regler([bool]$v) { $s = if (Test-Path $Reglages) { Get-Content $Reglages -Raw | ConvertFrom-Json -AsHashtable } else { @{ version = 1 } }; $s['backgroundMode'] = $v; [IO.File]::WriteAllText($Reglages, ($s | ConvertTo-Json -Depth 20)) }
function Desactiver { if (-not (Test-Path $CleOk)) { New-Item $CleOk -Force | Out-Null }; New-ItemProperty $CleOk -Name 'Project OS' -PropertyType Binary -Force -Value ([byte[]](3, 0, 0, 0) + [BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc())) | Out-Null }
function Reste([string]$d = $ParCompte) { @(Get-ChildItem -LiteralPath $d -Directory -Filter '~pos-*' -EA SilentlyContinue).Count }
function SansNeuf([string]$e) { ($e.Split("`n") | Where-Object { $_ -notlike '\~pos-neuf\*' }) -join "`n" }
function Jusqu([scriptblock]$c, $p, [int]$sec = 200) { $t = [Diagnostics.Stopwatch]::StartNew(); while (-not (& $c) -and -not $p.HasExited -and $t.Elapsed.TotalSeconds -lt $sec) { Start-Sleep -Milliseconds 5 }; $t.Elapsed.TotalSeconds }

Scenario 'R1 démarrage avec Windows : choix faits en 0.10.12, respectés en 0.10.13' {
  Poser $V12 '/S /currentuser'; OuvrirAppli $ParCompte 90; $r = EnReg
  Verifier '0.10.12 inscrite' ("$($r.Run)" -like '*--background*')
  FermerAppli; Desactiver
  Poser $V13 '/S /currentuser'; $r = EnReg; Verifier 'désactivation gardée par la mise à jour' ($r.Ok -and $r.Ok[0] -eq 3)
  1..2 | ForEach-Object { OuvrirAppli $ParCompte 90; $r = EnReg; Verifier "reste désactivée après l'ouverture $_" ($r.Ok -and $r.Ok[0] -eq 3 -and $r.Run); FermerAppli }
  Regler $false; OuvrirAppli $ParCompte 90; $r = EnReg; Verifier 'case décochée : plus inscrite' (-not $r.Run); FermerAppli
  Regler $true; OuvrirAppli $ParCompte 90; $r = EnReg; Verifier 'case recochée : inscrite de nouveau' ("$($r.Run)" -like '*--background*'); FermerAppli
  $w = New-Object -ComObject WScript.Shell; $null = $w.Run($r.Run, 1, $false); Start-Sleep 15
  # Sans aucun Espace de travail, la fenêtre d'accueil s'ouvre : voulu (main.ts, startHidden).
  Verifier 'lancée par Windows' ([bool](Get-Process 'Project OS' -EA SilentlyContinue)); FermerAppli
  Retirer $ParCompte; $r = EnReg; Verifier 'inscription retirée avec le programme' (-not $r.Run)
}
Scenario 'R2 case décochée sous 0.10.12, puis mise à jour' {
  Poser $V12 '/S /currentuser'; Regler $false; OuvrirAppli $ParCompte 90; FermerAppli
  Set-ItemProperty $CleRun 'Project OS' "`"$Exe`" --background"; $null = EnReg
  Poser $V13 '/S /currentuser'; OuvrirAppli $ParCompte 90; $r = EnReg; Verifier 'l''inscription oubliée par 0.10.12 disparaît' (-not $r.Run); FermerAppli
  Regler $true; Retirer $ParCompte
}
Scenario 'R3 durées' {
  Poser $V12 '/S /currentuser'; Dire "  0.10.12 : $((Get-ChildItem -LiteralPath $ParCompte -Recurse -File).Count) fichiers"
  $t = [Diagnostics.Stopwatch]::StartNew()
  $p = Start-Process $V13 -ArgumentList '/S /currentuser' -PassThru; $null = $p.Handle
  $null = Jusqu { Test-Path -LiteralPath $Neuf } $p; $a = $t.Elapsed.TotalSeconds
  $null = Jusqu { Test-Path -LiteralPath $Range } $p; $b = $t.Elapsed.TotalSeconds
  $null = Jusqu { -not (Test-Path -LiteralPath $Exe) } $p; $c = $t.Elapsed.TotalSeconds
  $null = Jusqu { (Test-Path -LiteralPath $Exe) } $p; $d = $t.Elapsed.TotalSeconds
  $null = Jusqu { -not (Test-Path -LiteralPath $Range) } $p; $e = $t.Elapsed.TotalSeconds
  $p.WaitForExit(); Dire ("  MESURE : copie commencée {0:n1} s ; échange commencé {1:n2} s ; programme absent {2:n2} s à {3:n2} s ; ancienne effacée {4:n2} s ; fin {5:n1} s ; code {6}" -f $a, $b, $c, $d, $e, $t.Elapsed.TotalSeconds, $p.ExitCode)
  Verifier '0.10.13 posée' ((Inscrit).Version -eq '0.10.13' -and (Reste) -eq 0)
}
Scenario 'R4 arrêtée net pendant la copie, trois instants' {
  Poser $V12 '/S /currentuser'; $avant = Empreinte $ParCompte
  foreach ($d in 0, 1500, 2500) {
    $p = Start-Process $V13 -ArgumentList '/S /currentuser' -PassThru; $null = $p.Handle
    $null = Jusqu { Test-Path -LiteralPath "$Neuf\resources" } $p; Start-Sleep -Milliseconds $d; $p | Stop-Process -Force; Start-Sleep 1
    Dire "  arrêt $d ms après le début : $(@(Get-ChildItem -LiteralPath $Neuf -Recurse -File -EA SilentlyContinue).Count) fichiers copiés, échange commencé : $(Test-Path -LiteralPath $Range)"
    if (Test-Path -LiteralPath $Range) { Dire '  trop tard, l''échange est commencé : ce cas est celui de R5'; Poser $V13 '/S /currentuser'; TableRase; Poser $V12 '/S /currentuser'; continue }
    Verifier "ancienne version identique ($d ms)" ((SansNeuf (Empreinte $ParCompte)) -eq $avant)
    Verifier "encore inscrite ($d ms)" ((Inscrit).Version -eq '0.10.12')
  }
  OuvrirAppli $ParCompte 90; Verifier 'elle s''ouvre' (Ouverte $ParCompte 5); FermerAppli
  Poser $V13 '/S /currentuser'; Verifier 'la suivante aboutit, sans reste' ((Inscrit).Version -eq '0.10.13' -and (Reste) -eq 0)
}
Scenario 'R5 arrêtée net pendant l''échange : la suivante répare' {
  foreach ($d in 250, 450, 700, 1000, 1400) {
    TableRase; Poser $V12 '/S /currentuser'; $empreinte = Empreinte $ParCompte
    $p = Start-Process $V13 -ArgumentList '/S /currentuser' -PassThru; $null = $p.Handle
    $null = Jusqu { Test-Path -LiteralPath $Range } $p; Start-Sleep -Milliseconds $d; $p | Stop-Process -Force; Start-Sleep 1
    Dire "  arrêt $d ms après le début de l'échange : programme $(Test-Path -LiteralPath $Exe), à part $(@(Get-ChildItem -LiteralPath $Range -Recurse -File -EA SilentlyContinue).Count), restes $(Reste)"
    if ((Test-Path -LiteralPath $Range) -and -not (Test-Path -LiteralPath (Join-Path $ParCompte '~pos-fini'))) {
      # Relance arrêtée à son tour pendant sa copie : l'ancienne version est déjà revenue.
      $p = Start-Process $V13 -ArgumentList '/S /currentuser' -PassThru; $null = $p.Handle
      $null = Jusqu { -not (Test-Path -LiteralPath $Range) } $p; $null = Jusqu { Test-Path -LiteralPath "$Neuf\resources" } $p; $p | Stop-Process -Force; Start-Sleep 1
      $m = (SansNeuf (Empreinte $ParCompte)).Split("`n"); $o = $empreinte.Split("`n")
      Verifier "ancienne version revenue ($d ms)" (-not ($o | Where-Object { $_ -notin $m })) "$(@($o | Where-Object { $_ -notin $m }).Count) fichiers manquants"
      Dire "  fichiers en plus : $(@($m | Where-Object { $_ -notin $o }).Count)"
      OuvrirAppli $ParCompte 90; Verifier "elle s'ouvre ($d ms)" (Ouverte $ParCompte 5); FermerAppli
    }
    Poser $V13 '/S /currentuser'; Verifier "réparée ($d ms)" ((Inscrit).Version -eq '0.10.13' -and (Reste) -eq 0)
    OuvrirAppli $ParCompte 90; Verifier "s'ouvre ($d ms)" (Ouverte $ParCompte 5); FermerAppli
  }
}
Scenario 'R6 disque rempli pendant la copie' {
  Disque 3000
  try {
    $x = 'V:\Project OS'; Poser $V12 "/S /currentuser /D=$x"; $avant = Empreinte $x
    $p = Start-Process $V13 -ArgumentList "/S --updated /currentuser --force-run /D=$x" -PassThru; $null = $p.Handle
    $null = Jusqu { Test-Path -LiteralPath "$x\~pos-neuf\resources" } $p
    for ($i = 0; $i -lt 40 -and -not (Test-Path V:\autre.bin); $i++) { fsutil file createnew V:\autre.bin ((Get-PSDrive V).Free - 40MB) | Out-Null } # la copie avance pendant ce temps : la taille lue peut déjà manquer
    Verifier 'disque rempli pour de vrai' (Test-Path V:\autre.bin); Dire "  reste $([int]((Get-PSDrive V).Free/1MB)) Mio"
    Verifier 'l''installateur finit' ($p.WaitForExit(180000)); Verifier 'code 8' ($p.ExitCode -eq 8) "$($p.ExitCode)"
    Verifier 'ancienne version rouverte' (Ouverte $x 60); FermerAppli
    Verifier 'ancienne version identique, sans reste' ((Empreinte $x) -eq $avant)
    Verifier 'encore inscrite' ((Inscrit).Version -eq '0.10.12' -and (Inscrit).Dossier -eq $x)
    Remove-Item V:\autre.bin; Poser $V13 "/S /currentuser /D=$x"; Verifier 'puis posée' ((Inscrit).Version -eq '0.10.13')
    $null = Desinstaller $x
  } finally { Detacher }
}
Scenario 'R7 pour tous : le démarrage suit, puis retrait avec l''option refusée' {
  Poser $V12 '/S /currentuser'; OuvrirAppli $ParCompte 90; FermerAppli; Desactiver
  Poser $V13 '/S /allusers'; $r = EnReg
  Verifier 'Run suit Program Files' ("$($r.Run)" -like "*$Tous\Project OS.exe*"); Verifier 'reste désactivée' ($r.Ok -and $r.Ok[0] -eq 3)
  Verifier 'version du compte partie' (-not (Test-Path -LiteralPath $ParCompte) -and -not (Inscrit))
  OuvrirAppli $Tous 90; $r = EnReg; Verifier 'toujours désactivée après ouverture' ($r.Ok -and $r.Ok[0] -eq 3); FermerAppli
  $null = Desinstaller $Tous '/S --delete-app-data'; Verifier 'réglages gardés' (Test-Path -LiteralPath $Reglages); Etat 'retirée' @($Tous)
}
Scenario 'R8 un dossier du programme déplacé par un lien de Windows' {
  $g = 'C:\Gros'; Remove-Item $g -Recurse -Force -EA SilentlyContinue; New-Item -ItemType Directory $g | Out-Null
  Poser $V12 '/S /currentuser'; $r = Join-Path $ParCompte 'resources'
  Move-Item -LiteralPath $r "$g\resources"; New-Item -ItemType Junction -Path $r -Target "$g\resources" | Out-Null
  Poser $V13 '/S /currentuser'
  Verifier 'lien gardé, programme entier' ((Get-Item -LiteralPath $r).LinkType -eq 'Junction' -and (Test-Path -LiteralPath "$g\resources\app.asar") -and (Reste) -eq 0)
  OuvrirAppli $ParCompte 90; Verifier 's''ouvre' (Ouverte $ParCompte 5); FermerAppli; Retirer $ParCompte
  Verifier 'retirée, rien ne reste au bout du lien' (-not (Test-Path -LiteralPath $ParCompte) -and @(Get-ChildItem $g -Recurse -File).Count -eq 0) "$(@(Get-ChildItem $g -Recurse -File -EA SilentlyContinue).Count) fichiers"
  Poser $V12 '/S /allusers'; Remove-Item $g -Recurse -Force; New-Item -ItemType Directory $g | Out-Null
  Move-Item -LiteralPath $Tous "$g\Project OS"; New-Item -ItemType Junction -Path $Tous -Target "$g\Project OS" | Out-Null
  Poser $V13 '/S /allusers' 3; Verifier 'refusée, version en place gardée' ((Inscrit 'HKLM').Version -eq '0.10.12' -and (Test-Path -LiteralPath "$Tous\Project OS.exe"))
  (Get-Item -LiteralPath $Tous).Delete(); Move-Item "$g\Project OS" $Tous; Poser $V13 '/S /allusers'; Verifier 'sans lien : posée' ((Inscrit 'HKLM').Version -eq '0.10.13')
  $r = Join-Path $Tous 'resources'; Move-Item -LiteralPath $r "$g\resources"; New-Item -ItemType Junction -Path $r -Target "$g\resources" | Out-Null
  $n = @(Get-ChildItem $g -Recurse -File).Count; Poser $V13 '/S /allusers' 3
  Verifier 'un de ses dossiers est un lien : refusée, rien ne manque' (@(Get-ChildItem $g -Recurse -File).Count -eq $n -and (Test-Path -LiteralPath "$Tous\Project OS.exe") -and (Reste $Tous) -eq 0)
  (Get-Item -LiteralPath $r).Delete(); Move-Item "$g\resources" $r; $null = Desinstaller $Tous
}
Bilan
