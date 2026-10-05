<#
.SYNOPSIS
  Copie masquée d'un rapport avant publication : ni le nom du compte ni celui du poste.
.DESCRIPTION
  Remplace le dossier de profil (…\Users\<nom>, sous toutes ses graphies, nom court compris),
  le nom du compte et le nom du poste par des marqueurs, puis contrôle la copie.
  Code de sortie 2 si le nom du compte y figure encore : nuit.ps1 ne publie alors pas le rapport.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\windows\anonymiser.ps1 verification-windows.txt verification-anonyme.txt
#>
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [Parameter(Mandatory = $true)][string]$Copie,
  [string]$Compte = $env:USERNAME,
  [string]$Poste = $env:COMPUTERNAME
)
$ErrorActionPreference = 'Stop'
$ignorer = [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
$texte = [string](Get-Content -LiteralPath $Source -Raw -Encoding UTF8)
# Dossier de profil : C:\Users\nom, C:/Users/nom, c:\\users\\nom (JSON), JEAN-C~1…
$texte = [regex]::Replace($texte, '([\\/]Users[\\/]+)[^\\/\r\n"''<>|:*?]+', '$1<COMPTE_ANONYMISE>', $ignorer)
if ($Compte.Length -ge 2) {
  $texte = [regex]::Replace($texte, [regex]::Escape($Compte), '<COMPTE_ANONYMISE>', $ignorer)
}
if ($Poste.Length -ge 2) {
  $texte = [regex]::Replace($texte, [regex]::Escape($Poste), '<POSTE_ANONYMISE>', $ignorer)
}
Set-Content -LiteralPath $Copie -Value $texte -Encoding UTF8 -NoNewline
if ($Compte -and (Select-String -LiteralPath $Copie -SimpleMatch -Pattern $Compte -Quiet)) {
  Write-Host "Nom du compte encore présent dans $Copie : rapport non publiable."
  exit 2
}
exit 0
