/**
 * BAO-19, étape 1 — bloc `modules.agile` : lecture ouverte, contrôle strict, problèmes rendus comme des données avec leur chemin.
 * Aucun nom de type n'est connu du noyau : la méthode d'essai (copie de « Scrum : itérations courtes » 2.0.0, lue seulement)
 * déclare elle-même son type sprint, son type porteur de points et ses champs.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { AGILE_MODULE_ID, resolveAgileConfig, validateAgileBlock, validateAgileConfig } from '../../src/core/agile/config';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { setModuleBlock } from '../../src/core/studio/module-blocks';
import { iterationsCourtes_2_0_0 } from '../../src/core/methods/library/iterations-courtes-2.0.0';

const base = (): MethodDefinition => structuredClone(iterationsCourtes_2_0_0);
const block = () => ({ sprintType: 'sprint', items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'sprint' }], unit: 'points', velocityWindow: 3 });
const withBlock = (b: unknown, def = base()): MethodDefinition => setModuleBlock(def, AGILE_MODULE_ID, b);
const paths = (b: unknown, def = base()) => validateAgileConfig(b, def).issues.map((i) => i.path);

describe('bloc modules.agile', () => {
  it('bloc absent : non configuré, sans problème', () => {
    expect(resolveAgileConfig(base())).toEqual({ config: null, source: 'none', issues: [] });
  });

  it('bloc valide : configuration lue telle que déclarée', () => {
    const state = resolveAgileConfig(withBlock(block()));
    expect(state.source).toBe('method');
    expect(state.issues).toEqual([]);
    expect(state.config).toEqual(block());
  });

  it('structure : chaque propriété manquante ou inconnue a son chemin', () => {
    expect(paths({})).toEqual(expect.arrayContaining(['modules.agile.sprintType', 'modules.agile.items', 'modules.agile.unit', 'modules.agile.velocityWindow']));
    expect(paths({ ...block(), autre: 1 })).toEqual(['modules.agile']);
    expect(paths({ ...block(), items: [] })).toEqual(['modules.agile.items']);
    expect(paths({ ...block(), unit: ' ' })).toEqual(['modules.agile.unit']);
    expect(paths({ ...block(), velocityWindow: 0 })).toEqual(['modules.agile.velocityWindow']);
    expect(paths({ ...block(), velocityWindow: 2.5 })).toEqual(['modules.agile.velocityWindow']);
    expect(paths({ ...block(), items: [{ typeKey: 'histoire', pointsField: 'estimation' }] })).toEqual(['modules.agile.items.0.sprintField']);
    expect(validateAgileBlock('pas un objet')).toEqual([{ path: 'modules.agile', message: expect.any(String) }]);
  });

  it('type sprint inconnu, sans rôle de début ou de fin, sans statuts', () => {
    expect(paths({ ...block(), sprintType: 'inconnu' })).toEqual(['modules.agile.sprintType', 'modules.agile.items.0.sprintField']);
    const def = base();
    delete def.objectTypes.find((t) => t.key === 'sprint')!.roles!.start;
    expect(paths(block(), def)).toEqual(['modules.agile.sprintType']);
    const def2 = base();
    delete def2.objectTypes.find((t) => t.key === 'sprint')!.roles!.due;
    expect(validateAgileConfig(block(), def2).issues[0]!.message).toContain('fin');
    const def3 = base();
    delete def3.objectTypes.find((t) => t.key === 'sprint')!.workflow;
    expect(paths(block(), def3)).toEqual(['modules.agile.sprintType']);
  });

  it('type porteur inconnu, identique au sprint, ou configuré deux fois', () => {
    expect(paths({ ...block(), items: [{ typeKey: 'inconnu', pointsField: 'estimation', sprintField: 'sprint' }] })).toEqual(['modules.agile.items.0.typeKey']);
    expect(paths({ ...block(), items: [{ typeKey: 'sprint', pointsField: 'estimation', sprintField: 'sprint' }] })).toContain('modules.agile.items.0.typeKey');
    expect(paths({ ...block(), items: [block().items[0], block().items[0]] })).toEqual(['modules.agile.items.1.typeKey']);
  });

  it('champ des points : inconnu ou pas de type number', () => {
    expect(paths({ ...block(), items: [{ typeKey: 'histoire', pointsField: 'absent', sprintField: 'sprint' }] })).toEqual(['modules.agile.items.0.pointsField']);
    const r = validateAgileConfig({ ...block(), items: [{ typeKey: 'histoire', pointsField: 'valeur', sprintField: 'sprint' }] }, base());
    expect(r.issues).toEqual([{ path: 'modules.agile.items.0.pointsField', message: expect.stringContaining('number') }]);
  });

  it('champ de sprint : inconnu, pas une référence, ou référence vers un autre type', () => {
    expect(paths({ ...block(), items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'absent' }] })).toEqual(['modules.agile.items.0.sprintField']);
    expect(paths({ ...block(), items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'description' }] })).toEqual(['modules.agile.items.0.sprintField']);
    // La tâche a une référence vers « histoire », pas vers le type sprint.
    const r = validateAgileConfig({ ...block(), items: [{ typeKey: 'tache', pointsField: 'charge', sprintField: 'histoire' }] }, base());
    expect(r.issues).toEqual([{ path: 'modules.agile.items.0.sprintField', message: expect.stringContaining('Sprint') }]);
  });

  it('validateAgileBlock : contre une définition fournie, ou définition invalide', () => {
    expect(validateAgileBlock(block(), base())).toEqual([]);
    expect(validateAgileBlock(block(), { nimporte: 'quoi' })).toEqual([{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }]);
    expect(validateAgileBlock(block())).toEqual([]);
  });

  it('bloc invalide dans une méthode publiée : non configuré, problèmes rendus, aucune exception', () => {
    for (const bad of [null, 42, 'x', [], { sprintType: 3 }, { ...block(), sprintType: 'inconnu' }]) {
      const state = resolveAgileConfig(withBlock(bad));
      expect(state.config).toBeNull();
      expect(state.source).toBe('method');
      expect(state.issues.length).toBeGreaterThan(0);
    }
  });

  it('un poste sans module agile accepte la définition (validateMethodDefinition) et conserve le bloc à l’enregistrement du Studio', () => {
    const bad = { ...block(), sprintType: 'inconnu', venu: 'd’ailleurs' };
    const v = validateMethodDefinition(withBlock(bad));
    expect(v.ok).toBe(true);
    expect(v.definition!.modules?.agile).toEqual(bad);
    // Le Studio réécrit un autre bloc : celui-ci reste tel quel.
    const other = setModuleBlock(v.definition!, 'meetings', { meetingTypes: [] });
    expect(other.modules?.agile).toEqual(bad);
  });

  it('aucune valeur par défaut métier : velocityWindow et unit viennent du bloc', () => {
    const r = validateAgileConfig({ ...block(), unit: 'jours', velocityWindow: 5 }, base());
    expect(r.config).toMatchObject({ unit: 'jours', velocityWindow: 5 });
  });
});
