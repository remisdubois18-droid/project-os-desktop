/** Échéance d'une carte sans statuts (« Tableau libre ») : une seule règle pour les listes, la recherche, les automatismes et l'aide à s'organiser. */
import { describe, expect, it } from 'vitest';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { flowProblem, flowRecipes } from '../../src/core/domain/flows';
import { groupChoices, groupList } from '../../src/core/domain/list-display';
import { searchFacts } from '../../src/core/domain/search-filters';
import { dueDate, dueKey, isClosedItem, isFreeCard, isSetAside } from '../../src/core/domain/work-due';
import { boardMethod_1_2_0 as board } from '../../src/core/methods/builtin/board-1.2.0';
import { phasesMethod as phases } from '../../src/core/methods/builtin';
import { phasesMethod_1_15_0 as phases_1_15 } from '../../src/core/methods/builtin/phases-1.15.0';
import { simpleMethod_1_3_0 as simple } from '../../src/core/methods/builtin/simple-1.3.0';
import { computeProjectRow } from '../../src/core/portfolio';
import { proposalInstructions, readAskProposals } from '../../src/core/providers/ask-proposals';
import { natureTypes, parseMeetingActions } from '../../src/core/providers/assistants';
import { handoverPlan } from '../../src/core/resources/handover';
import { rolePatch, shiftDue } from '../../src/renderer/features/projects/tasks/list-edit';

const TODAY = '2026-12-24';
const carte = (id: string, fields: Item['fields'] = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: id.toUpperCase(), title: `Carte ${id}`, state: null, fields, phase: null, parentId: null, rev: 1, deletedAt: null, createdAt: '', updatedAt: '' }) as unknown as Item;
const vue = (def: MethodDefinition, key: string) => def.views.find((v) => v.key === key)!;

describe('la règle', () => {
  it('l’échéance d’une carte libre est sa date ; une réunion ou une décision n’en a pas', () => {
    expect(dueKey(board, 'carte')).toBe('echeance');
    expect(dueDate(board, carte('c1', { echeance: '2026-12-21' }))).toBe('2026-12-21');
    expect(dueDate(board, carte('c1', { echeance: '21/12', debut: '2026-12-01' }))).toBeNull();
    expect(simple.objectTypes.filter((t) => t.traits.some((x) => x === 'meeting' || x === 'decision')).map((t) => dueKey(simple, t.key))).toEqual([undefined, undefined]);
    expect([isFreeCard(board, 'carte'), isFreeCard(simple, 'action'), isFreeCard(board, 'absent')]).toEqual([true, false, false]);
  });
  it('terminée par sa case ; un type à statuts ne lit que son statut', () => {
    const c = carte('c1');
    expect([isClosedItem(board, c, false), isClosedItem(board, c, true)]).toEqual([false, true]);
    expect([isClosedItem(simple, { typeKey: 'action', state: 'terminee' }, false), isClosedItem(simple, { typeKey: 'action', state: 'a_faire' }, true)]).toEqual([true, false]);
    const marks = { done: new Set(['c1', 'a1']), archived: new Set(['c2']) };
    expect([carte('c1'), carte('c2'), carte('c3')].map((x) => isSetAside(board, x, marks))).toEqual([true, true, false]);
    expect(isSetAside(simple, { id: 'a1', typeKey: 'action' }, marks)).toBe(false);
  });
});

describe('liste', () => {
  const items = [carte('c1', { echeance: '2026-12-21' }), carte('c2', { echeance: TODAY }), carte('c3')];
  it('se regroupe par échéance, et une carte ajoutée dans « Aujourd’hui » la reçoit', () => {
    expect(groupChoices(board, vue(board, 'liste'), false).map((c) => c.key)).toContain('due');
    const groups = groupList({ def: board, view: vue(board, 'liste'), items, by: 'due', today: TODAY })!;
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([['Date passée', ['c1']], ['Aujourd’hui', ['c2']], ['Sans échéance', ['c3']]]);
    expect(groups[1]!.preset).toEqual({ fields: { echeance: TODAY } });
  });
  it('l’échéance de plusieurs lignes se change et se décale', () => {
    expect(rolePatch(board, 'due', '2027-01-04')(items[0]!)).toEqual({ fields: { echeance: '2027-01-04' } });
    expect(shiftDue(board, 7)(items[0]!)).toEqual({ fields: { echeance: '2026-12-28' } });
    expect(shiftDue(board, 7)(items[2]!)).toEqual({ why: 'n’a pas d’échéance' });
  });
});

describe('recherche', () => {
  it('une carte à échéance passée est en retard ; cochée « Terminé », elle est terminée', () => {
    const c = carte('c1', { echeance: '2026-12-21' });
    expect(searchFacts(board, c, TODAY)).toMatchObject({ open: true, late: true, done: false, due: '2026-12-21' });
    expect(searchFacts(board, c, TODAY, true)).toMatchObject({ open: false, late: false, done: true });
  });
  it('la date d’une réunion reste montrée, sans être un retard', () => {
    const type = simple.objectTypes.find((t) => t.traits.includes('meeting'))!;
    expect(searchFacts(simple, { typeKey: type.key, state: null, fields: { [type.roles!.date!]: '2026-12-01' } }, TODAY)).toMatchObject({ late: false, due: '2026-12-01' });
  });
});

