/**
 * BAO-4 étape 3 (UC-18, D-274) — feuille de la semaine tous projets, modèle d'écran et chargement : totaux **par unité** (jamais
 * additionnés entre unités), cases verrouillées jamais envoyées, saisie offerte seulement avec le droit acquis sans condition, lignes
 * dépliées par défaut, phrases fixes ; chargement : un `timesheets.week` par projet rendu par `projects.list`, copies rendues retirées,
 * projet introuvable omis sans nom ni compte, **un seul** `workcal.get` ; enregistrement projet par projet, sans personne en paramètre.
 * Le client d'API est remplacé par un faux noyau qui note chaque appel : les aides réelles (`readProjectRights`,
 * `loadCalendarsByProject`) tournent contre lui.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimesheetWeek, TimesheetWeekRow } from '../../src/core/contracts/api/timesheets';
import { READ_ONLY_ACCOUNT, READ_ONLY_PROJECT } from '../../src/renderer/features/timesheets/model';

type Handler = (params: Record<string, unknown>) => unknown;
const noyau: { calls: [string, unknown][]; handlers: Record<string, Handler> } = { calls: [], handlers: {} };

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  const invoke = async (method: string, params: unknown) => {
    noyau.calls.push([method, params]);
    const h = noyau.handlers[method];
    if (!h) throw new real.ApiError('INTERNAL', `Appel inattendu : ${method}`);
    return h((params ?? {}) as Record<string, unknown>);
  };
  return { ...real, call: (method: string, params?: unknown) => invoke(method, params), callFor: (_account: unknown, method: string, params?: unknown) => invoke(method, params) };
});

const { ApiError } = await import('../../src/renderer/api/client');
const {
  WEEK_ALL_NOTE,
  WEEK_ALL_OPEN,
  draftsAfterSave,
  failedText,
  groupRows,
  loadWeekAll,
  notTrackedText,
  noteRemovals,
  projectChanges,
  saveWeekAll,
  somethingToSay,
  unitTotals,
  unitTotalsText,
} = await import('../../src/renderer/features/timesheets/week-all');
type ProjectWeek = import('../../src/renderer/features/timesheets/week-all').ProjectWeek;
type WeekAll = import('../../src/renderer/features/timesheets/week-all').WeekAll;

const DAYS = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'];
const [MON, TUE] = DAYS as [string, string];
const ME = { id: 'p-anna', name: 'Anna' };
const row = (itemId: string, cells: [string, number, string?][] = [], more: Partial<TimesheetWeekRow> = {}): TimesheetWeekRow => ({
  itemId,
  ref: itemId.toUpperCase(),
  title: `Élément ${itemId}`,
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
  team: false,
  self: ME,
  canManage: false,
  people: [ME],
  person: ME,
  personAliases: [],
  rows,
  otherUnitEntries: 0,
  ...more,
});
const shown = (projectId: string, unit: string, rows: TimesheetWeekRow[], more: Partial<ProjectWeek> = {}, weekMore: Partial<TimesheetWeek> = {}): ProjectWeek => ({
  projectId,
  name: `Projet ${projectId}`,
  week: week(projectId, unit, rows, weekMore),
  unit,
  access: { editable: true, reason: null },
  calendars: null,
  ...more,
});
const draft = (...cells: [string, string, string][]) => new Map(cells.map(([itemId, day, text]) => [`${itemId}|${day}`, text]));

describe('BAO-4 étape 3 : totaux par unité', () => {
  const hours = shown('h', 'h', [row('a', [[MON, 7], [TUE, 3.5]])]);
  const daysA = shown('j', 'j', [row('b', [[MON, 0.5]])]);
  const daysB = shown('k', 'j', [row('c', [[MON, 0.25], [TUE, 1]])]);

  it('un projet en « h » et deux en « j » : deux totaux du jour, jamais additionnés entre unités ; même unité : additionnés', () => {
    const all = [hours, daysA, daysB];
    expect(unitTotals(all, new Map(), MON)).toEqual([{ unit: 'h', total: 7 }, { unit: 'j', total: 0.75 }]);
    expect(unitTotalsText(unitTotals(all, new Map(), MON))).toBe('7 h · 0,75 j');
    expect(unitTotalsText(unitTotals(all, new Map()))).toBe('10,5 h · 1,75 j');
    expect(unitTotalsText(unitTotals([hours, daysA], new Map(), MON))).toBe('7 h · 0,5 j');
    expect(unitTotalsText(unitTotals([], new Map(), MON))).toBe('—');
  });

  it('la saisie en cours compte dans le total de son projet seulement ; une unité à zéro reste dite', () => {
    const drafts = new Map([['j', draft(['b', TUE, '2'])]]);
    expect(unitTotalsText(unitTotals([hours, daysA], drafts, TUE))).toBe('3,5 h · 2 j');
    expect(unitTotalsText(unitTotals([hours, daysA], new Map(), DAYS[4]))).toBe('0 h · 0 j');
  });

  it('un temps d’une autre unité n’est pas rendu par le serveur (`otherUnitEntries`) : il n’entre dans aucun total', () => {
    const migrated = shown('m', 'j', [row('d', [[MON, 1]])], {}, { otherUnitEntries: 2 });
    expect(unitTotals([migrated], new Map())).toEqual([{ unit: 'j', total: 1 }]);
  });
});

describe('BAO-4 étape 3 : cases à enregistrer d’un projet', () => {
  const locks = { mode: 'visa' as const, period: 'week' as const, locks: [{ day: MON, approvedAt: '2026-11-23T09:00:00.000Z', approvedBy: 'Rémi' }], refusals: [] };

  it('un jour verrouillé par un visa n’est jamais envoyé, même tapé ; les autres jours le sont', () => {
    const p = shown('a', 'j', [row('x', [[MON, 1]])], {}, { review: locks });
    expect(projectChanges(p, draft(['x', MON, '3'], ['x', TUE, '2'])).entries).toEqual([{ itemId: 'x', day: TUE, quantity: 2 }]);
  });

  it('projet en lecture seule : rien n’est envoyé', () => {
    const p = shown('a', 'j', [row('x')], { access: { editable: false, reason: READ_ONLY_ACCOUNT } });
    expect(projectChanges(p, draft(['x', TUE, '2'])).entries).toEqual([]);
  });

  it('aucune note n’est envoyée (note absente = inchangée) ; vider une case qui porte une note est signalé avant l’envoi', () => {
    const p = shown('a', 'j', [row('x', [[MON, 1, 'Atelier'], [TUE, 2]])]);
    const changes = projectChanges(p, draft(['x', MON, ''], ['x', TUE, '']));
    expect(changes.entries).toEqual([{ itemId: 'x', day: MON, quantity: null }, { itemId: 'x', day: TUE, quantity: null }]);
    expect(changes.entries.every((e) => !('note' in e))).toBe(true);
    expect(noteRemovals(p, changes)).toEqual([{ ref: 'X', title: 'Élément x', day: MON }]);
    expect(noteRemovals(p, projectChanges(p, draft(['x', MON, '3'])))).toEqual([]);
  });
});

describe('BAO-4 étape 3 : lignes dépliées par défaut', () => {
  it('dépliées : la personne est en charge, ou la ligne porte déjà un temps de la semaine ; le reste dans « Autres éléments » ; terminés et annulés sans temps à part', () => {
    const rows = [
      row('a', [], { inCharge: true }),
      row('b', [[MON, 1]]),
      row('c'),
      row('d', [], { status: 'done', inCharge: true }),
      row('e', [[TUE, 2]], { status: 'cancelled' }),
      row('f', [], { status: 'done' }),
    ];
    const g = groupRows(rows);
    expect(g.shown.map((r) => r.itemId)).toEqual(['a', 'b', 'e']);
    expect(g.others.map((r) => r.itemId)).toEqual(['c']);
    expect(g.closed.map((r) => r.itemId)).toEqual(['d', 'f']);
  });
});

describe('BAO-4 étape 3 : phrases', () => {
  it('phrase fixe (R3-6), bouton, projets sans suivi des temps, projets non lus', () => {
    expect(WEEK_ALL_NOTE).toBe('Seuls vos temps saisis sur ce poste, dans les projets que vous pouvez lire, sont montrés.');
    expect(WEEK_ALL_OPEN).toBe('Saisir mes temps de la semaine');
    expect(notTrackedText(0)).toBeNull();
    expect(notTrackedText(1)).toBe('1 projet ne suit pas les temps (sa méthode ne configure pas la charge).');
    expect(notTrackedText(3)).toBe('3 projets ne suivent pas les temps (leur méthode ne configure pas la charge).');
    expect(failedText(0)).toBeNull();
    expect(failedText(1)).toBe('1 projet n’a pas pu être lu (erreur).');
    expect(failedText(2)).toBe('2 projets n’ont pas pu être lus (erreur).');
  });
});

/* ------------------------------------------------------------------ chargement et enregistrement, contre le faux noyau */

