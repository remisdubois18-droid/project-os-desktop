/**
 * CAL-h (D-132 (2), D-136 Q1, Q2 (1), D-121, D-170, D-175) — écrans du Planning et des Références en jours de travail.
 *  - phrases exactes de `timeline-messages.ts` (aucun « (s) », aucun mot interdit par `t8-planning-textes`, jamais « absence ») ;
 *  - `use-plan-days.ts` avec des modules simulés : ordre des lectures, droit « non » ou « selon l'élément » = aucun appel, échec, projet passé (reprise H1, ORCH) ;
 *  - rendu de la vue avec la lecture simulée : en-tête, bandes de l'équipe, hachures des barres tirées de la seule réponse du serveur ;
 *  - Références : écarts en jours de travail de l'équipe ; `COPY_NOTE`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanningDays } from '../../src/core/contracts/api/planning';
import type { Item } from '../../src/core/contracts/entities';
import { calendarFor, type PersonCalendarData, type TeamCalendarData } from '../../src/core/domain/workcal-resolve';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import timelineMessages from '../../src/renderer/features/projects/views/timeline-messages.ts?raw';
import * as m from '../../src/renderer/features/projects/views/timeline-messages';

/* ------------------------------------------------------------------------------------------------ simulacres */
const log: string[] = [];
let decisions: Record<string, 'yes' | 'no' | 'partial'> = {};
let calendarsError: Error | null = null;
let callError: Error | null = null;
let response: PlanningDays | null = null;
const callForSpy = vi.fn();
const loadCalendarsSpy = vi.fn();
let planState: unknown = null;
let display = { scale: 'day', groupBy: 'none' };

vi.mock('../../src/renderer/components/permissions', async (orig) => ({
  ...(await orig<object>()),
  decisionFor: async (method: string, projectId?: string) => {
    log.push(`droit:${method}${projectId ? `:${projectId}` : ''}`);
    return { permission: decisions[method] ?? 'yes', account: 'compte-décidé' };
  },
}));
let baselineList: unknown = [];
let baselineCompare: unknown = null;
let teamCalendar: unknown = null;
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return q({ can: () => true });
    if (src.includes('baselines.list')) return q(baselineList);
    if (src.includes('baselines.compare')) return q(baselineCompare);
    if (src.includes('loadTeamCalendar')) return q(teamCalendar);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/workcal', () => ({
  loadCalendarsFor: async (...args: unknown[]) => {
    log.push('calendriers');
    loadCalendarsSpy(...args);
    if (calendarsError) throw calendarsError;
    return { team: { rhythm: null, rhythms: [], closed: [{ from: '2026-08-12', to: '2026-08-12', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] }, people: [], project: null };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  callFor: async (...args: unknown[]) => {
    log.push(`appel:${String(args[1])}`);
    callForSpy(...args);
    if (callError) throw callError;
    return response;
  },
}));
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (orig) => ({ ...(await orig<object>()), usePlanDays: () => planState }));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _types: unknown, items: Item[]) => ({ kept: items, hidden: 0, archived: 0, active: false, frameProps: {}, labels: { limited: true, ready: true, state: null, labelsOf: () => [] }, barProps: {} }),
}));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/board-columns-view', () => ({
  columnsSource: () => ({ ok: false, reason: 'none' }),
  useBoardColumnsView: () => ({ ready: true, available: false, mode: 'mixed', columns: [], items: [], columnsRead: false }),
}));
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [display, () => undefined] }));

const { loadPlanDays, planRefresh } = await import('../../src/renderer/features/projects/views/use-plan-days');
const { TimelineView } = await import('../../src/renderer/features/projects/views/TimelineView');

