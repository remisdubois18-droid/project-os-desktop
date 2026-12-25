/** Relecture d'ensemble de la version 2, points du guide sur le Studio (G-studio) : règles du noyau. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, TransitionDef, WorkflowDef } from '../../src/core/contracts/method';
import { displayValue } from '../../src/core/domain/fields';
import { checkTransition, openPassage } from '../../src/core/domain/workflow';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { removeStep, restoreStepKeyed, stepHeir } from '../../src/core/studio/editing';
import { linkChoices } from '../../src/core/studio/link-choices';
import { firstValue, fromFlat, needsValue } from '../../src/core/studio/rule-editing';
import { heirSentence } from '../../src/renderer/features/studio/step-messages';

const cycleV = () => structuredClone(METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v' && e.definition.version === '2.4.0')!.definition) as MethodDefinition;
const expectedOf = (d: MethodDefinition, key: string | null) => [...(d.deliverables ?? []), ...(d.expectedMeetings ?? [])].filter((x) => x.phase === key).map((x) => x.id);

describe('G-studio-4 : étape retirée, ses documents et réunions attendus', () => {
  it('passent à l’étape suivante, sans le point disparu ; « Annuler » les remet, point compris', () => {
    const def = cycleV();
    const key = def.phases[1]!.key;
    const next = def.phases[2]!.key;
    const moved = expectedOf(def, key);
    expect(moved.length).toBeGreaterThan(0);
    const { def: without, removed } = removeStep(def, key);
    expect(expectedOf(without, key)).toEqual([]);
    expect(expectedOf(without, next)).toEqual(expect.arrayContaining(moved));
    const points = def.phases[1]!.points?.map((p) => p.id) ?? [];
    expect([...(without.deliverables ?? []), ...(without.expectedMeetings ?? [])].filter((x) => x.point && points.includes(x.point))).toEqual([]);
    expect(restoreStepKeyed(without, removed!).def).toEqual(def);
  });
  it('la dernière étape les donne à la précédente ; la seule étape, à la fin du projet', () => {
    const def = cycleV();
    const last = def.phases.at(-1)!.key;
    expect(stepHeir(def, last)?.key).toBe(def.phases.at(-2)!.key);
    const only = { ...def, phases: [def.phases[1]!] };
    expect(stepHeir(only, only.phases[0]!.key)).toBeNull();
    expect(expectedOf(removeStep(only, only.phases[0]!.key).def, null)).toEqual(expect.arrayContaining(expectedOf(def, def.phases[1]!.key)));
  });
  it('un document rattaché ailleurs depuis le retrait y reste', () => {
    const def = cycleV();
    const key = def.phases[1]!.key;
    const { def: without, removed } = removeStep(def, key);
    const id = expectedOf(def, key)[0]!;
    const elsewhere = def.phases[0]!.key;
    const change = <T extends { id: string; phase: string | null }>(x: T): T => (x.id === id ? { ...x, phase: elsewhere } : x);
    const edited = { ...without, deliverables: without.deliverables?.map(change), expectedMeetings: without.expectedMeetings?.map(change) } as MethodDefinition;
    expect(expectedOf(restoreStepKeyed(edited, removed!).def, elsewhere)).toContain(id);
  });
  it('la confirmation dit où ils vont, et se tait sans document ni réunion', () => {
    const c = { documents: ['Plan'], meetings: [] } as unknown as Parameters<typeof heirSentence>[0];
    expect(heirSentence(c, 'Réalisation')).toBe('Ses documents et réunions attendus ne sont pas retirés : ils passent à l’étape « Réalisation ».');
    expect(heirSentence(c, null)).toContain('à la fin du projet');
    expect(heirSentence({ ...c, documents: [] }, 'Réalisation')).toBeNull();
  });
});

describe('G-studio-3 : passage sans condition qui rend les autres sans effet', () => {
  const done: TransitionDef = { from: ['a'], to: 'b', conditions: [{ op: 'filled', field: 'motif' }] };
  const wf = (...transitions: TransitionDef[]): WorkflowDef => ({ key: 'w', label: 'W', initial: 'a', states: [{ key: 'a', label: 'A', category: 'todo' }, { key: 'b', label: 'B', category: 'done' }], transitions });
  it('signalé quand le moteur laisse vraiment passer', () => {
    const open: TransitionDef = { from: '*', to: 'b' };
    const w = wf(done, open);
    expect(openPassage(w, done)).toBe(open);
    expect(checkTransition(w, { state: 'a', title: 'x', fields: {} } as never, 'b').allowed).toBe(true);
  });
  it('rien quand l’autre passage a une condition, mène ailleurs, part d’ailleurs ou vise un autre type', () => {
    for (const other of [{ from: '*', to: 'b', conditions: done.conditions }, { from: '*', to: 'a' }, { from: ['b'], to: 'b' }, { from: '*', to: 'b', typeKeys: ['autre'] }] as TransitionDef[]) expect(openPassage(wf(done, other), done)).toBeNull();
    const open: TransitionDef = { from: '*', to: 'b' };
    expect(openPassage(wf(done, open), open)).toBeNull();
  });
  it('la condition qui choisit ce qui est demandé sert encore : rien, sauf si le passage libre est essayé avant', () => {
    const open: TransitionDef = { from: '*', to: 'b', commentRequired: true };
    expect(openPassage(wf(done, open), done)).toBeNull();
    expect(openPassage(wf(open, done), done)).toBe(open);
  });
});

describe('G-studio-5, 6, 7 et 26 : listes, réponses Oui / Non, valeurs', () => {
  it('un genre de lien inconnu reste proposé et se lit', () => {
    expect(linkChoices('produced_by').map((c) => c.kind)).toEqual(linkChoices().map((c) => c.kind));
    expect(linkChoices('maison').at(-1)).toEqual({ kind: 'maison', label: 'Autre genre : « maison »' });
  });
  it('une case à cocher part de Oui et s’enregistre comme une vraie réponse', () => {
    const def = { ...cycleV(), projectFields: [{ key: 'urgent', label: 'Urgent', type: 'boolean' as const }] };
    expect(firstValue(def.projectFields[0])).toBe('true');
    expect(needsValue('filled')).toBe(false);
    expect(fromFlat({ combinator: 'all', conditions: [{ kind: 'answer', field: 'urgent', op: 'filled', value: '' }] })).toEqual({ op: 'filled', field: 'urgent' });
  });
  it('un nombre sans unité s’affiche avec une virgule', () => {
    expect(displayValue({ key: 'n', label: 'N', type: 'number' }, 12.5)).toBe('12,5');
    expect(displayValue({ key: 'n', label: 'N', type: 'number' }, 12)).toBe('12');
  });
});
