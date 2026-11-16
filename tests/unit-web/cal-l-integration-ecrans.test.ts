/**
 * Intégration de CAL-l après sa relance 2 (g30) — défauts « q2-q4-1 » et « textes-essais-1 » de la revue adverse (mineurs, même cause).
 *
 * « Créer aussi les cartes manquées » quand les jours de travail ne sont pas lus AU CLIC (compte qui ne lit pas les jours de la personne — D-184 QL-4 :
 * « Il ne la crée pas, il le dit » —, ou jours devenus illisibles depuis l'ouverture) : `createMissed` sautait la répétition « jours de travail » sans un mot,
 * et le bandeau affichait la phrase vide « 0 carte manquée a été créée : . ».
 * Attendu : la répétition sautée est dite avec la phrase du plan d'ouverture (`unreadPeopleCard`, `unreadDaysCard`) ; aucune ligne du bandeau ne finit par
 * « : . » ; quand rien n'est créé et que tout est dit par ailleurs, aucune phrase de création vide.
 *
 * Deux niveaux, sur les vrais modules :
 *  1. fonctions pures : `createMissed` (`call` injecté) puis `missedLinesOf` ;
 *  2. le VRAI crochet `useOpenRepeats` (ouverture, puis clic sur « Créer aussi les cartes manquées »), avec le vrai client (`api/client`), les vraies lectures
 *     (`readOpenRights`, `readButtonContext`, `readScreenScope`, `loadDueDays`) ; seuls les crochets React sont tenus à la main (technique de
 *     `cal-cadence-ecrans`, relance 1, R12 : ni jsdom ni testing-library dans le dépôt) et le pont `window.projectOs` est un serveur simulé en mémoire.
 * Horloge injectée : vendredi 7 août 2026, 10 h à Paris (`TZ=Europe/Paris`). Dates écrites en dur ; apostrophe ’ (U+2019) dans chaque phrase attendue.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardRepeatRecord } from '../../src/core/contracts/api/automations';
import type { DueDaysOf } from '../../src/core/domain/automation-steps';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { resetExpectedAccount } from '../../src/renderer/api/client';
import { createMissed, type OpenMissed } from '../../src/renderer/features/projects/views/automation-open';
import { missedCreated } from '../../src/renderer/features/projects/views/automation-repeat-messages';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { missedLinesOf, resetOpenedForTests, useOpenRepeats, type OpenRepeatsUi } from '../../src/renderer/features/projects/views/use-open-repeats';

/** Crochets React tenus à la main : le crochet est APPELÉ comme une fonction, son état vit dans `fake.slots`, ses effets sont joués après le rendu (au montage, puis quand leurs dépendances changent). */
const fake = vi.hoisted(() => {
  type Slot = { has: boolean; value: unknown; deps?: readonly unknown[] | undefined };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    slots: [] as Slot[],
    i: 0,
    effects: [] as (() => unknown)[],
    slot(): Slot {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      return s;
    },
    useState(init: unknown): [unknown, (v: unknown) => void] {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        const cell: [unknown] = [typeof init === 'function' ? (init as () => unknown)() : init];
        s.value = [cell, (v: unknown) => void (cell[0] = typeof v === 'function' ? (v as (p: unknown) => unknown)(cell[0]) : v)];
      }
      const [cell, setter] = s.value as [[unknown], (v: unknown) => void];
      return [cell[0], setter];
    },
    useRef(init: unknown) {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        s.value = { current: init };
      }
      return s.value;
    },
    useMemo(make: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.value = make();
        s.deps = deps;
      }
      return s.value;
    },
    useCallback(fn: unknown, deps?: readonly unknown[]) {
      return f.useMemo(() => fn, deps);
    },
    useEffect(fn: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.deps = deps;
        f.effects.push(fn);
      }
    },
  };
  return f;
});

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  return { ...real, useState: fake.useState, useRef: fake.useRef, useMemo: fake.useMemo, useCallback: fake.useCallback, useEffect: fake.useEffect };
});

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const T_POINT = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const T_REVUE = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a3c';
/** Répétition « Point » : tous les 2 jours de travail depuis le lundi 3 août 2026 (03, 05, 07). */
const C_POINT = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d';
/** Répétition « Revue » : tous les 2 jours du calendrier depuis le lundi 3 août 2026 (03, 05, 07). */
const C_REVUE = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a3d';
const COL = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a30';
const TODAY = '2026-08-07';

