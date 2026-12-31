/** « Interrompre la tâche… » (FN-11, D-1555), sans navigateur : à qui le proposer, ce qui s'écrit, ce qui se dit. Janvier 2027, lundi 4. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { simpleMethod_1_3_0 as def } from '../../src/core/methods/builtin';
import { schedulingSummary } from '../../src/renderer/features/projects/ItemSchedulingSection';
import { canPause, pausesSaid, planPauses, planTyped } from '../../src/renderer/features/projects/views/pause-plan';

const cal = calendarFor(null, { team: null, people: [], project: null }).calendar;
const MID = { from: '2027-01-06', to: '2027-01-07' };
const item = (over: Partial<Item> = {}): Item =>
  ({ id: 'a', projectId: 'p', typeKey: 'action', ref: 'A-1', title: 'a', state: 'a_faire', fields: { debut: '2027-01-04', echeance: '2027-01-08' }, rev: 1, parentId: null, deletedAt: null, ...over }) as unknown as Item;

describe('à qui le proposer', () => {
  it('une tâche de plusieurs jours, pas finie ; ou déjà interrompue', () => {
    expect(canPause(def, item())).toBe(true);
    expect([undefined, item({ state: 'terminee' }), item({ actualEnd: '2027-01-08' } as never), item({ deletedAt: 'x' }), item({ fields: {} }), item({ fields: { debut: '2027-01-04', echeance: '2027-01-04' } })].map((i) => canPause(def, i))).toEqual([false, false, false, false, false, false]);
    expect(canPause(def, item({ fields: { debut: '2027-01-04', echeance: '2027-01-04' }, pauses: [MID] }))).toBe(true);
  });
});

describe('ce qui s’écrit', () => {
  it('la nouvelle fin et l’interruption, avec celles d’avant', () => {
    expect(planTyped(def, item(), cal, '2027-01-06', '2027-01-08', null)).toMatchObject({ ok: true, start: '2027-01-04', end: '2027-01-12', fields: { echeance: '2027-01-12' }, before: { echeance: '2027-01-08' }, pauses: { before: [], after: [MID] } });
  });
  it('changée : à la place de la première, même si la fiche a été relue entre-temps', () => {
    const cut = item({ fields: { debut: '2027-01-04', echeance: '2027-01-12' }, pauses: [{ ...MID }] });
    expect(planTyped(def, cut, cal, '2027-01-06', '2027-01-07', { ...MID })).toMatchObject({ ok: true, end: '2027-01-11', pauses: { after: [{ from: '2027-01-06', to: '2027-01-06' }] } });
    expect(planPauses(def, cut, cal, [])).toMatchObject({ ok: true, end: '2027-01-08', pauses: { after: [] } });
  });
  it('jours de travail pas lus, dates manquantes : rien, et pourquoi', () => {
    expect([planTyped(def, item(), null, '2027-01-06', '2027-01-08', null), planTyped(def, item(), cal, '2027-01-06', '', null)].map((p) => p.ok)).toEqual([false, false]);
  });
});

describe('ce qui se dit', () => {
  it('après l’enregistrement, et dans la fiche', () => {
    expect(pausesSaid('A-1', [MID], { start: '2027-01-04', end: '2027-01-12' })).toBe('A-1 : interrompue du 06/01/2027 au 07/01/2027. Du 04/01/2027 au 12/01/2027.');
    expect(pausesSaid('A-1', [], { start: '2027-01-04', end: '2027-01-08' })).toContain('plus d’interruption');
    expect(schedulingSummary({ constraint: null, deadline: '2027-01-20', pauses: [MID] })).toBe('Date limite : 20/01/2027. Interrompue du 06/01/2027 au 07/01/2027.');
  });
});
