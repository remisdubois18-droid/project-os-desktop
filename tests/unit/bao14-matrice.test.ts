/**
 * BAO-14 étape 3 — matrice de traçabilité (fonction pure) : une ligne par exigence ; cas de test, dernier résultat (exécution de
 * la campagne la plus récente, sinon état du cas de test), anomalies ouvertes, actions et réserves reliées ; exigences sans test et
 * tests sans exigence signalés.
 */
import { describe, expect, it } from 'vitest';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { traceabilityMatrix } from '../../src/core/quality/traceability';
import { item, link } from '../fixtures/bao14/items';
import { cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;

function jeu() {
  return [
    item('e1', 'exigence', 'validee', {}, { ref: 'EX-1' }),
    item('e2', 'exigence', 'validee', {}, { ref: 'EX-2' }),
    item('t1', 'cas_test', 'a_executer', { exigence: 'e1' }, { ref: 'CT-1' }),
    item('t2', 'cas_test', 'en_echec', { exigence: 'e1' }, { ref: 'CT-2' }),
    item('t3', 'cas_test', 'reussi', {}, { ref: 'CT-3' }),
    // Campagne ancienne (octobre) : t1 en échec ; campagne récente (novembre) : t1 réussi ; t2 abandonné en novembre.
    item('c_old', 'campagne', 'terminee', { fin: '2026-10-31' }, { ref: 'CP-9' }),
    item('c_new', 'campagne', 'en_cours', { fin: '2026-11-30' }, { ref: 'CP-1' }),
    item('x1', 'execution', 'en_echec', { cas_test: 't1', campagne: 'c_old' }, { ref: 'EXE-1' }),
    item('x2', 'execution', 'reussie', { cas_test: 't1', campagne: 'c_new' }, { ref: 'EXE-2' }),
    item('x3', 'execution', 'en_echec', { cas_test: 't2', campagne: 'c_old' }, { ref: 'EXE-3' }),
    item('x4', 'execution', 'abandonnee', { cas_test: 't2', campagne: 'c_new' }, { ref: 'EXE-4' }),
    item('a1', 'anomalie', 'ouverte', { cas_test: 't2', gravite: 'majeure' }, { ref: 'AN-1' }),
    item('a2', 'anomalie', 'verifiee', { cas_test: 't1' }, { ref: 'AN-2' }),
    item('act1', 'action', 'a_faire', {}, { ref: 'A-1' }),
    item('r1', 'reserve', 'ouverte', {}, { ref: 'RS-1' }),
    item('m1', 'reunion', null, {}, { ref: 'R-1' }),
  ];
}
const liens = [link('act1', 't2', 'relates'), link('e1', 'r1', 'relates'), link('m1', 'e1', 'relates'), link('act1', 'e2', 'depends_on')];

describe('matrice', () => {
  it('une ligne par exigence, dans l’ordre des références ; exigence sans test signalée', () => {
    const m = traceabilityMatrix(def, config, jeu(), liens);
    expect(m.rows.map((r) => [r.ref, r.untested])).toEqual([
      ['EX-1', false],
      ['EX-2', true],
    ]);
    expect(m.rows[0]!.tests.map((t) => t.ref)).toEqual(['CT-1', 'CT-2']);
  });

  it('dernier résultat : exécution de la campagne la plus récente ; une exécution abandonnée est passée', () => {
    const [t1, t2] = traceabilityMatrix(def, config, jeu(), liens).rows[0]!.tests;
    expect(t1!.last).toEqual({ outcome: 'passed', source: 'execution', executionId: 'x2', campaignId: 'c_new' });
    expect(t2!.last).toEqual({ outcome: 'failed', source: 'execution', executionId: 'x3', campaignId: 'c_old' });
  });

  it('sans exécution : résultat lu dans l’état du cas de test (Cycle en V tel quel)', () => {
    const cv = cycleVCopie();
    const cfg = { requirements: { typeKey: 'exigence' }, tests: { typeKey: 'cas_test', requirementField: 'exigence', passedStates: ['reussi'], failedStates: ['en_echec'] } };
    const items = [item('e1', 'exigence', 'validee'), item('t1', 'cas_test', 'en_echec', { exigence: 'e1' }), item('t2', 'cas_test', 'abandonne', { exigence: 'e1' })];
    const [t1, t2] = traceabilityMatrix(cv, cfg, items).rows[0]!.tests;
    expect(t1!.last).toEqual({ outcome: 'failed', source: 'test', executionId: null, campaignId: null });
    expect(t2!.last.outcome).toBe('cancelled');
  });

  it('anomalies ouvertes seulement ; actions et réserves reliées par `relates` / `produced_by`, dans les deux sens', () => {
    const [e1, e2] = traceabilityMatrix(def, config, jeu(), liens).rows;
    expect(e1!.tests.map((t) => t.openAnomalyIds)).toEqual([[], ['a1']]);
    expect(e1!.actionIds).toEqual(['act1']);
    expect(e1!.reserveIds).toEqual(['r1']);
    // Un lien d'une autre nature (`depends_on`) ne relie pas l'action à l'exigence ; la réunion n'est ni action ni réserve.
    expect(e2!.actionIds).toEqual([]);
  });

  it('cas de test sans exigence (champ vide) distingué de « exigence non visible » (copie partielle, corbeille)', () => {
    const items = [...jeu(), item('t4', 'cas_test', 'a_executer', { exigence: 'hors_perimetre' }, { ref: 'CT-4' })];
    const m = traceabilityMatrix(def, config, items, liens);
    expect(m.orphanTests.map((t) => t.ref)).toEqual(['CT-3']);
    expect(m.hiddenRequirementTests.map((t) => t.ref)).toEqual(['CT-4']);
  });

  it('dernier résultat : une campagne sans date de fin est rangée par sa date de début', () => {
    // c_late : sans fin, commencée le 2026-12-01, après la fin de c_new (2026-11-30) : son exécution est la dernière.
    const items = [...jeu(), item('c_late', 'campagne', 'en_cours', { debut: '2026-12-01' }, { ref: 'CP-0' }), item('x9', 'execution', 'en_echec', { cas_test: 't1', campagne: 'c_late' }, { ref: 'EXE-9' })];
    const [t1] = traceabilityMatrix(def, config, items, liens).rows[0]!.tests;
    expect(t1!.last).toEqual({ outcome: 'failed', source: 'execution', executionId: 'x9', campaignId: 'c_late' });
  });

  it('déterministe et sans effet sur l’entrée ; sans exigences déclarées, matrice vide', () => {
    const items = jeu();
    const snap = JSON.stringify(items);
    expect(traceabilityMatrix(def, config, items, liens)).toEqual(traceabilityMatrix(def, config, [...items].reverse(), [...liens].reverse()));
    expect(JSON.stringify(items)).toBe(snap);
    expect(traceabilityMatrix(def, { tests: config.tests }, items)).toEqual({ rows: [], orphanTests: [], hiddenRequirementTests: [] });
  });
});
