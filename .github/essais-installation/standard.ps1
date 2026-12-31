param([string]$partie)
Start-Transcript -Path "C:\essai-std\$partie.log" -UseMinimalHeader | Out-Null
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$profil = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$sid").ProfileImagePath
$env:USERPROFILE = $profil; $env:LOCALAPPDATA = "$profil\AppData\Local"; $env:APPDATA = "$profil\AppData\Roaming"; $env:TEMP = "$profil\AppData\Local\Temp"; $env:TMP = $env:TEMP
$env:USERNAME = 'essaistd'; $env:HOMEPATH = $profil.Substring(2); New-Item -ItemType Directory -Force $env:TEMP | Out-Null
$env:ESSAI_DOSSIER = 'C:\essai-std\installateurs'
. "$PSScriptRoot/commun.ps1"
# Ne jamais tenter de retirer l'installation pour tous depuis ce compte : Windows demanderait un mot de passe.
function TableRase { FermerAppli }
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Dire "compte $env:USERNAME, administrateur : $admin, profil $env:LOCALAPPDATA"
if ($partie -eq 'seul') {
  Scenario 'S1 installation, ouverture, mise à jour, retrait' {
    Poser $V10 '/S'
    OuvrirAppli $ParCompte
    Poser $V11 '/S --updated /currentuser --force-run'
    Verifier 'application rouverte' (Ouverte $ParCompte)
    Verifier 'version inscrite' ((Inscrit).Version -eq '0.10.12')
    FermerAppli
    $avant = Empreinte $ParCompte
    Poser $V12 "/S /currentuser /D=$env:ProgramFiles\Outils\Project OS" 3
    Verifier 'dossier fermé en écriture : ancienne version identique' ((Empreinte $ParCompte) -eq $avant)
    Retirer $ParCompte
    Verifier 'tout retiré' (($null -eq (Inscrit)) -and -not (Test-Path $ParCompte))
  }
} else {
  Scenario 'S2 pour ce compte, alors qu une installation pour tous existe' {
    Poser $V12 '/S /currentuser'
    Verifier 'installée pour ce compte' ((Inscrit).Version -eq '0.10.13')
    Retirer $ParCompte '/currentuser /S'
    Verifier 'retirée' (-not (Test-Path $ParCompte))
    $ecrit = try { Set-Content "$Tous\essai.txt" 'x' -EA Stop; $true } catch { $false }
    Verifier 'dossier commun fermé en écriture à ce compte' (-not $ecrit)
  }
}
Dire "BILAN : $($Echecs.Count) point(s) en échec"; $Echecs | ForEach-Object { Dire "  ÉCHEC $_" }
Stop-Transcript | Out-Null
