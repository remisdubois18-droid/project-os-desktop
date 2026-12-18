# Mesure temporaire (à retirer avant fusion) : durée d'une conversion .docx -> PDF par LibreOffice sous Windows,
# profil neuf à chaque fois (comportement actuel) contre profil réutilisé.
$ErrorActionPreference = 'stop'
$soffice = Join-Path $env:ProgramFiles 'LibreOffice\program\soffice.exe'
$src = (Get-ChildItem -Recurse tests -Filter *.docx | Where-Object { $_.Length -gt 5000 } | Select-Object -First 1).FullName
Write-Host "Fichier : $src"
$base = Join-Path $env:RUNNER_TEMP 'mesure'
New-Item -ItemType Directory -Force $base | Out-Null
function Convertir([string]$profil, [string]$nom) {
  $out = Join-Path $base "sortie-$nom"
  New-Item -ItemType Directory -Force $out | Out-Null
  $url = ([System.Uri]$profil).AbsoluteUri
  $t = Measure-Command { & $soffice "-env:UserInstallation=$url" --headless --invisible --norestore --nolockcheck --nologo --nodefault --nofirststartwizard --convert-to pdf --outdir $out $src | Out-Null; Wait-Process -Name soffice.bin -ErrorAction SilentlyContinue }
  $ok = (Get-ChildItem $out -Filter *.pdf).Count
  Write-Host ("[mesure] {0,-28} {1,7:N1} s  pdf={2}" -f $nom, $t.TotalSeconds, $ok)
}
$t = Measure-Command { & (Join-Path $env:ProgramFiles 'LibreOffice\program\soffice.com') --version | Out-Host }
Write-Host ("[mesure] --version {0:N1} s" -f $t.TotalSeconds)
for ($i = 1; $i -le 3; $i++) { Convertir (Join-Path $base "neuf-$i") "profil neuf $i" }
$garde = Join-Path $base 'garde'
for ($i = 1; $i -le 4; $i++) { Convertir $garde "profil gardé $i" }
