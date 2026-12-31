/**
 * D-1387 — manier une barre du calendrier : la prendre par n'importe quel jour, tirer un bord, créer sur plusieurs jours. Règles pures (valeurs
 * écrites à la main, semaine du lundi 8 mars 2027), grille rendue, file des gestes du calendrier commun.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { countWorkdays, createWorkCalendar, isWorkday } from '../../src/core/domain/workdays';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { withGesture } from '../../src/renderer/features/all-tasks/AllTasksCalendar';
import { MILESTONE_ONE_DAY, OUT_OF_RANGE } from '../../src/renderer/features/projects/calendar-move/calendar-move-messages';
import { planCalendarMove } from '../../src/renderer/features/projects/calendar-move/calendar-move-plan';
import { carriedEnd, planCalendarStretch, rangeKeys, rangeOf, stretchDelta, stretchRefusal, stretchedBar, type HeldBar } from '../../src/renderer/features/projects/calendar-move/calendar-stretch-plan';
import { END_BEFORE_START, NO_START_ROLE } from '../../src/renderer/features/projects/gantt/gantt-messages';
import { CalendarGrid, placeEntry, type CalendarGridProps } from '../../src/renderer/features/projects/views/CalendarGrid';
import { addFields, addTypes, addedText, placesFor } from '../../src/renderer/features/projects/views/calendar-add';

const def = simpleMethod;
/** Lundi à vendredi ; mardi 16 mars 2027 fermé. */
const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2027-03-16', to: '2027-03-16' }] });
const item = (typeKey: string, fields: Record<string, string>, id = 'a'): Item => ({ id, projectId: 'p', typeKey, ref: `X-${id}`, title: `Fiche ${id}`, state: null, rev: 1, deletedAt: null, fields }) as unknown as Item;
const action = (debut: string, echeance: string, id?: string) => item('action', { debut, echeance }, id);
/** Lundi 8 → vendredi 12 mars. */
const week = action('2027-03-08', '2027-03-12');
const held = (day: string, i: Item = week): HeldBar => ({ day, start: i.fields.debut as string, end: (i.fields.echeance ?? i.fields.fin) as string });
/** Période après le geste : jour tenu, jour visé. */
const moved = (i: Item, day: string, target: string, c: typeof cal | null = cal, bar: HeldBar = held(day, i)) => {
  const plan = planCalendarMove(def, i, carriedEnd(def, i, bar, target, c), c);
  return plan.ok ? [plan.start, plan.end] : plan.why;
};

