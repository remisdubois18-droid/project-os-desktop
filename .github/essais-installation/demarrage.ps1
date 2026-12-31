# Démarrage avec la session Windows : ce que fait le vrai 0.10.12 (données d'essai, machine jetable).
. "$PSScriptRoot/commun.ps1"
$o = Get-CimInstance Win32_OperatingSystem; Dire "machine : $($o.Caption) $($o.Version) $($env:PROCESSOR_ARCHITECTURE) langue $($o.MUILanguages) ; Smart App Control = $((Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -EA SilentlyContinue).VerifiedAndReputablePolicyState)"
$CleRun = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; $CleOk = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
function EnReg { $r = (Get-ItemProperty $CleRun -EA SilentlyContinue).'Project OS'; $a = (Get-ItemProperty $CleOk -EA SilentlyContinue).'Project OS'; Dire "  Run = [$r] ; approbation = [$(if ($a) { ($a | ForEach-Object { '{0:X2}' -f $_ }) -join ' ' })]"; [pscustomobject]@{ Run = $r; Ok = $a } }
$Reglages = Join-Path $env:APPDATA 'Project OS\settings.json'
Scenario 'D1 démarrage avec Windows' {
  Poser $V11 '/S /currentuser'; Etat 'posée'
  OuvrirAppli $ParCompte 90; $r = EnReg
  Verifier 'inscrite au démarrage (réglage coché au départ)' ("$($r.Run)" -like '*--background*')
  Get-ChildItem (Split-Path $Reglages) -EA SilentlyContinue | ForEach-Object { Dire "    $($_.Name) $($_.Length)" }
  FermerAppli
  Dire '-- la personne la désactive dans le Gestionnaire des tâches'
  if (-not (Test-Path $CleOk)) { New-Item $CleOk -Force | Out-Null }
  New-ItemProperty $CleOk -Name 'Project OS' -PropertyType Binary -Force -Value ([byte[]](3, 0, 0, 0) + [BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc())) | Out-Null
  $null = EnReg
  OuvrirAppli $ParCompte 90; $r = EnReg
  Verifier 'reste désactivée après une ouverture' ($r.Ok -and $r.Ok[0] -eq 3)
  FermerAppli
  Dire '-- la personne décoche « lancer à l''ouverture de session Windows »'
  $s = if (Test-Path $Reglages) { Get-Content $Reglages -Raw | ConvertFrom-Json -AsHashtable } else { @{ version = 1 } }
  $s['backgroundMode'] = $false; [IO.File]::WriteAllText($Reglages, ($s | ConvertTo-Json -Depth 20))
  OuvrirAppli $ParCompte 90; $r = EnReg
  Dire "  réglage relu : $((Get-Content $Reglages -Raw | ConvertFrom-Json).backgroundMode)"
  Verifier 'plus inscrite au démarrage' (-not $r.Run)
  FermerAppli
  if ($r.Run) {
    Dire '-- ouverture de session suivante : Windows lance la commande inscrite'
    $w = New-Object -ComObject WScript.Shell; $null = $w.Run($r.Run, 1, $false)
    Verifier 'aucune fenêtre ne s''ouvre' (-not (Ouverte $ParCompte 60)); FermerAppli
  }
  Retirer $ParCompte; $r = EnReg; Verifier 'inscription retirée avec le programme' (-not $r.Run); Etat 'retirée'
}
Bilan
