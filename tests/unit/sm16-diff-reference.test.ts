/**
 * SM-16 (3) — « Ce qui change » entre les versions v1 des méthodes fournies : comme la référence.
 * Deux preuves indépendantes du calcul : (a) les nombres de la référence SM-02 (`tests/fixtures/studio-reference/*.json`,
 * `pur.comptes`) — ajoutées moins retirées = écart des comptes de la référence ; (b) un jeu figé de lignes de synthèse
 * (`tests/fixtures/studio-diff/fournies.json`, relu à la main contre (a)), qui rougit si le texte d'une paire change.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { diffMethods } from '../../src/core/domain/method-diff';
import { compareSemver } from '../../src/core/domain/semver';
import { METHODES_EN_PREPARATION } from '../fixtures/methodes-en-preparation';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { changeLines, summaryLine } from '../../src/core/studio/diff';

type Comptes = { typesObjet: number; etapes: number; vues: number; champsProjet: number };
const reference = (k: string, v: string): Comptes => (JSON.parse(readFileSync(`tests/fixtures/studio-reference/${k}@${v}.json`, 'utf8')) as { pur: { comptes: Comptes } }).pur.comptes;

const byKey = new Map<string, typeof BUILTIN_METHODS>();
for (const d of BUILTIN_METHODS.filter((m) => !METHODES_EN_PREPARATION.includes(`${m.key}@${m.version}`))) byKey.set(d.key, [...(byKey.get(d.key) ?? []), d].sort((a, b) => compareSemver(a.version, b.version)));
const pairs = [...byKey.values()].flatMap((l) => l.slice(1).map((d, i) => [l[i]!, d] as const));

describe('SM-16 (3) — versions fournies', () => {
  it('il y a des paires de versions consécutives à comparer', () => {
    expect(pairs.length).toBeGreaterThanOrEqual(6);
  });
  it.each(pairs.map((p) => [`${p[0].key} ${p[0].version} → ${p[1].version}`, p] as const))('%s : mêmes écarts que la référence SM-02', (_n, [a, b]) => {
    const c = diffMethods(a, b);
    const n = (kind: string, change: string) => c.changes.filter((x) => x.kind === kind && x.change === change).length;
    const ra = reference(a.key, a.version);
    const rb = reference(b.key, b.version);
    expect(n('step', 'added') - n('step', 'removed'), 'étapes').toBe(rb.etapes - ra.etapes);
    expect(n('type', 'added') - n('type', 'removed'), 'sortes').toBe(rb.typesObjet - ra.typesObjet);
    expect(n('view', 'added') - n('view', 'removed'), 'vues').toBe(rb.vues - ra.vues);
    const proj = (change: string) => c.changes.filter((x) => x.kind === 'field' && x.where === 'Fiche du projet' && x.change === change).length;
    expect(proj('added') - proj('removed'), 'champs du projet').toBe(rb.champsProjet - ra.champsProjet);
  });
  it('jeu figé des lignes de synthèse et de détail', () => {
    const got = Object.fromEntries(pairs.map(([a, b]) => [`${a.key}@${a.version}→${b.version}`, { synthese: summaryLine(diffMethods(a, b)), detail: changeLines(diffMethods(a, b)) }]));
    expect(got).toEqual(JSON.parse(readFileSync('tests/fixtures/studio-diff/fournies.json', 'utf8')));
  });
  it('une version comparée à elle-même : aucune différence, pour les 19 méthodes fournies', () => {
    for (const d of [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)]) expect(summaryLine(diffMethods(d, structuredClone(d))), `${d.key}@${d.version}`).toBe('Aucune différence.');
  });
  it('aucune clé technique d’une méthode fournie dans un texte de différence', () => {
    let total = 0;
    for (const [a, b] of pairs) {
      const lines = changeLines(diffMethods(a, b));
      total += lines.length;
      expect(lines.join('\n'), `${a.key}`).not.toContain(a.key);
    }
    expect(total).toBeGreaterThan(0);
  });
});