/** Le champ du responsable n'a pas de valeur par défaut : un modèle sans responsable se compte avec les jours de l'équipe. */
const def = {
  objectTypes: [
    {
      key: 'action',
      label: 'Action',
      fields: [
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
      ],
      traits: ['action'],
      roles: { due: 'echeance', assignee: 'responsable' },
    },
  ],
  views: [],
};

const UNREAD_DAYS = 'La carte « Point » n’est pas créée : les jours de travail n’ont pas pu être lus.';
const UNREAD_CLAIRE = 'La carte « Point » se compte avec les jours de travail de Claire, que votre compte ne lit pas : elle n’est créée qu’à l’ouverture du tableau par un compte qui les lit.';
const NONE_CREATED = 'Aucune carte manquée n’a été créée.';
/** La phrase vide que la revue interdit, et toute phrase de même forme. */
const EMPTY_SENTENCE = /: \.$/;
const noEmptySentence = (lines: readonly string[]): void => {
  for (const line of lines) {
    expect(line).not.toMatch(EMPTY_SENTENCE);
    expect(line).not.toContain('0 carte manquée');
    expect(line).not.toContain("'");
  }
};

const template = (id: string, title: string, fields: Record<string, unknown> = {}) => ({ id, typeKey: 'action', title, usable: true, archivedAt: null, fields, labelNames: [], entries: [] });
const repeatOf = (over: Partial<CardRepeatRecord> = {}): CardRepeatRecord => ({
  id: C_POINT,
  viewKey: 'kanban',
  templateId: T_POINT,
  column: '',
  unit: 'workday',
  every: 2,
  firstOn: '2026-08-03',
  dueOffset: null,
  paused: false,
  archivedAt: null,
  readable: true,
  lastOn: null,
  ...over,
});

/* ================================================================================================ 1. Fonctions pures : createMissed puis missedLinesOf */

