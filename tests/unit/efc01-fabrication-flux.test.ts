/**
 * EFC-01 (audit du 21/12/2026) et P2 (décision du propriétaire du 21/12/2026) : flux « Fabrication de l'installateur ».
 * Remise : lancé par l'étiquette v<version> (posée depuis le poste par `npm run remise:github`), après contrôle de
 * l'étiquette ; essai : à la demande, sur main ou version-2. Le flux ne pose ni ne publie rien ; attestation de provenance sur les .exe
 * dans un travail à part ; droits réduits au strict nécessaire ; actions épinglées par empreinte. Contrôle de l'étiquette :
 * `scripts/ci/controle-etiquette.mjs`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { problemesEtiquette } from '../../scripts/ci/controle-etiquette.mjs';

const wf = readFileSync('.github/workflows/fabrication-installateur.yml', 'utf8');
/** Sans les lignes de commentaire (elles nomment `npm run dist:win` pour dire qu'il n'est pas appelé). */
const code = wf.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const bloc = (nom: string) => {
  const debut = wf.indexOf(`\n  ${nom}:\n`);
  const suite = wf.slice(debut + 1).search(/\n {2}[a-z-]+:\n/);
  return suite < 0 ? wf.slice(debut) : wf.slice(debut, debut + 1 + suite);
};

