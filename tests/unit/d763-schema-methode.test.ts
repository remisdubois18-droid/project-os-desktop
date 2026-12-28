/** D-763, D-764, D-766 — modèle du schéma de la méthode : colonnes, cases, chemins, déplacements (`core/studio/method-map`). */
import { describe, expect, it } from 'vitest';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { etapes_2_0_0 } from '../../src/core/methods/library/etapes-2.0.0';
import { askElementFor, FREE_CLOSURE, FREE_GATE, gateLabel, itemAtPath, itemKey, methodColumns, moveElement, sameItem, stepOfItem, type MapCard } from '../../src/core/studio/method-map';
import { validateMethodDraft } from '../../src/core/domain/method-validation';

const def = (): MethodDefinition => structuredClone(etapes_2_0_0);
const names = (cards: MapCard[]) => cards.map((c) => c.label);
const done = (r: { def: MethodDefinition } | { refused: string }): MethodDefinition => {
  if ('refused' in r) throw new Error(r.refused);
  return r.def;
};
const letter = (d: MethodDefinition) => d.deliverables!.find((x) => x.label === 'Lettre de mission')!;

describe('methodColumns', () => {
  it('une colonne par étape, puis la fin du projet ; chaque élément attendu y est une fois', () => {
    const d = def();
    const columns = methodColumns(d);
    expect(columns.map((c) => c.key)).toEqual([...d.phases.map((p) => p.key), null]);
    expect(names(columns.flatMap((c) => c.documents)).sort()).toEqual(d.deliverables!.map((x) => x.label).sort());
    expect(names(columns.flatMap((c) => c.meetings)).sort()).toEqual(d.expectedMeetings!.map((x) => x.label).sort());
    expect(names(columns.flatMap((c) => c.points))).toEqual(d.phases.flatMap((p) => (p.points ?? []).map((x) => x.label)));
  });

  it('obligatoire et facultatif se lisent en mots, avec la validation qui demande l’élément', () => {
    const column = methodColumns(def())[2]!;
    const plan = column.documents.find((c) => c.label.startsWith('Plan de l’étape'))!;
    expect(plan.firm).toBe(false);
    expect(plan.notes).toEqual(['facultatif', 'pour « Plan de l’étape à jour »']);
    expect(column.points.find((p) => p.asks === plan.asks)?.label).toBe('Plan de l’étape à jour');
    expect(column.documents.find((c) => c.label.startsWith('Rapport de fin'))).toMatchObject({ firm: true, notes: ['obligatoire'] });
  });

  it('la sortie dit qui décide et ses prérequis ; sans rien, le passage est libre', () => {
    const d = def();
    expect(methodColumns(d)[0]!.gate).toMatchObject({ label: 'Lancement accepté', firm: true, notes: ['décide : Comité de pilotage', '2 prérequis', 'exception possible'] });
    d.phases[0]!.exit!.approval = 'reserved';
    expect(methodColumns(d)[0]!.gate.notes[0]).toBe('réservé à Comité de pilotage');
    d.phases[0]!.exit!.strict = true;
    expect(methodColumns(d)[0]!.gate.notes[0]).toBe('seul à décider : Comité de pilotage');
    delete (d.phases[0] as { exit?: unknown }).exit;
    delete (d as { closure?: unknown }).closure;
    const columns = methodColumns(d);
    expect(columns[0]!.gate).toMatchObject({ label: FREE_GATE, firm: false });
    expect(columns.at(-1)!.gate).toMatchObject({ label: FREE_CLOSURE, firm: false });
  });

  it('un élément visé par une règle, ou retiré d’office, dit « selon le cas »', () => {
    const d = def();
    letter(d).appliesByDefault = false;
    expect(methodColumns(d)[0]!.documents[0]!.notes).toEqual(['obligatoire', 'selon le cas']);
  });

  it('un élément que le projet crée lui-même le dit (D-767)', () => {
    const d = def();
    letter(d).autoCreate = { when: 'start' };
    expect(methodColumns(d)[0]!.documents[0]!.notes).toEqual(['obligatoire', 'créé d’office']);
  });

  it('éléments de départ de l’étape en mots ; un bloc inattendu ne casse rien', () => {
    const d = def();
    const key = d.phases[0]!.key;
    d.modules = { [STARTER_MODULE_ID]: { items: [{ key: 'a', typeKey: 'action', title: 'Prévenir les équipes', phase: key }] } } as never;
    expect(methodColumns(d)[0]!.others).toContain('Créé au départ : Prévenir les équipes');
    d.modules = { [STARTER_MODULE_ID]: { items: 'illisible' } } as never;
    expect(methodColumns(d)[0]!.others.join()).not.toContain('au départ');
  });

  it('méthode sans étape : la seule fin du projet', () => {
    expect(methodColumns({ ...structuredClone(simpleMethod), phases: [] }).map((c) => c.key)).toEqual([null]);
  });
});

