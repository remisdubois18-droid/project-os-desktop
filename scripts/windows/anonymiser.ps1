<#
.SYNOPSIS
  Copie masquée d'un rapport avant publication : ni le nom du compte ni celui du poste.
.DESCRIPTION
  Remplace le dossier de profil (…\Users\<nom>, sous toutes ses graphies, nom court compris),
  le nom du compte, les noms du poste (NetBIOS et DNS) et des domaines par des marqueurs, puis contrôle la copie.
  Code de sortie 2 si le nom du compte, du poste ou du domaine y figure encore : nuit.ps1 ne publie alors pas le rapport.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\windows\anonymiser.ps1 verification-windows.txt verification-anonyme.txt
#>
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [Parameter(Mandatory = $true)][string]$Copie,
  [string]$Compte = $env:USERNAME,
  [string]$Poste = $env:COMPUTERNAME,
  # Nom DNS du poste (le nom NetBIOS est tronqué à 15 caractères) et domaines (revue MC78-CO-6).
  [string]$PosteDns = $(try { [System.Net.Dns]::GetHostName() } catch { '' }),
  [string]$Domaine = $env:USERDOMAIN,
  [string]$DomaineDns = $env:USERDNSDOMAIN
)
$ErrorActionPreference = 'Stop'
$ignorer = [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
$texte = [string](Get-Content -LiteralPath $Source -Raw -Encoding UTF8)
# Dossier de profil : C:\Users\nom, C:/Users/nom, c:\\users\\nom (JSON), JEAN-C~1…
$texte = [regex]::Replace($texte, '([\\/]Users[\\/]+)[^\\/\r\n"''<>|:*?]+', '$1<COMPTE_ANONYMISE>', $ignorer)
if ($Compte.Length -ge 2) {
  $texte = [regex]::Replace($texte, [regex]::Escape($Compte), '<COMPTE_ANONYMISE>', $ignorer)
}
# Noms du poste et des domaines, les plus longs d'abord : un nom DNS qui commence par le nom NetBIOS ne laisse pas de reste.
$noms = @(
  @{ Nom = $PosteDns; Marque = '<POSTE_ANONYMISE>' },
  @{ Nom = $Poste; Marque = '<POSTE_ANONYMISE>' },
  @{ Nom = $DomaineDns; Marque = '<DOMAINE_ANONYMISE>' },
  @{ Nom = $Domaine; Marque = '<DOMAINE_ANONYMISE>' }
) | Where-Object { $_.Nom -and $_.Nom.Length -ge 2 } | Sort-Object { $_.Nom.Length } -Descending
foreach ($n in $noms) {
  $texte = [regex]::Replace($texte, [regex]::Escape($n.Nom), $n.Marque, $ignorer)
}
Set-Content -LiteralPath $Copie -Value $texte -Encoding UTF8 -NoNewline
if ($Compte -and (Select-String -LiteralPath $Copie -SimpleMatch -Pattern $Compte -Quiet)) {
  Write-Host "Nom du compte encore présent dans $Copie : rapport non publiable."
  exit 2
}
foreach ($n in $noms) {
  if (Select-String -LiteralPath $Copie -SimpleMatch -Pattern $n.Nom -Quiet) {
    Write-Host "Nom du poste ou du domaine encore présent dans $Copie : rapport non publiable."
    exit 2
  }
}
exit 0