describe('flux de fabrication de l’installateur (EFC-01)', () => {
  it('déclenché par une étiquette v<version> ou à la demande ; jamais par une fusion ni un passage programmé', () => {
    expect(wf).toMatch(/^on:\n {2}push:\n {4}tags: \['v\*'\]\n {2}workflow_dispatch:\n\n/m);
    expect(wf).not.toMatch(/^\s+(pull_request|schedule|release|merge_group|branches):/m);
  });
  it('contrôle d’abord l’étiquette (ou main et version-2 pour un essai), puis fabrique ; ne remet ni ne publie rien', () => {
    const controle = bloc('controle');
    expect(controle).toContain("if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/version-2' || startsWith(github.ref, 'refs/tags/v')");
    expect(controle).toMatch(/ETIQUETTE: \$\{\{ github\.ref_name \}\}\n {8}run: node scripts\/ci\/controle-etiquette\.mjs "\$ETIQUETTE"/);
    expect(bloc('composant-one')).toContain('needs: controle');
    expect(bloc('installateur')).toContain('needs: composant-one');
    expect(wf).toContain('node scripts/dist-win.mjs');
    expect(wf).toContain('node scripts/dist-win-complet.mjs');
    expect(code).not.toMatch(/npm(\.cmd)? run dist:win|version-remise|git (tag|push)|gh release|contents: write/);
    // Le contrôle importe les règles de version-remise.mjs (qui importent esbuild) : dépendances installées avant lui.
    expect(controle.indexOf('run: npm ci --ignore-scripts')).toBeGreaterThan(0);
    expect(controle.indexOf('run: npm ci --ignore-scripts')).toBeLessThan(controle.indexOf('controle-etiquette.mjs'));
    // Aucune expression `${{ … }}` dans un script (ligne seule ou bloc `run: |`) : l'étiquette passe par une variable.
    const scripts: string[] = [];
    const lignes = wf.split('\n');
    lignes.forEach((l, i) => {
      const m = /^(\s*)(?:- )?run: (.*)$/.exec(l);
      if (!m) return;
      if (!/^[|>]-?$/.test(m[2]!.trim())) return void scripts.push(m[2]!);
      for (let k = i + 1; k < lignes.length && (lignes[k]!.trim() === '' || lignes[k]!.search(/\S/) > m[1]!.length); k++) scripts.push(lignes[k]!);
    });
    expect(scripts.length).toBeGreaterThan(10);
    expect(scripts.filter((l) => l.includes('${{'))).toEqual([]);
  });
  it('le petit serveur d’équipe part avec l’installateur : fabriqué, son empreinte écrite, les deux déposés, et dit dans la remise', () => {
    const installateur = bloc('installateur');
    const [construit, depose] = [installateur.indexOf('node scripts/build-team-server.mjs --windows'), installateur.indexOf('uses: actions/upload-artifact@')];
    // Il télécharge Node : fait avant toute étape longue, un échec ne perd pas des installateurs déjà construits.
    expect(construit).toBeGreaterThan(installateur.indexOf('npm.cmd ci'));
    for (const longue of ['fetch-local-stt.mjs', 'prepare-composants.mjs', 'dist-win.mjs', 'dist-win-complet.mjs']) expect(installateur.indexOf(`node scripts/${longue}`), longue).toBeGreaterThan(construit);
    expect(installateur.slice(construit, depose)).toMatch(/node scripts\/build-team-server\.mjs --windows\n\s+if \(\$LASTEXITCODE -ne 0\) \{ exit \$LASTEXITCODE \}/);
    // Le même nom que celui que donne la construction.
    expect(installateur).toContain('Get-Item "release/Project-OS-Serveur-equipe-$version-windows.zip"');
    expect(readFileSync('scripts/build-team-server.mjs', 'utf8')).toContain('`Project-OS-Serveur-equipe-${version}-windows.zip`');
    expect(installateur.slice(construit, depose)).toContain('Out-File -FilePath "release/$($zip.Name).sha256" -Encoding ascii');
    for (const fichier of ['*.zip', '*.zip.sha256']) expect(installateur.slice(depose)).toContain(`            release/Project-OS-Serveur-equipe-${fichier}\n`);
    for (const page of ['docs/exploitation/REMISE_INSTALLATEUR.md', 'docs/guide/17-equipe.md', 'docs/guide/SERVEUR-EQUIPE.md']) expect(readFileSync(page, 'utf8'), page).toContain('Project-OS-Serveur-equipe-');
  });
  it('essai sur un vrai poste : la consigne protège l’Espace de travail avant l’installation', () => {
    const page = readFileSync('docs/exploitation/REMISE_INSTALLATEUR.md', 'utf8');
    const consigne = page.slice(page.indexOf("\n## Avant d'installer un essai sur son poste\n"));
    const etapes = ['3. **Sauvegardez** votre vrai', '5. **Gardez l\'installateur', "7. **Créez un Espace de travail d'essai et ouvrez-le.**", '8. **Quittez complètement**', 'Installez ensuite'].map((e) => consigne.indexOf(e));
    expect(Math.min(...etapes)).toBeGreaterThan(0);
    expect(etapes).toEqual([...etapes].sort((a, b) => a - b));
  });
  it('attestation dans un travail à part, seul à tenir le jeton, qui ne lance aucun code du dépôt', () => {
    const droits = (nom: string) => (/\n {4}permissions:\n((?: {6}.*\n)+)/.exec(bloc(nom))?.[1] ?? '').split('\n').filter((l) => /^ {6}[a-z-]+:/.test(l)).map((l) => l.trim());
    expect(wf).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(droits('composant-one')).toEqual([]);
    expect(droits('installateur')).toEqual(['contents: read']);
    expect(droits('attester')).toEqual(['contents: read', 'id-token: write', 'attestations: write']);
    const attester = bloc('attester');
    expect(attester).toContain('needs: installateur');
    expect(attester).not.toMatch(/actions\/checkout|setup-node|npm|node /);
    expect(attester).toMatch(/uses: actions\/attest@[0-9a-f]{40} # v4\.2\.2\n {8}with:\n {10}subject-path: \|\n {12}installateur\/Project-OS-Setup-\*\.exe\n {12}installateur\/Project-OS-Serveur-equipe-\*\.zip\n/);
    expect(attester).toContain('sha256sum --check --strict Project-OS-Setup-*.exe.sha256 Project-OS-Serveur-equipe-*.zip.sha256');
    expect(bloc('installateur')).not.toContain('actions/attest');
  });
  it('actions épinglées par empreinte, machines figées, aucun secret', () => {
    for (const m of wf.matchAll(/uses: (\S+)/g)) expect(m[1], m[1]).toMatch(/^actions\/[a-z/-]+@[0-9a-f]{40}$/);
    expect(code).not.toMatch(/runs-on:\s*\S*-latest|secrets\./);
  });
});

describe('contrôle de l’étiquette d’une remise (P2)', () => {
  // Un numéro qui ne sera jamais remis : la 0.9.1, prise jusque-là, l'a été (D-1454).
  const ok = { tag: 'v99.0.1', version: '99.0.1', changelog: '# Nouveautés\n\n## 99.0.1 — en préparation\n', inMain: true };
  it('étiquette conforme : rien à redire', () => {
    expect(problemesEtiquette(ok)).toEqual([]);
  });
  it('refus nommés : étiquette autre que la version, nouveautés sans entrée, version déjà remise, commit hors de main', () => {
    expect(problemesEtiquette({ ...ok, tag: 'v99.0.2' })).toEqual(['Étiquette « v99.0.2 » différente de la version de package.json (v99.0.1) : rien n\'est fabriqué.']);
    expect(problemesEtiquette({ ...ok, changelog: '## 0.9.0\n' })[0]).toContain('n\'a pas d\'entrée « ## 99.0.1 »');
    expect(problemesEtiquette({ ...ok, tag: 'v0.9.0', version: '0.9.0', changelog: '## 0.9.0\n' })).toEqual(['Version 0.9.0 déjà remise : montez la version avant d\'étiqueter.']);
    expect(problemesEtiquette({ ...ok, inMain: false })).toEqual(['Le commit étiqueté n\'est pas dans main : un installateur remis se fabrique depuis main.']);
    expect(problemesEtiquette({ ...ok, version: 'x' })[0]).toContain('Version de package.json invalide');
  });
  it('la commande du poste pose l’étiquette après les contrôles de remise, sans construire', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['remise:github']).toBe('node scripts/version-remise.mjs verifier && node scripts/version-remise.mjs etiqueter');
    expect(readFileSync('docs/exploitation/REMISE_INSTALLATEUR.md', 'utf8')).toContain('npm run remise:github');
  });
});
