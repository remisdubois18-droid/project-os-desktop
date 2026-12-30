param([string]$partie)
Start-Transcript -Path "C:\essai-std\$partie.log" -UseMinimalHeader | Out-Null
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$profil = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$sid").ProfileImagePath
$env:USERPROFILE = $profil; $env:LOCALAPPDATA = "$profil\AppData\Local"; $env:APPDATA = "$profil\AppData\Roaming"; $env:TEMP = "$profil\AppData\Local\Temp"; $env:TMP = $env:TEMP
$env:USERNAME = 'essaistd'; $env:HOMEPATH = $profil.Substring(2); New-Item -ItemType Directory -Force $env:TEMP | Out-Null
$env:ESSAI_AVANT = 'C:\essai-std'; $env:ESSAI_APRES = 'C:\essai-std'
. "$PSScriptRoot/commun.ps1"
$Avant = 'C:\essai-std\avant.exe'; $Apres = 'C:\essai-std\apres.exe'
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Dire "compte $env:USERNAME, administrateur : $admin, profil $env:LOCALAPPDATA"
if ($partie -eq 'seul') {
  Scenario 'S1 installation, ouverture, mise à jour, retrait' {
    $null = Lancer $Avant '/S'
    OuvrirAppli $ParCompte
    $null = Lancer $Apres '/S --updated /currentuser --force-run'
    Start-Sleep 20
    Etat 'après mise à jour'
    FermerAppli
    $null = Desinstaller $ParCompte
    Etat 'après retrait'
  }
} else {
  Scenario 'S2 /S seul, alors qu une installation « pour tous » existe' {
    $r = Lancer $Apres '/S' 120
    if ($r -eq 'BLOQUE') { $script:Dernier | Stop-Process -Force -EA SilentlyContinue }
    Etat 'après' @($ParCompte, "$env:ProgramFiles\Project OS")
  }
  Scenario 'S2b vraies options de la mise à jour, alors qu une installation « pour tous » existe' {
    $r = Lancer $Apres '/S --updated /currentuser --force-run' 240; Start-Sleep 15
    Etat 'après' @($ParCompte, "$env:ProgramFiles\Project OS")
  }
  Scenario 'S3 /S /currentuser, alors qu une installation « pour tous » existe' {
    $r = Lancer $Apres '/S /currentuser' 240
    Etat 'après' @($ParCompte, "$env:ProgramFiles\Project OS")
    $null = Desinstaller $ParCompte
  }
}
Stop-Transcript | Out-Null