beforeEach(() => {
  log.length = 0;
  decisions = {};
  calendarsError = null;
  callError = null;
  callForSpy.mockClear();
  loadCalendarsSpy.mockClear();
  display = { scale: 'day', groupBy: 'none' };
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 7, 12, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

/* ------------------------------------------------------------------------------------------------ phrases */
describe('CAL-h — phrases du Planning', () => {
  it('jours non lus, droits, échec : phrases exactes', () => {
    expect(m.DAYS_UNREAD).toBe('Les jours de travail ne se lisent pas depuis ce poste : rien n’est grisé.');
    expect(m.PERSONS_DENIED).toBe('Avec vos droits sur ce projet, les jours non travaillés des responsables ne se lisent pas : les barres ne sont pas hachurées.');
    expect(m.PERSONS_FAILED).toBe('Les jours non travaillés des responsables n’ont pas pu être lus : les barres ne sont pas hachurées.');
  });
  it('phrase des jours : équipe, départ, projet', () => {
    expect(m.daysSentence('team')).toBe('Jours non travaillés : ceux de l’équipe en tête et en colonnes ; sur chaque barre, ceux de la personne responsable pendant la période de l’élément, sinon ceux de l’équipe.');
    expect(m.daysSentence('default')).toBe('Jours non travaillés : ceux de l’équipe (lundi à vendredi hors fériés, jours de départ) en tête et en colonnes ; sur chaque barre, ceux de la personne responsable pendant la période de l’élément, sinon ceux de l’équipe.');
    expect(m.daysSentence('project')).toBe('Jours non travaillés : ceux du projet en tête et en colonnes ; sur chaque barre, ceux de la personne responsable pendant la période de l’élément, sinon ceux du projet.');
  });
  it('origine des jours d’une barre : les quatre origines du contrat', () => {
    expect(m.barOrigin('person', 'Claire', 'Claire')).toBe('jours de Claire');
    expect(m.barOrigin('team', null, null)).toBe('jours de l’équipe');
    expect(m.barOrigin('team', null, 'Bob')).toBe('jours de l’équipe (aucun jour noté pour Bob)');
    expect(m.barOrigin('default', null, null)).toBe('lundi à vendredi hors fériés, jours de départ');
    expect(m.barOrigin('project', 'Claire', 'Claire')).toBe('jours du projet');
    expect(m.barOrigin('project', null, null)).toBe('jours du projet');
  });
  it('plages courtes : au plus cinq, puis « et N autres »', () => {
    const one = (d: number, part: 'day' | 'am' | 'pm' = 'day') => ({ from: `2026-08-${String(d).padStart(2, '0')}`, to: `2026-08-${String(d).padStart(2, '0')}`, part });
    expect(m.offList([])).toBe('');
    expect(m.offList([one(13)])).toBe('jours non travaillés : 13/08/2026');
    expect(m.offList([{ from: '2026-08-13', to: '2026-08-14', part: 'day' }, one(17, 'am'), one(18, 'pm')])).toBe('jours non travaillés : du 13/08/2026 au 14/08/2026, 17/08/2026 (matin), 18/08/2026 (après-midi)');
    expect(m.offList([1, 3, 5, 7, 9, 11, 13].map((d) => one(d)))).toBe('jours non travaillés : 01/08/2026, 03/08/2026, 05/08/2026, 07/08/2026, 09/08/2026 et 2 autres');
    expect(m.offList([1, 3, 5, 7, 9, 11].map((d) => one(d)))).toBe('jours non travaillés : 01/08/2026, 03/08/2026, 05/08/2026, 07/08/2026, 09/08/2026 et 1 autre');
  });
  it('aucun « (s) », aucun mot interdit par t8-planning-textes, jamais « absence »', () => {
    expect(timelineMessages).not.toMatch(/\(s\)/);
    for (const w of ['workflow', 'objet', 'trait', 'Studio', 'dérogation']) expect(timelineMessages, w).not.toContain(w);
    const all = Object.values(m).filter((v) => typeof v === 'string').join(' ') + m.daysSentence('team') + m.daysSentence('default') + m.barOrigin('team', null, 'Bob') + m.offList([{ from: '2026-08-13', to: '2026-08-13', part: 'day' }]);
    expect(all).not.toMatch(/absence/i);
    expect(all).not.toMatch(/\(s\)/);
  });
});

/* ------------------------------------------------------------------------------------------------ lecture */
const WIN = { projectId: 'p1', viewKey: 'planning', from: '2026-08-07', to: '2026-09-10' };
const RESPONSE: PlanningDays = { projectId: 'p1', from: WIN.from, to: WIN.to, calendars: [{ key: { kind: 'team' }, origin: 'team', off: [] }], rows: [] };

describe('CAL-h — use-plan-days : la lecture', () => {
  it('ordre : droit de workcal.get, calendriers, droit de planning.workdays (projet), appel sous le compte décidé', async () => {
    response = RESPONSE;
    const r = await loadPlanDays(WIN);
    expect(log).toEqual(['droit:workcal.get', 'calendriers', 'droit:planning.workdays:p1', 'appel:planning.workdays']);
    expect(callForSpy).toHaveBeenCalledWith('compte-décidé', 'planning.workdays', { projectId: 'p1', viewKey: 'planning', from: '2026-08-07', to: '2026-09-10' });
    expect(r).toMatchObject({ persons: 'ready', response: RESPONSE });
    expect(r.team).not.toBeNull();
    expect(r.team!.origin).toBe('team');
  });
  it('loadCalendarsFor est appelé avec le compte décidé et le projet (reprise H1 du projet emprunté, ORCH)', async () => {
    response = RESPONSE;
    await loadPlanDays(WIN);
    expect(loadCalendarsSpy).toHaveBeenCalledTimes(1);
    expect(loadCalendarsSpy).toHaveBeenCalledWith('compte-décidé', 'p1');
  });
  it('droit « non » : aucun appel de planning.workdays, jours des responsables refusés ; les jours de l’équipe restent lus', async () => {
    decisions['planning.workdays'] = 'no';
    const r = await loadPlanDays(WIN);
    expect(callForSpy).not.toHaveBeenCalled();
    expect(r).toMatchObject({ persons: 'denied', response: null });
    expect(r.team).not.toBeNull();
  });
  it('droit « selon l’élément » : aucun appel (zéro appel de callFor pour cette méthode), aucune hachure, même phrase des droits', async () => {
    decisions['planning.workdays'] = 'partial';
    const r = await loadPlanDays(WIN);
    expect(callForSpy).not.toHaveBeenCalled();
    expect(log.filter((l) => l.startsWith('appel:'))).toEqual([]);
    expect(r).toMatchObject({ persons: 'denied', response: null });
  });
  it('échec de planning.workdays : jours des responsables non lus, jamais d’exception', async () => {
    callError = new Error('boum');
    const r = await loadPlanDays(WIN);
    expect(r).toMatchObject({ persons: 'failed', response: null });
    expect(r.team).not.toBeNull();
  });
  it('jours de l’équipe non lisibles (droit refusé ou échec) : rien n’est lu de plus, rien de grisé', async () => {
    decisions['workcal.get'] = 'no';
    expect(await loadPlanDays(WIN)).toMatchObject({ team: null, persons: 'idle', response: null });
    expect(loadCalendarsSpy).not.toHaveBeenCalled();
    expect(callForSpy).not.toHaveBeenCalled();
    decisions['workcal.get'] = 'yes';
    calendarsError = new Error('coffre verrouillé');
    expect(await loadPlanDays(WIN)).toMatchObject({ team: null, persons: 'idle', response: null });
    expect(callForSpy).not.toHaveBeenCalled();
  });
  it('aucune lecture pour une fenêtre de plus de 1 200 jours', async () => {
    const r = await loadPlanDays({ ...WIN, from: '2026-01-01', to: '2029-04-15' });
    expect(log).toEqual([]);
    expect(r).toMatchObject({ team: null, persons: 'idle', response: null });
  });
  it('relecture sur workcal.*, access* et toute écriture du projet ; pas sur l’écriture d’un autre projet', () => {
    const refresh = planRefresh('p1');
    expect(refresh([{ action: 'workcal.team_set', entityKind: 'workcal_team', projectId: null }] as never)).toBe(true);
    expect(refresh([{ action: 'workcal.person_set', entityKind: 'workcal_person', projectId: null }] as never)).toBe(true);
    expect(refresh([{ action: 'access.role_changed', entityKind: 'access_role', projectId: null }] as never)).toBe(true);
    expect(refresh([{ action: 'items.update', entityKind: 'item', projectId: 'p1' }] as never)).toBe(true);
    expect(refresh([{ action: 'items.update', entityKind: 'item', projectId: 'p2' }] as never)).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------------------ rendu */
const roles = simpleMethod.objectTypes.find((t) => t.key === 'action')!.roles!;
const act = (n: number, who: string | null): Item =>
  ({ id: `i${n}`, projectId: 'p1', typeKey: 'action', ref: `A-${n}`, title: `Action ${n}`, state: 'a_faire', deletedAt: null, fields: { [roles.start!]: '2026-08-10', [roles.due!]: '2026-08-14', ...(who ? { [roles.assignee!]: who } : {}) } }) as unknown as Item;
const ctx = (items: Item[]) =>
  ({ project: { id: 'p1', name: 'Alpha', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.simple', methodVersion: '1.6.0' }, method: { definition: simpleMethod }, items, openItem: () => undefined, openTab: () => undefined }) as never;
const view = simpleMethod.views.find((v) => v.kind === 'timeline')!;
const render = (items: Item[]) => renderToStaticMarkup(createElement(TimelineView, { view, ctx: ctx(items) }));

const team = (over: Partial<TeamCalendarData> = {}): TeamCalendarData => ({ rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null }, rhythms: [], closed: [{ from: '2026-08-12', to: '2026-08-12', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: frenchHolidays(2000).map((h) => ({ year: 2026, key: h.key })), ...over });
const resolved = (t: TeamCalendarData | null, people: PersonCalendarData[] = []) => calendarFor(null, { team: t, people, project: null });
const off = (from: string, to: string = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const state = (over: Record<string, unknown> = {}) => ({
  team: resolved(team()),
  persons: 'ready',
  response: {
    projectId: 'p1', from: '2026-08-07', to: '2026-09-10',
    calendars: [
      { key: { kind: 'team' }, origin: 'team', off: [off('2026-08-12')] },
      { key: { kind: 'person', name: 'Claire' }, origin: 'person', off: [off('2026-08-13')] },
      { key: { kind: 'person', name: 'Équipe' }, origin: 'person', off: [off('2026-08-14')] },
    ],
    rows: [
      { itemId: 'i1', calendar: { kind: 'person', name: 'Claire' }, assignee: 'Claire', from: '2026-08-10', to: '2026-08-14' },
      { itemId: 'i2', calendar: { kind: 'team' }, assignee: null, from: '2026-08-10', to: '2026-08-14' },
      { itemId: 'i3', calendar: { kind: 'person', name: 'Équipe' }, assignee: 'Équipe', from: '2026-08-10', to: '2026-08-14' },
      { itemId: 'i4', calendar: { kind: 'team' }, assignee: 'Bob', from: '2026-08-10', to: '2026-08-14' },
    ],
  },
  ...over,
});
const items = [act(1, 'Claire'), act(2, null), act(3, 'Équipe'), act(4, 'Bob')];
const bar = (html: string, ref: string) => html.split(`data-item-ref="${ref}"`)[1]!.split('class="timeline-row"')[0]!;

describe('CAL-h — rendu du Planning (lecture simulée)', () => {
  it('en-tête grisé par un modificateur de .timeline-day, sans changer le nombre de .timeline-day ; plus de classe « weekend »', () => {
    planState = state();
    const html = render(items);
    expect(html).toMatch(/class="timeline-day off off-day"[^>]*data-day="2026-08-12"[^>]*data-off="day"|data-day="2026-08-12"[^>]*data-off="day"/);
    expect((html.match(/class="timeline-day/g) ?? []).length).toBe(35);
    expect((html.match(/data-off="/g) ?? []).length).toBe(1);
    expect(html).not.toContain('weekend');
    expect(html).not.toMatch(/data-day="2026-08-0[89]"[^>]*data-off/);
  });
  it('bandes de l’équipe : une couche aria-hidden sans clic, jamais .timeline-day ni .timeline-row', () => {
    planState = state();
    const html = render(items);
    expect(html).toMatch(/<div class="timeline-off-layer" aria-hidden="true">/);
    expect(html).toMatch(/class="timeline-off-band"[^>]*data-from="2026-08-12"[^>]*data-to="2026-08-12"/);
    expect((html.match(/class="timeline-row"/g) ?? []).length).toBe(4);
  });
  it('hachures d’une barre tirées de la seule réponse du serveur, reliées par la clé discriminée : « Équipe » et la barre sans responsable gardent chacune leurs jours', () => {
    planState = state();
    const html = render(items);
    const hatch = (ref: string) => [...bar(html, ref).matchAll(/class="timeline-bar-off[^"]*"[^>]*data-from="([^"]+)"/g)].map((x) => x[1]);
    expect(hatch('A-1')).toEqual(['2026-08-13']);
    expect(hatch('A-2')).toEqual(['2026-08-12']);
    expect(hatch('A-3')).toEqual(['2026-08-14']);
    expect(hatch('A-4')).toEqual(['2026-08-12']);
  });
  it('hachures : aria-hidden, ni clic ni focus (pas de bouton ni de tabindex)', () => {
    planState = state();
    const b = bar(render(items), 'A-1');
    const hatch = /<span class="timeline-bar-off[^"]*"[^>]*>/.exec(b)![0];
    expect(hatch).toContain('aria-hidden="true"');
    expect(hatch).not.toMatch(/tabindex|onclick|<button/i);
  });
  it('origine dans le titre et l’étiquette de la barre : jours de Claire, jours de l’équipe, jours de l’équipe (aucun jour noté pour Bob)', () => {
    planState = state();
    const html = render(items);
    expect(bar(html, 'A-1')).toMatch(/title="[^"]*jours de Claire/);
    expect(bar(html, 'A-1')).toMatch(/aria-label="[^"]*jours de Claire/);
    expect(bar(html, 'A-2')).toMatch(/aria-label="[^"]*jours de l’équipe/);
    expect(bar(html, 'A-4')).toMatch(/aria-label="[^"]*jours de l’équipe \(aucun jour noté pour Bob\)/);
    expect(bar(html, 'A-1')).toContain('jours non travaillés : 13/08/2026');
  });
  it('origines « lundi à vendredi hors fériés, jours de départ » et « jours du projet »', () => {
    const base = state();
    planState = { ...base, team: resolved(null), response: { ...base.response, calendars: [{ key: { kind: 'team' }, origin: 'default', off: [] }], rows: [{ itemId: 'i2', calendar: { kind: 'team' }, assignee: null, from: '2026-08-10', to: '2026-08-14' }] } };
    const html = render([act(2, null)]);
    expect(bar(html, 'A-2')).toContain('lundi à vendredi hors fériés, jours de départ');
    expect(html).toContain(m.daysSentence('default'));
    planState = { ...base, response: { ...base.response, calendars: [{ key: { kind: 'person', name: 'Claire' }, origin: 'project', off: [] }], rows: [{ itemId: 'i1', calendar: { kind: 'person', name: 'Claire' }, assignee: 'Claire', from: '2026-08-10', to: '2026-08-14' }] } };
    expect(bar(render([act(1, 'Claire')]), 'A-1')).toContain('jours du projet');
  });
  it('la phrase des jours est affichée à l’échelle « par jour »', () => {
    planState = state();
    expect(render(items)).toContain(m.daysSentence('team'));
  });
  it('droit refusé ou « selon l’élément » : aucune hachure, phrase des droits, colonnes de l’équipe gardées', () => {
    planState = state({ persons: 'denied', response: null });
    const html = render(items);
    expect(html).toContain(m.PERSONS_DENIED);
    expect(html).not.toContain('timeline-bar-off');
    expect(html).toContain('timeline-off-band');
    expect(html).toMatch(/data-day="2026-08-12"[^>]*data-off="day"/);
    expect(bar(html, 'A-1')).not.toContain('jours de Claire');
  });
  it('échec : phrase d’échec, aucune hachure', () => {
    planState = state({ persons: 'failed', response: null });
    const html = render(items);
    expect(html).toContain(m.PERSONS_FAILED);
    expect(html).not.toContain('timeline-bar-off');
  });
  it('jours non lus : rien de grisé, ni samedi ni dimanche, la phrase le dit', () => {
    planState = { team: null, persons: 'idle', response: null };
    const html = render(items);
    expect(html).toContain(m.DAYS_UNREAD);
    expect(html).not.toContain('data-off');
    expect(html).not.toContain('timeline-off-band');
    expect(html).not.toContain('weekend');
  });
  it('échelle « par semaine » : rien n’est grisé, aucune phrase des jours', () => {
    display = { scale: 'week', groupBy: 'none' };
    planState = null;
    const html = render(items);
    expect(html).not.toContain('data-off');
    expect(html).not.toContain(m.DAYS_UNREAD);
    expect(html).not.toContain('Jours non travaillés');
  });
  it('lecture pas encore revenue : rien de grisé, aucune phrase d’échec', () => {
    planState = null;
    const html = render(items);
    expect(html).not.toContain('data-off');
    expect(html).not.toContain(m.DAYS_UNREAD);
    expect(html).toContain('A-1');
  });
});

/* ------------------------------------------------------------------------------------------------ Références et COPY_NOTE */
const { BaselinesTab } = await import('../../src/renderer/features/projects/BaselinesTab');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const phases = (await import('../../src/core/methods/builtin/phases')).phasesMethod;
const baselineCtx = { project: { id: 'p1', name: 'Portail', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.3.0' }, method: { definition: phases }, items: [], openItem: () => undefined, openTab: () => undefined } as never;
const cmp = (changes: object[], milestones: object[] = []) => ({
  baseline: { id: 'b1', projectId: 'p1', number: 1, label: 'Initiale', changeId: null, capturedAt: '2027-01-04T10:00:00.000Z', capturedBy: 'Marc', itemCount: 3 },
  added: [], removed: [], changed: [{ id: 'l1', ref: 'L-1', title: 'Maquettes', changes }], milestones, milestonesCaptured: true, budgetCaptured: false, budget: null,
});
const due = (from: string, to: string, days: number | undefined) => ({ field: 'due', label: 'Échéance', baseline: from, current: to, ...(days === undefined ? {} : { days }) });
const renderBaselines = () => renderToStaticMarkup(createElement(ToastProvider, null, createElement(BaselinesTab, { ctx: baselineCtx })));

describe('CAL-h — Références : écarts en jours de travail de l’équipe (lecture simulée)', () => {
  beforeEach(() => {
    baselineList = [{ id: 'b1', projectId: 'p1', number: 1, label: 'Initiale', changeId: null, capturedAt: '2027-01-04T10:00:00.000Z', capturedBy: 'Marc', itemCount: 3 }];
    teamCalendar = calendarFor(null, { team: null, people: [], project: null });
  });
  it('« +10 jours de travail » (14 jours du calendrier) et la phrase des jours de l’équipe', () => {
    baselineCompare = cmp([due('2027-03-01', '2027-03-15', 14)], [{ phaseKey: 'cadrage', label: 'Cadrage', baseline: '2027-01-15', current: '2027-01-29', days: 14 }]);
    const html = renderBaselines();
    expect(html).toContain('+10 jours de travail');
    expect(html).not.toContain('+14 jours');
    expect((html.match(/\+10 jours de travail/g) ?? []).length).toBe(2); // l’échéance du livrable et le jalon
    expect(html).toContain('Les écarts sont comptés en jours de travail de l’équipe ; les dates restent celles du calendrier.');
  });
  it('« 0 jour de travail » : écrit, sans couleur d’alerte ; un retard en jours de travail strictement positif garde « text-warning »', () => {
    baselineCompare = cmp([due('2026-08-08', '2026-08-09', 1), { field: 'start', label: 'Début', baseline: '2026-08-07', current: '2026-08-10', days: 3 }]);
    const html = renderBaselines();
    const zero = html.split('data-field="due"')[1]!.split('</tr>')[0]!;
    expect(zero).toContain('0 jour de travail');
    expect(zero).not.toContain('text-warning');
    const one = html.split('data-field="start"')[1]!.split('</tr>')[0]!;
    expect(one).toContain('+1 jour de travail');
    expect(one).toContain('text-warning');
  });
  it('un écart négatif : « −1 jour de travail », sans alerte', () => {
    baselineCompare = cmp([due('2026-08-10', '2026-08-08', -2)]);
    const row = renderBaselines().split('data-field="due"')[1]!.split('</tr>')[0]!;
    expect(row).toContain('−1 jour de travail');
    expect(row).not.toContain('text-warning');
  });
  it('jours non lus : l’écart du serveur en jours du calendrier (« +14 jours ») et la phrase « jours du calendrier »', () => {
    teamCalendar = null;
    baselineCompare = cmp([due('2027-03-01', '2027-03-15', 14)]);
    const html = renderBaselines();
    expect(html).toContain('+14 jours');
    expect(html).not.toMatch(/\d jours? de travail/);
    expect(html).toContain('Les jours de travail ne se lisent pas depuis ce poste : les écarts sont comptés en jours du calendrier.');
  });
  it('date hors de 2000 à 2999 : cette ligne reste en jours du calendrier, les autres comptent en jours de travail', () => {
    baselineCompare = cmp([due('1999-12-20', '2000-01-03', 14), { field: 'start', label: 'Début', baseline: '2027-03-01', current: '2027-03-15', days: 14 }]);
    const html = renderBaselines();
    expect(html.split('data-field="due"')[1]!.split('</tr>')[0]!).toContain('+14 jours');
    expect(html.split('data-field="start"')[1]!.split('</tr>')[0]!).toContain('+10 jours de travail');
  });
  it('une date absente d’un côté : aucun écart écrit', () => {
    baselineCompare = cmp([{ field: 'due', label: 'Échéance', baseline: null, current: '2027-03-15' }]);
    const row = renderBaselines().split('data-field="due"')[1]!.split('</tr>')[0]!;
    expect(row).not.toMatch(/jour/);
  });
});

describe('CAL-h — phrase des copies (COPY_NOTE)', () => {
  it('phrase neuve exacte, sous-chaîne « copiées sur les ordinateurs de toute l’équipe » gardée', async () => {
    const { COPY_NOTE } = await import('../../src/renderer/features/workdays/people-workdays-messages');
    expect(COPY_NOTE).toContain('copiées sur les ordinateurs de toute l’équipe');
    expect(COPY_NOTE).toContain('pour les comptes qui lisent le projet');
    expect(COPY_NOTE).not.toContain('ne s’affichent que pour la personne, pour l’Administrateur et pour les comptes qui lisent tout l’espace');
  });
});
