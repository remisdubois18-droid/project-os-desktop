/**
 * Contrôle des chevauchements (scripts/controle/check-overlaps.mjs) sur un vrai dépôt git temporaire : branche
 * d'assemblage, deux chantiers, registre et fiches. Vérifie les trois verdicts et les codes de sortie.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { run } from '../../scripts/controle/check-overlaps.mjs';

const hasGit = (() => {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const REGISTRY = `# Registre

| Id | Nom | Branche | Fiche | État | Remarque |
|---|---|---|---|---|---|
| A | Alpha | \`chantier-a\` | \`docs/chantiers/A.md\` | actif | |
| B | Bêta | \`chantier-b\` | \`docs/chantiers/B.md\` | actif | |
| COORD | Coordination | \`main\` | — | actif | |

| Id | UC | Fonction | Responsable | Branche | État | Fichiers ou interfaces | Preuve |
|---|---|---|---|---|---|---|---|
| UC01.calcul | UC-01 | Calcul | A | \`chantier-a\` | en développement | \`src/a/calcul.ts\` | — |
| UC02.rendu | UC-02 | Rendu | B | \`chantier-b\` | en développement | \`src/b/rendu.ts\` | — |

| Id | Objet | Chemins ou fonctions | Responsables | État | Décision ou action |
|---|---|---|---|---|---|
`;

const fiche = (letter: string, uc: string, dir: string) =>
  `# Chantier ${letter}\n\n- **UC** : ${uc}\n\n## Fichiers attribués (seuls modifiables)\n\n- \`src/${dir}/**\`\n- \`docs/chantiers/${letter}.md\`\n\n## Journal\n`;

describe.skipIf(!hasGit)('contrôle des chevauchements sur un dépôt git', () => {
  let root: string;
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd: root, stdio: 'pipe' }).toString();
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const commit = (message: string) => {
    git('add', '-A');
    git('commit', '-q', '-m', message);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'pos-chevauchements-'));
    git('init', '-q', '-b', 'main');
    write('docs/chantiers/controle/REGISTRE_RESPONSABILITES.md', REGISTRY);
    write('docs/chantiers/A.md', fiche('A', 'UC-01', 'a'));
    write('docs/chantiers/B.md', fiche('B', 'UC-02', 'b'));
    write('src/shared/format.ts', 'export function formatSize(n: number) { return `${n}`; }\n');
    commit('assemblage initial');
    git('branch', 'chantier-a');
    git('branch', 'chantier-b');
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('chantiers séparés : « aucun chevauchement trouvé », code 0', () => {
    git('checkout', '-q', 'chantier-a');
    write('src/a/calcul.ts', 'export function calculer() { return 1; }\n');
    commit('A : calcul');
    git('checkout', '-q', 'main');
    const r = run(['--racine', root]);
    expect(r.verdict).toBe('aucun chevauchement trouvé');
    expect(r.code).toBe(0);
    expect(r.output).toContain('**Verdict : aucun chevauchement trouvé**');
  });

  it('fichier hors attribution, même fichier modifié par deux branches, symbole redéclaré : code 1', () => {
    git('checkout', '-q', 'chantier-a');
    write('src/a/calcul.ts', 'export function calculer() { return 1; }\n');
    write('src/shared/format.ts', 'export function formatSize(n: number) { return `${n} o`; }\n');
    commit('A : calcul et format');
    git('checkout', '-q', 'chantier-b');
    write('src/b/rendu.ts', 'export function formatSize(n: number) { return String(n); }\n');
    write('src/shared/format.ts', 'export function formatSize(n: number) { return `${n} octets`; }\n');
    commit('B : rendu et format');
    git('checkout', '-q', 'main');

    const r = run(['--racine', root, '--json']);
    expect(r.code).toBe(1);
    expect(r.verdict).toBe('chevauchement à résoudre');
    const summary = (r.findings ?? []).map((f) => `${f.code}:${f.owners.join('+')}:${f.paths[0] ?? ''}`);
    expect(summary).toEqual(
      expect.arrayContaining([
        'HORS_ATTRIBUTION:A:src/shared/format.ts',
        'HORS_ATTRIBUTION:B:src/shared/format.ts',
        'MODIF_CONCURRENTE:A+B:src/shared/format.ts',
        'SYMBOLE_DOUBLE:B+COORD:src/b/rendu.ts',
      ]),
    );
    expect(JSON.parse(r.output).verdict).toBe('chevauchement à résoudre');

    // Portée : seuls les constats qui concernent A (et la structure du registre).
    const scoped = run(['--racine', root, '--chantier', 'A', '--json']);
    expect((scoped.findings ?? []).every((f) => f.owners.includes('A'))).toBe(true);
  });

  it('fusion à blanc en conflit : constat bloquant, sans toucher aux branches ni à l’arbre de travail', () => {
    git('checkout', '-q', 'chantier-a');
    write('src/shared/format.ts', 'export function formatSize(n: number) { return `${n} (A)`; }\n');
    commit('A : format');
    git('checkout', '-q', 'main');
    write('src/shared/format.ts', 'export function formatSize(n: number) { return `${n} (assemblage)`; }\n');
    commit('assemblage : format');
    const before = git('rev-parse', 'main', 'chantier-a');
    const r = run(['--racine', root]);
    expect(r.code).toBe(1);
    expect((r.findings ?? []).find((f) => f.code === 'CONFLIT_FUSION')).toMatchObject({ severity: 'bloquant', owners: ['A', 'COORD'], paths: ['src/shared/format.ts'] });
    expect(git('rev-parse', 'main', 'chantier-a')).toBe(before);
    expect(git('status', '--porcelain')).toBe('');
  });

  it('intégration partielle puis suite de la branche (fusion croisée) : pas de faux « ajout double »', () => {
    // Cas réel du 2026-09-27 : la coordination intègre une relance de D pendant que D continue.
    git('checkout', '-q', 'chantier-a');
    write('src/a/calcul.ts', 'export function calculer() { return 1; }\n');
    commit('A : relance 2');
    git('checkout', '-q', 'main');
    write('src/shared/autre.ts', 'export const x = 1;\n');
    commit('assemblage : autre travail');
    git('merge', '-q', '--no-edit', 'chantier-a');
    git('checkout', '-q', 'chantier-a');
    git('merge', '-q', '--no-edit', 'main~1');
    write('src/a/calcul.ts', 'export function calculer() { return 2; }\n');
    commit('A : relance 3');
    git('checkout', '-q', 'main');
    const r = run(['--racine', root, '--json']);
    const onFile = (r.findings ?? []).filter((f) => f.paths.includes('src/a/calcul.ts'));
    expect(onFile.map((f) => f.code)).toEqual([]);
    expect(r.code).toBe(0);
  });

  it('fiche élargie sur sa branche : lue sur la branche, double attribution détectée', () => {
    git('checkout', '-q', 'chantier-b');
    write('docs/chantiers/B.md', fiche('B', 'UC-02', 'b').replace('- `src/b/**`', '- `src/b/**`\n- `src/a/calcul.ts` (élargissement)'));
    commit('B : élargissement du périmètre');
    git('checkout', '-q', 'main');
    const r = run(['--racine', root]);
    expect(r.code).toBe(1);
    expect((r.findings ?? []).some((f) => f.code === 'ATTRIBUTION_DOUBLE' && f.paths.includes('src/a/calcul.ts'))).toBe(true);
    expect(r.notes).toContain('B : fiche lue sur sa branche `chantier-b` (modifiée depuis la base commune).');
  });

  it('branche d’un chantier actif introuvable ou contrôle sans git : « vérification incomplète », code 2', () => {
    git('branch', '-D', 'chantier-b');
    const missing = run(['--racine', root]);
    expect(missing.verdict).toBe('vérification incomplète');
    expect(missing.code).toBe(2);
    expect(missing.incomplete?.join(' ')).toContain('chantier-b');

    const noGit = run(['--racine', root, '--sans-git']);
    expect(noGit.code).toBe(2);
    expect(noGit.output).toContain('--sans-git');
  });

  it('mode statique (garde-fou de npm run check) : conforme, puis double attribution d’un chemin → code 1', () => {
    const clean = run(['--racine', root, '--statique']);
    expect(clean.code).toBe(0);
    expect(clean.output).toContain('Mode : statique (sans git)');
    write('docs/chantiers/B.md', fiche('B', 'UC-02', 'b').replace('- `src/b/**`', '- `src/b/**`\n- `src/a/**`'));
    const doubled = run(['--racine', root, '--statique']);
    expect(doubled.code).toBe(1);
    expect((doubled.findings ?? []).find((f) => f.code === 'ATTRIBUTION_DOUBLE')).toMatchObject({ severity: 'bloquant', owners: ['A', 'B'] });
  });

  it('mode statique : un chevauchement connu non résolu est rappelé sans bloquer', () => {
    write('docs/chantiers/controle/REGISTRE_RESPONSABILITES.md', `${REGISTRY}| CH-01 | Doublon connu | \`src/a/calcul.ts\` | A, B | à résoudre | décision attendue |\n`);
    const r = run(['--racine', root, '--statique']);
    expect(r.code).toBe(0);
    expect((r.findings ?? []).find((f) => f.code === 'CONNU_NON_RESOLU')).toMatchObject({ severity: 'information', known: 'CH-01' });
    expect(run(['--racine', root]).code).toBe(1);
  });

  it('registre absent : « vérification incomplète »', () => {
    const r = run(['--racine', root, '--registre', 'docs/absent.md']);
    expect(r.code).toBe(2);
    expect(r.output).toContain('registre introuvable');
  });
});
