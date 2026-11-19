/**
 * BAO-14 étape 1 — insertion guidée « Recette et qualité » dans un brouillon du Studio : brouillon rendu valide
 * (`validateMethodDefinition`), types choisis par la personne, types d'exemple ajoutés seulement s'ils manquent, clés
 * uniques, autres blocs conservés, méthode de la bibliothèque intacte.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { cycleV_2_0_0 } from '../../src/core/methods/library';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { defaultSeverityField, defaultStates, insertQuality } from '../../src/core/quality/insert';
import { cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

const TESTS = { typeKey: 'cas_test', passedStates: ['reussi'], failedStates: ['en_echec'] };

function valid(def: MethodDefinition | null): MethodDefinition {
  expect(def).not.toBeNull();
  const v = validateMethodDefinition(def);
  expect(v.issues).toEqual([]);
  expect(resolveQualityConfig(def!).issues).toEqual([]);
  return def!;
}

describe('insertion sur le Cycle en V', () => {
  it('types existants + exemples de campagne, d’exécution et de réserve : brouillon valide, notes explicites', () => {
    const before = JSON.stringify(cycleV_2_0_0);
    const draft = cycleVCopie();
    const r = insertQuality(draft, {
      requirements: { typeKey: 'exigence' },
      tests: TESTS,
      campaigns: 'example',
      executions: 'example',
      anomalies: { typeKey: 'anomalie', severityField: 'gravite' },
      reserves: 'example',
    });
    const def = valid(r.definition);
    const cfg = resolveQualityConfig(def).config!;
    expect(cfg.requirements).toEqual({ typeKey: 'exigence' });
    expect(cfg.tests).toEqual({ ...TESTS, requirementField: 'exigence' });
    expect(cfg.anomalies).toEqual({ typeKey: 'anomalie', linkField: 'cas_test', severityField: 'gravite' });
    const added = def.objectTypes.slice(draft.objectTypes.length);
    expect(added.map((t) => t.label)).toEqual(['Campagne (exemple, à valider)', 'Exécution (exemple, à valider)', 'Réserve (exemple, à valider)']);
    expect(r.notes.filter((n) => n.startsWith('Type d’exemple'))).toHaveLength(3);
    // Brouillon d'entrée et méthode de la bibliothèque intacts.
    expect(draft.objectTypes).toHaveLength(cycleV_2_0_0.objectTypes.length);
    expect(JSON.stringify(cycleV_2_0_0)).toBe(before);
  });

  it('réserve d’exemple : forme du pack SCR-P (ouverte, bloquante, levée) et lien vers la campagne', () => {
    const def = valid(insertQuality(cycleVCopie(), { campaigns: 'example', reserves: 'example' }).definition);
    const cfg = resolveQualityConfig(def).config!;
    const type = def.objectTypes.find((t) => t.key === cfg.reserves!.typeKey)!;
    expect(type.key).toBe('reserve');
    const wf = def.workflows.find((w) => w.key === type.workflow)!;
    expect(wf.initial).toBe('ouverte');
    expect(wf.states.map((s) => [s.key, s.category, s.blocked ?? false])).toEqual([
      ['ouverte', 'active', false],
      ['bloquante', 'active', true],
      ['levee', 'done', false],
    ]);
    expect(cfg.reserves!.campaignField).toBe('campagne');
  });

  it('types d’exemple ajoutés seulement s’ils manquent : un type existant choisi n’est pas dupliqué', () => {
    const draft = methodeRecette('x', null);
    const r = insertQuality(draft, { campaigns: { typeKey: 'campagne' }, reserves: { typeKey: 'reserve' } });
    const def = valid(r.definition);
    expect(def.objectTypes).toHaveLength(draft.objectTypes.length);
    expect(r.notes).toEqual([]);
    expect(resolveQualityConfig(def).config).toEqual({ campaigns: { typeKey: 'campagne' }, reserves: { typeKey: 'reserve', campaignField: 'campagne' } });
  });

  it('clés uniques : un exemple ajouté à côté d’un type de même nom prend une autre clé et un autre préfixe', () => {
    const draft = methodeRecette('x', null);
    const def = valid(insertQuality(draft, { campaigns: 'example', reserves: 'example' }).definition);
    const keys = def.objectTypes.map((t) => t.key);
    const prefixes = def.objectTypes.map((t) => t.refPrefix);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    expect(new Set(def.workflows.map((w) => w.key)).size).toBe(def.workflows.length);
    expect(keys).toContain('campagne_2');
    expect(keys).toContain('reserve_2');
  });

  it('champ de lien manquant : ajouté au type choisi, et l’ajout est dit', () => {
    const draft = cycleVCopie();
    const ct = draft.objectTypes.find((t) => t.key === 'cas_test')!;
    ct.fields = ct.fields.map((f) => (f.key === 'exigence' ? { ...f, refType: 'anomalie' } : f));
    const r = insertQuality(draft, { requirements: { typeKey: 'exigence' }, tests: TESTS });
    const def = valid(r.definition);
    const field = def.objectTypes.find((t) => t.key === 'cas_test')!.fields.at(-1)!;
    expect(field).toMatchObject({ type: 'reference', refType: 'exigence', label: 'Exigence vérifiée' });
    expect(resolveQualityConfig(def).config!.tests!.requirementField).toBe(field.key);
    expect(r.notes).toEqual([`Champ « Exigence vérifiée » (${field.key}) ajouté au type « Cas de test ».`]);
  });

  it('autres blocs de modules conservés ; bloc qualité existant remplacé, et la note le dit', () => {
    const draft = methodeRecette();
    const others = Object.keys(draft.modules!).filter((k) => k !== 'quality');
    expect(others.length).toBeGreaterThan(0);
    const r = insertQuality(draft, { reserves: { typeKey: 'reserve' } });
    const def = valid(r.definition);
    for (const k of others) expect(def.modules![k]).toEqual(draft.modules![k]);
    expect(def.modules!.quality).toEqual({ reserves: { typeKey: 'reserve' } });
    expect(r.notes).toContain('Le bloc « Recette et qualité » existant de la méthode est remplacé.');
  });

  it('refus explicites : aucun rôle, type inconnu, exécution sans cas de test ni campagne, états faux', () => {
    expect(insertQuality(cycleVCopie(), {}).definition).toBeNull();
    expect(insertQuality(cycleVCopie(), { reserves: { typeKey: 'inexistant' } }).issues[0]!.message).toContain('inexistant');
    expect(insertQuality(cycleVCopie(), { executions: 'example' }).definition).toBeNull();
    const r = insertQuality(cycleVCopie(), { tests: { typeKey: 'cas_test', passedStates: ['inconnu'], failedStates: [] } });
    expect(r.definition).toBeNull();
    expect(r.issues.map((i) => i.path)).toEqual(['modules.quality.tests.passedStates.0']);
  });

  it('valeurs proposées : états « terminé » pour réussi, gravité par le rôle « priorité »', () => {
    const def = cycleVCopie();
    expect(defaultStates(def, 'cas_test')).toEqual({ passedStates: ['reussi'], failedStates: [] });
    expect(defaultSeverityField(def.objectTypes.find((t) => t.key === 'anomalie'))).toBe('gravite');
  });
});
