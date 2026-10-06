/**
 * Licences des composants distribués (`scripts/licences-lib.mjs`, coordination ; revue du pré-câblage Q-23, constats
 * Q23-1, Q23-2, Q23-4) : expression SPDX avec précédence et parenthèses, fermeture des dépendances (ordinaires,
 * facultatives et pairs installées, chaque copie installée), nom du paquet d'un chemin, avis de licence.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { isPermissive, noticesText, packageOfPath, SHIPPED, shippedClosure } from '../../scripts/licences-lib.mjs';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { SCOPED_EXTERNAL } from '../../scripts/dependency-scopes.mjs';

let root: string | null = null;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = null;
});

function pkg(dir: string, json: Record<string, unknown>, licence?: [string, string]): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify(json));
  if (licence) writeFileSync(join(dir, licence[0]), licence[1]);
}

describe('expression SPDX', () => {
  it.each([
    ['MIT', true],
    ['MIT-0', true],
    ['(MIT OR EUPL-1.1+)', true],
    ['MIT AND ISC', true],
    ['GPL-3.0 OR MIT', true],
    ['(MIT OR Apache-2.0) AND GPL-3.0', false],
    ['GPL-3.0 AND (MIT OR ISC)', false],
    ['MIT AND GPL-3.0', false],
    ['GPL-2.0 WITH Classpath-exception-2.0', false],
    ['(MIT', false],
    ['MIT OR', false],
    ['INCONNUE', false],
    ['', false],
  ])('%s → %s', (expression, expected) => {
    expect(isPermissive(expression)).toBe(expected);
  });
});

describe('fermeture des composants distribués', () => {
  it('suit les dépendances ordinaires, facultatives et pairs installées, et chaque copie installée', () => {
    root = mkdtempSync(join(tmpdir(), 'licences-'));
    const nm = join(root, 'node_modules');
    pkg(join(nm, 'app'), { name: 'app', version: '1.0.0', license: 'MIT', dependencies: { a: '1', b: '1' }, optionalDependencies: { opt: '1', absente: '1' }, peerDependencies: { pair: '1', '@types/x': '1' } });
    pkg(join(nm, 'a'), { name: 'a', version: '1.0.0', license: 'MIT', dependencies: { c: '1' } });
    pkg(join(nm, 'a', 'node_modules', 'c'), { name: 'c', version: '1.0.0', license: 'MIT' });
    pkg(join(nm, 'b'), { name: 'b', version: '1.0.0', license: 'MIT', dependencies: { c: '1' } });
    pkg(join(nm, 'b', 'node_modules', 'c'), { name: 'c', version: '1.0.0', license: 'MIT', dependencies: { gpl: '1' } });
    pkg(join(nm, 'gpl'), { name: 'gpl', version: '1.0.0', license: 'GPL-3.0' });
    pkg(join(nm, 'opt'), { name: 'opt', version: '1.0.0', license: 'GPL-3.0' });
    pkg(join(nm, 'pair'), { name: 'pair', version: '1.0.0', license: 'AGPL-3.0' });
    const entries = [...shippedClosure(root, ['app']).values()] as Array<{ name: string; license: string }>;
    const names = entries.map((e) => e.name).sort();
    expect(names).toEqual(['a', 'app', 'b', 'c', 'c', 'gpl', 'opt', 'pair']);
    expect(entries.filter((e) => !isPermissive(e.license)).map((e) => e.name).sort()).toEqual(['gpl', 'opt', 'pair']);
  });

  it('une dépendance ordinaire absente est signalée', () => {
    root = mkdtempSync(join(tmpdir(), 'licences-'));
    pkg(join(root, 'node_modules', 'app'), { name: 'app', version: '1.0.0', license: 'MIT', dependencies: { manquante: '1' } });
    const entries = [...shippedClosure(root, ['app']).values()] as Array<{ name: string; license: string; dir: string | null }>;
    expect(entries.find((e) => e.name === 'manquante')).toMatchObject({ license: 'absent', dir: null });
  });
});

describe('chemins et avis', () => {
  it('nom du paquet le plus profond, portée comprise', () => {
    expect(packageOfPath('/x/node_modules/a/node_modules/@s/b/lib/i.js')).toBe('@s/b');
    expect(packageOfPath('node_modules/lucide-react/dist/esm/icons/x.js')).toBe('lucide-react');
    expect(packageOfPath('/x/src/main/main.ts')).toBeNull();
  });

  it("l'avis reprend le texte de licence, celui de la branche MIT pour une double licence", () => {
    root = mkdtempSync(join(tmpdir(), 'licences-'));
    const a = join(root, 'a');
    pkg(a, { name: 'a', version: '1.0.0' }, ['LICENSE', 'Copyright A']);
    const d = join(root, 'd');
    pkg(d, { name: 'd', version: '2.0.0' }, ['LICENSE.MIT', 'Copyright D (MIT)']);
    writeFileSync(join(d, 'LICENSE.EUPL-1.2'), 'Texte EUPL');
    const text = noticesText([
      { name: 'd', version: '2.0.0', license: '(MIT OR EUPL-1.1+)', dir: d },
      { name: 'a', version: '1.0.0', license: 'MIT', dir: a },
      { name: 'a', version: '1.0.0', license: 'MIT', dir: a },
    ]);
    expect(text.indexOf('a@1.0.0 — MIT')).toBeLessThan(text.indexOf('d@2.0.0'));
    expect(text.match(/a@1\.0\.0/g)).toHaveLength(1);
    expect(text).toContain('Copyright A');
    expect(text).toContain('Copyright D (MIT)');
    expect(text).not.toContain('Texte EUPL');
  });
});

describe('cohérence des listes (revue Q23-6)', () => {
  it('toute bibliothèque permise par les frontières est un composant distribué contrôlé', () => {
    const permitted = ['zod', 'react', 'react-dom', ...(SCOPED_EXTERNAL as Array<{ pkg: string }>).map((e) => e.pkg)];
    for (const name of permitted) expect(SHIPPED, name).toContain(name);
  });
});
