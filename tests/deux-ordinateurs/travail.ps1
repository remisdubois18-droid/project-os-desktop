# Session de la personne (compte standard) : installe l'application comme elle le ferait, puis joue sa moitié de la recette.
$ErrorActionPreference = 'Continue'
Set-Location C:\essai
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$o = Get-Content -Raw ordinateur.json | ConvertFrom-Json
function Dire($t) { try { Invoke-RestMethod -Method Post -TimeoutSec 10 -Uri "http://10.78.0.1:7000/journal/$($o.role)" -Body ([Text.Encoding]::UTF8.GetBytes($t)) | Out-Null } catch { } }
foreach ($i in 1..60) { try { Invoke-RestMethod -TimeoutSec 3 'http://10.78.0.1:7000/vivant' | Out-Null; break } catch { Start-Sleep 2 } }
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Dire "session de $env:USERNAME sur $env:COMPUTERNAME, administrateur : $admin, heure : $(Get-Date -Format o)"
cmdkey /add:serveur /user:$($o.compte) /pass:$($o.mdp) | Out-Null
$dossier = '\\serveur\equipe'
foreach ($i in 1..30) { if (Test-Path $dossier) { break }; Start-Sleep 2 }
Set-Content -LiteralPath "$dossier\bonjour-$($o.role).txt" -Value 'essai'
Dire "dossier partagé ouvert : $(Test-Path $dossier) ; $((Get-SmbConnection -ErrorAction SilentlyContinue | Out-String).Trim())"
if ($o.sansApplication) { Dire 'FIN 0'; exit }
$p = Start-Process C:\essai\installateur.exe -ArgumentList '/S' -Wait -PassThru
$exe = Join-Path $env:LOCALAPPDATA 'Programs\Project OS\Project OS.exe'
Dire "installateur : code $($p.ExitCode), application $((Get-Item $exe).VersionInfo.ProductVersion)"
$env:PROJECT_OS_E2E_EXECUTABLE = $exe
$env:ROLE = $o.role
& .\node.exe node_modules\@playwright\test\cli.js test 2>&1 | ForEach-Object { "$_" } | ForEach-Object { $_ -replace "\x1b\[[0-9;]*[A-Za-z]", '' } | Where-Object { $_.Trim() } | ForEach-Object { if ($_.StartsWith('>> Fin :')) { $script:fini = $true }; Dire $_ }
# La dernière ligne de l'essai ne s'écrit qu'une fois toutes les étapes passées : elle vaut mieux que le code rendu (voir recette.spec.ts).
$code = if ($script:fini) { 0 } elseif ($LASTEXITCODE) { $LASTEXITCODE } else { 1 }
Dire "FIN $code"
