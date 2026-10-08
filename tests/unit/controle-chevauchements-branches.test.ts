/**
 * EC-63 : les livraisons locales se font sur des branches `devin/*`, invisibles de l'outil quand il ne résolvait que
 * la colonne « Branche » du registre (`claude/chantier-*`, toutes intégrées : contrôles de branches vacants).
 * `localBranchChantier` épingle la convention de rattachement ; le jeu d'essai git ci-dessous vérifie de bout en bout
 * qu'une branche `devin/<id>-…` produit les constats attendus (HORS_ATTRIBUTION, MODIF_CONCURRENTE, CONFLIT_FUSION).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { run } from '../../scripts/controle/check-overlaps.mjs';
import { COORD, isLocalAssemblyBranch, localBranchChantier } from '../../scripts/controle/overlaps-lib.mjs';

const IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'U', COORD, 'CTRL'];

describe('localBranchChantier : conventions de nommage des livraisons locales (EC-63)', () => {
  it('devin/chantier-<id>-… et devin/<id>-… rattachent au chantier', () => {
    expect(localBranchChantier('devin/chantier-k-collaboration-local-afef7f9ea98c', IDS)).toBe('K');
    expect(localBranchChantier('devin/chantier-q-qualite-local-afef7f9ea98c', IDS)).toBe('Q');
    expect(localBranchChantier('devin/k-retrait-declencheurs', IDS)).toBe('K');
    expect(localBranchChantier('devin/m-connectors-0005', IDS)).toBe('M');
    expect(localBranchChantier('devin/n-extensions-0008', IDS)).toBe('N');
    expect(localBranchChantier('devin/r-imports-ton', IDS)).toBe('R');
    expect(localBranchChantier('devin/s-captures', IDS)).toBe('S');
  });

  it('ctrl/controle → CTRL, docs/coord → COORD', () => {
    expect(localBranchChantier('devin/ctrl-checkoverlaps-devin', IDS)).toBe('CTRL');
    expect(localBranchChantier('devin/controle-local-local-afef7f9ea98c', IDS)).toBe('CTRL');
    expect(localBranchChantier('devin/docs-consolidation-local', IDS)).toBe(COORD);
    expect(localBranchChantier('devin/coord-assemblage', IDS)).toBe(COORD);
  });

  it('assemblage local, hors préfixe, chantier inconnu, mot commençant par une lettre : non rattachée', () => {
    expect(localBranchChantier('devin/preparation-locale', IDS)).toBeNull();
    expect(isLocalAssemblyBranch('devin/preparation-locale')).toBe(true);
    expect(isLocalAssemblyBranch('devin/preparation-x')).toBe(true);
    expect(localBranchChantier('enamel-kepler', IDS)).toBeNull();
    expect(localBranchChantier('main', IDS)).toBeNull();
    expect(localBranchChantier('origin/claude/chantier-k-collaboration', IDS)).toBeNull();
    expect(localBranchChantier('devin/z-truc', IDS)).toBeNull(); // pas de chantier Z
    expect(localBranchChantier('devin/multi-modules', IDS)).toBeNull(); // « multi- » ≠ « m- »
    expect(localBranchChantier('devin/controle-x', IDS.filter((i) => i !== 'CTRL'))).toBeNull();
    expect(localBranchChantier('devin/', IDS)).toBeNull();
    expect(localBranchChantier('', IDS)).toBeNull();
  });
});

/* -------------------------------------------------------------------------------------------------------------- */

const REGISTRY = `# Registre

## Chantiers

| Id | Nom | Branche | Fiche | État |
|---|---|---|---|---|
| K | Collaboration | \`claude/chantier-k-collaboration\` | \`docs/chantiers/K.md\` | prévu |
| L | Formats | \`claude/chantier-l-formats\` | \`docs/chantiers/L.md\` | prévu |
| COORD | Coordination | \`main\` | — | actif |

## Responsabilités

| Id | UC | Fonction | Responsable | État | Fichiers | Preuve |
|---|---|---|---|---|---|---|

## Chevauchements connus

| Id | Objet | Chemins | Responsables | État |
|---|---|---|---|---|
`;

const fiche = (id: string, uc: string, pattern: string) => `# Chantier ${id}\n\n- **UC** : ${uc}\n\n## Fichiers attribués\n\n- \`${pattern}\`\n`;

const gitOk = spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;

