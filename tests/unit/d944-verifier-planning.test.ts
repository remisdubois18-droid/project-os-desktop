/** D-944 : « Vérifier le planning », règle pure, sur le calcul réel du chemin critique. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { criticalPath, type CriticalPathLink } from '../../src/core/domain/critical-path';
import { checkPlan, type PlanCheckInput } from '../../src/core/domain/plan-check';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], roles: { start: 'debut', due: 'fin' }, workflow: 'wf', fields: [] }],
  workflows: [{ key: 'wf', states: [{ key: 'todo', label: 'À faire', category: 'todo' }, { key: 'encours', label: 'En cours', category: 'active' }, { key: 'done', label: 'Fait', category: 'done' }, { key: 'non', label: 'Annulé', category: 'cancelled' }] }],
} as unknown as MethodDefinition;
const calendar = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });

type T = Partial<Item> & { id: string; span?: [string, string] | null };
function check(tasks: T[], links: CriticalPathLink[] = [], more: Partial<PlanCheckInput> = {}) {
  const items = tasks.map(({ span: _span, ...t }) => ({ typeKey: 'carte', state: 'todo', fields: {}, ...t }) as unknown as Item);
  const rows = tasks.map((t) => ({ id: t.id, start: t.span?.[0] ?? null, end: t.span?.[1] ?? null, deadline: t.deadline ?? null }));
  const cpm = criticalPath({ tasks: rows.filter((r) => tasks.find((t) => t.id === r.id)?.state !== 'non'), links, calendar });
  const found = checkPlan({ def, items, tasks: rows, parentIds: new Set(), links, cpm, calendarOf: () => calendar, refOf: (id) => id.toUpperCase(), today: '2027-01-01', ...more });
  return Object.fromEntries(found.map((f) => [f.key, f.lines.map((l) => (l.detail ? `${l.id} : ${l.detail}` : l.id))]));
}
const link = (pred: string, succ: string, lag = 0): CriticalPathLink => ({ pred, succ, lag });

describe('vérifier le planning', () => {
  it('un planning qui se tient : rien', () => {
    expect(check([{ id: 'a', span: ['2027-02-01', '2027-02-05'] }, { id: 'b', span: ['2027-02-08', '2027-02-12'] }], [link('a', 'b')])).toEqual({});
  });
  it('sans date, reliées à rien, qui n’attendent rien, que rien n’attend', () => {
    const r = check(
      [
        { id: 'a', span: ['2027-02-01', '2027-02-05'] },
        { id: 'b', span: ['2027-02-08', '2027-02-12'] },
        { id: 'seule', span: ['2027-02-08', '2027-02-09'] },
        { id: 'tard', span: ['2027-02-02', '2027-02-05'] },
        { id: 'bout', span: ['2027-02-08', '2027-02-09'] },
        { id: 'vide', span: null },
      ],
      [link('a', 'b'), link('tard', 'b'), link('a', 'bout')],
    );
    expect(r).toEqual({ no_dates: ['vide'], unlinked: ['seule'], no_pred: ['tard'], no_succ: ['bout'] });
  });
  it('une date voulue explique le début ; « pas après » ne l’explique pas (D-1242)', () => {
    const late = (constraintType: string) =>
      check([{ id: 'a', span: ['2027-02-01', '2027-02-05'] }, { id: 'b', span: ['2027-02-15', '2027-02-19'], constraintType, constraintDate: '2027-02-15' } as T, { id: 'c', span: ['2027-02-22', '2027-02-26'] }], [link('a', 'c'), link('b', 'c')]).no_pred;
    expect(late('snet')).toBeUndefined();
    expect(late('mso')).toBeUndefined();
    expect(late('snlt')).toEqual(['b']);
  });
  it('dépendance non tenue, marge négative, décalage négatif', () => {
    const r = check([{ id: 'a', span: ['2027-02-01', '2027-02-05'] }, { id: 'b', span: ['2027-02-04', '2027-02-12'] }], [link('a', 'b')]);
    expect(r).toEqual({ broken_link: ['b : 2 jours de travail trop tôt après A'], negative_float: ['a : -2 jours de travail'] });
    expect(check([{ id: 'a', span: ['2027-02-01', '2027-02-05'] }, { id: 'b', span: ['2027-02-04', '2027-02-12'] }], [link('a', 'b', -2)])).toEqual({ negative_lag: ['b : -2 jours de travail après A'] });
  });
  it('un jour de moins après un jalon fait commencer la tâche le jour même : ce n’est pas un chevauchement (PN-09)', () => {
    const lagged = (lag: number, milestone: boolean, type?: 'ss' | 'ff', noon?: true) =>
      check([{ id: 'a', span: ['2027-02-05', '2027-02-05'], ...(noon ? { endHalf: noon } : {}) }, { id: 'b', span: ['2027-02-05', '2027-02-12'] }], [{ ...link('a', 'b', lag), ...(type ? { type } : {}) }], {
        tasks: [{ id: 'a', start: '2027-02-05', end: '2027-02-05', milestone }, { id: 'b', start: '2027-02-05', end: '2027-02-12' }],
      }).negative_lag;
    expect([lagged(-1, true), lagged(-1, true, 'ss')]).toEqual([undefined, undefined]);
    expect(lagged(-2, true)).toEqual(['b : -2 jours de travail après A']);
    expect(lagged(-1, false)).toEqual(['b : -1 jour de travail après A']);
    expect(lagged(-1, true, 'ff')).toEqual(['b : -1 jour de travail après A']);
    // Un jalon à midi : la tâche pourrait commencer la veille, l'après-midi.
    expect(lagged(-1, true, undefined, true)).toEqual(['b : -1 jour de travail après A']);
  });
  it('date limite dépassée, date imposée tenue ou non', () => {
    const r = check(
      [
        { id: 'a', span: ['2027-02-01', '2027-02-05'], deadline: '2027-02-03' },
        { id: 'b', span: ['2027-02-08', '2027-02-12'], constraintType: 'snlt', constraintDate: '2027-02-05' },
        { id: 'c', span: ['2027-02-08', '2027-02-12'], constraintType: 'mso', constraintDate: '2027-02-08' },
      ],
      [link('a', 'b'), link('a', 'c')],
    );
    expect(r.deadline).toEqual(['a : fin prévue le 05/02/2027, limite le 03/02/2027']);
    expect(r.constraint).toEqual(['b : Commencer au plus tard le 05/02/2027']);
    expect(r.imposed).toEqual(['c : Commencer exactement le 08/02/2027']);
  });
  it('durée très longue, marge très grande', () => {
    const r = check([{ id: 'a', span: ['2027-02-01', '2027-06-30'] }, { id: 'b', span: ['2027-02-01', '2027-02-02'] }], [link('b', 'c')]);
    expect(r.long).toEqual(['a : 108 jours de travail']);
    expect(r.big_float).toEqual(['b : 106 jours de travail']);
  });
  it('avancement non à jour ; en cours, terminé et annulé écartés', () => {
    const tasks: T[] = [
      { id: 'finie', span: ['2027-02-01', '2027-02-05'], state: 'done' },
      { id: 'non', span: ['2027-02-01', '2027-02-05'], state: 'non' },
      { id: 'retard', span: ['2027-02-01', '2027-02-05'], state: 'encours' },
      { id: 'pas', span: ['2027-02-08', '2027-02-26'] },
      { id: 'encours', span: ['2027-02-08', '2027-02-26'], state: 'encours' },
    ];
    const r = check(tasks, [link('finie', 'retard'), link('retard', 'pas'), link('retard', 'encours')], { today: '2027-02-10' });
    expect(r.not_updated).toEqual(['retard : devait finir le 05/02/2027', 'pas : devait commencer le 08/02/2027']);
    expect(JSON.stringify(r)).not.toMatch(/finie|"non/);
  });
  it('liens posés sur un parent : non tenus, ils sont dits sur lui ; ses sous-tâches sont reliées', () => {
    const tasks: T[] = [
      { id: 'a', span: ['2027-02-01', '2027-02-26'] },
      { id: 'p', span: ['2027-02-08', '2027-02-26'] },
      { id: 'c', span: ['2027-02-08', '2027-02-26'], parentId: 'p' },
    ];
    const parentIds = new Set(['p']);
    expect(check(tasks, [link('a', 'p')], { parentIds }).broken_link).toEqual(['p : 15 jours de travail trop tôt après A']);
    expect(check(tasks, [{ pred: 'a', succ: 'p', type: 'ss' }], { parentIds })).toEqual({});
  });
  it('finie au réel, statut oublié : plus rien à lui reprocher', () => {
    const r = check([{ id: 'a', span: ['2027-02-01', '2027-02-05'], percentComplete: 100, actualStart: '2027-02-01', actualEnd: '2027-02-05' }, { id: 'b', span: ['2027-02-08', '2027-02-12'] }], [link('a', 'b')], { today: '2027-02-08' });
    expect(r).toEqual({});
  });
  it('boucle : dite, sans autre reproche', () => {
    expect(check([{ id: 'a', span: ['2027-02-01', '2027-02-05'] }, { id: 'b', span: ['2027-02-08', '2027-02-12'] }], [link('a', 'b'), link('b', 'a')])).toEqual({ cycle: ['a', 'b'] });
  });
});
