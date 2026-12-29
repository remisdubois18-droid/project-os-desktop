/** D-1065, D-1066 — fin prévue des versions à la vitesse de l'équipe, absences comptées ; ajouts et retraits en cours de route. */
import { describe, expect, it } from 'vitest';
import type { BurndownEvent } from '../../src/core/agile/burndown';
import { resolveAgileConfig } from '../../src/core/agile/config';
import { closedDays, countedSprints, forecastVersions, teamOf } from '../../src/core/agile/forecast';
import { scopeChanges } from '../../src/core/agile/scope-changes';
import { computeSprints } from '../../src/core/agile/sprints';
import { computeVersions } from '../../src/core/agile/versions';
import type { Item } from '../../src/core/contracts/entities';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { iterationsCourtes_2_6_0 } from '../../src/core/methods/library';
import { forecastTexts, scopeText, speedSentence } from '../../src/renderer/features/agile/agile-texts';
import { capacityFor } from '../../src/renderer/features/agile/use-forecast';
import { item } from '../fixtures/bao19/method';

const def = iterationsCourtes_2_6_0;
const config = resolveAgileConfig(def).config!;
const sprint = (state: string, debut: string, fin: string) => item('sprint', state, { debut, fin });
const version = (date?: string, state = 'preparee') => item('version_produit', state, date ? { date_livraison: date } : {});
const story = (state: string, points: number | undefined, links: { sprint?: string; version?: string }) => item('histoire', state, { ...(points === undefined ? {} : { estimation: points }), ...links });
/** Lundi 6 janvier 2031 au vendredi 10, puis la semaine suivante ; aujourd'hui : lundi 20. */
const TODAY = '2031-01-20';
const weekday = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() % 6 === 0 ? 0 : 1);
const forecast = (items: Item[], capacityOn = weekday, closedOn?: Map<string, string>) => {
  const summary = computeSprints(def, config, items);
  return forecastVersions({ def, config, summary, versions: computeVersions(def, config, items)!, today: TODAY, capacityOn, ...(closedOn ? { closedOn } : {}) });
};
/** Deux sprints d'une semaine : 10 puis 5 points faits, soit 1,5 point par jour. */
const past = () => {
  const [s1, s2] = [sprint('termine', '2031-01-06', '2031-01-10'), sprint('termine', '2031-01-13', '2031-01-17')];
  return [s1, s2, story('terminee', 10, { sprint: s1.id }), story('terminee', 5, { sprint: s2.id })];
};

