/**
 * BAO-14 étape 1 — lecture et contrôle du bloc `modules.quality` (fonctions pures). Bloc absent, bloc valide, chaque erreur
 * avec son chemin `modules.quality.…`.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveQualityConfig, validateQualityBlock, validateQualityConfig } from '../../src/core/quality/config';
import { BLOC_RECETTE, cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

const paths = (block: unknown, def: MethodDefinition = methodeRecette('x', null)) => validateQualityConfig(block, def).issues.map((i) => i.path);
const withBloc = (patch: (b: typeof BLOC_RECETTE) => unknown) => patch(structuredClone(BLOC_RECETTE));

describe('bloc absent ou valide', () => {
  it('sans bloc : non configuré, sans problème', () => {
    expect(resolveQualityConfig(cycleVCopie())).toEqual({ config: null, source: 'none', issues: [] });
  });

  it('bloc complet valide : configuration rendue telle quelle', () => {
    const state = resolveQualityConfig(methodeRecette());
    expect(state.issues).toEqual([]);
    expect(state.source).toBe('method');
    expect(state.config).toEqual(BLOC_RECETTE);
  });

  it('exigences et cas de test seuls suffisent (Cycle en V tel quel)', () => {
    const block = { requirements: { typeKey: 'exigence' }, tests: { typeKey: 'cas_test', requirementField: 'exigence', passedStates: ['reussi'], failedStates: ['en_echec'] } };
    expect(validateQualityConfig(block, cycleVCopie()).issues).toEqual([]);
  });

  it('réserves seules (sans campagne) : valide', () => {
    expect(validateQualityConfig({ reserves: { typeKey: 'reserve' } }, methodeRecette('x', null)).issues).toEqual([]);
  });
});

describe('erreurs de structure', () => {
  it('bloc vide, propriété inconnue, clé mal formée', () => {
    expect(paths({})).toEqual(['modules.quality']);
    expect(paths({ inconnu: 1, reserves: { typeKey: 'reserve' } })).toEqual(['modules.quality']);
    expect(paths({ reserves: { typeKey: 'Réserve' } })).toEqual(['modules.quality.reserves.typeKey']);
    expect(paths({ tests: { typeKey: 'cas_test', passedStates: [], failedStates: [] } })).toEqual(['modules.quality.tests.passedStates']);
    expect(paths('pas un objet')).toEqual(['modules.quality']);
  });
});

describe('cohérence avec la méthode', () => {
  it('type inconnu', () => {
    expect(paths(withBloc((b) => ({ ...b, campaigns: { typeKey: 'inexistant' } })))).toContain('modules.quality.campaigns.typeKey');
  });

  it('un type ne joue qu’un rôle', () => {
    expect(paths(withBloc((b) => ({ ...b, reserves: { typeKey: 'anomalie' } })))).toEqual(['modules.quality.reserves.typeKey']);
  });

  it('champ de lien : inconnu, pas une référence, ou vers le mauvais type', () => {
    expect(paths(withBloc((b) => ({ ...b, tests: { ...b.tests, requirementField: 'absent' } })))).toEqual(['modules.quality.tests.requirementField']);
    expect(paths(withBloc((b) => ({ ...b, tests: { ...b.tests, requirementField: 'scenario' } })))).toEqual(['modules.quality.tests.requirementField']);
    expect(paths(withBloc((b) => ({ ...b, executions: { ...b.executions, testField: 'campagne' } })))).toEqual(['modules.quality.executions.testField']);
    expect(paths(withBloc((b) => ({ ...b, executions: { ...b.executions, campaignField: 'cas_test' } })))).toEqual(['modules.quality.executions.campaignField']);
    expect(paths(withBloc((b) => ({ ...b, anomalies: { ...b.anomalies, linkField: 'description' } })))).toEqual(['modules.quality.anomalies.linkField']);
    expect(paths(withBloc((b) => ({ ...b, reserves: { ...b.reserves, campaignField: 'description' } })))).toEqual(['modules.quality.reserves.campaignField']);
  });

  it('champ de lien attendu quand les exigences sont déclarées', () => {
    expect(paths(withBloc((b) => ({ ...b, tests: { ...b.tests, requirementField: undefined } })))).toEqual(['modules.quality.tests.requirementField']);
  });

  it('rôle dépendant sans le rôle dont il dépend', () => {
    expect(paths(withBloc((b) => ({ ...b, tests: undefined, requirements: undefined, anomalies: undefined })))).toEqual(['modules.quality.executions.testField']);
    expect(paths(withBloc((b) => ({ ...b, campaigns: undefined, reserves: { typeKey: 'reserve' } })))).toEqual(['modules.quality.executions.campaignField']);
    expect(paths({ reserves: { typeKey: 'reserve', campaignField: 'campagne' } })).toEqual(['modules.quality.reserves.campaignField']);
    expect(paths({ anomalies: { typeKey: 'anomalie', linkField: 'cas_test' } })).toEqual(['modules.quality.anomalies.linkField']);
  });

  it('états : inconnus, cités deux fois, type sans statuts', () => {
    expect(paths(withBloc((b) => ({ ...b, tests: { ...b.tests, passedStates: ['termine'] } })))).toEqual(['modules.quality.tests.passedStates.0']);
    expect(paths(withBloc((b) => ({ ...b, executions: { ...b.executions, failedStates: ['reussie'] } })))).toEqual(['modules.quality.executions.failedStates.0']);
    const def = methodeRecette('x', null);
    delete def.objectTypes.find((t) => t.key === 'reserve')!.workflow;
    expect(paths({ reserves: { typeKey: 'reserve' } }, def)).toEqual(['modules.quality.reserves.typeKey']);
  });

  it('gravité : inconnue ou pas une liste d’options', () => {
    expect(paths(withBloc((b) => ({ ...b, anomalies: { ...b.anomalies, severityField: 'absent' } })))).toEqual(['modules.quality.anomalies.severityField']);
    expect(paths(withBloc((b) => ({ ...b, anomalies: { ...b.anomalies, severityField: 'description' } })))).toEqual(['modules.quality.anomalies.severityField']);
  });

  it('anomalie reliée à l’exécution : acceptée', () => {
    const def = methodeRecette('x', null);
    def.objectTypes.find((t) => t.key === 'anomalie')!.fields.push({ key: 'execution', label: 'Exécution', type: 'reference', refType: 'execution' });
    expect(validateQualityConfig(withBloc((b) => ({ ...b, anomalies: { ...b.anomalies, linkField: 'execution' } })), def).issues).toEqual([]);
  });

  it('bloc invalide résolu : configuration nulle, problèmes rendus', () => {
    const state = resolveQualityConfig(methodeRecette('x', { reserves: { typeKey: 'inexistant' } }));
    expect(state.config).toBeNull();
    expect(state.source).toBe('method');
    expect(state.issues.map((i) => i.path)).toEqual(['modules.quality.reserves.typeKey']);
  });

  it('définition brute illisible : un seul problème au chemin `definition`', () => {
    expect(validateQualityBlock(BLOC_RECETTE, { nimporte: 'quoi' })).toEqual([{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }]);
    expect(validateQualityBlock(BLOC_RECETTE, methodeRecette())).toEqual([]);
  });
});
