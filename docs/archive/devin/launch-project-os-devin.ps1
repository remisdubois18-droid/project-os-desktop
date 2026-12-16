#requires -Version 5.1
<#
Project OS : une session CLI locale par branche/worktree, processus paralleles.
Plan est sans ecriture. Preparation cree les worktrees. Lancement demarre Devin.
La premiere vague Q/S/CTRL examine l'assemblage sans changer le produit. Une
mission de realisation exige le moment A prevu par la procedure du depot.
#>
[CmdletBinding()]
param(
    [ValidateSet('Plan', 'Preparation', 'Lancement', 'Statut', 'Session')]
    [string]$Action = 'Plan',
    [string]$RepoPath,
    [string]$BaseRef = 'HEAD',
    [string[]]$Chantiers = @('Q', 'S', 'CTRL'),
    [string]$WorktreesRoot,
    [string]$DevinPath,
    [ValidateSet('smart', 'auto', 'accept-edits', 'dangerous')]
    [string]$PermissionMode = 'smart',
    [switch]$PreparerDependances,
    [string]$RevueFile,
    [string]$SessionConfig
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2
if (!$RepoPath) { $RepoPath = $PSScriptRoot }

function Invoke-Git {
    param([string]$Root, [string[]]$Arguments)
    $value = & git.exe -C $Root @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git a echoue dans $Root : $($Arguments -join ' ')." }
    return $value
}
function Write-Json {
    param([string]$Path, $Value)
    # Fichier different par session ; remplacement atomique pour le lecteur de Statut.
    $tmp = "$Path.$PID.tmp"
    [IO.File]::WriteAllText($tmp, ($Value | ConvertTo-Json -Depth 12), [Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $tmp -Destination $Path -Force
}
function Get-Worktrees {
    param([string]$Root)
    $items = @(); $item = $null
    foreach ($line in @(Invoke-Git $Root @('worktree', 'list', '--porcelain'))) {
        if ($line -like 'worktree *') {
            if ($item) { $items += [pscustomobject]$item }
            $item = @{ Path = $line.Substring(9); Branch = ''; Head = ''; Locked = $false }
        } elseif ($line -like 'branch *') { $item.Branch = $line.Substring(7) -replace '^refs/heads/', '' }
        elseif ($line -like 'HEAD *') { $item.Head = $line.Substring(5) }
        elseif ($line -like 'locked*') { $item.Locked = $true }
    }
    if ($item) { $items += [pscustomobject]$item }
    return $items
}
function Get-Devin {
    if ($DevinPath) { $candidate = (Resolve-Path -LiteralPath $DevinPath).Path }
    else {
        $command = Get-Command devin.exe -ErrorAction SilentlyContinue
        if (!$command) { $command = Get-Command devin -ErrorAction SilentlyContinue }
        if ($command) { $candidate = $command.Source }
        else {
            # Chemin du CLI embarque constate sur ce poste ; derive du profil courant.
            $candidate = Join-Path $env:LOCALAPPDATA 'Programs/Devin/resources/app/extensions/windsurf/devin/bin/devin.exe'
        }
    }
    if (!(Test-Path -LiteralPath $candidate -PathType Leaf)) {
        throw 'CLI Devin local introuvable. Fournir -DevinPath vers le CLI (pas Devin.exe de Desktop).'
    }
    $help = & $candidate --help 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or $help -notmatch '--prompt-file' -or $help -notmatch '--print') {
        throw 'Ce programme ne fournit pas le CLI local --prompt-file / --print attendu.'
    }
    return $candidate
}
function Test-RecordedProcess {
    param($Record)
    $process = Get-Process -Id $Record.Pid -ErrorAction SilentlyContinue
    return ($null -ne $process -and $process.StartTime.ToUniversalTime().ToString('o') -eq $Record.StartUtc)
}

if ($Action -eq 'Session') {
    # Processus enfant independant : son verrou est libere meme apres un arret brutal.
    $config = Get-Content -Encoding UTF8 -LiteralPath $SessionConfig -Raw | ConvertFrom-Json
    $roleLock = $null; $exitCode = 1
    try {
        $roleLock = [IO.File]::Open($config.Lock, 'OpenOrCreate', 'ReadWrite', 'None')
        Set-Location -LiteralPath $config.Worktree
        $actualBranch = Invoke-Git $config.Worktree @('branch', '--show-current')
        if ($actualBranch -ne $config.Branch) { throw 'La branche du worktree a change depuis la preparation.' }
        if (@(Invoke-Git $config.Worktree @('status', '--porcelain')).Count) {
            throw 'Worktree modifie depuis la preparation : session refusee pour preserver les changements.'
        }
        $localRoot = Join-Path (Invoke-Git $config.Worktree @('rev-parse', '--absolute-git-dir')) 'devin-local'
        $env:npm_config_cache = Join-Path $localRoot 'cache/npm'
        $env:ELECTRON_CACHE = Join-Path $localRoot 'cache/electron'
        $env:electron_config_cache = $env:ELECTRON_CACHE
        $env:PROJECT_OS_USER_DATA = Join-Path $localRoot 'profil'
        $env:PROJECT_OS_WORKSPACES_DIR = Join-Path $localRoot 'espaces'
        Remove-Item -LiteralPath Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
        New-Item -ItemType Directory -Path $localRoot -Force | Out-Null
        $state = [ordered]@{ Role = $config.Role; Phase = 'preparation'; Pid = $PID;
            StartUtc = (Get-Process -Id $PID).StartTime.ToUniversalTime().ToString('o');
            Worktree = $config.Worktree; Branch = $config.Branch; Log = $config.Log; ExitCode = $null }
        Write-Json $config.Status $state
        if ($config.PreparerDependances) {
            $ErrorActionPreference = 'Continue' # PS5.1 : stderr natif ne doit pas masquer le code de sortie.
            & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $config.LocalLauncher -Action Preparation -RepoPath $config.Worktree >> $config.Log 2>&1
            $ErrorActionPreference = 'Stop'
            if ($LASTEXITCODE -ne 0) { throw 'Preparation npm/Electron en echec ; voir le journal.' }
        }
        $state.Phase = 'devin'; Write-Json $config.Status $state
        # Aucun --continue/--resume : une NOUVELLE session distincte dans ce worktree.
        # La confiance est donnee seulement au worktree valide et cree par ce lanceur.
        $ErrorActionPreference = 'Continue'
        & $config.Devin --print --prompt-file $config.Prompt --permission-mode $config.PermissionMode --respect-workspace-trust false --export $config.Export >> $config.Log 2>&1
        $exitCode = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        $state.Phase = 'terminee'; $state.ExitCode = $exitCode
        Write-Json $config.Status $state
    } catch {
        $_.Exception.Message | Out-File -LiteralPath $config.Log -Append -Encoding utf8
        Write-Json $config.Status @{ Role = $config.Role; Phase = 'echec'; ExitCode = 1; Error = $_.Exception.Message; Log = $config.Log }
    } finally { if ($roleLock) { $roleLock.Dispose() } }
    exit $exitCode
}

$repoRoot = [IO.Path]::GetFullPath((Invoke-Git $RepoPath @('rev-parse', '--show-toplevel')))
$baseCommit = Invoke-Git $repoRoot @('rev-parse', '--verify', "$BaseRef^{commit}")
$branchNow = Invoke-Git $repoRoot @('branch', '--show-current')
$commonDir = Invoke-Git $repoRoot @('rev-parse', '--path-format=absolute', '--git-common-dir')
$stateRoot = Join-Path $commonDir 'devin-parallel'
$worktrees = @(Get-Worktrees $repoRoot)
$dirty = @(Invoke-Git $repoRoot @('status', '--porcelain'))
$readme = Get-Content -Encoding UTF8 -LiteralPath (Join-Path $repoRoot 'docs/chantiers/README.md') -Raw
$suivi = Get-Content -Encoding UTF8 -LiteralPath (Join-Path $repoRoot 'docs/coordination/SUIVI_LOCAL.md') -Raw
$catalog = @{}
foreach ($line in ($readme -split '\r?\n')) {
    if ($line -match '^\|\s*([A-Z])\s+[—-]') {
        $id = $Matches[1]; $cells = $line.Split('|')
        if ($cells[6] -notmatch '\*\*actif\*\*') { continue }
        $ficheMatch = [regex]::Match($cells[2], '\]\(([^)]+)\)')
        $branchMatch = [regex]::Match($cells[3], '`([^`]+)`')
        if (!$ficheMatch.Success -or !$branchMatch.Success) { throw "Ligne chantier $id illisible." }
        $catalog[$id] = @{ Name = $cells[1].Trim(); Fiche = "docs/chantiers/$($ficheMatch.Groups[1].Value)"; HistoricalBranch = $branchMatch.Groups[1].Value }
    }
}
$catalog['CTRL'] = @{ Name = 'CTRL - revue independante'; Fiche = 'docs/chantiers/controle/FICHE.md'; HistoricalBranch = 'controle-local' }

if (!$WorktreesRoot) {
    $parent = Split-Path -Parent $repoRoot
    $nearby = @($worktrees | Where-Object {
        $_.Path -ne ($repoRoot -replace '\\', '/') -and
        ([IO.Path]::GetFullPath($_.Path)).StartsWith(($parent + [IO.Path]::DirectorySeparatorChar), [StringComparison]::OrdinalIgnoreCase)
    } | ForEach-Object { Split-Path -Parent $_.Path } | Select-Object -Unique)
    if ($nearby.Count -gt 1) { throw 'Plusieurs racines de worktrees existent : fournir -WorktreesRoot.' }
    if ($nearby.Count -eq 1) { $WorktreesRoot = $nearby[0] }
    else { $WorktreesRoot = Join-Path $parent ((Split-Path -Leaf $repoRoot) + '-worktrees') }
}
$WorktreesRoot = [IO.Path]::GetFullPath($WorktreesRoot)
if ($WorktreesRoot.StartsWith(($repoRoot + '\'), [StringComparison]::OrdinalIgnoreCase) -or $WorktreesRoot -eq $repoRoot) {
    throw 'La racine des worktrees doit etre hors du dossier applicatif principal.'
}
Write-Host "Depot : $repoRoot`nBranche actuelle : $branchNow`nBase : $baseCommit`nWorktrees : $WorktreesRoot"
if ($dirty.Count) { Write-Warning 'Modifications locales conservees dans le clone : les nouveaux worktrees partent du commit, sans copier ces modifications.' }
Write-Host "Roles actifs du catalogue : $((@($catalog.Keys) | Sort-Object) -join ', ')"

if ($Action -eq 'Statut') {
    if (Test-Path -LiteralPath $stateRoot) {
        Get-ChildItem -LiteralPath $stateRoot -Recurse -Filter '*.status.json' | ForEach-Object {
            $s = Get-Content -Encoding UTF8 -LiteralPath $_.FullName -Raw | ConvertFrom-Json
            if ($s.Phase -in @('preparation', 'devin') -and !(Test-RecordedProcess $s)) { $s.Phase = 'interrompue (processus absent)' }
            $s | Select-Object Role,Phase,Pid,Worktree,Branch,ExitCode,Log
        } | Format-Table -AutoSize
    }
    $worktrees | Format-Table Path,Branch,Head -AutoSize
    exit 0
}

$selected = @($Chantiers | ForEach-Object { $_.ToUpperInvariant() } | Select-Object -Unique)
$review = $null
if ($RevueFile) {
    $review = Get-Content -Encoding UTF8 -LiteralPath $RevueFile -Raw | ConvertFrom-Json
    if ($review.BaseCommit -ne $baseCommit -or $review.Verdict -ne 'aucun chevauchement trouve' -or !$review.Reviewer) {
        throw 'La revue doit designer ce commit, un relecteur independant et un verdict favorable.'
    }
    if ($dirty.Count) { throw 'Une mission de realisation exige une base commitee et relue ; les modifications du clone sont conservees.' }
}
$plan = @()
foreach ($id in $selected) {
    if (!$catalog.ContainsKey($id)) { throw "Chantier $id absent ou inactif dans le catalogue actuel." }
    $c = $catalog[$id]
    $historicalRef = if ($id -eq 'CTRL') { '' } else { "origin/$($c.HistoricalBranch)" }
    if ($historicalRef) { $null = Invoke-Git $repoRoot @('rev-parse', '--verify', "$historicalRef^{commit}") }
    $taskLines = @(($suivi -split '\r?\n') | Where-Object { $_ -match ('^\|\s*' + [regex]::Escape($id) + '\s*\|') })
    $existingLocal = @(Invoke-Git $repoRoot @('for-each-ref', '--format=%(refname:short)', "refs/heads/devin/$($id.ToLowerInvariant())-*"))
    # M/N sont deja pris en charge. Ne pas creer un second auteur depuis un suivi perime.
    if ($existingLocal.Count -and $id -in @('M', 'N')) {
        throw "$id possede deja une mission locale ($($existingLocal -join ', ')). Utiliser CTRL pour la revue ; ne pas dupliquer la session existante."
    }
    $slug = ($c.HistoricalBranch -replace '^claude/', '') -replace '[^a-zA-Z0-9/-]', '-'
    $branch = "devin/$slug-local-$($baseCommit.Substring(0, 12))"
    $path = Join-Path $WorktreesRoot ($id.ToLowerInvariant() + '-' + $baseCommit.Substring(0, 12))
    $entry = Join-Path $stateRoot ($id.ToLowerInvariant() + '-' + $baseCommit.Substring(0, 12))
    $allowed = @(); $mode = 'inventaire et verification, produit en lecture seule'
    if ($review -and $id -ne 'CTRL') {
        $approval = @($review.Missions | Where-Object { $_.Role -eq $id })
        if ($approval.Count -ne 1 -or !$approval[0].Mission -or !@($approval[0].Files).Count) { throw "Mission et fichiers manquants dans la revue pour $id." }
        $allowed = @($approval[0].Files); $mode = $approval[0].Mission
    }
    $plan += [pscustomobject]@{ Role = $id; Name = $c.Name; Fiche = $c.Fiche; HistoricalRef = $historicalRef;
        Branch = $branch; Worktree = $path; Entry = $entry; TaskLines = $taskLines; Mode = $mode; Allowed = $allowed }
}
$plan | Select-Object Role,Mode,Branch,Worktree | Format-Table -Wrap -AutoSize
if ($Action -eq 'Plan') { exit 0 }

$devin = if ($Action -eq 'Lancement') { Get-Devin } else { '' }
New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
$orchestrationLock = [IO.File]::Open((Join-Path $stateRoot 'orchestration.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
try {
    # Preflight de TOUT le groupe avant de creer un dossier ou lancer un agent.
    foreach ($p in $plan) {
        $launches = @(Get-ChildItem -LiteralPath $stateRoot -Recurse -Filter '*.launch.json')
        foreach ($launchFile in $launches) {
            $launch = Get-Content -Encoding UTF8 -LiteralPath $launchFile.FullName -Raw | ConvertFrom-Json
            if ($launch.Role -eq $p.Role -and (Test-RecordedProcess $launch)) { throw "Une session $($p.Role) est deja active (PID $($launch.Pid))." }
        }
        $lockPath = Join-Path $stateRoot ($p.Role + '.session.lock')
        $probe = [IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None'); $probe.Dispose()
        $registered = @($worktrees | Where-Object { $_.Branch -eq $p.Branch -or ([IO.Path]::GetFullPath($_.Path)) -eq $p.Worktree })
        if ($registered.Count) {
            if ($registered.Count -ne 1 -or $registered[0].Branch -ne $p.Branch -or ([IO.Path]::GetFullPath($registered[0].Path)) -ne $p.Worktree -or $registered[0].Locked) { throw "Worktree incompatible ou verrouille pour $($p.Role)." }
            $ownerFile = Join-Path $p.Entry 'owner.json'
            if (!(Test-Path -LiteralPath $ownerFile)) { throw "Worktree preexistant non gere : $($p.Worktree)." }
            $owner = Get-Content -Encoding UTF8 -LiteralPath $ownerFile -Raw | ConvertFrom-Json
            if ($owner.BaseCommit -ne $baseCommit -or $owner.Branch -ne $p.Branch -or $owner.Worktree -ne $p.Worktree) { throw 'Identite du worktree incoherente.' }
            if (@(Invoke-Git $p.Worktree @('status', '--porcelain')).Count -or (Invoke-Git $p.Worktree @('rev-parse', 'HEAD')) -ne $baseCommit) { throw "Travail existant conserve : $($p.Worktree). Choisir une nouvelle base revue apres integration." }
        } else {
            if (Test-Path -LiteralPath $p.Worktree) { throw "Dossier deja present, conserve : $($p.Worktree)." }
            & git.exe -C $repoRoot show-ref --verify --quiet "refs/heads/$($p.Branch)"
            if ($LASTEXITCODE -eq 0) { throw "Branche deja presente, conservee : $($p.Branch)." }
            if ($LASTEXITCODE -ne 1) { throw 'Impossible de verifier les branches existantes.' }
        }
    }
    New-Item -ItemType Directory -Path $WorktreesRoot -Force | Out-Null
    foreach ($p in $plan) {
        if (!(Test-Path -LiteralPath $p.Worktree)) {
            $null = Invoke-Git $repoRoot @('worktree', 'add', '-b', $p.Branch, $p.Worktree, $baseCommit)
            New-Item -ItemType Directory -Path $p.Entry -Force | Out-Null
            Write-Json (Join-Path $p.Entry 'owner.json') @{ BaseCommit = $baseCommit; Branch = $p.Branch; Worktree = $p.Worktree }
        }
    }
    if ($Action -eq 'Preparation') { Write-Host 'Worktrees prepares. Aucune session Devin lancee.'; exit 0 }
    $runId = [guid]::NewGuid().ToString('N')
    $processes = @()
    foreach ($p in $plan) {
        $runDir = Join-Path $p.Entry $runId
        New-Item -ItemType Directory -Path $runDir -Force | Out-Null
        $prompt = @"
Tu es le role $($p.Role) de Project OS. Session Devin LOCALE distincte.
Branche exclusive : $($p.Branch). Dossier exclusif : $($p.Worktree).
Assemblage de reference : $baseCommit ; reference historique : $($p.HistoricalRef).
Lis AGENTS.md, CLAUDE.md, docs/DEVIN_LOCAL.md et les documents qu'ils demandent,
puis $($p.Fiche), docs/coordination/SUIVI_LOCAL.md, le registre des responsabilites
et docs/chantiers/controle/PROCEDURE.md. Inspecte aussi les branches non integrees.
Le suivi est potentiellement perime ; commits, diffs et fichiers priment.

Mission : $($p.Mode).
Travaux notes dans le suivi pour ton role :
$($p.TaskLines -join "`n")

Premiere vague sans revue fournie : pas de modification des fichiers suivis, pas
de commit, pas de nouvelle attribution. Produis un inventaire borne, avec preuves,
dependances, fichiers proposes, tests et prochaine mission. Q execute les tests
qualite existants sur la copie isolee. S compare le guide a Mon travail, a la charte
et aux icones, propose les corrections et captures necessaires sans les appliquer.
CTRL revoit independamment les missions et branches non integrees, notamment N
et M : determine si elles sont integrees depuis leur livraison, car le depot
peut evoluer pendant cette execution. Ne modifie pas leurs dossiers. K inventorie le
reste L1 puis L2-L7 ; L5/L7 exigent les moments B. G/L/U restent sans relance sauf
reste prouve ; O/P/R : verifier l'inventaire avant d'attribuer un developpement.
Rapport et etat de reprise a ecrire uniquement dans : $runDir

Si une revue explicite accompagne cette mission, seuls les fichiers suivants
peuvent etre modifies : $($p.Allowed -join ', '). Sans fichiers autorises, reste
en lecture seule. Respecte les decisions, migrations figees, perimetres et moments
A/B/C. Aucun changement de branche, merge, rebase, reset, nettoyage ou push.
Ne touche pas aux worktrees existants des autres ni aux donnees personnelles.
M et N ne doivent pas modifier ensemble sync-retrait-declencheurs.test.ts.
Utilise npm.cmd, Node >=22.13 et des dependances propres a ce worktree. Le lanceur
local compatible worktree est : $(Join-Path $repoRoot 'tools/devin-local.ps1')
Il accepte -RepoPath '$($p.Worktree)'. Pas de lien node_modules vers un autre clone.
Si les dependances manquent, consigne la limite, ou prepare ce dossier exclusivement.
Restitue succes/echecs/ignores/non executes, fichiers modifies et commit eventuel.
Ne declare pas tous les UC termines. Aucune publication ni tache planifiee.
"@
        $promptFile = Join-Path $runDir 'mission.txt'
        [IO.File]::WriteAllText($promptFile, $prompt, [Text.UTF8Encoding]::new($false))
        $configPath = Join-Path $runDir 'session.json'
        Write-Json $configPath @{ Role = $p.Role; Branch = $p.Branch; Worktree = $p.Worktree;
            Lock = (Join-Path $stateRoot ($p.Role + '.session.lock')); Prompt = $promptFile;
            Status = (Join-Path $runDir 'session.status.json'); Log = (Join-Path $runDir 'devin.log');
            Export = (Join-Path $runDir 'conversation.json'); Devin = $devin; PermissionMode = $PermissionMode;
            PreparerDependances = [bool]$PreparerDependances; LocalLauncher = (Join-Path $repoRoot 'tools/devin-local.ps1') }
        # Encodage PowerShell : pas de reconstruction fragile des arguments Windows.
        $call = "& '$($PSCommandPath.Replace("'", "''"))' -Action Session -SessionConfig '$($configPath.Replace("'", "''"))'"
        $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($call))
        $child = Start-Process -FilePath (Get-Command powershell.exe).Source -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded) -WindowStyle Hidden -PassThru
        Write-Json (Join-Path $runDir 'process.launch.json') @{ Role = $p.Role; Pid = $child.Id; StartUtc = $child.StartTime.ToUniversalTime().ToString('o') }
        $processes += [pscustomobject]@{ Role = $p.Role; ProcessId = $child.Id; Worktree = $p.Worktree; Log = (Join-Path $runDir 'devin.log') }
    }
    # Pas de -Wait : tous les processus sont demarres avant de rendre la main.
    $processes | Format-Table -Wrap -AutoSize
    Write-Host 'Processus demarres en parallele. Statut et journaux confirment le demarrage du CLI et son resultat.'
} finally { $orchestrationLock.Dispose() }