interface Listed {
  id: string;
  name: string;
  status: 'active';
  handedBack?: { to: string | null; at: string };
}
const project = (id: string, more: Partial<Listed> = {}): Listed => ({ id, name: `Projet ${id}`, status: 'active', ...more });

function backend(opts: { team?: boolean; projects: Listed[]; weeks: Record<string, TimesheetWeek | Error>; capabilities?: Record<string, string> }) {
  noyau.calls = [];
  noyau.handlers = {
    'access.status': () => (opts.team ? { team: true, currentAccount: { id: 'compte-anna', name: 'Anna' } } : { team: false, currentAccount: null }),
    'access.myPermissions': (p) => ({ account: { id: 'compte-anna' }, capabilities: [{ method: 'timesheets.set', decision: opts.capabilities?.[(p.projectId as string | undefined) ?? 'espace'] ?? 'denied' }] }),
    'projects.list': () => opts.projects,
    'timesheets.week': (p) => {
      const w = opts.weeks[p.projectId as string];
      if (w === undefined) throw new ApiError('INTERNAL', 'Semaine non prévue par l’essai.');
      if (w instanceof Error) throw w;
      return w;
    },
    'workcal.get': () => ({ team: { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] }, people: [], carried: [] }),
  };
}
const count = (method: string) => noyau.calls.filter(([m]) => m === method).length;

