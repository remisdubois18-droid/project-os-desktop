/**
 * Taille des fichiers (`scripts/check-file-size.mjs`, ARCH-N03, D-426) : les essais ont leur propre limite (2 000 lignes),
 * le plafond d'un fichier toléré suit le fichier quand il raccourcit, et une exception sans fichier fait échouer le
 * contrôle. Le script est lancé sur un arbre témoin, puis sur le dépôt.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/check-file-size.mjs');
let root: string | null = null;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = null;
});

const lines = (n: number): string => `${Array.from({ length: n }, (_v, i) => `export const l${i} = ${i};`).join('\n')}\n`;

function check(files: Record<string, string>): { status: number | null; out: string } {
  root = mkdtempSync(join(tmpdir(), 'taille-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

describe('taille des fichiers : essais, cliquet et exceptions mortes', () => {
  it('un fichier d’essai de plus de 2 000 lignes est refusé ; 2 000 lignes passent', () => {
    const r = check({ 'tests/unit/long.test.ts': lines(2001), 'tests/unit/juste.test.ts': lines(2000), 'src/core/a.ts': lines(10) });
    expect(r.status).toBe(1);
    expect(r.out).toContain('tests/unit/long.test.ts : 2001 lignes (limite 2000 pour les fichiers d’essais)');
    expect(r.out).not.toContain('juste.test.ts');
  });

  it('un fichier de code de plus de 1 500 lignes est refusé', () => {
    const r = check({ 'src/core/long.ts': lines(1501) });
    expect(r.out).toContain('src/core/long.ts : 1501 lignes (limite 1500 pour les fichiers de code)');
  });

  it('un fichier toléré qui raccourcit demande d’abaisser son plafond', () => {
    const r = check({ 'src/core/connectors/spreadsheet.ts': lines(1510) });
    expect(r.status).toBe(1);
    expect(r.out).toContain('src/core/connectors/spreadsheet.ts : 1510 lignes, moins que son plafond de 1531 : abaisser ce plafond à 1510');
  });

  it('une exception dont le fichier a disparu est signalée', () => {
    const r = check({ 'src/core/a.ts': lines(3) });
    expect(r.status).toBe(1);
    expect(r.out).toContain('src/core/connectors/spreadsheet.ts : fichier absent : retirer son exception');
  });

  it('le dépôt est conforme (code et essais)', () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
    expect(`${r.stdout}${r.stderr}`).toContain('tests/ : 2000 lignes');
    expect(r.status).toBe(0);
  });
});