describe('prendre une barre par n’importe quel jour', () => {
  it('prise au 2e jour et posée un jour plus loin : décalée d’un jour de travail, même durée', () => {
    expect(moved(week, '2027-03-09', '2027-03-10')).toEqual(['2027-03-09', '2027-03-15']);
    expect(countWorkdays(cal, '2027-03-09', '2027-03-15')).toBe(5);
  });
  it('le jour tenu reste sous la souris, même par-dessus un jour fermé', () => {
    // 3e jour (mercredi 10) posé le mercredi 17 : vendredi 12, lundi 15, puis le 17 après le mardi fermé.
    const [start, end] = moved(week, '2027-03-10', '2027-03-17') as [string, string];
    expect([start, end]).toEqual(['2027-03-12', '2027-03-19']);
    expect(countWorkdays(cal, start, '2027-03-17')).toBe(3);
  });
  it('en arrière aussi ; posée un samedi, la barre va au jour de travail suivant dans le sens du geste', () => {
    expect(moved(week, '2027-03-10', '2027-03-08')).toEqual(['2027-03-04', '2027-03-10']);
    expect(moved(week, '2027-03-08', '2027-03-13')).toEqual(['2027-03-15', '2027-03-22']);
    expect(moved(week, '2027-03-08', '2027-03-06')).toEqual(['2027-03-05', '2027-03-11']);
  });
  it('par son dernier jour : elle finit exactement au jour visé, comme avant ; sur place : rien', () => {
    expect(moved(week, '2027-03-12', '2027-03-13')).toEqual(['2027-03-08', '2027-03-13']);
    expect(moved(week, '2027-03-09', '2027-03-09')).toBeNull();
  });
  it('prise un jour de week-end qu’elle traverse, elle passe par le jour visé ; jours non lus : décalée d’autant', () => {
    const long = action('2027-03-04', '2027-03-09');
    expect(moved(long, '2027-03-06', '2027-03-08')).toEqual(['2027-03-05', '2027-03-10']);
    expect(moved(long, '2027-03-06', '2027-03-05')).toEqual(['2027-03-03', '2027-03-08']);
    expect(moved(long, '2027-03-06', '2027-03-07')).toEqual(['2027-03-05', '2027-03-10']);
    expect(moved(week, '2027-03-09', '2027-03-13', null)).toEqual(['2027-03-12', '2027-03-16']);
  });
  it('une barre qui finit un samedi ou un dimanche suit la souris aussi, et finit un jour de travail', () => {
    expect(moved(action('2027-03-04', '2027-03-07'), '2027-03-04', '2027-03-08')).toEqual(['2027-03-08', '2027-03-09']);
    // Prise au premier jour, puis au troisième.
    const toSaturday = action('2027-03-01', '2027-03-06');
    expect(moved(toSaturday, '2027-03-01', '2027-03-08')).toEqual(['2027-03-08', '2027-03-12']);
    expect(moved(toSaturday, '2027-03-03', '2027-03-10')).toEqual(['2027-03-08', '2027-03-12']);
    expect(moved(toSaturday, '2027-03-01', '2027-02-22')).toEqual(['2027-02-22', '2027-02-26']);
  });
  it('quels que soient la barre, le jour pris et le jour visé : même durée, et le jour pris est sous la souris', () => {
    const iso = (n: number) => `2027-03-${String(n).padStart(2, '0')}`;
    const wrong: string[] = [];
    for (let first = 1; first <= 14; first += 1)
      for (let last = first; last <= first + 9; last += 1) {
        const work = countWorkdays(cal, iso(first), iso(last));
        if (work === 0) continue;
        for (let day = first; day < last; day += 1)
          for (let target = 1; target <= 31; target += 1) {
            if (target === day || !isWorkday(cal, iso(target))) continue;
            const to = moved(action(iso(first), iso(last)), iso(day), iso(target));
            // Barre qui commence un samedi, prise par lui, posée sur son premier jour de travail : elle y est déjà.
            if (to === null && countWorkdays(cal, iso(first), iso(day)) === 0 && countWorkdays(cal, iso(first), iso(target)) === 1) continue;
            const [start, end] = Array.isArray(to) ? (to as [string, string]) : ['', ''];
            const same = start !== '' && countWorkdays(cal, start, end) === work && start <= iso(target) && iso(target) <= end;
            // Un jour de travail garde son rang dans la barre.
            const rank = !isWorkday(cal, iso(day)) || (same && countWorkdays(cal, start, iso(target)) === countWorkdays(cal, iso(first), iso(day)));
            if (!same || !rank) wrong.push(`${first}-${last}, pris le ${day}, posé le ${target} : ${String(to)}`);
          }
      }
    expect(wrong).toEqual([]);
  });
  it('dates changées ailleurs pendant le voyage : la barre se pose là où la personne la voyait aller', () => {
    expect(moved(action('2027-03-22', '2027-03-26'), '2027-03-09', '2027-03-10', cal, held('2027-03-09'))).toEqual(['2027-03-09', '2027-03-15']);
  });
  it('une bascule de week-end garde ses jours du calendrier', () => {
    const release = item('mise_en_production', { debut: '2027-03-12', fin: '2027-03-14' });
    expect(moved(release, '2027-03-13', '2027-03-20')).toEqual(['2027-03-19', '2027-03-21']);
  });
});