describe('g30 (q2-q4-1, textes-essais-1) — createMissed dit la répétition « jours de travail » qu’il saute faute de jours lus', () => {
  const rights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
  const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] });
  const readDays: DueDaysOf = () => ({ ok: true, calendar: team, origin: 'jours de l’équipe' });
  /** Le compte de Basile ne lit pas les jours des autres personnes (droit `workcal.people` refusé) : ceux de l'équipe et les siens seulement. */
  const limitedDays = dueDaysFrom({ calendars: { team: null, people: [], project: null } as never, readsPeople: false, me: 'Basile' }, TODAY);
  /** Ce que rend `loadDueDays` quand la lecture des jours échoue ou est refusée. */
  const unreadDays = dueDaysFrom(null, TODAY);
  const ctxOf = (dueDays: DueDaysOf | undefined, pointFields: Record<string, unknown> = {}) =>
    ({
      projectId: P,
      viewKey: 'kanban',
      def,
      me: 'Basile',
      intakeId: COL,
      columns: [{ id: COL, label: 'À faire', archived: false }],
      placements: new Map(),
      archivedCards: new Set(),
      doneIds: new Set(),
      items: [],
      labels: [],
      assignments: [],
      templates: [template(T_POINT, 'Point', pointFields), template(T_REVUE, 'Revue')],
      ...(dueDays ? { dueDays } : {}),
    }) as never;
  /** Serveur minimal : chaque date réclamée donne sa carte. */
  const server = () => {
    const seen: string[] = [];
    let n = 0;
    const call = async (m: string, params: unknown): Promise<unknown> => {
      const p = params as Record<string, unknown>;
      seen.push(m);
      switch (m) {
        case 'automation.beginRun':
          return { id: `run-${(n += 1)}`, occurrenceOn: p.occurrenceOn, status: 'running' };
        case 'items.create':
          return { id: `item-${(n += 1)}`, rev: 1, projectId: p.projectId, typeKey: p.typeKey, title: p.title, fields: p.fields };
        case 'automation.finishRun':
          return { id: p.runId, status: p.status };
        default:
          throw new Error(`appel inattendu : ${m}`);
      }
    };
    return { seen, call };
  };
  /** Au clic, la répétition est relue : la carte du 07 a été faite à l'ouverture, les dates des 03 et 05 sont celles du bandeau. */
  const point = repeatOf({ lastOn: TODAY });
  const missedPoint: OpenMissed = { repeatId: C_POINT, title: 'Point', dates: ['2026-08-03', '2026-08-05'], older: 0 };
  const run = async (ctx: never, repeats: CardRepeatRecord[] = [point], missed: OpenMissed[] = [missedPoint]) => {
    const s = server();
    const out = await createMissed(s.call, { ctx, repeats, today: TODAY, station: 's', rights, missed });
    return { out, begun: s.seen.filter((m) => m === 'automation.beginRun').length };
  };

  it('jours non lus (`dueDays` absent) : aucune date envoyée, la raison est dans le résultat avec la phrase entière, et le bandeau la dit [rouge attendu]', async () => {
    const { out, begun } = await run(ctxOf(undefined));
    expect(begun).toBe(0);
    expect(out.created).toEqual([]);
    expect(out.failures).toEqual([]);
    expect(out.notApplicable).toEqual([{ repeatId: C_POINT, title: 'Point', why: UNREAD_DAYS, said: true }]);
    expect(missedLinesOf(out)).toEqual([UNREAD_DAYS]);
    noEmptySentence(missedLinesOf(out));
  });

  it('jours devenus illisibles (ce que rend `loadDueDays` sur un échec de lecture) : même phrase, rien d’envoyé [rouge attendu]', async () => {
    const { out, begun } = await run(ctxOf(unreadDays));
    expect(begun).toBe(0);
    expect(out.created).toEqual([]);
    expect(missedLinesOf(out)).toEqual([UNREAD_DAYS]);
    noEmptySentence(missedLinesOf(out));
  });

  it('une lecture des jours qui lève : même phrase, rien d’envoyé, jamais d’exception [rouge attendu]', async () => {
    const throwing: DueDaysOf = () => {
      throw new Error('lecture impossible');
    };
    const { out, begun } = await run(ctxOf(throwing));
    expect(begun).toBe(0);
    expect(missedLinesOf(out)).toEqual([UNREAD_DAYS]);
  });

  it('QL-4, compte qui ne lit pas les jours de Claire (responsable du modèle) : rien d’envoyé, la personne est nommée, jamais « jours de l’équipe » [rouge attendu]', async () => {
    const { out, begun } = await run(ctxOf(limitedDays, { responsable: 'Claire' }));
    expect(begun).toBe(0);
    expect(out.created).toEqual([]);
    expect(out.notApplicable).toEqual([{ repeatId: C_POINT, title: 'Point', why: UNREAD_CLAIRE, said: true }]);
    expect(missedLinesOf(out)).toEqual([UNREAD_CLAIRE]);
    expect(missedLinesOf(out).join('\n')).not.toContain('jours de l’équipe');
    noEmptySentence(missedLinesOf(out));
  });

  it('la répétition relue n’est plus au plan (sa première date est à venir) et les jours ne sont pas lus : rien d’envoyé, les deux raisons sont dites, jamais d’exception [rouge attendu]', async () => {
    const { out, begun } = await run(ctxOf(undefined), [repeatOf({ firstOn: '2026-08-10' })]);
    expect(begun).toBe(0);
    expect(out.failures).toEqual([]);
    expect(missedLinesOf(out)).toEqual(['Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau (Point).', UNREAD_DAYS]);
    noEmptySentence(missedLinesOf(out));
  });

  it('cas mêlé : les cartes du calendrier sont créées ET la répétition en jours de travail sautée est dite dans le même bandeau [rouge attendu]', async () => {
    const revue = repeatOf({ id: C_REVUE, templateId: T_REVUE, unit: 'day', lastOn: TODAY });
    const missedRevue: OpenMissed = { repeatId: C_REVUE, title: 'Revue', dates: ['2026-08-03', '2026-08-05'], older: 0 };
    const { out, begun } = await run(ctxOf(unreadDays), [point, revue], [missedPoint, missedRevue]);
    expect(begun).toBe(2);
    expect(out.created.map((c) => `${c.item.title}:${c.date}`)).toEqual(['Revue:2026-08-03', 'Revue:2026-08-05']);
    expect(missedLinesOf(out)).toEqual(['2 cartes manquées ont été créées : Revue, Revue.', UNREAD_DAYS]);
    noEmptySentence(missedLinesOf(out));
  });

  it('témoin : jours lus → les deux dates sont envoyées, les cartes créées, et aucune phrase « n’est pas créée » [vert avant et après]', async () => {
    const { out, begun } = await run(ctxOf(readDays));
    expect(begun).toBe(2);
    expect(out.created.map((c) => c.date)).toEqual(['2026-08-03', '2026-08-05']);
    expect(out.notApplicable).toEqual([]);
    const lines = missedLinesOf(out);
    expect(lines[0]).toBe('2 cartes manquées ont été créées : Point, Point.');
    expect(lines.join('\n')).not.toContain('n’est pas créée');
    expect(lines.join('\n')).not.toContain('que votre compte ne lit pas');
    noEmptySentence(lines);
  });

  it('témoin : le compte limité crée bien les cartes d’un modèle sans responsable (jours de l’équipe, que tout compte lit) [vert avant et après]', async () => {
    const { out, begun } = await run(ctxOf(limitedDays));
    expect(begun).toBe(2);
    expect(out.notApplicable).toEqual([]);
    expect(missedLinesOf(out)[0]).toBe('2 cartes manquées ont été créées : Point, Point.');
  });
});

