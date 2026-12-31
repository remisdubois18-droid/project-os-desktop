/** D-1391 — l'écran des heures : ce que l'ajout enregistre, ce que la lecture dit, et l'affichage « Heures ». */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import type { DayLine } from '../../src/core/domain/day-plan';
import { parseQuickAdd } from '../../src/core/domain/quick-add';
import { zonedInstant } from '../../src/core/connectors/agenda/moments';
import { stationZone } from '../../src/core/meetings/order';
import type { UpcomingStep } from '../../src/core/runsheets/upcoming';
import { simpleMethod } from '../../src/core/methods/builtin';
import { dayInWords } from '../../src/renderer/components/dates';

let calls: [string, unknown][] = [];
vi.mock('../../src/renderer/api/client', async (original) => {
  const call = async (method: string, params: unknown) => {
    calls.push([method, params]);
    return method === 'projects.list' ? [] : method === 'people.list' ? { people: [] } : {};
  };
  return { ...(await original<typeof import('../../src/renderer/api/client')>()), call, callQuietly: call };
});
const { addPhrase } = await import('../../src/renderer/features/my-work/add-phrase');
const { QuickAddRead } = await import('../../src/renderer/features/my-work/QuickAddRead');
const { addFromWindow } = await import('../../src/renderer/features/my-work/quick-window/QuickAddHost');
const { DayHours } = await import('../../src/renderer/features/my-work/DayHours');
const { ToastProvider } = await import('../../src/renderer/components/toast');

const TODAY = '2026-12-24';
const read = (text: string) => parseQuickAdd(text, { today: TODAY, projects: [{ id: 'p', name: 'Alpha', code: 'ALPHA' }], people: ['Paul Exemple'], now: Date.parse('2026-12-24T14:07:00Z'), zone: 'Europe/Paris' });
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
beforeEach(() => {
  calls = [];
});

describe('ajout en une phrase', () => {
  const add = (text: string) =>
    addPhrase(read(text), { today: TODAY, me: 'Nadia Exemple', methodOf: () => Promise.resolve(simpleMethod), create: (p) => Promise.resolve({ ...p, id: 'i', ref: 'A-1' } as never) });
  it('tâche personnelle : l’heure va avec son jour ; sans date, aujourd’hui ; dans dix heures, demain', async () => {
    await add('Appeler à 16 h');
    await add('Appeler demain de 14 h à 15 h 30');
    await add('Appeler dans 10 heures');
    expect(calls.map(([m, p]) => [m, p])).toMatchObject([
      ['myday.addTask', { title: 'Appeler', day: TODAY, dueOn: null, start: '16:00', minutes: null }],
      ['myday.addTask', { title: 'Appeler', day: null, dueOn: '2026-12-25', start: '14:00', minutes: 90 }],
      ['myday.addTask', { title: 'Appeler', day: '2026-12-25', dueOn: null, start: '01:07', minutes: null }],
    ]);
  });
  it('dans un projet : l’heure entre au plan du jour voulu ; confiée à quelqu’un d’autre, elle est dite non notée', async () => {
    expect(await add('Appeler vendredi à 9h #alpha 30 min')).toMatchObject({ ok: true, missed: [] });
    expect(calls).toEqual([['myday.setTime', { kind: 'item', id: 'i', day: '2026-12-25', start: '09:00', minutes: 30 }]]);
    calls = [];
    expect(await add('Appeler à 16 h #alpha @Paul')).toMatchObject({ missed: ['l’heure'] });
    expect(calls).toEqual([]);
  });
});

describe('petite fenêtre d’ajout', () => {
  it('répond avec l’heure notée', async () => {
    const tomorrow = addDays(toIsoDate(new Date()), 1);
    expect(await addFromWindow({ kind: 'add', id: 1, text: 'Appeler demain à 14 h', refused: [] })).toMatchObject({ ok: true, text: `Ajouté à « Ma journée », pour ${dayInWords(tomorrow)}, à 14 h 00.`, missed: [] });
    expect(calls).toContainEqual(['myday.addTask', expect.objectContaining({ title: 'Appeler', dueOn: tomorrow, start: '14:00' })]);
    expect(await addFromWindow({ kind: 'add', id: 2, text: 'Appeler aujourd’hui à 23 h 59', refused: [] })).toMatchObject({ text: 'Ajouté à votre plan du jour, à 23 h 59.' });
  });
});

describe('ce qui est compris se lit sous le champ', () => {
  const shown = (text: string) => textOf(renderToStaticMarkup(createElement(QuickAddRead, { id: 'r', text, read: read(text), today: TODAY, onRefuse: () => undefined })));
  it('l’heure, avec son jour quand aucune date n’est écrite', () => {
    expect(shown('Appeler demain à 14 h')).toContain('Heure : 14 h 00');
    expect(shown('Appeler de 16 h à 17 h 30')).toContain('Heure : aujourd’hui, de 16 h 00 à 17 h 30');
    expect(shown('Appeler dans 10 heures')).toContain('Heure : demain à 01 h 07');
  });
  it('une heure passée reste aujourd’hui et le dit ; une heure de nuit douteuse est demandée', () => {
    expect(shown('Appeler à 9h')).toContain('Heure : aujourd’hui à 09 h 00');
    expect(shown('Appeler à 9h')).toContain('Cette heure est déjà passée aujourd’hui : ajoutez « demain » si c’est pour demain.');
    expect(shown('Appeler à 16h')).not.toContain('passée');
    expect(shown('Appeler demain à 3 h')).toContain('« à 3 h » : précisez « du matin » ou « de l’après-midi ».');
  });
});