describe('tirer un bord', () => {
  const pull = (i: Item, edge: 'start' | 'end', to: string) => planCalendarStretch(def, i, edge, to, cal);
  it('la fin seule change, au jour exact ; un jour non travaillé est gardé et signalé', () => {
    expect(pull(week, 'end', '2027-03-18')).toEqual({ ok: true, fields: { echeance: '2027-03-18' }, before: { echeance: '2027-03-12' }, start: '2027-03-08', end: '2027-03-18', offDay: false });
    expect(pull(week, 'end', '2027-03-13')).toMatchObject({ fields: { echeance: '2027-03-13' }, offDay: true });
  });
  it('le début seul change ; jamais après la fin', () => {
    expect(pull(week, 'start', '2027-03-10')).toMatchObject({ fields: { debut: '2027-03-10' }, before: { debut: '2027-03-08' }, end: '2027-03-12' });
    expect(pull(week, 'start', '2027-03-13')).toEqual({ ok: false, why: END_BEFORE_START });
    expect(pull(week, 'end', '2027-03-07')).toEqual({ ok: false, why: END_BEFORE_START });
  });
  it('élément qui n’avait qu’une échéance : tiré par la fin, il commence le jour où il était ; par le début, il garde sa fin', () => {
    const one = item('action', { echeance: '2027-03-09' });
    expect(pull(one, 'end', '2027-03-11')).toMatchObject({ fields: { debut: '2027-03-09', echeance: '2027-03-11' }, before: { debut: null, echeance: '2027-03-09' } });
    expect(pull(one, 'start', '2027-03-08')).toMatchObject({ fields: { debut: '2027-03-08' }, before: { debut: null } });
  });
  it('sur place : rien ; hors de 2000 à 2999 : refus', () => {
    expect(pull(week, 'end', '2027-03-12')).toEqual({ ok: false, why: null });
    expect(pull(week, 'end', '3000-01-01')).toEqual({ ok: false, why: OUT_OF_RANGE });
  });
  it('un type sans début ne s’allonge pas ; un jalon non plus, sauf une bascule qui dure déjà', () => {
    expect(stretchRefusal(def, item('reunion', { date_reunion: '2027-03-12' }))).toBe(NO_START_ROLE);
    expect(stretchRefusal(def, item('mise_en_production', { debut: '2027-03-12' }))).toBe(MILESTONE_ONE_DAY);
    const release = item('mise_en_production', { debut: '2027-03-12', fin: '2027-03-14' });
    expect(pull(release, 'end', '2027-03-15')).toMatchObject({ fields: { fin: '2027-03-15' }, before: { fin: '2027-03-14' }, start: '2027-03-12' });
  });
  it('pendant le geste, un bord s’arrête à l’autre ; deux jours touchés se rangent', () => {
    const bar = { start: '2027-03-08', end: '2027-03-12' };
    expect(stretchedBar(bar, 'end', '2027-03-01')).toEqual({ start: '2027-03-08', end: '2027-03-08' });
    expect(stretchedBar(bar, 'start', '2027-03-20')).toEqual({ start: '2027-03-12', end: '2027-03-12' });
    expect(rangeOf('2027-03-10', '2027-03-08')).toEqual({ start: '2027-03-08', end: '2027-03-10' });
  });
  it('clavier : Alt + Maj + flèche, un jour ou une semaine ; aucune autre combinaison', () => {
    const key = (k: string, over = {}) => stretchDelta({ key: k, altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, ...over });
    expect(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].map((k) => key(k))).toEqual([-1, 1, -7, 7, null]);
    expect([key('ArrowLeft', { shiftKey: false }), key('ArrowLeft', { altKey: false }), key('ArrowLeft', { ctrlKey: true })]).toEqual([null, null, null]);
  });
});

describe('ajouter sur plusieurs jours', () => {
  const place = { id: 'p', name: 'Projet', def, typeKeys: addTypes(def, ['reunion', 'action'], () => true) };
  const days = { start: '2027-03-09', end: '2027-03-11' };
  it('début et fin remplis ; un seul jour : la date montrée, comme avant', () => {
    expect(addFields(def, 'action', days)).toEqual({ debut: '2027-03-09', echeance: '2027-03-11' });
    expect(addFields(def, 'action', { start: '2027-03-09', end: '2027-03-09' })).toEqual({ echeance: '2027-03-09' });
    expect(addedText('A-1', days)).toBe('A-1 ajouté du 09/03/2027 au 11/03/2027.');
  });
  it('seuls les types qui ont un début et une fin sont offerts, les tâches d’abord', () => {
    expect(place.typeKeys).toEqual(['action', 'reunion']);
    expect(placesFor([place], days).map((p) => p.typeKeys)).toEqual([['action']]);
    expect(placesFor([{ ...place, typeKeys: ['reunion'] }], days)).toEqual([]);
    expect(rangeKeys(def, 'reunion')).toBeNull();
    expect(addTypes(def, ['action'], () => false)).toEqual([]);
  });
});

