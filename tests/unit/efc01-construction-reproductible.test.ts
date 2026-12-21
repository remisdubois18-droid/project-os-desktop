/**
 * EFC-01 (audit du 21/12/2026) : deux constructions du même commit donnent les mêmes fichiers.
 *   1. date inscrite dans la construction : SOURCE_DATE_EPOCH, sinon date du commit (copie propre), sinon l'heure ;
 *   2. comparaison des relevés de `scripts/ci/construction-reproductible.mjs` (l'essai réel de trois constructions tourne
 *      dans « Vérifications automatiques », étape « Construction reproductible ») ;
 *   3. greffon des feuilles de style des écrans : imports attendus résolus (cause des écarts relevés par l'audit).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildStamp, stampDate } from '../../scripts/build-stamp.mjs';
import { ecarts, empreintes } from '../../scripts/ci/construction-reproductible.mjs';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const maintenant = () => new Date('2026-12-21T09:15:42.123Z');
const git = (status: string, log = '2026-12-18T17:48:03+01:00\n') => (args: string[]) =>
  args[0] === 'rev-parse' ? { status: 0, stdout: 'e1751fd7b\n' } : args[0] === 'status' ? { status: 0, stdout: status } : args[0] === 'log' ? { status: 0, stdout: log } : { status: 1 };

describe('date de la construction', () => {
  it('copie propre : date du commit (UTC), jamais l’heure de la construction', () => {
    expect(buildStamp({ git: git(''), now: maintenant, env: {} })).toEqual({ commit: 'e1751fd7b', dirty: false, builtAt: '2026-12-18T16:48:03Z' });
  });
  it('SOURCE_DATE_EPOCH prime sur tout', () => {
    expect(buildStamp({ git: git(''), now: maintenant, env: { SOURCE_DATE_EPOCH: '1798761600' } }).builtAt).toBe('2027-01-01T00:00:00Z');
    expect(buildStamp({ git: git(' M a.ts\n'), now: maintenant, env: { SOURCE_DATE_EPOCH: '1798761600' } }).builtAt).toBe('2027-01-01T00:00:00Z');
  });
  it('SOURCE_DATE_EPOCH illisible : refus, jamais une date inventée', () => {
    expect(() => buildStamp({ git: git(''), now: maintenant, env: { SOURCE_DATE_EPOCH: 'demain' } })).toThrow(/SOURCE_DATE_EPOCH invalide/);
  });
  it('copie modifiée, ou date du commit illisible : heure de la construction (construction qui ne se remet pas)', () => {
    expect(buildStamp({ git: git(' M a.ts\n'), now: maintenant, env: {} })).toMatchObject({ dirty: true, builtAt: '2026-12-21T09:15:42Z' });
    expect(stampDate({ git: git('', 'pas une date'), now: maintenant, env: {}, clean: true }).toISOString()).toBe('2026-12-21T09:15:42.123Z');
  });
  it('construction réelle de ce dépôt : la date inscrite ne dépend pas de l’heure', () => {
    const a = buildStamp({ now: () => new Date('2000-01-01T00:00:00Z') });
    const b = buildStamp({ now: () => new Date('2001-01-01T00:00:00Z') });
    if (a.dirty && !process.env.SOURCE_DATE_EPOCH) expect(a.builtAt).not.toBe(b.builtAt);
    else expect(a.builtAt).toBe(b.builtAt);
  });
});

describe('comparaison de deux constructions', () => {
  it('fichier différent, absent ou apparu : chaque écart est nommé', () => {
    const d = mkdtempSync(join(tmpdir(), 'efc01-'));
    dirs.push(d);
    mkdirSync(join(d, 'un', 'assets'), { recursive: true });
    writeFileSync(join(d, 'un', 'main.js'), 'a');
    writeFileSync(join(d, 'un', 'assets', 'x-AAAA.css'), 'b');
    const avant = empreintes(join(d, 'un'));
    expect([...avant.keys()]).toEqual(['assets/x-AAAA.css', 'main.js']);
    expect(ecarts(avant, empreintes(join(d, 'un')))).toEqual([]);
    writeFileSync(join(d, 'un', 'main.js'), 'c');
    rmSync(join(d, 'un', 'assets', 'x-AAAA.css'));
    writeFileSync(join(d, 'un', 'assets', 'x-BBBB.css'), 'b');
    expect(ecarts(avant, empreintes(join(d, 'un')))).toEqual(['assets/x-AAAA.css : absent de la construction suivante', 'main.js : contenu différent', 'assets/x-BBBB.css : apparu dans la construction suivante']);
  });
});

describe('greffon des feuilles de style des écrans (vite.config.mts)', () => {
  it('attend que les imports d’un module soient résolus avant de les parcourir', () => {
    const config = readFileSync('vite.config.mts', 'utf8');
    expect(config).toContain('await this.load({ id: moduleId, resolveDependencies: true })');
    expect(config).not.toMatch(/this\.load\(\{ id: moduleId \}\)/);
  });
});
