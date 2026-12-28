/** D-803 — anomalies et versions des méthodes agiles : rien ne se perd d'une version à l'autre, le bloc est contrôlé, chaque version compte ce qu'il lui reste. */
import { describe, expect, it } from 'vitest';
import { resolveAgileConfig, validateAgileConfig, type AgileConfig } from '../../src/core/agile/config';
import { agileChoices, insertAgileBlock } from '../../src/core/agile/insert';
import { computeSprints } from '../../src/core/agile/sprints';
import { computeVersions } from '../../src/core/agile/versions';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { openText } from '../../src/renderer/features/agile/agile-texts';
import { item } from '../fixtures/bao19/method';

const of = (key: string, version: string) => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version)!;
const keys = (list: readonly { key: string }[]) => list.map((x) => x.key);
const scrum = of('pret.iterations_courtes', '2.6.0').definition;
const config = resolveAgileConfig(scrum).config!;

describe.each([
  ['pret.iterations_courtes', '2.5.0', '2.6.0', 'sprint', ['version_produit', 'anomalie', 'enseignement']],
  ['pret.agile', '1.5.0', '1.6.0', 'iteration', ['anomalie', 'enseignement']],
  ['pret.hybride', '1.5.0', '1.6.0', 'iteration', ['anomalie', 'enseignement']],
])('%s %s → %s', (key, before, after, sprint, added) => {
  const [a, b] = [of(key, before), of(key, after)];
  it('définition valide, suivi des sprints et des versions réglé', () => {
    expect(validateMethodDefinition(b.definition).ok).toBe(true);
    expect(resolveAgileConfig(b.definition)).toMatchObject({
      source: 'method', issues: [],
      config: { sprintType: sprint, versionType: 'version_produit', items: ['histoire', 'anomalie'].map((typeKey) => ({ typeKey, pointsField: 'estimation', sprintField: sprint, versionField: 'version' })) },
    });
    expect(b.idea).toBe(a.idea);
  });
  it('des ajouts seulement : types, champs, statuts, vues et étapes d’avant sont tous là, inchangés', () => {
    expect(keys(b.definition.objectTypes).filter((k) => !keys(a.definition.objectTypes).includes(k))).toEqual(added);
    for (const t of a.definition.objectTypes) {
      const now = b.definition.objectTypes.find((x) => x.key === t.key)!;
      expect({ ...now, fields: now.fields.filter((f) => t.fields.some((x) => x.key === f.key)) }).toEqual(t);
    }
    for (const w of a.definition.workflows) expect(b.definition.workflows).toContainEqual(w);
    expect(keys(b.definition.views)).toEqual(expect.arrayContaining(keys(a.definition.views)));
    expect(keys(b.definition.phases)).toEqual(keys(a.definition.phases));
    expect(JSON.stringify(diffMethods(a.definition, b.definition))).not.toMatch(/"removed":\[\{/);
  });
});

describe('réglage', () => {
  const paths = (over: Partial<AgileConfig>) => validateAgileConfig({ ...config, ...over }, scrum).issues.map((i) => i.path);
  const first = config.items[0]!;
  it('type de version inconnu, déjà employé, ou sans champ qui y mène ; champ sans type', () => {
    expect(paths({})).toEqual([]);
    expect(paths({ versionType: 'inconnu' })).toContain('modules.agile.versionType');
    expect(paths({ versionType: 'sprint' })).toContain('modules.agile.versionType');
    expect(paths({ versionType: 'anomalie' })).toContain('modules.agile.versionType');
    const { versionField: _v, ...bare } = first;
    expect(paths({ items: [bare] })).toEqual(['modules.agile.versionType']);
    expect(paths({ items: [{ ...first, versionField: 'sprint' }] })).toEqual(['modules.agile.items.0.versionField']);
    const { versionType: _t, ...without } = config;
    expect(validateAgileConfig(without, scrum).issues.map((i) => i.path)).toEqual(['modules.agile.items.0.versionField', 'modules.agile.items.1.versionField']);
  });
  it('au Studio : seuls les types visés par le type porteur sont proposés comme version', () => {
    const c = agileChoices(scrum, 'sprint', 'histoire', ['anomalie'], 'version_produit');
    expect(keys(c.versionTypes)).toEqual(['version_produit']);
    expect(keys(c.versionFields)).toEqual(['version']);
    expect(insertAgileBlock(scrum, config).definition!.modules!.agile).toEqual(config);
  });
});

describe('calcul', () => {
  const v1 = item('version_produit', 'preparee', { date_livraison: '2031-03-01' }, 'Version 1');
  const v2 = item('version_produit', 'preparee', {}, 'Version 2');
  const v0 = item('version_produit', 'livree', { date_livraison: '2031-01-01' }, 'Version 0');
  const s1 = item('sprint', 'en_cours', { debut: '2031-01-06', fin: '2031-01-17' });
  const items = [
    v2, v1, v0, s1,
    item('histoire', 'terminee', { estimation: 5, version: v1.id, sprint: s1.id }),
    item('histoire', 'en_cours', { estimation: 3, version: v1.id }),
    item('histoire', 'abandonnee', { estimation: 8, version: v1.id }),
    item('anomalie', 'ouverte', { estimation: 2, version: v1.id, sprint: s1.id, gravite: 'bloquante' }),
    item('anomalie', 'corrigee', { version: v1.id }),
    item('anomalie', 'verifiee', { estimation: 1, version: v1.id }),
    item('anomalie', 'ouverte', { version: 'absente' }),
    item('anomalie', 'ouverte', { version_constatee: v1.id }),
    item('histoire', 'terminee', { estimation: 1 }),
  ];
  it('prévu, fait, restant et éléments à finir ; annulés exclus ; par date, sans date en dernier', () => {
    const r = computeVersions(scrum, config, items)!;
    expect(r.versions.map((v) => v.title)).toEqual(['Version 0', 'Version 1', 'Version 2']);
    expect(r.versions[1]).toMatchObject({ date: '2031-03-01', planned: 11, completed: 6, remaining: 5, open: [{ typeKey: 'histoire', count: 1 }, { typeKey: 'anomalie', count: 2 }] });
    expect(r.versions[2]).toMatchObject({ planned: 0, items: [], open: [] });
    expect(r.unlinked).toBe(1);
    expect(r.unplanned).toBe(1); // « Constatée dans la version » ne vaut pas version prévue.
  });
  it('une anomalie compte dans son sprint comme un élément du carnet', () => {
    expect(computeSprints(scrum, config, items).sprints[0]).toMatchObject({ committed: 7, completed: 5, remaining: 2 });
  });
  it('sans type de version : rien, comme avant', () => {
    const old: MethodDefinition = of('pret.iterations_courtes', '2.5.0').definition;
    expect(computeVersions(old, resolveAgileConfig(old).config!, items)).toBeNull();
  });
  it('textes', () => {
    expect(openText([])).toBe('Tout est fini');
    expect(openText([{ label: 'Élément du carnet', count: 1 }, { label: 'Anomalie', count: 2 }])).toBe('Élément du carnet : 1, Anomalie : 2');
  });
});
