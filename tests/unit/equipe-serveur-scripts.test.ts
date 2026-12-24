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
      'return [regex]::Match([string]$tache.Actions[0].Arguments, $motif).Groups[1].Value',
      '$ancienne = Get-ScheduledTask -TaskName $nom',
      `$lu = Relu $ancienne '--donnees "([^"]+)"'`,
      "if ($lu -eq '') { throw",
      "if ($PSBoundParameters.ContainsKey('Donnees') -and $Donnees -ne $enPlace) {\n    throw",
      'if (-not (Test-Path -LiteralPath $enPlace -PathType Container)) { throw',
      '$Donnees = $enPlace',
      'Register-ScheduledTask -Force -TaskName $nom ');
  });
  it('relance sans réglage : port et adresse de la tâche, même après un démarrage raté, avant ceux que garde le dossier des données', () => {
    dansLOrdre(installer,
      // Au début de la ligne : quoi que contienne reglages.json, qui peut venir d'une autre machine.
      `\nif ($Port -eq 0) { $Port = Relu $ancienne '" --port (\\d+)' }`,
      `\nif ($Adresse -eq '') { $Adresse = Relu $ancienne '" --port \\d+ --adresse "([^"]+)"' }`,
      '$gardes = "$Donnees\\serveur\\reglages.json"',
      '\nif ($Port -eq 0 -and (Test-Path -LiteralPath $gardes)) { $Port = (Get-Content -Raw -LiteralPath $gardes | ConvertFrom-Json).port }',
      'if ($Port -eq 0) { $Port = 8743 }',
      '$reglages = "--donnees `"$Donnees`" --port $Port"\n  if ($Adresse -ne \'\') { $reglages += " --adresse `"$Adresse`"" }',
      // La commande à copier reste à la fin.
      "garde le port et l'adresse demandés : pour en changer, redonnez -Port ou -Adresse.",
      'demarrer $reglages"\n}');
  });
  it('-Reprendre sans équipe à reprendre : refusé avant toute création, en disant où elle est quand elle se trouve', () => {
    dansLOrdre(installer,
      'return (Test-Path -LiteralPath "$dossier\\serveur\\cle.pem") -or',
      '$aReprendre = AUneEquipe $Donnees',
      // Seul le dossier des copies est là : -Reprendre n'est pas la suite pour un serveur neuf.
      'if (-not $aReprendre) { throw "Le dossier $dossier existe déjà. Pour une équipe neuve, choisissez-en un autre.',
      'Controler $Donnees $nom\nif ($Reprendre -and -not $aReprendre) {',
      "'Donnez avec -Donnees le dossier où sont les données de l''équipe, ou leur sauvegarde (celui qui contient le dossier serveur).'",
      'Get-ChildItem -Directory -Force -LiteralPath $Donnees',
      '+ $copies) {',
      // Après un retrait : les données à jour d'abord, la copie de la nuit d'avant seulement si elles sont perdues.
      "if (-not $ancienne -and $copies -ne '' -and (AUneEquipe $copies)) {",
      '$conseil = "Si les données de l\'équipe existent encore, donnez leur dossier avec -Donnees. Seulement si elles sont perdues,',
      'throw "Rien à reprendre dans $Donnees. $conseil"',
      'try {\n  Proteger $Donnees $nom');
  });
  it('copie de nuit en cours : refusée d’avance, sans couper ni la copie ni le serveur', () => {
    dansLOrdre(installer,
      '$deNuit = Get-ScheduledTask -TaskName "$nom - sauvegarde"',
      `if ($deNuit -and $deNuit.State -eq 'Running') {\n  throw "La copie de nuit est en cours.`,
      'try {\n  Proteger $Donnees $nom',
      'Stop-ScheduledTask -TaskName $nom\n');
    expect(installer).not.toMatch(/^\s*Stop-ScheduledTask .*sauvegarde/m);
  });
  it('copie de nuit : dite à la fin, et -Sauvegarde citée chaque fois qu’il faut changer de dossier', () => {
    dansLOrdre(installer,
      "$suite = 'puis relancez avec -Donnees, -Reprendre et, pour garder une copie de nuit, -Sauvegarde.'",
      'if (-not $repond) {',
      `if ($copies -eq '') { $copies = Relu $deNuit 'sauvegarder "([^"]+)"' }`,
      'Write-Host "Copie de nuit : vers $copies"',
      "Write-Host 'Copie de nuit : aucune.",
      '& $node $serveur lien');
    for (const [message] of installer.matchAll(/throw ".*\$retrait.*"/g)) expect(message).toContain('$suite"');
  });
  it('un dossier déjà réglé est reconnu quelles que soient les majuscules', () => {
    expect(installer).toContain('.Arguments.IndexOf("`"$dossier`"", [StringComparison]::OrdinalIgnoreCase) -ge 0)');
    expect(installer).not.toContain('.Contains("`"');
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
  it('dit que la copie de nuit s’arrête, vers où elle allait et ce qu’il faut redonner, avant de retirer sa tâche', () => {
    dansLOrdre(desinstaller,
      `'sauvegarder "([^"]+)"').Groups[1].Value`,
      // Sans le dossier des données, la réinstallation chercherait l'équipe ailleurs, et ne trouverait que la copie de la nuit.
      `$dossier = if ($donnees -ne '') { "-Donnees \`"$donnees\`" " } else { '' }`,
      'redonnez $dossier-Sauvegarde `"$([IO.Path]::GetDirectoryName($vers))`" -Reprendre."',
      "if ($posee.State -eq 'Running') { $copie +=",
      'Unregister-ScheduledTask',
      "if ($copie -ne '') { Write-Host $copie }",
      'Remove-Item');
  });
});

describe('modes d’emploi', () => {
  it('disent, sous Windows, comment arrêter, redémarrer et lancer une commande', () => {
    for (const texte of [lire('LISEZ-MOI.txt'), readFileSync('docs/guide/SERVEUR-EQUIPE.md', 'utf8')]) {
      expect(texte).toContain("Stop-ScheduledTask -TaskName 'Project OS Serveur'");
      expect(texte).toContain("Start-ScheduledTask -TaskName 'Project OS Serveur'");
      expect(texte).toContain('& "$s\\node.exe" "$s\\serveur.js" verifier --donnees $d');
      expect(texte).toMatch(/fenêtre .*administrateur/);
      // Sans -Donnees, le script ne trouverait pas la sauvegarde ; sans -Sauvegarde, plus de copie de nuit.
      expect(texte).toContain('installer.ps1 -Donnees E:\\Equipe -Reprendre -Sauvegarde D:\\');
    }
    expect(readFileSync('docs/guide/SERVEUR-EQUIPE.md', 'utf8')).toContain('Set-NetConnectionProfile -InterfaceIndex <numéro> -NetworkCategory Private');
  });
});
