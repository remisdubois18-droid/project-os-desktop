param(
    [ValidateSet('Preparation', 'Demarrage', 'Verification')]
    [string]$Action = 'Demarrage',
    [string]$RepoPath
)

$ErrorActionPreference = 'Stop'
if (!$RepoPath) { $RepoPath = Join-Path $PSScriptRoot '..' }
$repoRoot = [System.IO.Path]::GetFullPath($RepoPath)
$previousLocation = Get-Location
$variableNames = @('PATH', 'npm_config_cache', 'ELECTRON_CACHE', 'electron_config_cache', 'PROJECT_OS_USER_DATA', 'PROJECT_OS_WORKSPACES_DIR', 'ELECTRON_RUN_AS_NODE')
$previousEnvironment = @{}
foreach ($name in $variableNames) {
    $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$resultCode = 0
$operationLock = $null

function Invoke-Checked {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "La commande $Executable $($Arguments -join ' ') a echoue (code $LASTEXITCODE)."
    }
}

try {
    Set-Location -LiteralPath $repoRoot
    if (!(Test-Path -LiteralPath 'package-lock.json') -or !(Test-Path -LiteralPath 'src/main/main.ts')) {
        throw 'Le code applicatif est absent. Utilisez la branche devin/preparation-locale, issue de origin/claude/cool-curie-c6snmd.'
    }
    # Un worktree a un fichier .git : resoudre son dossier administratif propre,
    # jamais --git-common-dir (qui partagerait profil, espaces et verrou).
    $gitAdmin = & git.exe -C $repoRoot rev-parse --absolute-git-dir
    if ($LASTEXITCODE -ne 0 -or !$gitAdmin) {
        throw 'Le dossier doit etre un clone ou un worktree Git valide.'
    }
    $localRoot = Join-Path $gitAdmin.Trim() 'devin-local'
    New-Item -ItemType Directory -Path $localRoot -Force | Out-Null
    try {
        $operationLock = [System.IO.File]::Open((Join-Path $localRoot 'operation.lock'), [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
    } catch {
        throw 'Un autre lanceur Devin utilise deja ce clone. Attendez sa fin ou fermez son application avant de preparer ou verifier.'
    }
    # Un lanceur appele depuis un processus Electron (agent, editeur) peut heriter de ELECTRON_RUN_AS_NODE,
    # qui ferait demarrer electron.exe comme Node.js (echec « bad option: --remote-debugging-port »).
    # Retiree pour les processus enfants de ce lanceur seulement ; valeur d'origine restauree en finally.
    Remove-Item -LiteralPath 'Env:ELECTRON_RUN_AS_NODE' -ErrorAction SilentlyContinue
    $nodePath = (Get-Command node.exe -ErrorAction Stop).Source
    $npmPath = (Get-Command npm.cmd -ErrorAction Stop).Source
    if (!(Get-Command openssl.exe -ErrorAction SilentlyContinue)) {
        $gitPath = (Get-Command git.exe -ErrorAction Stop).Source
        $gitRoot = Split-Path -Parent (Split-Path -Parent $gitPath)
        $gitTools = Join-Path $gitRoot 'usr/bin'
        if (Test-Path -LiteralPath (Join-Path $gitTools 'openssl.exe')) {
            $env:PATH = "$gitTools;$env:PATH"
        } elseif ($Action -eq 'Verification') {
            throw 'OpenSSL est requis par les tests HTTPS. Installez Git for Windows avec ses outils ou ajoutez openssl.exe au PATH de cette session.'
        }
    }
    $versionText = & $nodePath -p 'process.versions.node'
    if ($LASTEXITCODE -ne 0 -or [version]$versionText -lt [version]'22.13.0') {
        throw 'Node.js 22.13 ou plus est requis. La preparation a ete verifiee avec Node.js 24.21.0.'
    }

    $env:npm_config_cache = Join-Path $localRoot 'cache/npm'
    $env:ELECTRON_CACHE = Join-Path $localRoot 'cache/electron'
    $env:electron_config_cache = $env:ELECTRON_CACHE
    $electronInstaller = Join-Path $repoRoot 'node_modules/electron/install.js'
    $electronBinary = Join-Path $repoRoot 'node_modules/electron/dist/electron.exe'

    if ($Action -eq 'Preparation') {
        Invoke-Checked -Executable $npmPath -Arguments @('ci', '--no-audit', '--no-fund')
        # Moteur SQLite chiffrant (D-315, D-342) : module natif precompile livre par npm ci.
        Invoke-Checked -Executable $nodePath -Arguments @('-e', "const D = require('better-sqlite3-multiple-ciphers'); new D(':memory:').close(); console.log('Moteur SQLite disponible.');")
        # Electron 44 fournit un installateur explicite ; npm ci seul ne telecharge pas son executable.
        Invoke-Checked -Executable $nodePath -Arguments @($electronInstaller)
        Invoke-Checked -Executable $npmPath -Arguments @('run', 'build')
        Write-Host 'Preparation terminee. Utilisez DEVIN-LANCER.cmd pour ouvrir le projet.'
    } else {
        if (!(Test-Path -LiteralPath $electronBinary)) {
            throw 'Dependances ou moteur Electron absents. Executez DEVIN-PREPARER.cmd.'
        }
        if ($Action -eq 'Verification') {
            Invoke-Checked -Executable $npmPath -Arguments @('run', 'verify')
            Write-Host 'Verification complete reussie.'
        } else {
            if (!$env:PROJECT_OS_USER_DATA) {
                $env:PROJECT_OS_USER_DATA = Join-Path $localRoot 'profil'
            }
            if (!$env:PROJECT_OS_WORKSPACES_DIR) {
                $env:PROJECT_OS_WORKSPACES_DIR = Join-Path $localRoot 'espaces'
            }
            New-Item -ItemType Directory -Path $env:PROJECT_OS_USER_DATA, $env:PROJECT_OS_WORKSPACES_DIR -Force | Out-Null
            Write-Host "Profil de developpement : $env:PROJECT_OS_USER_DATA"
            Write-Host "Espaces de developpement : $env:PROJECT_OS_WORKSPACES_DIR"
            Invoke-Checked -Executable $npmPath -Arguments @('run', 'dev')
        }
    }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    $resultCode = 1
} finally {
    if ($null -ne $operationLock) { $operationLock.Dispose() }
    Set-Location -LiteralPath $previousLocation.Path
    foreach ($name in $variableNames) {
        [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
    }
}
exit $resultCode
