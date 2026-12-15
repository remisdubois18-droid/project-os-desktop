/**
 * BAO-4 étape 3 (UC-18, D-274) — panneau « semaine de tous vos projets » : garde de route (R3-1, R3-2) et rendu statique de la grille.
 * Hors de « Mon travail », ou sans `NavigationContext`, le panneau ne rend **rien** et n'appelle **rien** : le composant intérieur (le seul
 * qui charge) n'est jamais monté, aucun chargement (`useQuery`) ni appel d'API n'est fait par le composant extérieur. Le chargeur et le
 * client d'API sont remplacés par des témoins qui notent tout appel.
 */
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimesheetWeek, TimesheetWeekRow } from '../../src/core/contracts/api/timesheets';
import { NavigationContext, type Route } from '../../src/renderer/shell/navigation';

const witness = { inner: 0, queries: 0, calls: [] as string[] };

vi.mock('../../src/renderer/features/timesheets/WeekAllLoader', () => ({
  WeekAllLoader: () => {
    witness.inner += 1;
    return createElement('p', { 'data-temoin': 'interieur' }, 'chargeur monté');
  },
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => {
    witness.queries += 1;
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => {
  const note = async (...args: unknown[]) => {
    witness.calls.push(String(typeof args[0] === 'string' ? args[0] : args[1]));
    return {};
  };
  return { ...(await orig<object>()), call: note, callFor: note };
});

const { WeekAllProjectsPanel } = await import('../../src/renderer/features/timesheets/WeekAllProjects');
const { timesheetsFeature } = await import('../../src/renderer/features/timesheets');
const { WeekAllView } = await import('../../src/renderer/features/timesheets/WeekAllView');
const { READ_ONLY_ACCOUNT } = await import('../../src/renderer/features/timesheets/model');
type ProjectWeek = import('../../src/renderer/features/timesheets/week-all').ProjectWeek;
type WeekAll = import('../../src/renderer/features/timesheets/week-all').WeekAll;

const ctx = { placement: 'workspace' as const, projectId: null, openItem: () => undefined };
const within = (route: Route | null, node: ReactNode) => renderToStaticMarkup(route === null ? node : createElement(NavigationContext.Provider, { value: { route, navigate: () => undefined } }, node));
const panel = (route: Route | null) => within(route, createElement(WeekAllProjectsPanel, { ctx }));

beforeEach(() => {
  witness.inner = 0;
  witness.queries = 0;
  witness.calls = [];
});

describe('BAO-4 étape 3 : garde de route du panneau', () => {
  it('déclaré par le module des temps, à l’emplacement `workspace` seulement', () => {
    expect(timesheetsFeature.modulePanels?.map((p) => [p.key, p.placements])).toEqual([['timesheets-week-all', ['workspace']]]);
  });

  it('sur « Mon travail » : le composant intérieur est monté, une fois', () => {
    expect(panel({ kind: 'my-work' })).toContain('data-temoin="interieur"');
    expect(witness.inner).toBe(1);
  });

  it('sur « Projets », un projet, les réunions, une rubrique : rien de rendu, composant intérieur jamais monté, aucun chargement, aucun appel', () => {
    for (const route of [{ kind: 'projects' }, { kind: 'project', projectId: 'p' }, { kind: 'meetings' }, { kind: 'section', key: 'x' }, { kind: 'project-choice' }, { kind: 'help' }] as Route[]) {
      expect(panel(route), route.kind).toBe('');
    }
    expect(witness).toEqual({ inner: 0, queries: 0, calls: [] });
  });

  it('sans `NavigationContext` : rien de rendu, aucune erreur levée, aucun chargement, aucun appel', () => {
    expect(panel(null)).toBe('');
    expect(witness).toEqual({ inner: 0, queries: 0, calls: [] });
  });

  it('rendu par la déclaration du module (comme l’hôte le fait) hors de « Mon travail » : rien', () => {
    const declared = timesheetsFeature.modulePanels![0]!;
    expect(within({ kind: 'projects' }, declared.render(ctx))).toBe('');
    expect(witness).toEqual({ inner: 0, queries: 0, calls: [] });
  });
});

/* ------------------------------------------------------------------ rendu statique de la grille */

const DAYS = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'];
const [MON, TUE] = DAYS as [string, string];
const ME = { id: 'p-anna', name: 'Anna' };
const row = (itemId: string, ref: string, title: string, cells: [string, number, string?][] = [], more: Partial<TimesheetWeekRow> = {}): TimesheetWeekRow => ({
  itemId,
  ref,
  title,
  typeKey: 'action',
  status: 'open',
  cells: cells.map(([day, quantity, note]) => ({ day, quantity, ...(note ? { note } : {}) })),
  ...more,
});
const week = (projectId: string, unit: string, rows: TimesheetWeekRow[], more: Partial<TimesheetWeek> = {}): TimesheetWeek => ({
  projectId,
  configured: true,
  unit,
  days: DAYS,
  team: true,
  self: ME,
  canManage: false,
  people: [ME],
  person: ME,
  personAliases: [],
  rows,
  otherUnitEntries: 0,
  ...more,
});
const shown = (projectId: string, name: string, unit: string, rows: TimesheetWeekRow[], more: Partial<ProjectWeek> = {}, weekMore: Partial<TimesheetWeek> = {}): ProjectWeek => ({
  projectId,
  name,
  week: week(projectId, unit, rows, weekMore),
  unit,
  access: { editable: true, reason: null },
  calendars: null,
  ...more,
});
const all = (projects: ProjectWeek[], more: Partial<WeekAll> = {}): WeekAll => ({ account: 'compte-anna', days: DAYS, team: true, self: ME, projects, notTracked: 0, failed: 0, ...more });
const noop = () => undefined;
const view = (data: WeekAll, more: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(WeekAllView, {
      ids: 't',
      data,
      drafts: new Map(),
      open: true,
      busy: false,
      report: null,
      onToggle: noop,
      onWeek: noop,
      onType: noop,
      onSave: noop,
      onCancel: noop,
      onOpenItem: noop,
      ...more,
    }),
  );

const alpha = () =>
  shown(
    'a',
    'Alpha',
    'h',
    [row('a1', 'A-1', 'Migration', [[MON, 7, 'Atelier du matin']], { inCharge: true }), row('a2', 'A-2', 'Recette'), row('a3', 'A-3', 'Bilan', [], { status: 'done' })],
    {},
    { review: { mode: 'visa', period: 'week', locks: [{ day: TUE, approvedAt: '2026-11-23T09:00:00.000Z', approvedBy: 'Rémi' }], refusals: [{ start: '2026-11-09', end: '2026-11-15', reason: 'Total à revoir', refusedAt: '2026-11-16T08:00:00.000Z' }] } },
  );
const beta = () => shown('b', 'Beta', 'j', [row('b1', 'B-1', 'Cadrage', [[MON, 0.5]])], { access: { editable: false, reason: READ_ONLY_ACCOUNT } });

describe('BAO-4 étape 3 : panneau replié', () => {
  it('une ligne de totaux par unité, la phrase fixe, le bouton « Saisir mes temps de la semaine » ; aucune grille', () => {
    const html = view(all([alpha(), beta()]), { open: false });
    expect(html).toContain('Seuls vos temps saisis sur ce poste, dans les projets que vous pouvez lire, sont montrés.');
    expect(html).toContain('Saisir mes temps de la semaine');
    expect(html).toMatch(/data-timesheets="tous-total-semaine"[^>]*>7 h · 0,5 j</);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('<table');
    expect(html).not.toContain('Migration');
  });

  it('rien à dire (aucun droit de saisir, aucun temps de la semaine) : rien n’est rendu', () => {
    const quiet = shown('b', 'Beta', 'j', [row('b1', 'B-1', 'Cadrage')], { access: { editable: false, reason: READ_ONLY_ACCOUNT } });
    expect(view(all([quiet]), { open: false })).toBe('');
    expect(view(all([], { notTracked: 2 }), { open: false })).toBe('');
  });
});

describe('BAO-4 étape 3 : grille dépliée', () => {
  it('lignes groupées par projet, en-têtes de colonnes et de lignes, groupe nommé par le projet ; totaux du jour par unité', () => {
    const html = view(all([alpha(), beta()], { notTracked: 2, failed: 1 }));
    expect(html).toContain('<caption>');
    expect(html.match(/<th scope="col"/g)?.length).toBe(9);
    expect(html).toMatch(/<tbody[^>]*data-project="a"[^>]*aria-label="Alpha, temps en h"/);
    expect(html).toMatch(/<tbody[^>]*data-project="b"[^>]*aria-label="Beta, temps en j"/);
    expect(html).toMatch(/<th[^>]*scope="rowgroup"[^>]*>.*Alpha/);
    expect(html).toContain('aria-label="Alpha, A-1 Migration, lundi 16 novembre, temps en h, avec une note"');
    expect(html).toMatch(/data-timesheets="tous-total-jour" data-day="2026-11-16"[^>]*>7 h · 0,5 j</);
    expect(html).toMatch(/data-timesheets="tous-total-jour" data-day="2026-11-17"[^>]*>0 h · 0 j</);
    expect(html).toMatch(/data-timesheets="tous-total-projet" data-project="a"[^>]*>7 h</);
    expect(html).toMatch(/data-timesheets="tous-total-projet" data-project="b"[^>]*>0,5 j</);
    expect(html).toContain('2 projets ne suivent pas les temps (leur méthode ne configure pas la charge).');
    expect(html).toContain('1 projet n’a pas pu être lu (erreur).');
    expect(html).toContain('aria-expanded="true"');
  });

  it('dépliage par défaut : en charge ou déjà un temps ; « Autres éléments (1) » et « Terminés et annulés (1) » repliés', () => {
    const html = view(all([alpha()]));
    expect(html).toContain('A-1 Migration, lundi 16 novembre');
    expect(html).not.toContain('A-2 Recette, lundi 16 novembre');
    expect(html).not.toContain('A-3 Bilan');
    expect(html).toContain('Autres éléments (1)');
    expect(html).toContain('Terminés et annulés (1)');
  });

  it('jour visé : cases désactivées, phrase du verrou ; période refusée : motif rendu ; note existante signalée, jamais de champ de note', () => {
    const html = view(all([alpha()]));
    const cell = (day: string) => html.match(new RegExp(`<input[^>]*aria-label="Alpha, A-1 Migration, ${day}, temps en h[^"]*"[^>]*>`))![0];
    expect(cell('mardi 17 novembre')).toContain('disabled');
    expect(cell('lundi 16 novembre')).not.toContain('disabled');
    expect(html).toContain('Jours verrouillés : mardi 17 novembre');
    expect(html).toContain('Vos temps du 09/11/2026 au 15/11/2026 ont été refusés : « Total à revoir ».');
    expect(html).toContain('Atelier du matin');
    expect(html).not.toContain('<textarea');
    expect(html).not.toMatch(/Viser|Retirer le visa|Refuser/);
  });

  it('projet en lecture seule : cases désactivées et raison dite ; aucun projet modifiable : pas de bouton « Enregistrer la semaine »', () => {
    const html = view(all([alpha(), beta()]));
    expect(html.match(/<input[^>]*aria-label="Beta, B-1 Cadrage, lundi 16 novembre, temps en j"[^>]*>/)![0]).toContain('disabled');
    expect(html).toContain(READ_ONLY_ACCOUNT);
    expect(html).toContain('Enregistrer la semaine');
    expect(view(all([beta()]))).not.toContain('Enregistrer la semaine');
  });

  it('jour non travaillé : un temps y est permis et signalé, avec les jours de travail du projet ; jours non lus : rien de signalé', () => {
    const saturday = DAYS[5]!;
    const rows = [row('b1', 'B-1', 'Cadrage', [[saturday, 1], [MON, 1]], { inCharge: true })];
    const read = view(all([shown('b', 'Beta', 'j', rows, { calendars: { team: null, people: [], project: null } })]));
    expect(read).toContain('data-timesheets="tous-jour-non-travaille"');
    expect(read).toContain('Le samedi 21 novembre n’est pas un jour travaillé de Anna');
    expect(read).not.toContain('Le lundi 16 novembre n’est pas un jour travaillé');
    expect(read.match(/<input[^>]*aria-label="Beta, B-1 Cadrage, samedi 21 novembre, temps en j"[^>]*>/)![0]).not.toContain('disabled');
    expect(view(all([shown('b', 'Beta', 'j', rows)]))).not.toContain('tous-jour-non-travaille');
  });

  it('compte sans personne rattachée, saisie possible quelque part : une phrase, aucune grille', () => {
    const noSelf = (p: ProjectWeek): ProjectWeek => ({ ...p, week: { ...p.week, self: null, person: null, people: [] } });
    const html = view(all([noSelf(alpha()), noSelf(beta())], { self: null }));
    expect(html).not.toContain('<table');
    expect(html.match(/rattaché à aucune personne/g)?.length).toBe(1);
    expect(html).not.toContain('Enregistrer la semaine');
  });

  it('compte rendu après l’enregistrement : projets enregistrés, projets en échec avec le message du serveur', () => {
    const html = view(all([alpha(), beta()]), { report: [{ projectId: 'a', name: 'Alpha', ok: true, cells: 2 }, { projectId: 'b', name: 'Beta', ok: false, message: 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.' }] });
    expect(html).toContain('Enregistré : Alpha (2 cases).');
    expect(html).toContain('Non enregistré : Beta — Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.');
    expect(html).toContain('sa saisie est gardée à l’écran');
  });
});