describe('fin prévue (D-1065)', () => {
  it('à la vitesse moyenne, entre le meilleur et le moins bon sprint ; en retard sur la date visée', () => {
    const v = version('2031-01-22');
    const f = forecast([...past(), v, story('prete', 6, { version: v.id })]).get(v.id)!;
    // 6 points : 4 jours à 1,5 ; 3 jours à 2 ; 6 jours à 1 (le week-end ne compte pas).
    expect(f).toEqual({ kind: 'date', date: '2031-01-23', earliest: '2031-01-22', latest: '2031-01-27', lateDays: 1, withoutPoints: 0 });
  });
  it('les versions se suivent, par date visée ; une version livrée ne reçoit pas de date', () => {
    const [v2, v1, old] = [version('2031-06-01'), version('2031-02-01'), version('2031-01-02', 'livree')];
    const r = forecast([...past(), v2, v1, old, story('prete', 3, { version: v2.id }), story('prete', 3, { version: v1.id })]);
    expect([r.get(v1.id)!.date, r.get(v2.id)!.date, r.has(old.id)]).toEqual(['2031-01-21', '2031-01-23', false]);
  });
  it('absences : passée, elle ne ralentit pas l’équipe ; à venir, elle repousse la date', () => {
    const v = version();
    const items = [...past(), v, story('prete', 6, { version: v.id })];
    const away = (from: string, to: string) => (iso: string) => (iso >= from && iso <= to ? 0 : weekday(iso));
    expect(forecast(items, away('2031-01-20', '2031-01-21')).get(v.id)!.date).toBe('2031-01-27');
    // Un seul des dix jours passés travaillé en moins : 15 points en 9 jours, l'équipe est donc plus rapide.
    expect(forecast(items, away('2031-01-06', '2031-01-06')).get(v.id)!.date).toBe('2031-01-23');
    expect(forecast(items, away('2031-01-06', '2031-01-09')).get(v.id)!.date).toBe('2031-01-22');
  });
  it('sans mesure possible, aucune date inventée', () => {
    const [v, empty] = [version(), version()];
    const kind = (items: Item[], id = v.id) => forecast([v, empty, ...items]).get(id)!.kind;
    expect(kind([story('prete', 5, { version: v.id })])).toBe('no-speed');
    expect(kind([...past(), story('prete', undefined, { version: v.id })])).toBe('no-points');
    expect(kind([...past(), story('terminee', 5, { version: v.id })])).toBe('finished');
    expect(kind(past(), empty.id)).toBe('finished');
    expect(kind([...past(), story('prete', 1_000_000, { version: v.id })])).toBe('too-far');
    const bad = sprint('termine', '2031-01-10', '2031-01-06');
    expect(kind([bad, story('terminee', 5, { sprint: bad.id }), story('prete', 5, { version: v.id })])).toBe('no-speed');
  });
  it('des sprints terminés sans dates, ou en l’an 9999, ne prennent la place d’aucun autre et n’arrêtent rien', () => {
    const v = version('2031-01-22');
    const odd = [item('sprint', 'termine'), item('sprint', 'termine'), item('sprint', 'termine'), sprint('termine', '9999-12-27', '9999-12-31')];
    expect(forecast([...past(), ...odd, v, story('prete', 6, { version: v.id })]).get(v.id)!.date).toBe('2031-01-23');
  });
  it('sprint clos avant sa fin : compté jusqu’à sa clôture, sinon jusqu’à aujourd’hui ; clos en retard : sa fin prévue', () => {
    const s = sprint('termine', '2031-01-13', '2031-01-31');
    const v = version();
    const items = [s, story('terminee', 10, { sprint: s.id }), v, story('prete', 6, { version: v.id })];
    const change = (seq: number, day: string, before: string, after: string): BurndownEvent => ({ seq, at: `${day}T12:00:00.000Z`, entityId: s.id, action: 'item.transitioned', changes: [{ field: 'state', before, after }], data: null });
    const closed = closedDays(def, config, [s], [change(1, '2031-01-14', 'en_cours', 'termine'), change(2, '2031-01-15', 'termine', 'en_cours'), change(3, '2031-01-16', 'en_cours', 'termine')]);
    expect([...closed.values()]).toEqual(['2031-01-16']);
    // 10 points en 4 jours, 6 points en demandent 3 ; sans clôture connue, 6 jours, et 4 en demandent.
    expect(forecast(items, weekday, closed).get(v.id)!.date).toBe('2031-01-22');
    expect(forecast(items).get(v.id)!.date).toBe('2031-01-23');
    const summary = computeSprints(def, config, past());
    expect(countedSprints(summary, TODAY, new Map(summary.sprints.map((x) => [x.id, TODAY]))).map((x) => x.end)).toEqual(['2031-01-10', '2031-01-17']);
  });
  it('équipe : une personne en congé n’est pas là ; sans nom, l’équipe compte pour une personne ; une année impossible vaut zéro', () => {
    const team = { rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };
    const calendars = calendarsOf({ team, people: [{ name: 'Ana', rhythm: null, off: [{ from: '2031-01-20', to: '2031-01-20' }], worked: [] }], project: null } as never);
    const day = capacityFor(['Ana', 'Léo'], calendars);
    expect([day('2031-01-20'), day('2031-01-21'), day('2031-01-25'), day('0031-01-20')]).toEqual([1, 2, 0, 0]);
    expect(capacityFor([], calendars)('2031-01-21')).toBe(1);
    expect(teamOf(def, config, past(), computeSprints(def, config, past()), [])).toEqual([]);
  });
});

