. "$PSScriptRoot/commun.ps1"
$tous = Join-Path $env:ProgramFiles 'Project OS'
Scenario 'B6 compte sans droits d administrateur' {
  New-Item -ItemType Directory -Force C:\essai-std | Out-Null
  Copy-Item $Avant C:\essai-std\avant.exe; Copy-Item $Apres C:\essai-std\apres.exe; Copy-Item "$PSScriptRoot\*.ps1" C:\essai-std
  $mdp = 'Aa1!' + [guid]::NewGuid().ToString('N').Substring(0, 20)
  Write-Host "::add-mask::$mdp"
  $s = ConvertTo-SecureString $mdp -AsPlainText -Force
  New-LocalUser -Name 'essaistd' -Password $s | Out-Null; Add-LocalGroupMember -Group 'Users' -Member 'essaistd'
  icacls C:\essai-std /grant 'essaistd:(OI)(CI)M' | Out-Null
  $c = New-Object Management.Automation.PSCredential("$env:COMPUTERNAME\essaistd", $s)
  $pwsh = (Get-Process -Id $PID).Path
  function CommeStandard([string]$partie, [int]$sec) {
    $p = Start-Process -FilePath $pwsh -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File C:\essai-std\standard.ps1 $partie" -Credential $c -LoadUserProfile -WorkingDirectory C:\essai-std -PassThru
    $null = $p.Handle
    if (-not $p.WaitForExit($sec * 1000)) { Dire "BLOQUÉ (compte standard, $partie)"; Fenetres }
    Get-Content "C:\essai-std\$partie.log" -Encoding utf8 -EA SilentlyContinue | ForEach-Object { Write-Host $_ }
  }
  CommeStandard 'seul' 900
  $null = Lancer $Avant '/S /allusers'
  Etat 'installation « pour tous » faite par un administrateur' @($tous)
  CommeStandard 'avec-tous' 900
  Etat 'après les essais du compte standard' @($tous)
  Get-Process | Where-Object { $_.Path -like 'C:\essai-std\*' } | Stop-Process -Force -EA SilentlyContinue
}

Scenario 'B3 deux installations, retrait de celle du compte' {
  Get-Process | Where-Object { $_.Path -like 'C:\essai-std\*' } | Stop-Process -Force -EA SilentlyContinue
  if (-not (Test-Path "$tous\Project OS.exe")) { $null = Lancer $Apres '/S /allusers' }
  OuvrirAppli $tous; FermerAppli
  $null = Lancer $Apres '/S /currentuser'
  Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' 'Project OS' "`"$tous\Project OS.exe`" --background"
  Etat 'les deux' @($ParCompte, $tous)
  $null = Desinstaller $ParCompte '/currentuser /S'; Start-Sleep 3
  Etat 'après retrait de celle du compte' @($ParCompte, $tous)
}
