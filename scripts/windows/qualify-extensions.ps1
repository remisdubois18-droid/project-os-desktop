# Manual Extensions facade. Shared account/Job/environment/cleanup implementation is test-only.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$EvidenceDirectory)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSScriptRoot 'standard-recipe.psm1') -Force
$repo=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
try { $recipe=Invoke-StandardRecipe -Recipe Extensions -Repository $repo -PreparationDirectory $repo -EvidenceDirectory $EvidenceDirectory }
catch { [Console]::Error.WriteLine('WIN_X4_RECIPE_INFRA_ERROR'); exit 3 }
exit $recipe.ExitCode
