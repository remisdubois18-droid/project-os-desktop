/**
 * BAO-19, étape 1 — insertion guidée « Suivi agile » dans le brouillon du Studio : la personne choisit les types et les champs ;
 * le brouillon rendu est valide (`validateMethodDefinition`), les autres blocs sont conservés, rien n'est déduit d'un nom de clé.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { agileChoices, insertAgileBlock, otherCarriers, removeAgileBlock } from '../../src/core/agile/insert';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { iterationsCourtes_2_0_0 } from '../../src/core/methods/library/iterations-courtes-2.0.0';

const base = (): MethodDefinition => structuredClone(iterationsCourtes_2_0_0);
const choice = { sprintType: 'sprint', items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'sprint' }], unit: 'points', velocityWindow: 3 };

describe('insertion du bloc modules.agile', () => {
  it('écrit le bloc choisi ; brouillon valide ; autres blocs conservés ; entrée non modifiée', () => {
    const draft = base();
    const before = JSON.stringify(draft);
    const r = insertAgileBlock(draft, choice);
    expect(r.issues).toEqual([]);
    expect(r.definition!.modules!.agile).toEqual(choice);
    expect(r.definition!.modules!.meetings).toEqual(draft.modules!.meetings);
    expect(validateMethodDefinition(r.definition).ok).toBe(true);
    expect(JSON.stringify(draft)).toBe(before);
  });

  it('choix incohérent : aucun brouillon, problèmes rendus avec leur chemin', () => {
    const r = insertAgileBlock(base(), { ...choice, items: [{ typeKey: 'histoire', pointsField: 'valeur', sprintField: 'sprint' }] });
    expect(r.definition).toBeNull();
    expect(r.issues.map((i) => i.path)).toEqual(['modules.agile.items.0.pointsField']);
  });

  it('remplace un bloc existant ; le retrait garde les autres blocs', () => {
    const once = insertAgileBlock(base(), choice).definition!;
    const twice = insertAgileBlock(once, { ...choice, unit: 'jours' }).definition!;
    expect(twice.modules!.agile).toMatchObject({ unit: 'jours' });
    const removed = removeAgileBlock(twice);
    expect(removed.modules!.agile).toBeUndefined();
    expect(removed.modules!.meetings).toBeDefined();
  });

  it('choix proposés par la structure, jamais par un nom de clé', () => {
    const def = base();
    // Renommer les clés ne change rien aux choix proposés : seuls les types de champs et les rôles comptent.
    const c = agileChoices(def, 'sprint', 'histoire');
    expect(c.sprintTypes.map((t) => t.key)).toEqual(def.objectTypes.filter((t) => t.roles?.start && t.roles?.due && t.workflow).map((t) => t.key));
    expect(c.itemTypes.map((t) => t.key)).not.toContain('sprint');
    expect(c.pointsFields.map((f) => f.key)).toEqual(['estimation']);
    expect(c.sprintFields.map((f) => f.key)).toEqual(['sprint']);
    // Type sans référence vers le sprint choisi : aucun champ de sprint proposé.
    expect(agileChoices(def, 'sprint', 'tache').sprintFields).toEqual([]);
  });

  // Relance 1 : l'insertion ne règle que le premier type porteur ; les suivants, déjà déclarés, sont conservés, listés à l'écran
  // et retirés des choix (sinon un même type serait déclaré deux fois).
  it('types porteurs au-delà du premier : listés et retirés des choix', () => {
    const draft = base();
    draft.modules = { ...draft.modules, agile: { ...choice, items: [choice.items[0]!, { typeKey: 'tache', pointsField: 'x', sprintField: 'y' }] } };
    expect(otherCarriers(draft).map((c) => c.typeKey)).toEqual(['tache']);
    const kept = otherCarriers(draft).map((c) => c.typeKey);
    expect(agileChoices(draft, 'sprint', 'histoire', kept).itemTypes.map((t) => t.key)).not.toContain('tache');
    expect(agileChoices(draft, 'sprint', 'histoire', kept).itemTypes.map((t) => t.key)).toContain('histoire');
    expect(otherCarriers(base())).toEqual([]);
    const odd = base();
    odd.modules = { ...odd.modules, agile: { items: 'faux' } };
    expect(otherCarriers(odd)).toEqual([]);
  });
});
