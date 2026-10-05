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
# Motif d'un nom : un nom de moins de 4 caractères n'est cherché qu'en mot entier, pour ne pas abîmer le texte (revue
# MC79-CO-4) ; un nom plus long l'est partout.
function Motif([string]$nom) {
  $echappe = [regex]::Escape($nom)
  if ($nom.Length -lt 4) { return '(?<![A-Za-z0-9])' + $echappe + '(?![A-Za-z0-9])' }
  return $echappe
}
foreach ($n in $noms) {
  $texte = [regex]::Replace($texte, (Motif $n.Nom), $n.Marque, $ignorer)
}
Set-Content -LiteralPath $Copie -Value $texte -Encoding UTF8 -NoNewline
# Contrôle sur le texte sans les marques : un nom contenu dans une marque (« DOMAINE », « IN ») ne bloque pas la
# publication à tort (revue MC79-CO-3).
$controle = [regex]::Replace($texte, '<(COMPTE|POSTE|DOMAINE)_ANONYMISE>', ' ')
if ($Compte -and [regex]::IsMatch($controle, (Motif $Compte), $ignorer)) {
  Write-Host "Nom du compte encore présent dans $Copie : rapport non publiable."
  exit 2
}
foreach ($n in $noms) {
  if ([regex]::IsMatch($controle, (Motif $n.Nom), $ignorer)) {
    Write-Host "Nom du poste ou du domaine encore présent dans $Copie : rapport non publiable."
    exit 2
  }
}
exit 0
