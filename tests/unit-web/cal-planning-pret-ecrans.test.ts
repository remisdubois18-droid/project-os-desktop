/**
 * Reprise H1 (titulaire unique : ORCH ; D-175, D-177) — écrans : les lecteurs de CAL-h nomment le projet emprunté. Le client est simulé : `workcal.get` rend l'état
 * de Marie (espace individuel), avec le calendrier porté par le prêt de Paul ; `planning.workdays` rend ce que le serveur calcule après la reprise (`planningDays` sur
 * les calendriers du projet, prouvé contre le vrai module par `tests/integration/cal-planning-pret.test.ts`). Le crochet unique (`loadCalendarsFor`), `loadPlanDays`,
 * `loadTeamCalendar`, `loadDueDays`, `advanceDue` et `dueOffNote` sont les vrais.
 *
 * Les deux équipes travaillent sept jours sur sept (aucun férié du 7 mars au 10 avril 2031) : l'équipe de Paul ferme le mardi 2031-03-11, celle de Marie le mercredi
 * 2031-03-12 ; Claire, nommée chez Paul, inconnue chez Marie, ne travaille pas le jeudi 2031-03-13. Le poste est au lundi 2031-03-10.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkcalPerson, WorkcalState, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import type { Item } from '../../src/core/contracts/entities';
import { buildLentCopy, calendarsForProject, parseLentCopy } from '../../src/core/domain/workcal-lent';
import { planningDays } from '../../src/core/domain/workday-spans';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import * as m from '../../src/renderer/features/projects/views/timeline-messages';

/* ------------------------------------------------------------------------------------------------ le monde de la fiche */
const SEVEN = { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null };
const day = (d: string) => ({ from: d, to: d, part: 'day' as const });
const team = (closed: string): WorkcalTeam => ({ source: 'team', rhythm: SEVEN, rhythms: [], closed: [day(closed)], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null });
const claire: WorkcalPerson = { name: 'Claire', account: null, rhythm: null, rhythms: [], off: [day('2031-03-13')], worked: [] };
const carried = () => parseLentCopy(buildLentCopy({ team: team('2031-03-11'), people: [claire] }, ['Claire']));
const marieState = (calendar: ReturnType<typeof carried> | null): WorkcalState => ({
  team: team('2031-03-12'),
  people: [],
  self: { accountId: null, name: 'Marie', team: false, admin: true },
  project: null,
  carried: [{ projectId: 'p1', calendar }],
  withdrawn: [],
  holidaysConfirmed: true,
});

const roles = simpleMethod.objectTypes.find((t) => t.key === 'action')!.roles!;
const act = (n: number, who: string | null): Item =>
  ({ id: `i${n}`, projectId: 'p1', typeKey: 'action', ref: `A-${n}`, title: `Action ${n}`, state: 'a_faire', deletedAt: null, fields: { [roles.start!]: '2031-03-10', [roles.due!]: '2031-03-14', ...(who ? { [roles.assignee!]: who } : {}) } }) as unknown as Item;
const ITEMS = [act(1, 'Claire'), act(2, null)];
const view = simpleMethod.views.find((v) => v.kind === 'timeline')!;
/** Fenêtre que dessine la vue : 3 jours avant le premier début, 35 jours. */
const WIN = { projectId: 'p1', viewKey: view.key, from: '2031-03-07', to: '2031-04-10' };

/* ------------------------------------------------------------------------------------------------ simulacres */
let state: WorkcalState = marieState(carried());
const loadArgs: unknown[][] = [];
const calls: string[] = [];
let outcome: Record<string, unknown> = {};
let planState: unknown = null;
let teamCalendar: unknown = null;
let teamFn: (() => Promise<unknown>) | null = null;
let baselineCompare: unknown = null;