describe('grille', () => {
  // Du jeudi 4 au mardi 16 : trois semaines.
  const long = action('2027-03-04', '2027-03-16', 'long');
  const meeting = item('reunion', { date_reunion: '2027-03-10' }, 'r');
  const inert = { onDragStart: () => {}, onDragEnd: () => {} };
  const props = (over: Partial<CalendarGridProps> = {}): CalendarGridProps => ({
    mode: 'month', anchor: '2027-03-10', today: '2027-03-01', entries: [long, meeting].map((i) => placeEntry(def, i)!), defOf: () => def, late: new Set(), blocked: new Map(), markOf: () => undefined,
    move: { cellProps: () => ({ onDragOver: () => {}, onDragLeave: () => {}, onDrop: () => {} }), chipProps: () => ({ draggable: true, onKeyDown: () => {}, ...inert }), tailProps: () => ({ draggable: true, ...inert }), canStretch: (i) => stretchRefusal(def, i) === null, stretch: () => {} },
    onOpen: () => {}, onMore: () => {}, ...over,
  });
  const html = (over?: Partial<CalendarGridProps>) => renderToStaticMarkup(createElement(CalendarGrid, props(over)));
  it('chaque morceau de la barre se glisse, d’une semaine à l’autre ; un bord au premier jour, un au dernier', () => {
    const all = html();
    expect(all.match(/<span class="calendar-tail[^>]*draggable="true"/g)).toHaveLength(12);
    expect(all.match(/calendar-edge is-start/g)).toHaveLength(1);
    expect(all.match(/calendar-edge is-end/g)).toHaveLength(1);
    const cell = (iso: string) => all.slice(all.indexOf(`data-date="${iso}"`)).split('</td>')[0]!;
    expect(cell('2027-03-04')).toContain('calendar-edge is-start');
    expect(cell('2027-03-16')).toContain('calendar-edge is-end');
    expect(cell('2027-03-10')).not.toContain('calendar-edge');
  });
  it('date tenue par ses sous-éléments : aucun bord à tirer', () => {
    expect(html({ fixed: { why: () => 'parent', say: () => {} } })).not.toContain('calendar-edge');
  });
  it('les jours de l’ajout en cours restent marqués', () => {
    expect(html({ picked: { start: '2027-03-23', end: '2027-03-25' } }).match(/data-range="true"/g)).toHaveLength(3);
    expect(html({ picked: { start: '2027-03-23', end: '2027-03-23' } })).not.toContain('data-range');
  });
});

describe('calendrier commun : un geste attend les jours de son projet', () => {
  const base = { projectId: 'p', itemId: 'a', days: 0, byKeyboard: false };
  const none = { projects: [], queue: [] };
  it('au clavier, les pas d’une même sorte s’ajoutent ; déplacer puis allonger restent deux gestes, dans l’ordre', () => {
    const key = (days: number, edge?: 'end') => ({ ...base, to: null, days, byKeyboard: true, ...(edge ? { edge } : {}) });
    expect([key(1), key(1), key(1, 'end'), key(7, 'end')].reduce(withGesture, none).queue).toEqual([key(2), key(8, 'end')]);
  });
  it('un pas au clavier après un jour tenu garde ce jour', () => {
    const bar = held('2027-03-09');
    const drop = { ...base, to: '2027-03-10', held: bar };
    expect(withGesture(withGesture(none, drop), { ...base, to: null, days: 1, byKeyboard: true }).queue).toEqual([{ ...drop, days: 1, byKeyboard: true }]);
  });
});