describe('g30 (textes-essais-1) — la phrase des cartes manquées créées n’est jamais vide', () => {
  it('aucune carte : une phrase entière, sans « : . » [rouge attendu]', () => {
    expect(missedCreated([])).toBe(NONE_CREATED);
    noEmptySentence([missedCreated([])]);
  });
  it('témoin : une carte, plusieurs cartes, mot pour mot [vert avant et après]', () => {
    expect(missedCreated(['Point'])).toBe('1 carte manquée a été créée : Point.');
    expect(missedCreated(['Point', 'Revue'])).toBe('2 cartes manquées ont été créées : Point, Revue.');
  });
});

/* ================================================================================================ 2. Le vrai crochet : ouverture, puis clic */

type Reply = { ok: true; data: unknown } | { ok: false; error: { code: string; message: string; details: unknown } };
const ok = (data: unknown): Reply => ({ ok: true, data });
const ko = (code: string, message: string): Reply => ({ ok: false, error: { code, message, details: null } });
/** Droits du compte de Basile en équipe ; `workcal.people` (lire les jours des autres personnes) est à part. */
const GRANTED = ['automation.beginRun', 'automation.finishRun', 'automation.list', 'automation.markUndone', 'board.archiveCards', 'board.getDone', 'board.getTemplates', 'board.placeCard', 'board.restoreCards', 'board.setDone', 'checklist.add', 'comment.add', 'items.create', 'items.update', 'label.attach', 'label.detach', 'label.get', 'workcal.get'];

/** Le monde que le pont simulé rend ; il peut changer entre l'ouverture et le clic. */
const world = {
  team: false,
  readsPeople: true,
  failDays: false,
  repeats: [] as CardRepeatRecord[],
  templates: [] as ReturnType<typeof template>[],
  /** Dates qui ont déjà leur carte (« répétition|date ») : une date n'est jamais refaite. */
  done: new Set<string>(),
  calls: [] as string[],
  inflight: 0,
  n: 0,
};
const answer = (method: string, p: Record<string, unknown>): Reply => {
  switch (method) {
    case 'access.status':
      return ok(world.team ? { team: true, currentAccount: { id: 'acc-basile', name: 'Basile' } } : { team: false });
    case 'access.myPermissions':
      return ok({ account: { id: 'acc-basile', name: 'Basile', active: true }, capabilities: [...GRANTED.map((m) => ({ method: m, decision: 'granted' })), { method: 'workcal.people', decision: world.readsPeople ? 'granted' : 'denied' }] });
    case 'profile.get':
      return ok({ name: 'Basile' });
    case 'automation.list':
      return ok({ projectId: P, paused: false, buttons: [], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: world.repeats.map((r) => ({ ...r })) });
    case 'board.get':
      return ok({ columns: [{ id: COL, label: 'À faire', rank: 'a' }], placements: [] });
    case 'board.getArchive':
      return ok({ columns: [], cards: [], intakeColumnId: null });
    case 'items.list':
      return ok([]);
    case 'board.getDone':
      return ok({ done: [] });
    case 'label.get':
      return ok({ labels: [], assignments: [] });
    case 'board.getTemplates':
      return ok({ templates: world.templates.map((t) => ({ ...t })) });
    case 'workcal.get':
      return world.failDays ? ko('INTERNAL', 'Lecture des jours impossible.') : ok({ team: { source: 'default' }, people: [], self: null, project: null, withdrawn: [], holidaysConfirmed: false });
    case 'projectfile.relays':
      return ok([]);
    case 'automation.beginRun': {
      const key = `${String(p.sourceId)}|${String(p.occurrenceOn)}`;
      if (world.done.has(key)) return ko('CONFLICT', 'Cette date a déjà sa carte.');
      world.done.add(key);
      for (const r of world.repeats) if (r.id === p.sourceId && (r.lastOn === null || r.lastOn < String(p.occurrenceOn))) r.lastOn = String(p.occurrenceOn);
      return ok({ id: `run-${(world.n += 1)}`, occurrenceOn: p.occurrenceOn, status: 'running' });
    }
    case 'items.create':
      return ok({ id: `item-${(world.n += 1)}`, rev: 1, projectId: p.projectId, typeKey: p.typeKey, title: p.title, fields: p.fields });
    case 'automation.finishRun':
      return ok({ id: p.runId, status: p.status });
    default:
      return ko('INTERNAL', `appel inattendu : ${method}`);
  }
};
const invoke = async (method: string, params: unknown): Promise<Reply> => {
  world.calls.push(method);
  world.inflight += 1;
  try {
    await Promise.resolve();
    return answer(method, (params ?? {}) as Record<string, unknown>);
  } finally {
    world.inflight -= 1;
  }
};
const begun = (): number => world.calls.filter((m) => m === 'automation.beginRun').length;