describe('cases', () => {
  it('stepOfItem : l’étape, la fin du projet (null), ou plus rien (undefined)', () => {
    const d = def();
    const key = d.phases[0]!.key;
    expect(stepOfItem(d, { kind: 'document', id: letter(d).id })).toBe(key);
    expect(stepOfItem(d, { kind: 'document', id: 'absent' })).toBeUndefined();
    expect(stepOfItem(d, { kind: 'exit', step: key })).toBe(key);
    expect(stepOfItem(d, { kind: 'point', step: key, id: 'absent' })).toBeUndefined();
    expect(stepOfItem(d, { kind: 'closure' })).toBeNull();
    expect(stepOfItem(d, { kind: 'workflow', index: 0 })).toBeNull();
    expect(stepOfItem(d, { kind: 'workflow', index: 99 })).toBeUndefined();
    expect(stepOfItem({ ...d, workflows: [] }, { kind: 'workflow', index: 0 })).toBeNull();
  });

  it('itemAtPath : la case d’un problème, aux deux écritures du chemin', () => {
    const d = def();
    const step = d.phases[0]!;
    expect(itemAtPath(d, 'deliverables[0].label')).toEqual({ kind: 'document', id: d.deliverables![0]!.id });
    expect(itemAtPath(d, 'expectedMeetings.0')).toEqual({ kind: 'meeting', id: d.expectedMeetings![0]!.id });
    expect(itemAtPath(d, 'phases[0].points[1].checks[0]')).toEqual({ kind: 'point', step: step.key, id: step.points![1]!.id });
    expect(itemAtPath(d, 'phases[0].exit.deciderRole')).toEqual({ kind: 'exit', step: step.key });
    expect(itemAtPath(d, 'closure.checks[0]')).toEqual({ kind: 'closure' });
    for (const other of ['phases[0].label', 'phases[0].points', 'phases[99].exit', 'deliverables[99]', 'objectTypes[0]', '', undefined]) expect(itemAtPath(d, other), String(other)).toBeNull();
  });

  it('sameItem : rien n’est pareil que rien', () => {
    expect(sameItem(null, null)).toBe(false);
    expect(sameItem({ kind: 'exit', step: 'a' }, { kind: 'exit', step: 'a' })).toBe(true);
    expect(sameItem({ kind: 'exit', step: 'a' }, { kind: 'exit', step: 'b' })).toBe(false);
    const all = methodColumns(def()).flatMap((c) => [...c.documents, ...c.meetings, ...c.points, c.gate]).map((c) => itemKey(c.item));
    expect(new Set(all).size).toBe(all.length);
  });

  it('une sortie sans nom qui a des prérequis ne se dit pas « libre »', () => {
    const d = def();
    delete (d.phases[0]!.exit as { label?: string }).label;
    expect(gateLabel(d, d.phases[0]!.key)).toBe('Fin de l’étape');
  });
});

describe('déplacer', () => {
  it('vers une autre étape : la validation qui le demandait ne le suit pas ; le reste ne bouge pas', () => {
    const d = def();
    const item = { kind: 'document' as const, id: letter(d).id };
    const next = done(moveElement(d, item, d.phases[1]!.key));
    expect(letter(next)).toEqual({ ...(({ point: _p, ...rest }) => rest)(letter(d)), phase: d.phases[1]!.key });
    expect(next.deliverables!.filter((x) => x.id !== item.id)).toEqual(d.deliverables!.filter((x) => x.id !== item.id));
    expect(validateMethodDraft(next).ok).toBe(true);
  });

  it('à la même place : rien ne change ; vers une étape disparue : refusé en clair', () => {
    const d = def();
    const item = { kind: 'document' as const, id: letter(d).id };
    // La même définition, pas une copie : « Annuler » et « Rétablir » n'y voient aucune modification.
    expect(done(moveElement(d, item, letter(d).phase))).toBe(d);
    expect(done(askElementFor(d, item, { kind: 'exit', step: letter(d).phase! })) === d).toBe(letter(d).point === undefined);
    const plan = d.deliverables!.find((x) => x.point !== undefined && x.obligation === 'optional')!;
    expect(done(askElementFor(d, { kind: 'document', id: plan.id }, { kind: 'point', step: plan.phase!, id: plan.point! }))).toBe(d);
    // Le point qui le demandait ne le suit pas : c'est dit.
    expect(moveElement(d, { kind: 'document', id: plan.id }, null)).toMatchObject({ detached: expect.stringContaining('ne le demande plus') });
    expect(moveElement(d, item, 'disparue')).toEqual({ refused: 'Cette étape n’existe plus.' });
  });

  it('sur une validation d’une autre étape : il change d’étape et elle le demande', () => {
    const d = def();
    const step = d.phases[2]!;
    const point = step.points![0]!;
    // Obligatoire, il ne peut pas être demandé par un point pour information : le refus est celui du reste du Studio.
    expect(askElementFor(d, { kind: 'document', id: letter(d).id }, { kind: 'point', step: step.key, id: point.id })).toHaveProperty('refused');
    letter(d).obligation = 'optional';
    const next = done(askElementFor(d, { kind: 'document', id: letter(d).id }, { kind: 'point', step: step.key, id: point.id }));
    expect(letter(next)).toMatchObject({ phase: step.key, point: point.id });
    const back = done(askElementFor(next, { kind: 'document', id: letter(d).id }, { kind: 'exit', step: step.key }));
    expect(methodColumns(back)[2]!.documents.find((c) => c.label === 'Lettre de mission')!.notes.join()).not.toContain('pour «');
    expect(askElementFor(d, { kind: 'document', id: letter(d).id }, { kind: 'point', step: step.key, id: 'absent' })).toEqual({ refused: 'Cette validation n’existe plus.' });
  });

  it('vers la fin du projet, pour une réunion comme pour un document', () => {
    const d = def();
    const next = done(moveElement(d, { kind: 'meeting', id: d.expectedMeetings![0]!.id }, null));
    expect(names(methodColumns(next).at(-1)!.meetings)).toEqual([d.expectedMeetings![0]!.label]);
  });
});