describe('affichage « Heures »', () => {
  const line = (id: string, start: string | null, minutes: number | null, over: Partial<DayLine> = {}): DayLine => ({ kind: 'own', id, title: `Tâche ${id}`, start, minutes, dueOn: null, done: false, day: TODAY, item: null, own: null, ...over });
  const meeting = (id: string, hours: { start: string; end: string } | null) => ({ p: { project: { id: 'p', name: 'Alpha' } }, m: { item: { id, title: `Réunion ${id}` }, date: TODAY, hours: hours && { ...hours, timeZone: stationZone() } } }) as never;
  const instant = (time: string) => new Date(zonedInstant(TODAY, time, stationZone())).toISOString();
  const step = { projectId: 'p', projectName: 'Alpha', projectCode: null, sheetId: 's', sheetTitle: 'Bascule', stepId: 'e', title: 'Couper les accès', kind: 'step', assignee: null, at: instant('16:00'), planned: instant('16:00'), until: instant('16:30'), running: false, live: false } as UpcomingStep;
  const html = (lines: DayLine[], meetings: never[] = [], steps: UpcomingStep[] = [], off: 'day' | 'am' | null = null) =>
    renderToStaticMarkup(createElement(ToastProvider, null, createElement(DayHours, { today: TODAY, lines, meetings, steps, off, placing: { shown: (l) => ({ start: l.start, minutes: l.minutes }), place: () => undefined, placeAll: () => undefined }, work: { from: 540, to: 1020 }, length: 420, focusLine: { current: null }, onWorkHours: () => undefined, onLine: () => undefined, onMeeting: () => undefined, onStep: () => undefined, check: () => createElement('input', { type: 'checkbox' }), menu: () => createElement('button', null, 'menu') })));
  const blocks = (h: string) => [...h.matchAll(/<li class="(hours-block[^"]*)"[^>]*data-hours-line="([^"]+)" data-from="([^"]+)"/g)].map((m) => `${m[2]} ${m[3]}${m[1]!.includes('is-clashing') ? ' !' : ''}`);
  const loose = (h: string) => [...h.matchAll(/<li class="hours-loose[^"]*" data-hours-line="([^"]+)"/g)].map((m) => m[1]);

  it('place tâches, réunions et étapes à leur heure ; le reste est « Sans heure »', () => {
    const h = html([line('a', '14:00', 60), line('b', null, 30)], [meeting('r', { start: '10:00', end: '11:00' }), meeting('z', null)], [step]);
    expect(blocks(h)).toEqual(['r 10 h 00', 'a 14 h 00', 'e 16 h 00']);
    expect(loose(h)).toEqual(['b', 'z']);
    // Seule la tâche se prend, s'allonge et se cherche au clavier.
    expect(h.match(/hours-stretch/g)).toHaveLength(1);
    expect(textOf(h)).toContain('10 h 00 – 11 h 00 · Réunion · Alpha');
    expect(textOf(h)).toContain('16 h 00 – 16 h 30 · Étape de déroulé · Bascule');
    expect(textOf(h)).toContain('Vos heures : 09 h 00 – 17 h 00');
  });
  it('un chevauchement est marqué et écrit ; bout à bout, ou déjà fait, non', () => {
    const h = html([line('a', '10:30', 60), line('b', '11:30', 30), line('c', '10:00', 60, { done: true })], [meeting('r', { start: '10:00', end: '11:00' })]);
    expect(blocks(h)).toEqual(['c 10 h 00', 'r 10 h 00 !', 'a 10 h 30 !', 'b 11 h 30']);
    expect(h).toContain('role="status"');
    expect(textOf(h)).toContain('« Réunion r » et « Tâche a » se chevauchent à 10 h 30.');
  });
  it('sans durée prévue, une tâche ne chevauche que ce qui dure déjà à son heure', () => {
    expect(blocks(html([line('a', '09:50', null), line('b', '10:00', null)], [meeting('r', { start: '10:00', end: '11:00' })]))).toEqual(['a 09 h 50', 'b 10 h 00 !', 'r 10 h 00 !']);
  });
  it('une réunion rangée au plan ne se montre qu’une fois, à ses heures', () => {
    const h = html([line('r', '08:00', 30, { kind: 'item' })], [meeting('r', { start: '10:00', end: '11:00' })]);
    expect([blocks(h), loose(h)]).toEqual([['r 10 h 00'], []]);
  });
  it('« Placer mes tâches » ne se montre que s’il reste une tâche sans heure (D-1565)', () => {
    expect(html([line('a', null, 30)])).toContain('Placer mes tâches');
    for (const lines of [[], [line('a', '10:00', 30)], [line('a', null, 30, { done: true })]]) expect(html(lines)).not.toContain('Placer mes tâches');
  });
  it('un jour ou un matin non travaillé est dit', () => {
    expect(textOf(html([], [], [], 'day'))).toContain('Vous ne travaillez pas aujourd’hui.');
    expect(textOf(html([], [], [], 'am'))).toContain('Vous ne travaillez pas ce matin.');
    expect(textOf(html([]))).toContain('Rien au plan du jour.');
  });
});