/** Un rendu du crochet, puis ses effets (montage ou dépendances changées), comme React. */
const render = (): OpenRepeatsUi => {
  fake.i = 0;
  const ui = useOpenRepeats({ projectId: P, viewKey: 'kanban', def: def as never, skip: false, writable: true });
  const pending = fake.effects;
  fake.effects = [];
  for (const effect of pending) effect();
  return ui;
};
/** L'ouverture est lancée par l'effet sans être attendue : on attend que plus aucun appel ne soit en cours ni neuf, plusieurs tours de suite. */
const settle = async (): Promise<void> => {
  let quiet = 0;
  let last = -1;
  for (let turn = 0; quiet < 3; turn += 1) {
    if (turn > 500) throw new Error('l’ouverture ne se termine pas');
    await new Promise((r) => setTimeout(r, 0));
    quiet = world.inflight === 0 && world.calls.length === last ? quiet + 1 : 0;
    last = world.calls.length;
  }
};
/** Ouverture réelle du tableau : rend le bandeau d'après l'ouverture (son `createMissed` est lié à ce bandeau). */
const openBoard = async (): Promise<OpenRepeatsUi> => {
  render();
  await settle();
  return render();
};
/** Clic réel sur « Créer aussi les cartes manquées » : rend le bandeau d'après le clic. */
const clickMissed = async (ui: OpenRepeatsUi): Promise<OpenRepeatsUi> => {
  world.calls = [];
  await ui.createMissed();
  return render();
};
const linesOfNote = (ui: OpenRepeatsUi): string[] => ui.note?.lines ?? [];
const missedOf = (ui: OpenRepeatsUi) => (ui.note?.missed ?? []).map((m) => ({ repeatId: m.repeatId, dates: m.dates }));

