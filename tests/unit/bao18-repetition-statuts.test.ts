/**
 * BAO-18, étape A — calcul pur de l'échéance qui se répète d'une action à statuts (`core/domain/status-repeat.ts`) : statut terminé, section applicable,
 * dates de l'action suivante (calendrier et jours de travail), champs, et quand « Créer l'action suivante » est proposé. Dates fixes.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { doneStatesOf, hasDoneState, isDoneStatus, nextActionFields, NO_DONE_STATE, offerNextAction, planNextAction, STATUS_NO_DATE, STATUS_NOT_ON_BOARD, statusRepeatApplies } from '../../src/core/domain/status-repeat';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const def = structuredClone(blankMethod) as MethodDefinition;
const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const item = (state: string | null, fields: FieldValues = { echeance: '2026-03-10' }): { id: string; typeKey: string; state: string | null; fields: FieldValues; deletedAt: string | null } => ({ id: 'a1', typeKey: 'action', state, fields, deletedAt: null });
const repeat = (over: Partial<{ series: string; cardId: string; paused: boolean; archivedAt: string | null }> = {}) => ({ series: 's1', cardId: 'a1', paused: false, archivedAt: null, ...over });

describe('statut terminé', () => {
  it('la méthode vierge a un statut terminé « fait » pour l’action', () => {
    expect(doneStatesOf(def, 'action')).toEqual(['fait']);
    expect(hasDoneState(def, 'action')).toBe(true);
    expect(isDoneStatus(def, 'action', 'fait')).toBe(true);
    expect(isDoneStatus(def, 'action', 'a_faire')).toBe(false);
    expect(isDoneStatus(def, 'action', null)).toBe(false);
    expect(isDoneStatus(def, 'inconnu', 'fait')).toBe(false);
  });
  it('un type à statuts sans statut terminé : refus dit', () => {
    const d = structuredClone(def);
    for (const s of d.workflows[0]!.states) if (s.category === 'done') s.category = 'active';
    expect(hasDoneState(d, 'action')).toBe(false);
    expect(statusRepeatApplies(d, 'action')).toEqual({ ok: false, why: NO_DONE_STATE });
  });
  it('section applicable : type à statuts dans un tableau ; sinon la phrase', () => {
    expect(statusRepeatApplies(def, 'action')).toEqual({ ok: true, viewKey: 'kanban' });
    const noBoard = { ...structuredClone(def), views: def.views.filter((v) => v.kind !== 'kanban') };
    expect(statusRepeatApplies(noBoard, 'action')).toEqual({ ok: false, why: STATUS_NOT_ON_BOARD });
    const free = structuredClone(def);
    delete (free.objectTypes[0] as { workflow?: string }).workflow;
    expect(statusRepeatApplies(free, 'action').ok).toBe(false);
  });
});

describe('dates de l’action suivante', () => {
  it('chaque mois : du 10 mars au 10 avril ; une période sautée si l’action était en retard', () => {
    expect(planNextAction(def, item('fait'), RULE, '2026-03-10')).toMatchObject({ ok: true, due: '2026-04-10', skipped: 0, dueKey: 'echeance' });
    expect(planNextAction(def, item('fait'), RULE, '2026-05-20')).toMatchObject({ ok: true, due: '2026-06-10', skipped: 2 });
  });
  it('sans échéance valide : la phrase', () => {
    expect(planNextAction(def, item('fait', {}), RULE, '2026-03-10')).toEqual({ ok: false, why: STATUS_NO_DATE });
    expect(planNextAction(def, item('fait', { echeance: '2026-02-30' }), RULE, '2026-03-10')).toEqual({ ok: false, why: STATUS_NO_DATE });
  });
  it('jours de travail : comptés avec les jours lus ; sans jours lus, la phrase', () => {
    const days = () => ({ ok: true as const, calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }), origin: 'jours de l’équipe' });
    // Mardi 10 mars 2026 + 2 jours de travail = jeudi 12 mars.
    expect(planNextAction(def, item('fait'), { unit: 'workday', every: 2, anchorDay: 10 }, '2026-03-10', days)).toMatchObject({ ok: true, due: '2026-03-12', counted: { origin: 'jours de l’équipe' } });
    expect(planNextAction(def, item('fait'), { unit: 'workday', every: 2, anchorDay: 10 }, '2026-03-10').ok).toBe(false);
  });
  it('champs : échéance remplacée, le reste gardé', () => {
    expect(nextActionFields({ echeance: '2026-03-10', description: 'x' }, { due: '2026-04-10', dueKey: 'echeance', start: null, startKey: null })).toEqual({ echeance: '2026-04-10', description: 'x' });
    expect(nextActionFields({ echeance: '2026-03-10', debut: '2026-03-01' }, { due: '2026-04-10', dueKey: 'echeance', start: '2026-04-01', startKey: 'debut' })).toEqual({ echeance: '2026-04-10', debut: '2026-04-01' });
  });
});

describe('« Créer l’action suivante » proposé', () => {
  it('action terminée, série en service sur elle, échéance jamais avancée : oui', () => {
    expect(offerNextAction({ def, item: item('fait'), repeat: repeat(), occurrences: [] })).toBe(true);
  });
  it('non : pas terminée, série en pause ou mise de côté, série sur une autre action, sans échéance, supprimée', () => {
    expect(offerNextAction({ def, item: item('a_faire'), repeat: repeat(), occurrences: [] })).toBe(false);
    expect(offerNextAction({ def, item: item('fait'), repeat: repeat({ paused: true }), occurrences: [] })).toBe(false);
    expect(offerNextAction({ def, item: item('fait'), repeat: repeat({ archivedAt: '2026-03-01T00:00:00Z' }), occurrences: [] })).toBe(false);
    expect(offerNextAction({ def, item: item('fait'), repeat: repeat({ cardId: 'autre' }), occurrences: [] })).toBe(false);
    expect(offerNextAction({ def, item: item('fait', {}), repeat: repeat(), occurrences: [] })).toBe(false);
    expect(offerNextAction({ def, item: { ...item('fait'), deletedAt: '2026-03-01T00:00:00Z' }, repeat: repeat(), occurrences: [] })).toBe(false);
    expect(offerNextAction({ def, item: item('fait'), repeat: null, occurrences: [] })).toBe(false);
  });
  it('non : cette échéance a déjà avancé (même annulée) ; oui pour une autre échéance ou une autre série', () => {
    expect(offerNextAction({ def, item: item('fait'), repeat: repeat(), occurrences: [{ series: 's1', cardId: 'a1', dueOn: '2026-03-10' }] })).toBe(false);
    expect(offerNextAction({ def, item: item('fait'), repeat: repeat(), occurrences: [{ series: 's1', cardId: 'a1', dueOn: '2026-02-10' }] })).toBe(true);
    expect(offerNextAction({ def, item: item('fait'), repeat: repeat(), occurrences: [{ series: 's2', cardId: 'a1', dueOn: '2026-03-10' }] })).toBe(true);
  });
});
