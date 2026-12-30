/** D-1226 (FO-02) : une mise en production ou une session de plusieurs jours prend tous ses jours, pas seulement le premier. */
import { describe, expect, it } from 'vitest';
import { calendarPlace } from '../../src/core/domain/calendar-spans';
import { dayFields, heldSpan, lastDay } from '../../src/core/domain/last-day';
import { shownSpans } from '../../src/core/domain/wbs-rollup';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { computeReleases, releaseWindow } from '../../src/core/portfolio/releases';
import { computeMilestoneWatch } from '../../src/core/reminders/compute';
import { followContent, followWhen, FOLLOW_DEFAULTS } from '../../src/core/reports';
import { item } from '../fixtures/bao14/items';

const method = (key: string, version: string) => [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].find((d) => d.key === key && d.version === version)!;
const simple = method('builtin.simple', '1.18.0');
const phases = method('builtin.phases', '1.17.0');
const sites = method('pret.deploiement', '1.2.0');
const bascule = (id: string, debut: string, fin?: string) => item(id, 'mise_en_production', 'preparee', { debut, ...(fin ? { fin } : {}) });
const source = (id: string, def: typeof simple, items: ReturnType<typeof item>[]) => ({ project: { id, code: id, name: id, status: 'active' as const }, def, items });

describe('D-1226 — dernier jour', () => {
  it('lit la fin de la bascule et le dernier jour d’une session, dans toutes les versions qui les ont', () => {
    expect(dayFields(simple, 'mise_en_production')).toEqual({ date: 'debut', last: 'fin' });
    expect(dayFields(method('builtin.phases', '1.6.0'), 'mise_en_production')).toEqual({ date: 'debut', last: 'fin' });
    expect(dayFields(sites, 'session_formation')).toEqual({ date: 'date_session', last: 'dernier_jour' });
    // Ses rôles disent déjà sa fin ; et la fin de garantie d'un matériel n'est pas un dernier jour.
    expect(dayFields(method('pret.services', '2.6.0'), 'mise_en_production')).toBeNull();
    expect(dayFields(sites, 'materiel')).toBeNull();
  });

  it('ignore une fin absente ou placée avant la date', () => {
    expect(lastDay(simple, bascule('M1', '2027-02-28'))).toBeNull();
    expect(lastDay(simple, bascule('M1', '2027-02-28', '2027-02-20'))).toBeNull();
    expect(heldSpan(simple, bascule('M1', '2027-02-28'))).toEqual({ start: '2027-02-28', end: '2027-02-28' });
  });

  it('deux mises en production qui se croisent après le premier jour, et une période interdite, sont signalées', () => {
    const long = bascule('A', '2027-02-28', '2027-03-04');
    expect(releaseWindow(phases, long, [])).toEqual({ start: '2027-02-28', end: '2027-03-04', from: null, to: null });
    const freeze = { id: 'G', title: 'Clôture', reason: '', startsOn: '2027-03-02', endsOn: '2027-03-05', projectIds: ['PA'] } as never;
    const { releases } = computeReleases([source('PA', phases, [long]), source('PB', simple, [bascule('B', '2027-03-03')])], [], [freeze], new Map(), '2027-01-01');
    expect(releases.map((r) => [r.itemId, r.clashes.map((c) => c.itemId), r.freezeIds])).toEqual([
      ['A', ['B'], ['G']],
      ['B', ['A'], []],
    ]);
    // Au milieu de la bascule, elle est encore à venir.
    expect(computeReleases([source('PA', phases, [long])], [], [], new Map(), '2027-03-02').releases).toHaveLength(1);
  });

  it('le calendrier la montre du premier au dernier jour', () => {
    const s = item('S', 'session_formation', 'prevue', { date_session: '2027-01-04', dernier_jour: '2027-01-06' });
    expect(calendarPlace(sites, s, shownSpans(sites, [s], ['session_formation']))).toEqual({ start: '2027-01-04', day: '2027-01-06' });
  });

  it('un jalon commencé n’est pas « dépassé » avant son dernier jour', () => {
    const watch = (today: string) => computeMilestoneWatch([{ id: 'P', name: 'P', code: null, definition: simple, items: [bascule('M', '2027-02-28', '2027-03-04')], phases: null }], today, null).map((l) => [l.date, l.reason]);
    expect(watch('2027-02-28')).toEqual([['2027-02-28', 'soon']]);
    expect(watch('2027-03-02')).toEqual([['2027-03-04', 'soon']]);
    expect(watch('2027-03-05')).toEqual([['2027-03-04', 'overdue']]);
  });

  it('la page de suivi dit « du … au … »', () => {
    const snapshot = [{ id: 'M', ref: 'MEP-1', title: 'Bascule', typeKey: 'mise_en_production', category: 'todo' as const, due: '2027-02-28' }];
    const c = followContent({ def: simple, projectName: 'P', snapshot, progress: null, latest: null, until: new Map([['M', '2027-03-04']]), options: FOLLOW_DEFAULTS });
    const line = c.lists.find((l) => l.part === 'milestones')!.lines[0]!;
    expect(followWhen(line)).toBe('du 28/02/2027 au 04/03/2027');
    expect(followWhen({ date: null })).toBe('Sans date');
  });
});