vi.mock('../../src/renderer/components/permissions', async (orig) => ({
  ...(await orig<object>()),
  decisionFor: async () => ({ permission: 'yes', account: 'compte-décidé' }),
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string) => {
    calls.push(method);
    return method === 'access.status' ? { team: false, currentAccount: null } : {};
  },
  callFor: async (_account: unknown, method: string, params: { projectId?: string; from?: string; to?: string }) => {
    calls.push(method);
    if (method === 'workcal.get') return state;
    // Le serveur après la reprise : les calendriers du projet (copie illisible : il refuse), puis le noyau.
    if (method === 'planning.workdays') return { projectId: params.projectId, ...planningDays({ calendars: calendarsForProject(state, params.projectId!), def: simpleMethod, items: ITEMS, typeKeys: view.typeKeys, from: params.from!, to: params.to! }) };
    if (method === 'automation.list') return { paused: false, dueRepeats: [{ cardId: 'c1', archivedAt: null, paused: false, series: 's1', viewKey: 'kanban', unit: 'week', every: 1, anchorDay: 1 }], runs: [] };
    if (method === 'items.get') return { id: 'c1', typeKey: 'action', fields: {} };
    return {};
  },
}));
vi.mock('../../src/renderer/api/workcal', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/api/workcal')>();
  return {
    ...real,
    loadCalendarsFor: (...args: Parameters<typeof real.loadCalendarsFor>) => {
      loadArgs.push(args);
      return real.loadCalendarsFor(...args);
    },
  };
});
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return q({ can: () => true });
    if (src.includes('baselines.list')) return q([{ id: 'b1', projectId: 'p1', number: 1, label: 'Initiale', changeId: null, capturedAt: '2031-03-01T10:00:00.000Z', capturedBy: 'Paul', itemCount: 1 }]);
    if (src.includes('baselines.compare')) return q(baselineCompare);
    if (src.includes('loadTeamCalendar')) {
      teamFn = fn;
      return q(teamCalendar);
    }
    return q(undefined);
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
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [{ scale: 'day', groupBy: 'none' }, () => undefined] }));
vi.mock('../../src/renderer/features/projects/views/use-current-person', () => ({ readScreenScope: async () => ({ me: 'Marie' }) }));
vi.mock('../../src/renderer/features/projects/views/automation-events', () => ({ subscribeCardEvents: () => () => undefined }));
vi.mock('../../src/renderer/features/projects/views/automation-run', async (orig) => ({
  ...(await orig<object>()),
  readButtonContext: async (_call: unknown, a: { dueDays?: unknown }) => ({ def: simpleMethod, dueDays: a.dueDays }),
}));
vi.mock('../../src/renderer/features/projects/views/automation-due', async (orig) => ({ ...(await orig<object>()), runDueRepeat: async () => outcome }));

const { loadPlanDays } = await import('../../src/renderer/features/projects/views/use-plan-days');
const { TimelineView } = await import('../../src/renderer/features/projects/views/TimelineView');
const { BaselinesTab, GAPS_CALENDAR_NOTE, GAPS_WORKDAYS_NOTE } = await import('../../src/renderer/features/projects/BaselinesTab');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { advanceDue } = await import('../../src/renderer/features/projects/views/use-due-repeat');
const phases = (await import('../../src/core/methods/builtin/phases')).phasesMethod;