describe('automatismes', () => {
  const creer: FlowSpec = { typeKey: 'carte', only: [], when: { kind: 'created' }, then: [{ kind: 'create', typeKey: 'carte', title: 'Suite', days: 3, samePerson: false, child: false }] };
  it('créer une carte avec une échéance est accepté, comme l’écran le propose', () => {
    expect(flowProblem(creer, board)).toBeNull();
  });
  it('jamais pour une facture ou une ligne budgétaire : leur date dit quand le fait a eu lieu', () => {
    for (const typeKey of ['facture', 'ligne_budgetaire']) {
      const type = phases_1_15.objectTypes.find((t) => t.key === typeKey)!;
      expect(type.roles?.date, typeKey).toBeTruthy();
      const spec = (days: number | null): FlowSpec => ({ typeKey: 'action', only: [], when: { kind: 'created' }, then: [{ kind: 'create', typeKey, title: 'Suite', days, samePerson: false, child: false }] });
      expect([flowProblem(spec(7), phases_1_15), flowProblem(spec(null), phases_1_15)], typeKey).toEqual(['Le type d’élément à créer n’a pas d’échéance.', null]);
    }
  });
  it('une facture qui a une échéance de paiement peut la recevoir (D-774)', () => {
    const spec: FlowSpec = { typeKey: 'action', only: [], when: { kind: 'created' }, then: [{ kind: 'create', typeKey: 'facture', title: 'Suite', days: 7, samePerson: false, child: false }] };
    expect(phases.objectTypes.find((t) => t.key === 'facture')!.roles).toMatchObject({ date: 'date_piece', due: 'date_echeance' });
    expect(flowProblem(spec, phases)).toBeNull();
  });
  it('« Donner une échéance de 7 jours » est proposé aussi pour un tableau libre', () => {
    expect(flowRecipes(board).find((r) => r.key === 'default-due')?.spec).toMatchObject({ only: [{ field: 'echeance' }], then: [{ kind: 'date', field: 'echeance', days: 7 }] });
  });
});

describe('assistant et passation', () => {
  it('l’assistant peut proposer une échéance pour une carte', () => {
    expect(proposalInstructions(board, ['carte']).join('\n')).toContain('Types qui ont une échéance : Carte.');
    const read = readAskProposals(JSON.stringify({ reponse: 'Voici.', changements: [{ nature: 'creer', type: 'Carte', titre: 'Appeler', echeance: '2027-01-05', pourquoi: 'Demandé.' }] }), { method: board, today: '2026-12-29', entries: [] });
    expect(read).toMatchObject({ drafts: [{ kind: 'create', fields: { echeance: '2027-01-05' } }], dropped: 0 });
  });
  it('les actions tirées d’un texte gardent leur échéance dans une carte', () => {
    const read = parseMeetingActions(JSON.stringify({ actions: [{ title: 'Appeler', due: '2027-01-05', assignee: 'Nadia Exemple' }] }), natureTypes(board, 'carte'))!;
    expect(read.actions[0]!.fields).toEqual({ echeance: '2027-01-05', responsable: 'Nadia Exemple' });
    expect(read.warnings).toEqual([]);
  });
  it('une décision tirée d’un texte ne prend pas une échéance pour sa date', () => {
    const read = parseMeetingActions(JSON.stringify({ points: [{ point: null, propositions: [{ nature: 'decision', title: 'Retenir', due: '2027-01-05' }] }] }), natureTypes(simple, 'action'))!;
    expect(read.actions[0]!.fields).toEqual({});
    expect(read.warnings[0]).toMatch(/ne déclare pas de champ d’échéance/);
  });
  it('la passation dit l’échéance de la carte à reprendre', () => {
    const c = carte('c1', { echeance: '2026-12-21', responsable: 'Nadia Exemple' });
    const plan = handoverPlan('Nadia Exemple', [{ project: { id: 'p', name: 'Idées', status: 'active' }, def: board, items: [c] }]);
    expect(plan.candidates.map((x) => [x.ref, x.due])).toEqual([['C1', '2026-12-21']]);
  });
});

describe('portefeuille (D-66, D-69 : les cartes n’y comptent pas)', () => {
  it('« En retard » reste sans objet, avec la vraie raison', () => {
    const project = { id: 'p', name: 'Idées', status: 'active', methodKey: board.key, methodVersion: board.version, fields: {}, description: '', currentPhase: null } as unknown as Project;
    const row = (def: MethodDefinition) => computeProjectRow({ project, methodName: def.name, def, items: [carte('c1', { echeance: '2026-12-21' })], phases: null, lastEvent: null, dependencyConflicts: 0 }, TODAY).overdue;
    expect(row(board)).toMatchObject({ applicable: false, reason: 'Sans objet : les échéances des cartes restent sur leur tableau.' });
    const sansDate = { ...board, objectTypes: board.objectTypes.map((t) => ({ ...t, roles: {} })) } as MethodDefinition;
    expect(row(sansDate)).toMatchObject({ applicable: false, reason: 'Sans objet : la méthode ne donne pas d’échéance à ses éléments.' });
  });
});