describe('ajouts en cours de route (D-1066)', () => {
  const at = (day: string) => `${day}T12:00:00.000Z`;
  const event = (seq: number, day: string, entityId: string, field: string, before: unknown, after: unknown): BurndownEvent => ({ seq, at: at(day), entityId, action: 'item.updated', changes: [{ field, before, after }], data: null });
  const s = sprint('en_cours', '2031-01-13', '2031-01-24');
  const changes = (items: Item[], events: BurndownEvent[]) => scopeChanges(def, config, items, events, (c) => c.sprintField, new Map([[s.id, '2031-01-13']])).get(s.id)!;
  it('entré après le premier jour, parti depuis, annulé depuis ; le premier jour prépare encore le sprint', () => {
    const [stays, added, day1, gone, dropped] = [story('prete', 1, { sprint: s.id }), story('prete', 2, { sprint: s.id }), story('prete', 4, { sprint: s.id }), story('prete', 8, {}), story('abandonnee', 16, { sprint: s.id })];
    const events = [event(1, '2031-01-15', added.id, 'fields.sprint', null, s.id), event(2, '2031-01-13', day1.id, 'fields.sprint', null, s.id), event(3, '2031-01-16', gone.id, 'fields.sprint', s.id, null), event(4, '2031-01-17', dropped.id, 'state', 'prete', 'abandonnee')];
    expect(changes([s, stays, added, day1, gone, dropped], events)).toEqual({ added: { count: 1, points: 2 }, removed: { count: 2, points: 24 } });
  });
  it('créé dans le sprint après son début : ajouté ; sorti puis revenu : rien n’a changé', () => {
    const born = { ...story('prete', 3, { sprint: s.id }), createdAt: at('2031-01-15') };
    const back = story('prete', 5, { sprint: s.id });
    const events = [event(2, '2031-01-16', back.id, 'fields.sprint', null, s.id), event(1, '2031-01-15', back.id, 'fields.sprint', s.id, null)];
    expect(changes([s, born, back], events)).toEqual({ added: { count: 1, points: 3 }, removed: { count: 0, points: 0 } });
  });
});

describe('phrases', () => {
  it('fin prévue, vitesse, ajouts', () => {
    const f = { kind: 'date', date: '2031-01-23', earliest: '2031-01-22', latest: '2031-01-27', lateDays: 1, withoutPoints: 2 } as const;
    expect(forecastTexts(f, { days: 1, unit: 'work' })).toEqual({ main: '23/01/2031', late: '1 jour de travail après la date visée', notes: ['Entre le 22/01/2031 et le 27/01/2031', '2 éléments sans points non comptés'] });
    expect(forecastTexts({ ...f, kind: 'finished', date: null, earliest: null, latest: null, lateDays: 0, withoutPoints: 0 }, null)).toEqual({ main: 'Tout est fini', late: '', notes: [] });
    expect(speedSentence(1.504, 3, 'points')).toBe('Fin prévue à la vitesse de l’équipe : 1,5 points par personne et par jour de travail, d’après les 3 derniers sprints terminés.');
    const none = { count: 0, points: 0 };
    expect(scopeText({ added: { count: 2, points: 5 }, removed: { count: 1, points: 1 } }, 'points')).toBe('2 éléments ajoutés (5 points), 1 retiré (1 point)');
    expect([scopeText({ added: none, removed: { count: 2, points: 3 } }, 'points'), scopeText({ added: none, removed: none }, 'points'), scopeText(undefined, 'points')]).toEqual(['2 éléments retirés (3 points)', '', '']);
  });
});
