. "$PSScriptRoot/commun.ps1"
$tous = Join-Path $env:ProgramFiles 'Project OS'
$libre = 'C:\Applications\Project OS'
Scenario 'B1 pour tous, puis pour ce compte, sans rien retirer' {
  $null = Lancer $Avant '/S /allusers'
  Etat 'après « pour tous »' @($ParCompte, $tous)
  OuvrirAppli $tous
  Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' 'Project OS' "`"$tous\Project OS.exe`" --background"
  FermerAppli
  $null = Lancer $Apres '/S /currentuser'
  Etat 'après « pour ce compte » par-dessus' @($ParCompte, $tous)
}
Scenario 'B2 deux installations : installation sans choix de mode' {
  $null = Lancer $Apres '/S'
  Etat 'après /S seul' @($ParCompte, $tous)
}
Scenario 'B3 retrait de celle du compte, l autre reste' {
  $null = Desinstaller $ParCompte '/currentuser /S'
  Start-Sleep 3
  Etat 'après retrait de celle du compte' @($ParCompte, $tous)
}
Scenario 'B4 pour ce compte, puis pour tous' {
  if (Test-Path "$tous\Uninstall Project OS.exe") { $null = Desinstaller $tous '/allusers /S' }
  Etat 'tout retiré' @($ParCompte, $tous)
  $null = Lancer $Avant '/S /currentuser'
  $null = Lancer $Apres '/S /allusers'
  Etat 'après « pour tous » par-dessus « pour ce compte »' @($ParCompte, $tous)
  $null = Desinstaller $tous '/allusers /S'
  Etat 'après retrait' @($ParCompte, $tous)
}
Scenario 'B5 pour tous dans un autre dossier, puis vraies options de la mise à jour' {
  $null = Lancer $Avant "/S /allusers /D=$libre"
  Etat 'après « pour tous » ailleurs' @($ParCompte, $tous, $libre)
  $null = Lancer $Apres '/S --updated /currentuser --force-run'
  Start-Sleep 20
  Etat 'après la mise à jour intégrée' @($ParCompte, $tous, $libre)
  FermerAppli
  $null = Desinstaller $ParCompte '/currentuser /S'
  $null = Desinstaller $libre '/allusers /S'
  Etat 'tout retiré' @($ParCompte, $tous, $libre)
}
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
