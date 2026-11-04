/**
 * SM-09 — Fonctions pures de la frise des étapes (§16, ARB-I-12) : ajouter, renommer, déplacer, dupliquer, retirer,
 * annuler le retrait ; une clé neuve ou dupliquée n'est jamais celle d'une version antérieure (critère 3) ; liste de ce
 * qui cite une étape ; déplacement parmi 30 étapes en 100 ms au plus (critère 7). Une « étape » est une `phase` du contrat.
 */
import { describe, expect, it } from 'vitest';
import { STARTER_MODULE_ID, type MethodDefinition, type PhaseDef } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { addStep, duplicateStep, moveStep, moveStepTo, removeStep, renameStep, restoreStep, stepCitations, uniqueStepKey } from '../../src/core/studio/editing';

const base = (): MethodDefinition => structuredClone(phasesMethod_1_0_0);
const keys = (d: MethodDefinition) => d.phases.map((p) => p.key);

describe('SM-09 — clé neuve jamais reprise (critère 3, ARB-I-12)', () => {
  it('une clé libre est tirée du libellé', () => {
    expect(uniqueStepKey('Étude préalable', [])).toBe('etude_prealable');
  });
  it('une clé déjà portée par une étape de la méthode reçoit un suffixe', () => {
    expect(uniqueStepKey('Cadrage', base().phases)).toBe('cadrage_2');
  });
  it('une clé employée par une version antérieure n’est jamais reprise, même si l’étape a été retirée depuis', () => {
    const def = base();
    const retiree = removeStep(def, 'cloture').def;
    expect(keys(retiree)).not.toContain('cloture');
    expect(uniqueStepKey('Clôture', retiree.phases, ['cloture'])).toBe('cloture_2');
    expect(addStep(retiree, 'Clôture', ['cloture']).phases.at(-1)?.key).toBe('cloture_2');
  });
  it('toutes les clés de toutes les versions sont évitées, dans l’ordre des suffixes', () => {
    expect(uniqueStepKey('Étude', [], ['etude', 'etude_2', 'etude_3'])).toBe('etude_4');
  });
  it('une étape dupliquée reçoit aussi une clé jamais employée', () => {
    const out = duplicateStep(base(), 'cadrage', ['cadrage_2']);
    expect(out.phases[1]?.key).toBe('cadrage_3');
    expect(new Set(keys(out)).size).toBe(keys(out).length);
  });
});

describe('SM-09 — ajouter, renommer, déplacer', () => {
  it('ajoute à la fin, sans modifier l’entrée', () => {
    const def = base();
    const before = JSON.stringify(def);
    const out = addStep(def, 'Recette');
    expect(JSON.stringify(def)).toBe(before);
    expect(out.phases.at(-1)).toMatchObject({ key: 'recette', label: 'Recette' });
    expect(out.phases).toHaveLength(def.phases.length + 1);
  });
  it('ignore un libellé vide', () => {
    expect(addStep(base(), '   ').phases).toHaveLength(base().phases.length);
  });
  it('renomme sans changer la clé', () => {
    const out = renameStep(base(), 'cadrage', 'Cadrage du projet');
    expect(out.phases[0]).toMatchObject({ key: 'cadrage', label: 'Cadrage du projet' });
  });
  it('déplace d’un cran, borné aux extrémités', () => {
    expect(keys(moveStep(base(), 'realisation', -1))).toEqual(['realisation', 'cadrage', 'cloture']);
    expect(keys(moveStep(base(), 'cadrage', -1))).toEqual(keys(base()));
    expect(keys(moveStep(base(), 'cloture', 1))).toEqual(keys(base()));
  });
  it('déplace vers une position donnée (glisser natif)', () => {
    expect(keys(moveStepTo(base(), 'cloture', 0))).toEqual(['cloture', 'cadrage', 'realisation']);
  });
  it('une clé inconnue ne change rien', () => {
    expect(keys(moveStep(base(), 'zzz', 1))).toEqual(keys(base()));
    expect(keys(renameStep(base(), 'zzz', 'X'))).toEqual(keys(base()));
  });
});

