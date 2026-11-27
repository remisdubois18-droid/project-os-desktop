/**
 * BAO-14, relance 1 de l'étape 4 (M1, CH-12) — une seule règle d'appartenance à une campagne : `campaignMembership`
 * (`src/core/quality/campaigns.ts`), appelée par les compteurs de l'onglet (`qualityOverview`) et par les listes du
 * procès-verbal (`campaignRestriction`). Essai d'égalité : pour chaque campagne, mêmes exécutions, mêmes anomalies (selon la
 * portée déclarée), mêmes réserves, **dans le même ordre** (références numériques, quel que soit l'ordre reçu). Garde de la
 * source : la règle n'est pas recopiée dans `proces-verbal.ts`, la lecture d'un champ de lien n'est écrite qu'une fois.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { campaignMembership, countAnomalies, qualityOverview, reserveStatus } from '../../src/core/quality/campaigns';
import { resolveQualityConfig, type QualityConfig } from '../../src/core/quality/config';
import { campaignRestriction } from '../../src/core/quality/proces-verbal';
import { item } from '../fixtures/bao14/items';
import { BLOC_RECETTE, methodeRecette } from '../fixtures/bao14/methode';

const source = (name: string) => readFileSync(new URL(`../../src/core/quality/${name}.ts`, import.meta.url), 'utf8');
const campaignsSource = source('campaigns');
const pvSource = source('proces-verbal');
const traceSource = source('traceability');

/** Jeu volontairement désordonné : références à deux chiffres (EXE-10 après EXE-2), deux campagnes, éléments supprimés. */
function jeu(anomalyField: 'cas_test' | 'execution'): Item[] {
  const a = (id: string, state: string, target: string, ref: string) => item(id, 'anomalie', state, { [anomalyField]: target, gravite: 'majeure' }, { ref });
  return [
    item('c2', 'campagne', 'en_cours', { fin: '2031-10-31' }, { ref: 'CP-2' }),
    item('c1', 'campagne', 'en_cours', { fin: '2031-09-30' }, { ref: 'CP-1' }),
    item('t2', 'cas_test', 'a_executer', {}, { ref: 'CT-2' }),
    item('t10', 'cas_test', 'a_executer', {}, { ref: 'CT-10' }),
    item('t1', 'cas_test', 'a_executer', {}, { ref: 'CT-1' }),
    item('x10', 'execution', 'reussie', { cas_test: 't10', campagne: 'c1' }, { ref: 'EXE-10' }),
    item('x2', 'execution', 'en_echec', { cas_test: 't2', campagne: 'c1' }, { ref: 'EXE-2' }),
    item('x3', 'execution', 'reussie', { cas_test: 't1', campagne: 'c2' }, { ref: 'EXE-3' }),
    item('x9', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-9', deletedAt: '2031-01-01T00:00:00.000Z' }),
    a('a11', 'ouverte', anomalyField === 'cas_test' ? 't2' : 'x2', 'ANO-11'),
    a('a3', 'verifiee', anomalyField === 'cas_test' ? 't10' : 'x10', 'ANO-3'),
    a('a2', 'ouverte', anomalyField === 'cas_test' ? 't1' : 'x3', 'ANO-2'),
    item('r10', 'reserve', 'bloquante', { campagne: 'c1' }, { ref: 'RS-10' }),
    item('r2', 'reserve', 'levee', { campagne: 'c1' }, { ref: 'RS-2' }),
    item('r3', 'reserve', 'ouverte', { campagne: 'c2' }, { ref: 'RS-3' }),
    item('r4', 'reserve', 'ouverte', {}, { ref: 'RS-4' }),
  ];
}

function methode(anomalyField: 'cas_test' | 'execution', reservesField = true): { def: MethodDefinition; config: QualityConfig } {
  const d = methodeRecette('x', null);
  if (anomalyField === 'execution') d.objectTypes.find((t) => t.key === 'anomalie')!.fields.push({ key: 'execution', label: 'Exécution', type: 'reference', refType: 'execution' });
  const bloc = { ...BLOC_RECETTE, anomalies: { ...BLOC_RECETTE.anomalies, linkField: anomalyField }, reserves: reservesField ? BLOC_RECETTE.reserves : { typeKey: 'reserve' } };
  const def = { ...d, modules: { ...d.modules, quality: bloc } } as MethodDefinition;
  return { def, config: resolveQualityConfig(def).config! };
}

const ids = (r: { typeKey: string; itemIds: string[] }[], typeKey: string) => r.find((x) => x.typeKey === typeKey)?.itemIds;

describe('une seule règle d’appartenance à une campagne (M1)', () => {
  for (const anomalyField of ['cas_test', 'execution'] as const) {
    it(`compteurs de l’onglet et listes du procès-verbal : mêmes éléments, même ordre (anomalies reliées par « ${anomalyField} »)`, () => {
      const { def, config } = methode(anomalyField);
      const items = jeu(anomalyField);
      const byId = new Map(items.map((i) => [i.id, i]));
      const overview = qualityOverview(def, config, items);
      const members = campaignMembership(def, config, items);
      for (const c of overview.campaigns) {
        const r = campaignRestriction(def, config, items, c.id);
        const m = members(c.id);
        // Exécutions : mêmes identifiants, même ordre, des deux côtés.
        expect(ids(r, 'execution')).toEqual(c.executionIds);
        expect(ids(r, 'execution')).toEqual(m.executions.map((e) => e.id));
        expect(ids(r, 'cas_test')).toEqual(m.tests.map((t) => t.id));
        expect(ids(r, 'anomalie')).toEqual(m.anomalies.map((a) => a.id));
        expect(ids(r, 'reserve')).toEqual(m.reserves.map((x) => x.id));
        // Compteurs recalculés depuis les listes du procès-verbal : égaux à ceux de l'onglet.
        expect(countAnomalies(def, config, ids(r, 'anomalie')!.map((id) => byId.get(id)!))).toEqual(c.anomalies);
        const statuses = ids(r, 'reserve')!.map((id) => reserveStatus(def, byId.get(id)!));
        expect({ open: 0, blocked: 0, lifted: 0, cancelled: 0, ...Object.fromEntries(['open', 'blocked', 'lifted', 'cancelled'].map((s) => [s, statuses.filter((x) => x === s).length])) }).toEqual(c.reserves);
      }
    });
  }

  it('ordre des identifiants : références numériques (EXE-2 avant EXE-10), quel que soit l’ordre reçu ; supprimé écarté', () => {
    const { def, config } = methode('cas_test');
    const items = jeu('cas_test');
    const expected = { execution: ['x2', 'x10'], cas_test: ['t2', 't10'], anomalie: ['a3', 'a11'], reserve: ['r2', 'r10'] };
    for (const order of [items, [...items].reverse(), [...items].sort((a, b) => (a.id < b.id ? 1 : -1))]) {
      const r = campaignRestriction(def, config, order, 'c1');
      expect(Object.fromEntries(r.map((x) => [x.typeKey, x.itemIds]))).toEqual(expected);
      expect(qualityOverview(def, config, order).campaigns.find((c) => c.id === 'c1')!.executionIds).toEqual(expected.execution);
    }
  });

  it('portée « exécution » : une anomalie n’entre que dans la campagne de son exécution', () => {
    const { def, config } = methode('execution');
    expect(ids(campaignRestriction(def, config, jeu('execution'), 'c1'), 'anomalie')).toEqual(['a3', 'a11']);
    expect(ids(campaignRestriction(def, config, jeu('execution'), 'c2'), 'anomalie')).toEqual(['a2']);
  });

  it('réserves sans champ de campagne déclaré : liste vide dans le procès-verbal, comme dans les compteurs (jamais toute la liste)', () => {
    const { def, config } = methode('cas_test', false);
    const items = jeu('cas_test');
    expect(ids(campaignRestriction(def, config, items, 'c1'), 'reserve')).toEqual([]);
    expect(qualityOverview(def, config, items).campaigns.find((c) => c.id === 'c1')!.reserves).toEqual({ open: 0, blocked: 0, lifted: 0, cancelled: 0 });
  });

  it('source : la règle n’est écrite qu’une fois (aucune copie dans le procès-verbal ni dans la matrice)', () => {
    expect(pvSource).toMatch(/campaignMembership\(def, config, items\)\(campaignId\)/);
    // Le procès-verbal ne lit aucun champ d'un élément lui-même, et ne trie pas.
    expect(pvSource).not.toMatch(/\.fields\[/);
    expect(pvSource).not.toMatch(/campaignField|testField|linkField|anomalyScopeOf|localeCompare/);
    // Lecture d'un champ de lien et tri par référence : une seule définition, dans `campaigns.ts`.
    for (const src of [pvSource, traceSource]) {
      expect(src).not.toMatch(/item\.fields\[field\]/);
      expect(src).not.toMatch(/a\.ref\.localeCompare\(b\.ref/);
    }
    expect(campaignsSource.match(/item\.fields\[field\]/g)).toHaveLength(1);
    expect(campaignsSource.match(/a\.ref\.localeCompare\(b\.ref/g)).toHaveLength(1);
  });
});
