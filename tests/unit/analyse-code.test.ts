/**
 * Analyse du code (ARCH-N01, D-426) : `scripts/lint.mjs` et `.oxlintrc.json` refusent les pièges retenus. Des fichiers
 * fautifs fabriqués dans un dossier temporaire doivent faire échouer l'analyse ; le dépôt, lui, passe (zéro erreur,
 * avertissements au plafond).
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/lint.mjs');
// Lancé par node (comme scripts/lint.mjs) : `node_modules/.bin/oxlint` n'est pas exécutable tel quel sous Windows.
const OXLINT = resolve('node_modules/oxlint/bin/oxlint');
let root: string | null = null;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = null;
});

function tree(files: Record<string, string>): string {
  root = mkdtempSync(join(tmpdir(), 'analyse-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const lint = (...paths: string[]) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...paths], { encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};

describe('analyse du code : pièges refusés', () => {
  it('un « throw » dans un « finally » : erreur', () => {
    const dir = tree({ 'a.ts': 'export function f(): void {\n  try {\n    g();\n  } finally {\n    throw new Error("x");\n  }\n}\nfunction g(): void {}\n' });
    const r = lint(join(dir, 'a.ts'));
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/no-unsafe-finally/);
  });

  it('du code inatteignable : erreur', () => {
    const dir = tree({ 'b.ts': 'export function f(): number {\n  return 1;\n  console.log("jamais");\n}\n' });
    const r = lint(join(dir, 'b.ts'));
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/no-unreachable/);
  });

  it('règles de justesse : expression sans effet et variable jamais lue refusées', () => {
    const dir = tree({ 'j.ts': 'export function f(a: boolean, g: () => void): void {\n  let n = 0;\n  n++;\n  a && g();\n}\n' });
    const r = lint(join(dir, 'j.ts'));
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/no-unused-expressions/);
    expect(r.out).toMatch(/no-unused-vars/);
  });

  it('un bloc d’erreur vide : refusé, sauf s’il dit pourquoi', () => {
    const texte = (corps: string) => `export function f(g: () => void): void {\n  try {\n    g();\n  } catch {${corps}}\n}\n`;
    const dir = tree({ 'vide.ts': texte(''), 'dit.ts': texte(' /* déjà fermé */ ') });
    const vide = lint(join(dir, 'vide.ts'));
    expect(vide.status).toBe(1);
    expect(vide.out).toMatch(/no-empty/);
    expect(lint(join(dir, 'dit.ts')).status).toBe(0);
  });

  it('deux fichiers qui s’importent l’un l’autre : refusés, sauf pour un type seul', () => {
    const dir = tree({
      'a.ts': "import { b } from './b';\nexport const a = 1;\nexport const c = (): number => b;\n",
      'b.ts': "import { a } from './a';\nexport const b = a + 1;\n",
      't.ts': "import type { U } from './u';\nexport type T = U | null;\nexport const t = 1;\n",
      'u.ts': "import { t } from './t';\nexport type U = string;\nexport const u = t;\n",
    });
    const cercle = lint(join(dir, 'a.ts'), join(dir, 'b.ts'));
    expect(cercle.status).toBe(1);
    expect(cercle.out).toMatch(/no-cycle/);
    expect(lint(join(dir, 't.ts'), join(dir, 'u.ts')).status).toBe(0);
  });

  it('un « eslint-disable » qui ne désactive plus rien : erreur', () => {
    const dir = tree({ 'c.ts': 'export const x = 1; // eslint-disable-line @typescript-eslint/no-explicit-any\n' });
    const r = lint(join(dir, 'c.ts'));
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/Unused eslint-disable directive/);
  });

  it('un fichier sain passe', () => {
    const dir = tree({ 'd.ts': 'export const ok = (n: number): number => n + 1;\n' });
    const r = lint(join(dir, 'd.ts'));
    expect(r.out).toMatch(/0 erreur\(s\), 0 avertissement\(s\)/);
    expect(r.status).toBe(0);
  });

  it('dépôt rangé dans un dossier dont le chemin contient une espace (recette Windows du 18/12)', () => {
    const dir = tree({ 'projet OS test/src/e.ts': 'export const ok = 1;\n' });
    const depot = join(dir, 'projet OS test');
    mkdirSync(join(depot, 'scripts'));
    copyFileSync(SCRIPT, join(depot, 'scripts', 'lint.mjs'));
    copyFileSync(resolve('.oxlintrc.json'), join(depot, '.oxlintrc.json'));
    symlinkSync(resolve('node_modules'), join(depot, 'node_modules'), 'junction');
    const r = spawnSync(process.execPath, [join(depot, 'scripts', 'lint.mjs'), 'src'], { cwd: depot, encoding: 'utf8' });
    expect(`${r.stdout}${r.stderr}`).toMatch(/1 fichiers, 0 erreur\(s\), 0 avertissement\(s\)/);
    expect(r.status).toBe(0);
  });

  it('hooks React dans src/renderer : appel conditionnel refusé, dépendance oubliée signalée', () => {
    const dir = tree({
      'src/renderer/x.tsx':
        "import { useEffect, useState } from 'react';\n" +
        'export function A({ on, id }: { on: boolean; id: string }) {\n' +
        '  if (on) {\n    const [v] = useState(0);\n    return v;\n  }\n' +
        '  useEffect(() => {\n    console.log(id);\n  }, []);\n  return null;\n}\n',
    });
    copyFileSync(resolve('.oxlintrc.json'), join(dir, '.oxlintrc.json'));
    const r = spawnSync(process.execPath, [OXLINT, '-c', '.oxlintrc.json', 'src'], { cwd: dir, encoding: 'utf8' });
    const out = `${r.stdout}${r.stderr}`;
    expect(out).toMatch(/rules-of-hooks/);
    expect(out).toMatch(/exhaustive-deps/);
    expect(r.status).toBe(1);
  });

  it('le dépôt : zéro erreur, avertissements au plafond', () => {
    const r = lint();
    expect(r.out).toMatch(/Analyse du code : \d+ fichiers, 0 erreur\(s\), \d+ avertissement\(s\) \(plafond \d+\)\./);
    expect(r.status).toBe(0);
  });
});
