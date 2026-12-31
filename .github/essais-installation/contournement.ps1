# Case décochée dans Project OS et entrée désactivée dans Windows : le choix tient-il ?
. "$PSScriptRoot/commun.ps1"
$CleRun = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; $CleOk = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
$Reglages = Join-Path $env:APPDATA 'Project OS\settings.json'
Scenario 'D2 les deux réglages ensemble' {
  Poser $V11 '/S /currentuser'; OuvrirAppli $ParCompte 90; FermerAppli
  $s = Get-Content $Reglages -Raw | ConvertFrom-Json -AsHashtable; $s['backgroundMode'] = $false; [IO.File]::WriteAllText($Reglages, ($s | ConvertTo-Json -Depth 20))
  if (-not (Test-Path $CleOk)) { New-Item $CleOk -Force | Out-Null }
  New-ItemProperty $CleOk -Name 'Project OS' -PropertyType Binary -Force -Value ([byte[]](3, 0, 0, 0) + [BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc())) | Out-Null
  1..2 | ForEach-Object { OuvrirAppli $ParCompte 90; FermerAppli; $a = (Get-ItemProperty $CleOk -EA SilentlyContinue).'Project OS'; Verifier "ouverture $_ : toujours désactivée dans Windows" ($a -and $a[0] -eq 3) }
  Poser $V11 '/S /currentuser'; $a = (Get-ItemProperty $CleOk -EA SilentlyContinue).'Project OS'; Verifier 'toujours désactivée après une réinstallation' ($a -and $a[0] -eq 3)
}
Bilan