beforeEach(() => {
  state = marieState(carried());
  loadArgs.length = 0;
  calls.length = 0;
  planState = null;
  teamCalendar = null;
  teamFn = null;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2031, 2, 10, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

/* ------------------------------------------------------------------------------------------------ Planning */
const ctx = { project: { id: 'p1', name: 'Déménagement', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.simple', methodVersion: '1.6.0' }, method: { definition: simpleMethod }, items: ITEMS, openItem: () => undefined, openTab: () => undefined } as never;
const renderPlan = async (): Promise<string> => {
  planState = await loadPlanDays(WIN);
  return renderToStaticMarkup(createElement(TimelineView, { view, ctx }));
};
const bar = (html: string, ref: string) => html.split(`data-item-ref="${ref}"`)[1]!.split('class="timeline-row"')[0]!;
const hatch = (html: string, ref: string) => [...bar(html, ref).matchAll(/class="timeline-bar-off[^"]*"[^>]*data-from="([^"]+)"/g)].map((x) => x[1]);
const grayed = (html: string) => [...html.matchAll(/data-day="([^"]+)"[^>]*data-off="/g)].map((x) => x[1]);

describe('Reprise H1 — Planning d’un projet emprunté (lecture du vrai crochet)', () => {
  it('les jours de l’équipe sont lus pour le projet : `loadCalendarsFor(compte, projet)`, un seul `workcal.get`', async () => {
    await loadPlanDays(WIN);
    expect(loadArgs).toEqual([['compte-décidé', 'p1']]);
    expect(calls.filter((c) => c === 'workcal.get')).toHaveLength(1);
  });
  it('en-tête et bande de l’équipe grisés le 11 seulement ; jamais le 12 ; phrase des jours du projet', async () => {
    const html = await renderPlan();
    expect(grayed(html)).toEqual(['2031-03-11']);
    expect([...html.matchAll(/class="timeline-off-band"[^>]*data-from="([^"]+)"[^>]*data-to="([^"]+)"/g)].map((x) => [x[1], x[2]])).toEqual([['2031-03-11', '2031-03-11']]);
    expect(html).not.toMatch(/data-(?:day|from|to)="2031-03-12"[^>]*data-off|timeline-off-band"[^>]*data-from="2031-03-12"/);
    expect(html).toContain(m.daysSentence('project'));
  });
  it('barre de Claire hachurée le 11 et le 13, avec « jours du projet » ; barre sans responsable hachurée le 11 seulement ; aucune le 12', async () => {
    const html = await renderPlan();
    expect(hatch(html, 'A-1')).toEqual(['2031-03-11', '2031-03-13']);
    expect(hatch(html, 'A-2')).toEqual(['2031-03-11']);
    expect(bar(html, 'A-1')).toMatch(/title="[^"]*jours du projet/);
    expect(bar(html, 'A-1')).toMatch(/aria-label="[^"]*jours du projet/);
    expect(bar(html, 'A-2')).toMatch(/aria-label="[^"]*jours du projet/);
    expect(bar(html, 'A-1')).not.toContain('12/03/2031');
    expect(bar(html, 'A-2')).not.toContain('12/03/2031');
  });
  it('copie illisible : rien de grisé, aucune hachure, phrase des jours non lus, aucune exception, aucun appel de planning.workdays', async () => {
    state = marieState(null);
    await expect(loadPlanDays(WIN)).resolves.toMatchObject({ team: null, persons: 'idle', response: null });
    const html = await renderPlan();
    expect(html).toContain(m.DAYS_UNREAD);
    expect(html).not.toContain('data-off');
    expect(html).not.toContain('timeline-off-band');
    expect(html).not.toContain('timeline-bar-off');
    expect(calls).not.toContain('planning.workdays');
  });
});

/* ------------------------------------------------------------------------------------------------ Références */
const baselineCtx = { project: { id: 'p1', name: 'Déménagement', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.3.0' }, method: { definition: phases }, items: [], openItem: () => undefined, openTab: () => undefined } as never;
const renderBaselines = () => renderToStaticMarkup(createElement(ToastProvider, null, createElement(BaselinesTab, { ctx: baselineCtx })));
/** L'onglet lit ses jours par le vrai `loadTeamCalendar` : un premier rendu donne la lecture, son résultat est rendu au second. */
const renderWithDays = async (): Promise<string> => {
  renderBaselines();
  teamCalendar = await teamFn!();
  return renderBaselines();
};
const rowOf = (html: string, field: string) => html.split(`data-field="${field}"`)[1]!.split('</tr>')[0]!;

describe('Reprise H1 — Références d’un projet emprunté : écarts comptés avec les jours portés', () => {
  beforeEach(() => {
    // Du 11 au 12 (travaillé chez Paul, fermé chez Marie) : +1 ; du 10 au 11 (fermé chez Paul) : 0.
    baselineCompare = {
      baseline: { id: 'b1', projectId: 'p1', number: 1, label: 'Initiale', changeId: null, capturedAt: '2031-03-01T10:00:00.000Z', capturedBy: 'Paul', itemCount: 1 },
      added: [], removed: [], milestones: [], milestonesCaptured: true, budgetCaptured: false, budget: null,
      changed: [{ id: 'l1', ref: 'L-1', title: 'Maquettes', changes: [{ field: 'due', label: 'Échéance', baseline: '2031-03-11', current: '2031-03-12', days: 1 }, { field: 'start', label: 'Début', baseline: '2031-03-10', current: '2031-03-11', days: 1 }] }],
    };
  });
  it('les jours sont lus pour le projet : `loadCalendarsFor(compte, projet)`', async () => {
    await renderWithDays();
    expect(loadArgs).toEqual([['compte-décidé', 'p1']]);
  });
  it('« +1 jour de travail » du 11 au 12, « 0 jour de travail » du 10 au 11, avec la phrase des jours de l’équipe', async () => {
    const html = await renderWithDays();
    expect(rowOf(html, 'due')).toContain('+1 jour de travail');
    expect(rowOf(html, 'start')).toContain('0 jour de travail');
    expect(rowOf(html, 'start')).not.toContain('+1');
    expect(html).toContain(GAPS_WORKDAYS_NOTE);
  });
  it('copie illisible : écarts en jours du calendrier, phrase des jours non lus, aucune exception', async () => {
    state = marieState(null);
    const html = await renderWithDays();
    expect(teamCalendar).toBeNull();
    expect(html).toContain(GAPS_CALENDAR_NOTE);
    expect(html).not.toMatch(/\d jours? de travail/);
    expect(rowOf(html, 'due')).toContain('+1 jour');
  });
});

/* ------------------------------------------------------------------------------------------------ F3 */
const card = (who: string | null) => ({ id: 'n1', typeKey: 'action', ref: 'A-2', title: 'Point', fields: who ? { responsable: who } : {} });
const done = (who: string | null, nextDue: string) => ({ started: true, status: 'done', next: card(who), nextDue, skipped: 0, archived: true, failures: [], run: { id: 'r1' } });
const advance = async (who: string | null, nextDue: string) => {
  outcome = done(who, nextDue);
  return (await advanceDue({ projectId: 'p1', def: simpleMethod }, 'c1', () => true))!.text;
};

describe('Reprise H1 — échéance qui se répète (F3) d’un projet emprunté : « tombe un jour non travaillé » avec les jours portés', () => {
  it('les jours sont lus pour le projet : `loadCalendarsFor(compte, projet)`', async () => {
    await advance('Claire', '2031-03-13');
    expect(loadArgs).toEqual([['compte-décidé', 'p1']]);
  });
  it('carte de Claire due le 13 : « (jours du projet) » ; carte sans responsable due le 11 : de même ; due le 12 : rien n’est ajouté', async () => {
    expect(await advance('Claire', '2031-03-13')).toBe('Occurrence rangée telle quelle. Échéance avancée au 13/03/2031. Cette date tombe un jour non travaillé (jours du projet) : elle n’est pas déplacée.');
    expect(await advance(null, '2031-03-11')).toBe('Occurrence rangée telle quelle. Échéance avancée au 11/03/2031. Cette date tombe un jour non travaillé (jours du projet) : elle n’est pas déplacée.');
    expect(await advance(null, '2031-03-12')).toBe('Occurrence rangée telle quelle. Échéance avancée au 12/03/2031.');
  });
  it('copie illisible : jours non lus, rien n’est ajouté, le message reste mot pour mot, aucune exception', async () => {
    state = marieState(null);
    expect(await advance('Claire', '2031-03-13')).toBe('Occurrence rangée telle quelle. Échéance avancée au 13/03/2031.');
    expect(await advance(null, '2031-03-12')).toBe('Occurrence rangée telle quelle. Échéance avancée au 12/03/2031.');
  });
});
