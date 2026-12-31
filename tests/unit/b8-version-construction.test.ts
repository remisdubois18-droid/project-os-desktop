/**
 * OPS-N01 (audit du 2026-12-16, chantier B8) : chaque installateur remis porte un numéro unique, une étiquette git, son
 * entrée dans les nouveautés, et l'application dit de quelle construction elle vient.
 *   1. empreinte de la construction (`scripts/build-stamp.mjs`) et phrase affichée (`core/domain/app-build.ts`) ;
 *   2. contrôle d'avant construction et étiquette d'après (`scripts/version-remise.mjs`), sur un vrai dépôt git jetable ;
 *   3. état du dépôt : version courante annoncée dans NOUVEAUTES.md, enchaînement des commandes dist:win.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildLine } from '../../src/core/domain/app-build';
import { appBuildFromStamp } from '../../src/main/build-info';
import { buildStamp, stampDefines } from '../../scripts/build-stamp.mjs';
import { DISTRIBUTED_VERSIONS } from '../../scripts/distributed-versions.mjs';
import { CHANGELOG, etiqueter, hasChangelogEntry, verifier } from '../../scripts/version-remise.mjs';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('empreinte de la construction', () => {
  const at = () => new Date('2026-12-16T18:30:12.345Z');
  it('commit court, copie propre, date ISO sans millisecondes', () => {
    const git = (args: string[]) => (args[0] === 'rev-parse' ? { status: 0, stdout: 'abc123456\n' } : { status: 0, stdout: '' });
    expect(buildStamp({ git, now: at })).toEqual({ commit: 'abc123456', dirty: false, builtAt: '2026-12-16T18:30:12Z' });
  });
  it('fichier suivi modifié : construction d’essai', () => {
    const git = (args: string[]) => (args[0] === 'rev-parse' ? { status: 0, stdout: 'abc123456' } : { status: 0, stdout: ' M package.json\n' });
    expect(buildStamp({ git, now: at }).dirty).toBe(true);
  });
  it('sans git : commit « inconnu », jamais présenté comme une construction propre', () => {
    const git = () => ({ status: null, error: new Error('ENOENT') });
    expect(buildStamp({ git, now: at })).toEqual({ commit: 'inconnu', dirty: true, builtAt: '2026-12-16T18:30:12Z' });
  });
  it('remplacements esbuild relus par le processus principal', () => {
    const d = stampDefines({ commit: 'abc123456', dirty: true, builtAt: '2026-12-16T18:30:12Z' });
    const read = (k: string) => JSON.parse(d[k] as string) as string;
    expect(appBuildFromStamp({ commit: read('process.env.POS_APP_COMMIT'), dirty: read('process.env.POS_APP_DIRTY'), builtAt: read('process.env.POS_APP_BUILT_AT') })).toEqual({
      commit: 'abc123456',
      dirty: true,
      builtAt: '2026-12-16T18:30:12Z',
    });
    expect(appBuildFromStamp({})).toBeNull();
  });
  it('phrase affichée dans « À propos » et dans l’aide', () => {
    expect(buildLine({ commit: 'abc123456', dirty: false, builtAt: '2026-12-16T18:30:12Z' })).toBe('Construction abc123456 du 16/12/2026 à 18 h 30 (UTC).');
    expect(buildLine({ commit: 'abc123456', dirty: true, builtAt: '2026-12-16T18:30:12Z' })).toContain('à ne remettre à personne');
    expect(buildLine(null)).toContain('non renseignée');
  });
});

const writeNotes = (d: string, text: string) => {
  mkdirSync(dirname(join(d, CHANGELOG)), { recursive: true });
  writeFileSync(join(d, CHANGELOG), text);
};

describe('numéro et étiquette d’un installateur remis (dépôt git jetable)', () => {
  const git = (cwd: string) => (args: string[]) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  function repo(version: string, changelog: string | null) {
    const d = mkdtempSync(join(tmpdir(), 'b8-remise-'));
    dirs.push(d);
    const g = git(d);
    g(['init', '-q']);
    g(['config', 'user.email', 'essai@example.invalid']);
    g(['config', 'user.name', 'Essai']);
    g(['config', 'commit.gpgsign', 'false']);
    writeFileSync(join(d, 'package.json'), JSON.stringify({ version }));
    if (changelog !== null) writeNotes(d, changelog);
    g(['add', '.']);
    g(['commit', '-q', '-m', 'premier']);
    const fx = (env: Record<string, string | undefined> = {}) => ({ git: g, readFile: (p: string) => readFileSync(join(d, p), 'utf8'), env });
    return { d, g, fx };
  }
  const notes = (v: string) => `# Nouveautés\n\n## ${v} — en préparation\n\n- Une ligne.\n`;

  it('entrée des nouveautés exigée ; « ## 0.9.1 » ne vaut pas pour 0.9.10', () => {
    expect(hasChangelogEntry(notes('0.9.1'), '0.9.1')).toBe(true);
    expect(hasChangelogEntry('## 0.9.1\n', '0.9.1')).toBe(true);
    expect(hasChangelogEntry(notes('0.9.10'), '0.9.1')).toBe(false);
    expect(hasChangelogEntry('- 0.9.1 évoqué dans une ligne\n', '0.9.1')).toBe(false);
    const { fx } = repo('0.9.1', '# Nouveautés\n');
    expect(verifier(fx()).problems.join('\n')).toContain('« ## 0.9.1 »');
    const sans = repo('0.9.1', null);
    expect(verifier(sans.fx()).problems.join('\n')).toContain('introuvable');
  });

  it('première construction : permise, puis étiquette posée sur le commit ; même commit reconstruit : permis, rien de changé', () => {
    const { g, fx } = repo('0.9.1', notes('0.9.1'));
    expect(verifier(fx())).toEqual({ problems: [], warnings: [] });
    const first = etiqueter(fx());
    expect(first.code).toBe(0);
    expect(first.messages.join('\n')).toContain('Aucun dépôt « origin » : étiquette gardée sur ce poste seulement.');
    const head = String(g(['rev-parse', 'HEAD']).stdout).trim();
    expect(String(g(['rev-parse', 'v0.9.1^{commit}']).stdout).trim()).toBe(head);
    expect(verifier(fx()).problems).toEqual([]);
    expect(etiqueter(fx())).toMatchObject({ code: 0 });
  });

  it('deux commits différents ne portent jamais le même numéro : refus tant que la version n’est pas montée', () => {
    const { d, g, fx } = repo('0.9.1', notes('0.9.1'));
    expect(etiqueter(fx()).code).toBe(0);
    writeFileSync(join(d, 'autre.txt'), 'changement');
    g(['add', '.']);
    g(['commit', '-q', '-m', 'second']);
    expect(verifier(fx()).problems.join('\n')).toContain('L\'étiquette v0.9.1 existe déjà sur un autre commit');
    expect(etiqueter(fx()).code).toBe(1);
    writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '0.9.2' }));
    writeNotes(d, notes('0.9.2') + notes('0.9.1').replace('# Nouveautés\n\n', ''));
    g(['commit', '-q', '-am', 'version 0.9.2']);
    expect(verifier(fx()).problems).toEqual([]);
    expect(etiqueter(fx()).code).toBe(0);
    expect(String(g(['tag', '--list']).stdout).trim().split('\n')).toEqual(['v0.9.1', 'v0.9.2']);
  });

  it('copie de travail modifiée : construite avec un avertissement, jamais étiquetée', () => {
    const { d, g, fx } = repo('0.9.1', notes('0.9.1'));
    writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '0.9.1', x: 1 }));
    expect(verifier(fx()).warnings.join('\n')).toContain('ne le remettez à personne');
    expect(etiqueter(fx()).code).toBe(0);
    expect(String(g(['tag', '--list']).stdout).trim()).toBe('');
  });

  it('paquet de recette (POS_DIST_RECETTE=1, jamais remis) : ni contrôlé ni étiqueté', () => {
    const { g, fx } = repo('0.9.1', null);
    expect(verifier(fx({ POS_DIST_RECETTE: '1' })).problems).toEqual([]);
    expect(etiqueter(fx({ POS_DIST_RECETTE: '1' })).code).toBe(0);
    expect(String(g(['tag', '--list']).stdout).trim()).toBe('');
  });

  it('hors dépôt git : refus (un installateur remis doit pouvoir être relié à son commit)', () => {
    const d = mkdtempSync(join(tmpdir(), 'b8-sans-git-'));
    dirs.push(d);
    writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '0.9.1' }));
    writeNotes(d, notes('0.9.1'));
    const fx = { git: () => ({ status: 128, stdout: '' }), readFile: (p: string) => readFileSync(join(d, p), 'utf8'), env: {} };
    expect(verifier(fx).problems.join('\n')).toContain('Commit courant introuvable');
  });
});

describe('état du dépôt', () => {
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version: string; scripts: Record<string, string> };
  it('la version courante a son entrée dans les nouveautés montrées par l’aide, et n’a jamais été remise', () => {
    expect(hasChangelogEntry(readFileSync(resolve(CHANGELOG), 'utf8'), pkg.version)).toBe(true);
    expect(DISTRIBUTED_VERSIONS).not.toContain(pkg.version);
  });
  it('chaque version d’avant est déclarée remise : son numéro ne sert pas deux fois (D-1454)', () => {
    const titles = [...readFileSync(resolve(CHANGELOG), 'utf8').matchAll(/^## (\d+\.\d+\.\d+)/gm)].map((m) => m[1]!);
    expect(titles[0]).toBe(pkg.version);
    expect(titles.slice(1).filter((v) => !DISTRIBUTED_VERSIONS.includes(v)), 'à ajouter à scripts/distributed-versions.mjs').toEqual([]);
  });
  it('dist:win et dist:win:complet : contrôle avant, étiquette après une construction acceptée', () => {
    for (const s of ['dist:win', 'dist:win:complet']) {
      const steps = (pkg.scripts[s] ?? '').split(' && ');
      expect(steps[0]).toBe('node scripts/version-remise.mjs verifier');
      expect(steps.at(-1)).toBe('node scripts/version-remise.mjs etiqueter');
      expect(steps).toHaveLength(3);
    }
  });
});