beforeEach(() => {
  noyau.calls = [];
  noyau.handlers = {};
});

describe('BAO-4 étape 3 : chargement de la semaine tous projets', () => {
  it('trois projets : un `timesheets.week` par projet, **un seul** `workcal.get`, aucun autre appel du module des temps', async () => {
    backend({ projects: [project('a'), project('b'), project('c')], weeks: { a: week('a', 'h', [row('x', [[MON, 7]])]), b: week('b', 'j', [row('y')]), c: week('c', 'j', [row('z')]) } });
    const data = await loadWeekAll(MON);
    expect(data.projects.map((p) => [p.projectId, p.name, p.unit])).toEqual([['a', 'Projet a', 'h'], ['b', 'Projet b', 'j'], ['c', 'Projet c', 'j']]);
    expect(count('timesheets.week')).toBe(3);
    expect(count('workcal.get')).toBe(1);
    expect(noyau.calls.filter(([m]) => m === 'projects.list')).toEqual([['projects.list', { status: ['active'] }]]);
    expect(noyau.calls.filter(([m]) => m === 'timesheets.week').map(([, p]) => p)).toEqual(['a', 'b', 'c'].map((projectId) => ({ projectId, weekOf: MON })));
    expect([...new Set(noyau.calls.map(([m]) => m))].sort()).toEqual(['access.status', 'projects.list', 'timesheets.week', 'workcal.get']);
    expect(data.self).toEqual(ME);
    expect(data.days).toEqual(DAYS);
  });

  it('copie rendue : retirée avant toute lecture ; projet introuvable entre les deux appels : omis sans nom ni compte ; autre erreur : comptée, sans détail ; méthode sans charge : comptée', async () => {
    backend({
      projects: [project('a'), project('rendu', { handedBack: { to: 'Paul', at: '2026-11-01T09:00:00.000Z' } }), project('perdu'), project('casse'), project('sans')],
      weeks: {
        a: week('a', 'j', [row('x', [[MON, 1]])]),
        perdu: new ApiError('NOT_FOUND', 'Projet introuvable, ou que vous ne lisez pas.'),
        casse: new ApiError('INTERNAL', 'Erreur interne du projet casse.'),
        sans: week('sans', 'j', [], { configured: false, unit: null }),
      },
    });
    const data = await loadWeekAll(MON);
    expect(data.projects.map((p) => p.projectId)).toEqual(['a']);
    expect(noyau.calls.filter(([m]) => m === 'timesheets.week').map(([, p]) => (p as { projectId: string }).projectId).sort()).toEqual(['a', 'casse', 'perdu', 'sans']);
    expect({ notTracked: data.notTracked, failed: data.failed }).toEqual({ notTracked: 1, failed: 1 });
    const text = JSON.stringify(data);
    for (const hidden of ['perdu', 'casse', 'rendu', 'Erreur interne']) expect(text, hidden).not.toContain(hidden);
    expect(unitTotalsText(unitTotals(data.projects, new Map()))).toBe('1 j');
  });

  it('équipe : saisie offerte seulement avec le droit acquis sans condition dans le projet (`partial` = non) ; lecture seule avec sa raison', async () => {
    backend({
      team: true,
      projects: [project('oui'), project('partiel'), project('non')],
      weeks: { oui: week('oui', 'j', [row('x')], { team: true }), partiel: week('partiel', 'j', [row('y')], { team: true }), non: week('non', 'j', [row('z')], { team: true }) },
      capabilities: { espace: 'denied', oui: 'granted', partiel: 'partial', non: 'denied' },
    });
    const data = await loadWeekAll(MON);
    expect(data.projects.map((p) => [p.projectId, p.access.editable, p.access.reason])).toEqual([
      ['non', false, READ_ONLY_ACCOUNT],
      ['oui', true, null],
      ['partiel', false, READ_ONLY_ACCOUNT],
    ]);
    expect(data.team).toBe(true);
    expect(count('workcal.get')).toBe(1);
    // Aucune écriture « pour voir », aucune lecture hors de la liste de la fiche.
    expect([...new Set(noyau.calls.map(([m]) => m))].sort()).toEqual(['access.myPermissions', 'access.status', 'projects.list', 'timesheets.week', 'workcal.get']);
  });

  it('ordre de lecture stable : les projets sont rangés par nom, quel que soit l’ordre de `projects.list`', async () => {
    backend({ projects: [project('c', { name: 'Zeta' }), project('a', { name: 'alpha' }), project('b', { name: 'Beta' })], weeks: { a: week('a', 'j', [row('x')]), b: week('b', 'h', [row('y')]), c: week('c', 'j', [row('z')]) } });
    expect((await loadWeekAll(MON)).projects.map((p) => p.name)).toEqual(['alpha', 'Beta', 'Zeta']);
  });

  it('aucun projet rendu : aucun `workcal.get` ; rien à dire', async () => {
    backend({ projects: [project('sans')], weeks: { sans: week('sans', 'j', [], { configured: false, unit: null }) } });
    const data = await loadWeekAll(MON);
    expect(data.projects).toEqual([]);
    expect(count('workcal.get')).toBe(0);
    expect(somethingToSay(data)).toBe(false);
  });
});