describe('g30 (q2-q4-1, textes-essais-1) — le vrai crochet : « Créer aussi les cartes manquées » quand les jours ne sont plus lus au clic', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-08-07T10:00:00+02:00') });
    (globalThis as unknown as { window: unknown }).window = { projectOs: { platform: 'linux', invoke, on: () => () => undefined } };
    resetExpectedAccount();
    resetOpenedForTests();
    fake.slots = [];
    fake.i = 0;
    fake.effects = [];
    world.team = false;
    world.readsPeople = true;
    world.failDays = false;
    world.repeats = [repeatOf()];
    world.templates = [template(T_POINT, 'Point'), template(T_REVUE, 'Revue')];
    world.done = new Set();
    world.calls = [];
    world.inflight = 0;
    world.n = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    resetExpectedAccount();
    (globalThis as unknown as { window: unknown }).window = {};
  });

  /** Ouverture commune : la carte du 07 est créée, les 03 et 05 sont proposées. */
  const opened = async (): Promise<OpenRepeatsUi> => {
    const ui = await openBoard();
    expect(linesOfNote(ui)).toEqual([
      '1 carte a été créée à l’ouverture : Point.',
      'La date de « Point » (07/08/2026) est comptée en jours de travail (lundi à vendredi hors fériés, jours de départ).',
      '2 dates passées n’ont pas donné de carte : 3 et 5 août.',
    ]);
    expect(missedOf(ui)).toEqual([{ repeatId: C_POINT, dates: ['2026-08-03', '2026-08-05'] }]);
    return ui;
  };

  it('témoin : jours lus à l’ouverture et au clic → les 03 et 05 sont créées, la phrase est entière [vert avant et après]', async () => {
    const ui = await clickMissed(await opened());
    expect(begun()).toBe(2);
    expect(linesOfNote(ui)).toEqual([
      '2 cartes manquées ont été créées : Point, Point.',
      'La date de « Point » (03/08/2026) est comptée en jours de travail (lundi à vendredi hors fériés, jours de départ).',
      'La date de « Point » (05/08/2026) est comptée en jours de travail (lundi à vendredi hors fériés, jours de départ).',
    ]);
    noEmptySentence(linesOfNote(ui));
    expect(ui.note?.created.map((c) => c.date)).toEqual(['2026-08-07', '2026-08-03', '2026-08-05']);
  });

  it('jours devenus illisibles depuis l’ouverture (la lecture échoue au clic) : rien n’est envoyé, le bandeau dit la phrase des jours non lus, jamais « 0 carte manquée a été créée : . » [rouge attendu]', async () => {
    const before = await opened();
    world.failDays = true;
    const ui = await clickMissed(before);
    expect(world.calls).toContain('workcal.get');
    expect(begun()).toBe(0);
    expect(linesOfNote(ui)).toEqual([UNREAD_DAYS]);
    noEmptySentence(linesOfNote(ui));
  });

  it('QL-4 : en équipe, compte qui ne lit pas les jours des personnes ; le modèle reçoit Claire comme responsable entre l’ouverture et le clic → rien n’est envoyé, le bandeau nomme Claire [rouge attendu]', async () => {
    world.team = true;
    world.readsPeople = false;
    const before = await opened();
    world.templates = [template(T_POINT, 'Point', { responsable: 'Claire' }), template(T_REVUE, 'Revue')];
    const ui = await clickMissed(before);
    expect(world.calls).toContain('workcal.get');
    expect(begun()).toBe(0);
    expect(linesOfNote(ui)).toEqual([UNREAD_CLAIRE]);
    expect(linesOfNote(ui).join('\n')).not.toContain('jours de l’équipe');
    noEmptySentence(linesOfNote(ui));
  });

  it('cas mêlé : « Revue » (jours du calendrier) est créée, « Point » (jours de travail, jours illisibles au clic) est dite dans le même bandeau [rouge attendu]', async () => {
    world.repeats = [repeatOf(), repeatOf({ id: C_REVUE, templateId: T_REVUE, unit: 'day' })];
    const before = await openBoard();
    expect(missedOf(before)).toEqual([
      { repeatId: C_POINT, dates: ['2026-08-03', '2026-08-05'] },
      { repeatId: C_REVUE, dates: ['2026-08-03', '2026-08-05'] },
    ]);
    world.failDays = true;
    const ui = await clickMissed(before);
    expect(begun()).toBe(2);
    expect(linesOfNote(ui)).toEqual(['2 cartes manquées ont été créées : Revue, Revue.', UNREAD_DAYS]);
    noEmptySentence(linesOfNote(ui));
  });

  it('rien n’est créé et rien d’autre n’est à dire (les dates ont reçu leur carte ailleurs depuis l’ouverture) : une phrase entière, jamais « : . » [rouge attendu]', async () => {
    const before = await opened();
    world.done.add(`${C_POINT}|2026-08-03`).add(`${C_POINT}|2026-08-05`);
    const ui = await clickMissed(before);
    expect(begun()).toBe(2);
    expect(linesOfNote(ui)).toEqual([NONE_CREATED]);
    noEmptySentence(linesOfNote(ui));
  });

  it('rien n’est créé et rien d’autre n’est à dire (répétition mise en pause depuis l’ouverture) : une phrase entière, jamais « : . » [rouge attendu]', async () => {
    const before = await opened();
    world.repeats[0]!.paused = true;
    const ui = await clickMissed(before);
    expect(begun()).toBe(0);
    expect(linesOfNote(ui)).toEqual([NONE_CREATED]);
    noEmptySentence(linesOfNote(ui));
  });
});
