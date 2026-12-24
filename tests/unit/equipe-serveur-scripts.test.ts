/**
 * D-541 : garde des scripts d'installation du petit serveur, lisible sur toute machine. Ils tournent avec les droits d'administrateur à côté des
 * données d'une équipe : rien n'est effacé ni remplacé, et tout refus vient avant la première écriture. L'installation pour de vrai est jouée sous
 * Windows (`tests/integration/equipe-serveur-programme.test.ts`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lire = (nom: string): string => readFileSync(`resources/serveur-equipe/${nom}`, 'utf8');
/** Sans l'aide du haut ni les commentaires. */
const code = (nom: string): string => lire(nom).replace(/^<#[\s\S]*?#>/, '').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const installer = code('installer.ps1');
const desinstaller = code('desinstaller.ps1');
/** Vrai si chaque morceau est là, après le précédent. */
const dansLOrdre = (texte: string, ...morceaux: string[]): void => {
  let ici = -1;
  for (const m of morceaux) {
    const la = texte.indexOf(m, ici + 1);
    expect(la, m).toBeGreaterThan(ici);
    ici = la;
  }
};

describe('installateur du petit serveur', () => {
  it('mise à jour : reprend le dossier du serveur en place, et refuse d’en changer', () => {
    dansLOrdre(installer,
      '$ancienne = Get-ScheduledTask -TaskName $nom',
      `[regex]::Match([string]$ancienne.Actions[0].Arguments, '--donnees "([^"]+)"')`,
      'if (-not $lu.Success) { throw',
      "if ($PSBoundParameters.ContainsKey('Donnees') -and $Donnees -ne $enPlace) {\n    throw",
      'if (-not (Test-Path -LiteralPath $enPlace -PathType Container)) { throw',
      '$Donnees = $enPlace',
      "$gardes = Join-Path $Donnees 'serveur\\reglages.json'",
      'Register-ScheduledTask -Force -TaskName $nom ');
  });
  it('envoie vers le retrait de ce paquet, jamais vers celui, plus ancien, qui effaçait le dossier du programme en bloc', () => {
    expect(installer).toContain("$retrait = Join-Path $ici 'desinstaller.ps1'");
    dansLOrdre(installer, '$enPlace = Chemin', 'if (SeMelent $enPlace $programme) {\n    throw', "if ($PSBoundParameters.ContainsKey('Donnees')");
    // Ni un refus ni un autre message ne nomme le fichier sans dire lequel.
    for (const [message] of installer.matchAll(/(throw|Write-Host) ".*"/g)) expect(message).not.toContain('desinstaller.ps1');
    expect(installer.match(/ancez (d'abord )?\$retrait/g)).toHaveLength(3);
  });
  it('tous les refus viennent avant la première écriture, dont les copies dans les données et le dossier du programme', () => {
    dansLOrdre(installer,
      'if (-not (Test-Path -LiteralPath (Join-Path $ici $fichier) -PathType Leaf)) {\n    throw',
      "if ($copies -ne '' -and (SeMelent $copies $Donnees)) {\n  throw",
      'if ($dossier -ne \'\' -and (SeMelent $dossier $programme)) { throw',
      'Controler $Donnees $nom',
      "if ($copies -ne '') { Controler $copies",
      'try {\n  Proteger $Donnees $nom',
      'Stop-ScheduledTask -TaskName $nom',
      'Copy-Item');
    const controle = installer.slice(installer.indexOf('function Controler'), installer.indexOf('function Proteger'));
    expect(controle).toContain('.IsReady) { throw');
    expect(controle).not.toMatch(/New-Item|icacls|Regler/);
    // Comparaison sans les majuscules, dans les deux sens.
    expect(installer).toContain('return "$un\\".StartsWith("$autre\\", $regle) -or "$autre\\".StartsWith("$un\\", $regle)');
    expect(installer).toContain('$regle = [StringComparison]::OrdinalIgnoreCase');
  });
  it('arrêt en route : seul un dossier créé par ce lancement, et vide, repart ; rien d’autre n’est effacé', () => {
    dansLOrdre(installer, 'New-Item -ItemType Directory -Path $dossier | Out-Null; $crees.Add($dossier)', '[void]$crees.Remove($Donnees)', '[void]$crees.Remove($copies)', 'finally {', '[IO.Directory]::Delete($dossier)');
    expect(installer.match(/Delete\(/g)).toHaveLength(1);
    expect(installer).not.toMatch(/Remove-Item|Clear-|Move-Item|Rename-Item|\brd\b|\bdel\b/i);
  });
  it('mise à jour arrêtée en route : dit que le serveur est arrêté, avec la commande qui le redémarre', () => {
    dansLOrdre(installer,
      '$coupe = $false\ntry {',
      'if ($ancienne) {\n    Stop-ScheduledTask -TaskName $nom\n    $coupe = $true',
      'Copy-Item',
      'Register-ScheduledTask',
      'New-NetFirewallRule',
      '  Start-ScheduledTask -TaskName $nom\n  $coupe = $false\n}\nfinally {',
      'if ($coupe) {',
      `Write-Host "  Start-ScheduledTask -TaskName '$nom'"`);
    expect(installer.match(/\$coupe = /g)).toHaveLength(3);
  });
  it('un chemin relu reste une donnée : jamais exécuté, jamais pris pour un motif', () => {
    for (const script of [installer, desinstaller]) {
      expect(script).not.toMatch(/Invoke-Expression|\biex\b|ScriptBlock|Start-Process|cmd(\.exe)? \/c/i);
      for (const [appel] of script.matchAll(/(Test-Path|Get-Item|Get-ChildItem|Get-Content|Copy-Item|Remove-Item|Set-Location|Unblock-File) .*/g)) expect(appel).toContain('-LiteralPath');
    }
  });
  it('réseau classé public : dit avec la commande à lancer, jamais changé d’office, et l’adresse reste la dernière ligne', () => {
    dansLOrdre(installer, 'if (-not $repond) {', "Where-Object { $_.NetworkCategory -eq 'Public' }", '& $node $serveur lien');
    for (const ligne of installer.split('\n').filter((l) => l.includes('Set-NetConnectionProfile'))) expect(ligne).toMatch(/^\s*Write-Host "/);
    expect(installer).toMatch(/Write-Host ".*Set-NetConnectionProfile -InterfaceIndex \$\(\$reseau\.InterfaceIndex\) -NetworkCategory Private"/);
    expect(installer).toContain('-Profile Domain, Private');
  });
});

describe('retrait du petit serveur', () => {
  it('sort du dossier à retirer, et n’en ôte que les fichiers posés par l’installateur : ce qui s’y trouve d’autre reste', () => {
    dansLOrdre(desinstaller,
      `[regex]::Match([string]$posee.Actions[0].Arguments, '--donnees "([^"]+)"')`,
      'Unregister-ScheduledTask',
      'Set-Location -LiteralPath $env:SystemRoot',
      '[Environment]::CurrentDirectory = $env:SystemRoot',
      'foreach ($fichier in @(',
      '$pose = Join-Path $programme $fichier',
      'Remove-Item -Force -LiteralPath $pose }',
      '[IO.Directory]::Delete($programme)',
      'if (Get-ChildItem -Force -LiteralPath $programme | Select-Object -First 1) {');
    // Un effacement en bloc emporterait les données d'une équipe rangées là, par leur nom ou par un lien.
    expect(desinstaller).not.toMatch(/-Recurse|Clear-|\bMove-Item|Rename-Item|\brd\b|\bdel\b/i);
    expect(desinstaller.match(/Remove-Item/g)).toHaveLength(1);
    expect(desinstaller.match(/Delete\(/g)).toHaveLength(1);
    const poses = (script: string): string => /@\('node\.exe'[^)]*\)/.exec(script)![0];
    expect(poses(desinstaller)).toBe(poses(installer));
  });
  it('dit où sont les données, et « toujours là » seulement après les avoir vues', () => {
    dansLOrdre(desinstaller,
      'Unregister-ScheduledTask',
      "if ($donnees -eq '') {",
      `elseif (Test-Path -LiteralPath $donnees) { "Les données de l'équipe sont toujours là ($donnees)`,
      `else { "Le dossier des données de l'équipe est introuvable : $donnees.`,
      'Write-Host "Le serveur est arrêté. $ou"',
      'Remove-Item');
    expect(desinstaller.match(/toujours là/g)).toHaveLength(1);
  });
});

describe('modes d’emploi', () => {
  it('disent, sous Windows, comment arrêter, redémarrer et lancer une commande', () => {
    for (const texte of [lire('LISEZ-MOI.txt'), readFileSync('docs/guide/SERVEUR-EQUIPE.md', 'utf8')]) {
      expect(texte).toContain("Stop-ScheduledTask -TaskName 'Project OS Serveur'");
      expect(texte).toContain("Start-ScheduledTask -TaskName 'Project OS Serveur'");
      expect(texte).toContain('& "$s\\node.exe" "$s\\serveur.js" verifier --donnees $d');
      expect(texte).toMatch(/fenêtre .*administrateur/);
    }
    expect(readFileSync('docs/guide/SERVEUR-EQUIPE.md', 'utf8')).toContain('Set-NetConnectionProfile -InterfaceIndex <numéro> -NetworkCategory Private');
  });
});