describe('BAO-4 étape 3 : rien à dire', () => {
  const base = (projects: ProjectWeek[], more: Partial<WeekAll> = {}): WeekAll => ({ account: undefined, days: DAYS, team: true, self: ME, projects, notTracked: 0, failed: 0, ...more });
  const readOnly = { access: { editable: false, reason: READ_ONLY_ACCOUNT } };
  it('aucun droit de saisir nulle part et aucun temps de la semaine : rien ; un temps de la semaine, ou un droit : le panneau est rendu', () => {
    expect(somethingToSay(base([shown('a', 'j', [row('x')], readOnly)]))).toBe(false);
    expect(somethingToSay(base([shown('a', 'j', [row('x', [[MON, 1]])], readOnly)]))).toBe(true);
    expect(somethingToSay(base([shown('a', 'j', [row('x')])]))).toBe(true);
    expect(somethingToSay(base([], { notTracked: 4 }))).toBe(false);
    expect(somethingToSay(base([], { failed: 1 }))).toBe(true);
  });
  it('projet qui ne se modifie plus : raison du projet', () => {
    expect(READ_ONLY_PROJECT).toContain('ne se modifie plus');
  });
});

describe('BAO-4 étape 3 : enregistrer la semaine, projet par projet', () => {
  const data = (): WeekAll => ({
    account: 'compte-anna',
    days: DAYS,
    team: true,
    self: ME,
    projects: [shown('a', 'h', [row('x')]), shown('b', 'j', [row('y')]), shown('c', 'j', [row('z')]), shown('d', 'j', [row('w')])],
    notTracked: 0,
    failed: 0,
  });
  const drafts = () => new Map([['a', draft(['x', MON, '7'])], ['b', draft(['y', MON, '0,5'])], ['c', draft(['z', TUE, '1'])]]);

  it('un `timesheets.set` par projet changé, avec les seules cases changées et la garde `expectedPersonId` : jamais `setFor`, jamais de personne', async () => {
    noyau.handlers = { 'timesheets.set': (p) => ({ written: (p.entries as unknown[]).length, removed: 0 }) };
    const results = await saveWeekAll(data(), drafts());
    expect(noyau.calls).toEqual([
      ['timesheets.set', { projectId: 'a', entries: [{ itemId: 'x', day: MON, quantity: 7 }], expectedPersonId: ME.id }],
      ['timesheets.set', { projectId: 'b', entries: [{ itemId: 'y', day: MON, quantity: 0.5 }], expectedPersonId: ME.id }],
      ['timesheets.set', { projectId: 'c', entries: [{ itemId: 'z', day: TUE, quantity: 1 }], expectedPersonId: ME.id }],
    ]);
    for (const [, params] of noyau.calls) expect(Object.keys(params as object).sort()).toEqual(['entries', 'expectedPersonId', 'projectId']);
    expect(results.map((r) => [r.projectId, r.ok])).toEqual([['a', true], ['b', true], ['c', true]]);
    expect(draftsAfterSave(drafts(), results).size).toBe(0);
  });

  it('échec d’un projet : les autres sont enregistrés quand même, le message du serveur est gardé, seul le brouillon du projet en échec reste', async () => {
    noyau.handlers = {
      'timesheets.set': (p) => {
        if (p.projectId === 'b') throw new ApiError('FORBIDDEN', 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.');
        return { written: 1, removed: 0 };
      },
    };
    const results = await saveWeekAll(data(), drafts());
    expect(noyau.calls.map(([, p]) => (p as { projectId: string }).projectId)).toEqual(['a', 'b', 'c']);
    expect(results).toEqual([
      { projectId: 'a', name: 'Projet a', ok: true, cells: 1 },
      { projectId: 'b', name: 'Projet b', ok: false, message: 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.' },
      { projectId: 'c', name: 'Projet c', ok: true, cells: 1 },
    ]);
    const kept = draftsAfterSave(drafts(), results);
    expect([...kept.keys()]).toEqual(['b']);
    expect(kept.get('b')).toEqual(draft(['y', MON, '0,5']));
  });

  it('sans personne rattachée : rien n’est envoyé', async () => {
    noyau.handlers = { 'timesheets.set': () => ({ written: 1, removed: 0 }) };
    expect(await saveWeekAll({ ...data(), self: null }, drafts())).toEqual([]);
    expect(noyau.calls).toEqual([]);
  });
});