describe('SM-09 — dupliquer', () => {
  it('place la copie juste après, avec libellé « (copie) » et le même contenu', () => {
    const out = duplicateStep(base(), 'cadrage');
    expect(out.phases).toHaveLength(4);
    expect(out.phases[1]).toMatchObject({ label: 'Cadrage (copie)', deliverableTypes: ['livrable', 'decision'] });
    expect(out.phases[1]?.key).not.toBe('cadrage');
    expect(out.phases[1]?.exit).toEqual(out.phases[0]?.exit);
    expect(out.phases[1]?.exit).not.toBe(out.phases[0]?.exit);
  });
});

describe('SM-09 — retirer et annuler le retrait', () => {
  it('retire l’étape et rend ce qu’il faut pour la remettre', () => {
    const def = base();
    const { def: out, removed } = removeStep(def, 'realisation');
    expect(keys(out)).toEqual(['cadrage', 'cloture']);
    expect(removed).toMatchObject({ index: 1, step: { key: 'realisation' } });
  });
  it('annuler le retrait rend l’état d’avant, à la même place', () => {
    const def = base();
    const { def: out, removed } = removeStep(def, 'realisation');
    expect(restoreStep(out, removed)).toEqual(def);
  });
  it('annuler le retrait ne défait pas les modifications faites depuis', () => {
    const { def: out, removed } = removeStep(base(), 'realisation');
    const renamed = renameStep(out, 'cadrage', 'Cadrage 2');
    const back = restoreStep(renamed, removed);
    expect(keys(back)).toEqual(['cadrage', 'realisation', 'cloture']);
    expect(back.phases[0]?.label).toBe('Cadrage 2');
  });
  it('remettre une étape dont la clé existe déjà ne fait rien', () => {
    const { removed } = removeStep(base(), 'realisation');
    expect(keys(restoreStep(base(), removed))).toEqual(keys(base()));
  });
  it('retirer une clé inconnue ne change rien', () => {
    expect(removeStep(base(), 'zzz').removed).toBeNull();
  });
});

describe('SM-09 — ce qui cite une étape (liste de E07)', () => {
  it('compte le point de sortie et les éléments attendus', () => {
    const c = stepCitations(base(), 'cadrage');
    expect(c.exitPoints).toEqual(['Validation du cadrage']);
    expect(c.expectedTypes.map((t) => t.key)).toEqual(['livrable', 'decision']);
  });
  it('compte les éléments de départ qui citent la clé, et eux seuls', () => {
    const def = base();
    def.modules = { ...(def.modules ?? {}), [STARTER_MODULE_ID]: { items: [
      { key: 'a', typeKey: 'livrable', title: 'Note', phase: 'cadrage' },
      { key: 'b', typeKey: 'action', title: 'Autre', phase: 'realisation' },
      { key: 'c', typeKey: 'decision', title: 'Transverse', phase: null },
    ] } };
    expect(stepCitations(def, 'cadrage').starterItems).toEqual(['Note']);
    expect(stepCitations(def, 'cloture').starterItems).toEqual([]);
  });
  it('compte les autres blocs de modules qui citent la clé (phase, phaseKey, phases)', () => {
    const def = base();
    def.modules = { ...(def.modules ?? {}), documents: { requis: [{ nom: 'Fiche', phase: 'cadrage' }, { nom: 'PV', phaseKey: 'cadrage' }, { nom: 'Bilan', phases: ['cadrage', 'cloture'] }] } };
    expect(stepCitations(def, 'cadrage').moduleRefs).toBe(3);
    expect(stepCitations(def, 'realisation').moduleRefs).toBe(0);
  });
  it('une étape que rien ne cite rend des listes vides', () => {
    const def: MethodDefinition = { ...base(), phases: [{ key: 'seule', label: 'Seule' } as PhaseDef] };
    expect(stepCitations(def, 'seule')).toEqual({ exitPoints: [], expectedTypes: [], starterItems: [], moduleRefs: 0 });
  });
});

describe('SM-09 — rapidité (critère 7)', () => {
  it('déplacer parmi 30 étapes prend 100 ms au plus', () => {
    let def = base();
    for (let i = 0; i < 27; i++) def = addStep(def, `Étape ${i + 1}`);
    expect(def.phases).toHaveLength(30);
    const t0 = performance.now();
    for (let i = 0; i < 29; i++) def = moveStep(def, def.phases[i]!.key, 1);
    def = moveStepTo(def, def.phases[29]!.key, 0);
    expect(performance.now() - t0).toBeLessThanOrEqual(100);
    expect(new Set(keys(def)).size).toBe(30);
  });
});