describe.skipIf(!gitOk)('check-overlaps : branches devin/* visibles dans un dépôt réel (EC-63)', () => {
  let dir = '';
  const write = (path: string, text: string) => {
    mkdirSync(join(dir, path.split('/').slice(0, -1).join('/')), { recursive: true });
    writeFileSync(join(dir, path), text, 'utf8');
  };
  const gx = (args: string[]) =>
    execFileSync('git', args, {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t.t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t.t' },
    });
  const commit = (msg: string) => {
    gx(['add', '-A']);
    gx(['commit', '-m', msg]);
  };

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'check-overlaps-ec63-'));
    gx(['init', '-b', 'main']);
    gx(['config', 'core.autocrlf', 'false']);
    write('docs/chantiers/controle/REGISTRE_RESPONSABILITES.md', REGISTRY);
    write('docs/chantiers/K.md', fiche('K', 'UC-36', 'src/k/**'));
    write('docs/chantiers/L.md', fiche('L', 'UC-23', 'src/l/**'));
    write('src/z.ts', 'export const z = 1;\n');
    commit('base');
    gx(['branch', 'devin/preparation-locale']);
    // Livraison de K : fichier attribué (src/k/**) + src/z.ts hors attribution, ligne en conflit avec la suite.
    gx(['checkout', '-b', 'devin/chantier-k-demo']);
    write('src/z.ts', 'export const z = "k";\n');
    write('src/k/ka.ts', 'export const ka = 1;\n');
    commit('k');
    gx(['checkout', 'devin/preparation-locale']);
    // Livraison de L : même fichier src/z.ts (modification concurrente de K et de l'assemblage).
    gx(['checkout', '-b', 'devin/l-demo']);
    write('src/z.ts', 'export const z = "l";\n');
    write('src/l/la.ts', 'export const la = 1;\n');
    commit('l');
    gx(['checkout', 'devin/preparation-locale']);
    // L'assemblage avance sur la même ligne : modification concurrente + conflit de fusion à blanc.
    write('src/z.ts', 'export const z = "base";\n');
    commit('assemblage');
    // Référence hors convention, rattachée par --branche ; branche devin/* non rattachée (orpheline).
    gx(['checkout', '-b', 'livraison-libre']);
    write('src/l/lb.ts', 'export const lb = 1;\n');
    commit('libre');
    gx(['checkout', 'devin/preparation-locale']);
    gx(['checkout', '-b', 'devin/orphelin']);
    write('src/o.ts', 'export const o = 1;\n');
    commit('orphelin');
    gx(['checkout', 'devin/preparation-locale']);
  });

  afterAll(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('branches devin/* découvertes, constats réels, orpheline signalée, --branche honoré', () => {
    const r = run(['--racine', dir, '--base', 'devin/preparation-locale', '--branche', 'L=livraison-libre']);
    expect(r.code).toBe(1);
    expect(r.verdict).toBe('chevauchement à résoudre');
    expect(r.incomplete).toEqual([]);

    const on = (code: string, path: string) => (r.findings ?? []).filter((f) => f.code === code && f.paths.includes(path));
    // HORS_ATTRIBUTION : src/z.ts n'est dans les attributions ni de K ni de L ; src/k/ka.ts et src/l/*.ts restent admis.
    expect(on('HORS_ATTRIBUTION', 'src/z.ts').map((f) => f.owners[0]).sort()).toEqual(['K', 'L']);
    expect(r.findings!.filter((f) => f.code === 'HORS_ATTRIBUTION')).toHaveLength(2);
    // MODIF_CONCURRENTE : z modifié par K et L face à l'assemblage, et entre les deux branches.
    const mods = on('MODIF_CONCURRENTE', 'src/z.ts');
    expect(mods).toHaveLength(3);
    expect(mods.map((f) => f.owners.join('+')).sort()).toEqual(['K+COORD', 'K+L', 'L+COORD']);
    // CONFLIT_FUSION : même ligne éditée des deux côtés.
    expect(on('CONFLIT_FUSION', 'src/z.ts')).toHaveLength(2);
    // Livraison hors convention rattachée par --branche ; devin/orphelin reste hors contrôle, signalée.
    expect(r.notes!.some((n) => n.includes('devin/chantier-k-demo') && n.includes('branche locale'))).toBe(true);
    expect(r.notes!.some((n) => n.includes('livraison-libre') && n.includes('--branche'))).toBe(true);
    expect(r.notes!.some((n) => n.includes('devin/orphelin') && n.includes('non rattachée'))).toBe(true);
    // La branche du registre, absente d'un chantier « prévu », reste une note, pas une incomplétude.
    expect(r.notes!.some((n) => n.includes('claude/chantier-k-collaboration') && n.includes('absente'))).toBe(true);
  });

  it('--branche : forme et identifiant contrôlés', () => {
    expect(() => run(['--branche', 'K', '--statique'])).toThrow(/--branche attend <Id>=<réf>/);
    expect(() => run(['--branche', 'K=', '--statique'])).toThrow(/--branche attend <Id>=<réf>/);
    expect(() => run(['--branche', 'ZZ=x', '--statique'])).toThrow(/Chantier inconnu : ZZ/);
    const r = run(['--racine', dir, '--base', 'devin/preparation-locale', '--branche', 'k=devin/chantier-k-demo']);
    // `k` vaut `K` ; la référence est déjà vue par convention : dédupliquée, pas de constat supplémentaire.
    expect(r.code).toBe(1);
    expect(r.notes!.filter((n) => n.includes('devin/chantier-k-demo'))).toHaveLength(1);
  });
});
