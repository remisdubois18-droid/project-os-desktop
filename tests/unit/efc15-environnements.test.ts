/**
 * EFC-15 et EFC-03 (audit du 21/12/2026) : environnement des essais défini et égal à celui du produit.
 *   1. Node des flux GitHub = Node embarqué par l'Electron livré (`process.versions.node`) ;
 *   2. images des machines figées (jamais « -latest », qui change sans prévenir) ;
 *   3. CodeQL avec les requêtes de sécurité étendues ;
 *   4. vérifications prêtes pour une file de fusion (`merge_group`), si le propriétaire en règle une sur main.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FLUX = '.github/workflows';
const flux = readdirSync(FLUX).filter((f) => f.endsWith('.yml')).map((f) => ({ f, texte: readFileSync(join(FLUX, f), 'utf8') }));
const electron = (): string => (require('electron') as unknown as string);

describe('environnement des essais (EFC-15)', () => {
  it('Node des flux = Node de l’Electron livré', () => {
    const r = spawnSync(electron(), ['-p', 'process.versions.node'], { encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    expect(r.status, r.stderr).toBe(0);
    const node = r.stdout.trim();
    expect(node).toMatch(/^\d+\.\d+\.\d+$/);
    const versions = flux.flatMap(({ f, texte }) => [...texte.matchAll(/(?:NODE_VERSION|node-version): '([^']+)'/g)].map((m) => `${f} ${m[1]}`));
    expect(versions.length).toBeGreaterThan(0);
    expect(versions.filter((v) => !v.endsWith(` ${node}`))).toEqual([]);
  });
  it('machines figées : aucune image « -latest »', () => {
    expect(flux.filter(({ texte }) => /runs-on:\s*\S*-latest/.test(texte)).map(({ f }) => f)).toEqual([]);
  });
  it('CodeQL : requêtes de sécurité étendues', () => {
    expect(readFileSync(join(FLUX, 'securite.yml'), 'utf8')).toMatch(/codeql-action\/init@[0-9a-f]{40}[^\n]*\n(?: {8,}.*\n)*? {10}queries: security-extended\n/);
  });
  it('EFC-14 : un `test.only` oublié fait échouer les parcours d’écran sur GitHub', () => {
    expect(readFileSync('playwright.config.ts', 'utf8')).toContain('forbidOnly: !!process.env.CI,');
  });
  it('EFC-03 : vérifications et sécurité lancées aussi par une file de fusion', () => {
    for (const f of ['verifications.yml', 'securite.yml']) expect(readFileSync(join(FLUX, f), 'utf8'), f).toMatch(/^on:\n(?: {2}.*\n|\s{4}.*\n)*? {2}merge_group:\n/m);
  });
});
