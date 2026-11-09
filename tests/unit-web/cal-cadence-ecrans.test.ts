/**
 * CAL-l, étape 1 (rouges), essais 3.1 à 3.14 de la fiche — côté écran : cadence « tous les N jours de travail » (choix de l'unité, lignes, bandeau, avance,
 * aides) et geste « Changer la façon de compter… » (D-183 (1), D-184 QL-1 à QL-4). Rendu statique et fonctions pures ; aucun clic (pas de DOM ici) : le
 * comportement réel (focus, fermeture, un seul appel après clic, bandeau après le geste) est prouvé par `tests/e2e/cal-cadence-jours.spec.ts` et, sur le
 * vrai module, par `tests/integration/cal-cadence-serveur.test.ts`. Dates écrites en dur ; aucune lecture de l'horloge.
 *
 * ── Exports attendus (noms et signatures choisis par cet essai, pour l'implémentation) ─────────────────────────────────────────────────────────────
 *
 * `automation-repeat-messages.ts` (constantes et fonctions de texte) :
 *   - `everyText('workday', n)` : « Tous les 3 jours de travail » / « Chaque jour de travail » (les autres unités inchangées) ; `repeatLine` suit.
 *   - `REPEATS_HELP` (nouveau texte, voir ci-dessous).
 *   - `REPEAT_MODE_HELP_WORKDAY`, `REPEAT_MODE_HELP_CALENDAR` : phrase du mode en modification ordinaire.
 *   - `REPEAT_MODE_BUTTON` « Changer la façon de compter… », `REPEAT_MODE_TITLE` « Changer la façon de compter », `REPEAT_MODE_CONFIRM` « Changer à partir d’aujourd’hui ».
 *   - `countedDateSaid(title: string, date: string, origin: string, nonWorkday: boolean): string`.
 *   - `unreadPeopleCard(title: string, who: string): string` et `unreadDaysCard(title: string): string` (carte non créée faute de jours lus).
 *   - `REPEAT_NA_CHANGED` : « Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau » (rendu « … (‹titre›). » par `notApplicable`).
 *   - `modeUnreadPeople(who)`, `MODE_UNREAD_DAYS`, `listUnreadPeople(who)`, `LIST_UNREAD_DAYS` : phrases du geste quand les jours ne se lisent pas.
 * `automation-due-messages.ts` :
 *   - `dueEveryText('workday', n)` ; `DUE_HELP` (nouveau texte) ; `DUE_UNIT_WORKDAY` « jours de travail » ;
 *   - `dueAdvanced(due, skipped, archived, offNote = '', counted?: { every: number; origin: string })` : « … (N jours de travail après la précédente, ‹origine›). ».
 * `automation-open.ts` :
 *   - `PlannedRepeat.counted?: { origin: string; nonWorkday: boolean }` et `OpenCreated.counted?` (même forme) ;
 *   - `planOpenings` : une répétition « jours de travail » est comptée avec `ctx.dueDays(personne du modèle)` ; jours non lus ou compte qui ne lit pas la
 *     personne → entrée avec `due: null`, `missed: []`, `older: 0`, `notApplicable` = la phrase (aucune date, aucune manquée) ;
 *   - `needsDaysBeforePlan(repeats: readonly CardRepeatRecord[]): boolean` : vrai si une répétition en service, lisible, en jours de travail ;
 *   - `needsDaysForMissed(repeats, missed: readonly { repeatId: string }[]): boolean` : vrai si l'une des répétitions demandées est en jours de travail ou a une échéance ;
 *   - `createMissed` n'envoie aucune date d'avant la première date de la répétition relue (raison dite par `notApplicable`, `REPEAT_NA_CHANGED`).
 * `use-open-repeats.ts` : `linesOf` dit `countedDateSaid(...)` pour chaque `OpenCreated.counted`.
 * `automation-due.ts` : `planDue(ctx, item, rule, today)` accepte `rule.unit === 'workday'` : date suivante par les jours de `ctx.dueDays(templateAssigneeOf(...carte créée))` ;
 *   le résultat `ok: true` porte `counted: { origin: string }` ; jours non lus → `{ ok: false, why }`.
 * `use-automations.ts` : `saveRepeat` accepte `modeChangeOn?: string` et l'unité `'workday'` ; `setDueRepeat(itemId, rule, paused?, modeChange?: true)`.
 * `automation-mode-change.ts` (neuf, pur, n'appelle aucune méthode) :
 *   - `previewRepeatModeChange(a: { repeat: CardRepeatRecord; newUnit: RepeatUnit; newEvery: number; today: string; who: string | null; days: DueDaysResult | null })`
 *       → `{ ok: false; sentence } | { ok: true; firstOn; from: 'last' | 'first'; afterNext: string | null; keptDay: number | null; nonWorkday: boolean;
 *            lost: { dates: string[]; older: number } | null; sentences: string[]; request: SaveRepeatRequest }` ;
 *     `request` = valeurs de la répétition ENREGISTRÉE (id, templateId, column, dueOffset, paused) + unité, nombre, `firstOn` = prochaine date, `modeChangeOn` = aujourd'hui ;
 *   - `confirmRepeatModeChange(ui: Pick<AutomationsUi, 'saveRepeat'>, preview): Promise<{ ok: true } | { ok: false; sentence: string }>` : UN seul `saveRepeat(request)`, phrase du refus telle quelle ;
 *   - `previewDueModeChange(a: { repeat: DueRepeatRecord; dueOn: string; newUnit: RepeatUnit; newEvery: number; who: string | null; days: DueDaysResult | null })`
 *       → `{ ok: false; sentence } | { ok: true; sentences: string[]; request: { rule: { unit; every; anchorDay }; paused: boolean; modeChange: true } }` ;
 *   - `confirmDueModeChange(ui: Pick<AutomationsUi, 'setDueRepeat'>, itemId: string, preview)` : UN seul `setDueRepeat(itemId, rule, paused, true)`.
 * `AutomationRepeatsPanel.tsx` : exporte `RepeatEditor` (props inchangées) et `RepeatModeChangeDialog({ repeat, today, who, days, initial?: { unit; every }, error?, onConfirm(preview), onClose })` ;
 *   le bouton `repeat-mode-change` (« Changer la façon de compter… ») est sur la ligne, sous `canEdit`, pour une répétition lisible non mise de côté ; `repeat-mode-confirm` dans la fenêtre.
 * `DueRepeatSection.tsx` : exporte `DueModeChangeDialog({ repeat, dueOn, who, days, initial?, error?, onConfirm(preview), onClose })` ; bouton `due-mode-change` sous `canSet`,
 *   série en service ; `due-mode-confirm` dans la fenêtre ; la cadence (`due-repeat-every`, `due-repeat-unit`) se choisit AVANT de cocher `due-repeat-toggle`.
 *
 * Textes de la fenêtre (mot pour mot, voir les attendus) ; apostrophe ’ (U+2019) partout.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AutomationState, CardRepeatRecord, DueRepeatRecord } from '../../src/core/contracts/api/automations';
import { dueUnreadFor, DUE_DAYS_UNREAD, type DueDaysOf, type DueDaysResult } from '../../src/core/domain/automation-steps';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { WORKDAY_NONE_MESSAGE, RULE_EVERY_MESSAGE } from '../../src/core/domain/automation-dates';
import { Button, Modal } from '../../src/renderer/components/ui';
import { DueModeChangeDialog, DueRepeatSection, dueToggleState } from '../../src/renderer/features/projects/DueRepeatSection';
import { AutomationRepeatsPanel, RepeatEditor, RepeatModeChangeDialog } from '../../src/renderer/features/projects/views/AutomationRepeatsPanel';
import * as DM from '../../src/renderer/features/projects/views/automation-due-messages';
import { planDue } from '../../src/renderer/features/projects/views/automation-due';
import * as OP from '../../src/renderer/features/projects/views/automation-open';
import * as R from '../../src/renderer/features/projects/views/automation-repeat-messages';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { linesOf, missedLinesOf } from '../../src/renderer/features/projects/views/use-open-repeats';
import type { AutomationsUi } from '../../src/renderer/features/projects/views/use-automations';

/**
 * Crochets React tenus à la main (relance 1 de CAL-l, R12 : ecrans-3, ecrans-5, couverture-5, couverture-17) : sans DOM (ni jsdom ni testing-library dans le dépôt),
 * un composant est APPELÉ comme une fonction pendant `fake.on`, ses crochets (état, références, mémos, effets non joués) sont tenus dans `fake.slots`, et ses
 * enfants restent des éléments dont on lit les propriétés et dont on appelle les gestionnaires (`onClick`, `onClose`, `onConfirm`) pour de vrai. Hors de `fake.on`,
 * les crochets réels servent les rendus statiques des autres essais. `loadDueDays` (lecture des jours) est compté et pris dans `fake.days`.
 */
const fake = vi.hoisted(() => {
  type Slot = { has: boolean; value: unknown; deps?: readonly unknown[] | undefined };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    on: false,
    slots: [] as Slot[],
    i: 0,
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
    useEffect: () => undefined,
    useId: () => 'id-fixe',
    /** Lecture des jours simulée : `days` rend la fonction « personne → jours », `reads` garde les arguments de chaque lecture. */
    days: null as unknown,
    reads: [] as unknown[][],
  };
  return f;
});

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = (name: 'useState' | 'useRef' | 'useMemo' | 'useCallback' | 'useEffect' | 'useId') => {
    const theirs = real[name] as unknown as (...a: unknown[]) => unknown;
    const mine = fake[name] as unknown as (...a: unknown[]) => unknown;
    return (...a: unknown[]) => (fake.on ? mine(...a) : theirs(...a));
  };
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useCallback: either('useCallback'), useEffect: either('useEffect'), useId: either('useId') };
});
vi.mock('../../src/renderer/features/projects/views/use-automations', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/features/projects/views/use-automations')>();
  return {
    ...real,
    loadDueDays: (...a: [string, string, string?]) => {
      if (fake.days === null) return real.loadDueDays(...a);
      fake.reads.push(a);
      return Promise.resolve(fake.days);
    },
  };
});

// Module neuf : importé à l'exécution, pour qu'un module absent mette en rouge les essais qui en dépendent sans emporter les témoins.
const MC_PATH = '../../src/renderer/features/projects/views/automation-mode-change';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MC: Record<string, any> = await import(/* @vite-ignore */ MC_PATH).catch(() => ({}));

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const T = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const C = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d';
const I = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2e';
const S = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2f';
const COL = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a30';

const noStraightApostrophe = (html: string): void => expect(html).not.toMatch(/'|&#x27;|&#39;/);
// Bornes de mots Unicode : `\b` ne connaît que l'ASCII et ne sépare jamais un espace d'un « é » (relance 1, R12, ecrans-7).
const FORBIDDEN = /(?<![\p{L}\p{N}])(règles?|déclencheurs?|év[éè]nements?|scripts?|identifiants?|réplication|quotas?)(?![\p{L}\p{N}])/iu;
const stringsOf = (m: Record<string, unknown>): [string, string][] => Object.entries(m).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as [string, string]] : []));

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] });
const claireOff = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-08-11', to: '2026-08-11', part: 'day' as const }], holidays: () => [] });
const okDays = (origin = 'jours de l’équipe'): DueDaysResult => ({ ok: true, calendar: team, origin });
/** Jours : Claire a ses jours (mardi 11 fermé), les autres ceux de l'équipe. */
const daysOf: DueDaysOf = (who) => (who === 'Claire' ? { ok: true, calendar: claireOff, origin: 'jours de Claire' } : { ok: true, calendar: team, origin: who ? `jours de ${who}` : 'jours de l’équipe' });

const unit = (u: string): never => u as never;
const repeat = (over: Record<string, unknown> = {}): CardRepeatRecord =>
  ({ id: C, viewKey: 'kanban', templateId: T, column: '', unit: 'day', every: 7, firstOn: '2026-08-03', dueOffset: 3, paused: false, archivedAt: null, readable: true, lastOn: null, ...over }) as CardRepeatRecord;
const dueRepeat = (over: Record<string, unknown> = {}): DueRepeatRecord => ({ series: S, cardId: I, viewKey: 'kanban', unit: 'day', every: 2, anchorDay: 7, paused: false, archivedAt: null, ...over }) as DueRepeatRecord;

const def = {
  objectTypes: [
    {
      key: 'action',
      label: 'Action',
      fields: [
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'responsable', label: 'Responsable', type: 'person', defaultValue: 'Claire' },
      ],
      traits: ['action'],
      roles: { due: 'echeance', assignee: 'responsable' },
    },
  ],
  views: [],
};
const ctxOf = (dueDays?: DueDaysOf, templateFields: Record<string, unknown> = { responsable: 'Claire' }) =>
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
    templates: [{ id: T, typeKey: 'action', title: 'Point', usable: true, archivedAt: null, fields: templateFields, labelNames: [], entries: [] }],
    ...(dueDays ? { dueDays } : {}),
  }) as never;

const ui = (over: Partial<AutomationsUi> = {}, state: Partial<AutomationState> = {}): AutomationsUi =>
  ({
    writable: true,
    manage: true,
    dueSet: true,
    state: { projectId: P, paused: false, buttons: [], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: [], ...state },
    templateTitle: () => 'Point',
    columnLabel: () => 'En cours',
    saveRepeat: async () => undefined,
    setRepeatAside: async () => undefined,
    setDueRepeat: async () => undefined,
    ...over,
  }) as never;
const board = {
  columns: [{ id: COL, label: 'À faire', archived: false }],
  templates: [{ id: T, typeKey: 'action', title: 'Point', usable: true, archivedAt: null, fields: {}, labelNames: [], entries: [] }],
} as never;
const panel = (u: AutomationsUi) => renderToStaticMarkup(createElement(AutomationRepeatsPanel, { ui: u, editorBoard: async () => board }));
const editor = (initial?: CardRepeatRecord) => renderToStaticMarkup(createElement(RepeatEditor, { board, onSave: async () => null, onClose: () => undefined, ...(initial ? { initial } : {}) }));
const dueItem = (fields: Record<string, unknown> = { echeance: '2026-08-07' }) => ({ id: I, projectId: P, typeKey: 'action', title: 'Rapport', ref: 'C-4', fields, deletedAt: null }) as never;
const section = (u: AutomationsUi, writable = true) => renderToStaticMarkup(createElement(DueRepeatSection, { item: dueItem(), def: def as never, projectId: P, ui: u, writable }));
const optionValues = (html: string, testid: string): string[] => {
  const m = html.match(new RegExp(`<select[^>]*data-testid="${testid}"[^>]*>(.*?)</select>`, 's'));
  return m ? [...m[1]!.matchAll(/<option value="([^"]*)"/g)].map((x) => x[1]!) : [];
};

describe('3.1 — à la création : jours, jours de travail, semaines, mois', () => {
  it('3.1 l’éditeur propose les quatre unités, « jours de travail » comprise [rouge attendu]', () => {
    const out = editor();
    expect(optionValues(out, 'repeat-editor-unit')).toEqual(['day', 'workday', 'week', 'month']);
    expect(out).toContain('jours de travail');
    noStraightApostrophe(out);
  });
});

describe('3.2 — en modification : les unités du même mode seulement, et la phrase du mode', () => {
  it('3.2 jours de travail : une seule unité ; la phrase renvoie au geste [rouge attendu]', () => {
    const out = editor(repeat({ unit: unit('workday'), every: 3 }));
    expect(optionValues(out, 'repeat-editor-unit')).toEqual(['workday']);
    expect(out).toContain('Cette répétition compte en jours de travail : pour compter en jours du calendrier, utilisez « Changer la façon de compter ». ');
    expect(out).not.toContain('repeat-mode-change');
    noStraightApostrophe(out);
  });
  it('3.2 jours du calendrier : jours, semaines, mois, pas « jours de travail » ; la phrase inverse [rouge attendu]', () => {
    const out = editor(repeat({ unit: 'week', every: 1 }));
    expect(optionValues(out, 'repeat-editor-unit')).toEqual(['day', 'week', 'month']);
    expect(out).toContain('Cette répétition compte en jours du calendrier : pour compter en jours de travail, utilisez « Changer la façon de compter ». ');
    noStraightApostrophe(out);
  });
  it('3.2 constantes de la phrase du mode [rouge attendu]', () => {
    expect(R.REPEAT_MODE_HELP_WORKDAY).toBe('Cette répétition compte en jours de travail : pour compter en jours du calendrier, utilisez « Changer la façon de compter ». ');
    expect(R.REPEAT_MODE_HELP_CALENDAR).toBe('Cette répétition compte en jours du calendrier : pour compter en jours de travail, utilisez « Changer la façon de compter ». ');
  });
});

describe('3.3 — échéance qui se répète : la cadence se choisit avant la case ; mêmes data-testid', () => {
  it('3.3 sans répétition : nombre et quatre unités visibles avant de cocher, même case [rouge attendu]', () => {
    const out = section(ui());
    expect(out).toContain('data-testid="due-repeat-toggle"');
    expect(out).toContain('data-testid="due-repeat-every"');
    expect(optionValues(out, 'due-repeat-unit')).toEqual(['day', 'workday', 'week', 'month']);
    noStraightApostrophe(out);
  });
  it('3.3 répétition en service : les unités du même mode seulement [rouge attendu]', () => {
    expect(optionValues(section(ui({}, { dueRepeats: [dueRepeat({ unit: unit('workday') })] })), 'due-repeat-unit')).toEqual(['workday']);
    expect(optionValues(section(ui({}, { dueRepeats: [dueRepeat({ unit: 'week' })] })), 'due-repeat-unit')).toEqual(['day', 'week', 'month']);
  });
});

describe('3.4 — lignes', () => {
  it('3.4 « Tous les 3 jours de travail, à partir du … » et « Chaque jour de travail » [rouge attendu]', () => {
    expect(R.everyText(unit('workday'), 3)).toBe('Tous les 3 jours de travail');
    expect(R.everyText(unit('workday'), 1)).toBe('Chaque jour de travail');
    expect(DM.dueEveryText(unit('workday'), 3)).toBe('Tous les 3 jours de travail');
    expect(DM.dueEveryText(unit('workday'), 1)).toBe('Chaque jour de travail');
    expect(R.repeatLine(unit('workday'), 3, '2026-08-03', null)).toBe('Tous les 3 jours de travail, à partir du 03/08/2026 — aucune échéance');
    const out = panel(ui({}, { cardRepeats: [repeat({ unit: unit('workday'), every: 3, dueOffset: null })] }));
    expect(out).toContain('Tous les 3 jours de travail, à partir du 03/08/2026');
    noStraightApostrophe(out);
  });
  it('3.4 les cadences du calendrier se disent comme avant [témoin : vert avant et après]', () => {
    expect(R.everyText('day', 1)).toBe('Chaque jour');
    expect(R.everyText('day', 3)).toBe('Tous les 3 jours');
    expect(R.everyText('week', 2)).toBe('Toutes les 2 semaines');
    expect(R.everyText('month', 1)).toBe('Chaque mois');
    expect(DM.dueEveryText('day', 2)).toBe('Tous les 2 jours');
    expect(DM.dueEveryText('month', 3)).toBe('Tous les 3 mois');
    // Les deux nombres (1 et plusieurs) de chaque unité, dans les deux fichiers de messages.
    expect(R.everyText('week', 1)).toBe('Chaque semaine');
    expect(R.everyText('month', 3)).toBe('Tous les 3 mois');
    expect(DM.dueEveryText('day', 1)).toBe('Chaque jour');
    expect(DM.dueEveryText('week', 1)).toBe('Chaque semaine');
    expect(DM.dueEveryText('week', 2)).toBe('Toutes les 2 semaines');
    expect(DM.dueEveryText('month', 1)).toBe('Chaque mois');
  });
});

describe('3.5 — bandeau d’ouverture : date comptée, origine, compte qui ne lit pas les jours', () => {
  const wd = (over: Record<string, unknown> = {}) => repeat({ unit: unit('workday'), every: 2, firstOn: '2026-08-03', dueOffset: null, ...over });
  it('3.5 la date comptée et l’origine, puis « elle tombe un jour non travaillé » [rouge attendu]', () => {
    expect(R.countedDateSaid('Point', '2026-08-10', 'jours de l’équipe', false)).toBe('La date de « Point » (10/08/2026) est comptée en jours de travail (jours de l’équipe).');
    expect(R.countedDateSaid('Point', '2026-08-08', 'jours de l’équipe', true)).toBe('La date de « Point » (08/08/2026) est comptée en jours de travail (jours de l’équipe) : elle tombe un jour non travaillé.');
    const item = { title: 'Point' } as never;
    const lines = linesOf(
      { created: [{ repeatId: C, date: '2026-08-10', item, run: null, due: null, incomplete: null, counted: { origin: 'jours de l’équipe', nonWorkday: false } }], missed: [], notApplicable: [], over: 0, failures: [], stopped: false } as never,
      () => '',
    );
    expect(lines).toContain('La date de « Point » (10/08/2026) est comptée en jours de travail (jours de l’équipe).');
    noStraightApostrophe(lines.join('\n').replace(/’/g, ''));
  });
  it('3.5 le plan enchaîné : rien de fait le lundi 10 → carte du 07, manquées 03 et 05, origine de la personne du modèle [rouge attendu]', () => {
    const asked: (string | null)[] = [];
    const days: DueDaysOf = (who) => {
      asked.push(who);
      return daysOf(who);
    };
    const [p] = OP.planOpenings(ctxOf(days), [wd()], '2026-08-10');
    expect(p).toMatchObject({ due: '2026-08-07', missed: ['2026-08-03', '2026-08-05'], older: 0, notApplicable: null, counted: { origin: 'jours de Claire', nonWorkday: false } });
    expect(asked).toContain('Claire');
  });
  it('3.5 fait le 05, mardi 11 : carte du 11, manquée 07 ; première date un samedi : gardée et dite [rouge attendu]', () => {
    // Responsable posé dans le modèle (Paul, jours de l'équipe) : sans lui, la valeur par défaut du champ (Claire, mardi 11 fermé) servirait (D-184 QL-1).
    const [a] = OP.planOpenings(ctxOf(daysOf, { responsable: 'Paul' }), [wd({ lastOn: '2026-08-05' })], '2026-08-11');
    expect(a).toMatchObject({ due: '2026-08-11', missed: ['2026-08-07'] });
    const [b] = OP.planOpenings(ctxOf(daysOf, {}), [wd({ firstOn: '2026-08-08' })], '2026-08-08');
    expect(b).toMatchObject({ due: '2026-08-08', counted: { nonWorkday: true } });
  });
  it('3.5 compte qui ne lit pas les jours de Claire : aucune date, aucune manquée, la phrase, jamais « jours de l’équipe » (R1-1) [rouge attendu]', async () => {
    const limited = dueDaysFrom({ calendars: { team: null, people: [], project: null } as never, readsPeople: false, me: 'Basile' }, '2026-08-10');
    const [p] = OP.planOpenings(ctxOf(limited), [wd()], '2026-08-10');
    expect(p).toMatchObject({ due: null, missed: [], older: 0 });
    const phrase = 'La carte « Point » se compte avec les jours de travail de Claire, que votre compte ne lit pas : elle n’est créée qu’à l’ouverture du tableau par un compte qui les lit.';
    expect(R.unreadPeopleCard('Point', 'Claire')).toBe(phrase);
    expect(p?.notApplicable ?? '').toContain('La carte « Point » se compte avec les jours de travail de Claire, que votre compte ne lit pas');
    const seen: string[] = [];
    const call = async (m: string) => {
      seen.push(m);
      throw new Error('aucun appel attendu');
    };
    const rights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
    const out = await OP.runOpening(call as never, { ctx: ctxOf(limited), repeats: [wd()], today: '2026-08-10', station: 's', rights });
    expect(seen).not.toContain('automation.beginRun');
    expect(out.created).toEqual([]);
    expect(out.missed).toEqual([]);
    const lines = linesOf(out, () => '').join('\n');
    expect(lines).toContain('La carte « Point » se compte avec les jours de travail de Claire, que votre compte ne lit pas');
    expect(lines).not.toContain('jours de l’équipe');
  });
  it('3.5 jours non lus du tout : la carte n’est pas créée, la phrase le dit [rouge attendu]', () => {
    expect(R.unreadDaysCard('Point')).toBe('La carte « Point » n’est pas créée : les jours de travail n’ont pas pu être lus.');
    const [p] = OP.planOpenings(ctxOf(undefined), [wd()], '2026-08-10');
    expect(p).toMatchObject({ due: null, missed: [] });
    expect(p?.notApplicable ?? '').toContain('La carte « Point » n’est pas créée : les jours de travail n’ont pas pu être lus.');
  });
});

describe('3.6 — avance : origine dite ; refus d’un compte limité', () => {
  it('3.6 « Échéance avancée au … (N jours de travail après la précédente, origine). » [rouge attendu]', () => {
    expect(DM.dueAdvanced('2026-08-11', 0, false, '', { every: 2, origin: 'jours de l’équipe' })).toBe('Échéance avancée au 11/08/2026 (2 jours de travail après la précédente, jours de l’équipe).');
    expect(DM.dueAdvanced('2026-08-11', 0, false, '', { every: 1, origin: 'jours de Claire' })).toBe('Échéance avancée au 11/08/2026 (1 jour de travail après la précédente, jours de Claire).');
    expect(DM.dueAdvanced('2026-08-11', 1, true, '', { every: 2, origin: 'jours de l’équipe' })).toBe(
      'Occurrence rangée telle quelle. Échéance avancée au 11/08/2026 (2 jours de travail après la précédente, jours de l’équipe). 1 période passée a été sautée (la carte était en retard).',
    );
  });
  it('3.6 sans origine : la phrase d’avant, mot pour mot [témoin : vert avant et après]', () => {
    expect(DM.dueAdvanced('2026-08-11', 0, false)).toBe('Échéance avancée au 11/08/2026.');
    expect(DM.dueAdvanced('2026-08-11', 2, true, 'Cette date tombe un jour non travaillé (jours de Claire) : elle n’est pas déplacée.')).toContain('Occurrence rangée telle quelle. Échéance avancée au 11/08/2026.');
  });
  it('3.6 compte qui ne lit pas les jours de Claire : « L’échéance n’a pas avancé : … » ; jours non lus : la phrase des jours [témoin : vert avant et après]', () => {
    expect(DM.dueRefused(dueUnreadFor('Claire'))).toBe('L’échéance n’a pas avancé : les jours de travail de Claire ne se lisent pas depuis ce compte');
    expect(DM.dueRefused(DUE_DAYS_UNREAD)).toContain('L’échéance n’a pas avancé : ');
    expect(DM.dueRefused('Les jours de travail de Paul ne se lisent pas')).toBe('L’échéance n’a pas avancé : les jours de travail de Paul ne se lisent pas'); // la raison passe en minuscule initiale
  });
});

describe('3.7 — aides mises à jour ; aucune apostrophe droite ; aucun mot interdit', () => {
  it('3.7 REPEATS_HELP et DUE_HELP, mot pour mot [rouge attendu]', () => {
    expect(R.REPEATS_HELP).toContain(
      'Une répétition « tous les N jours de travail » compte les jours de travail de la personne responsable de la carte créée (sinon ceux de l’équipe), chaque date N jours de travail après la précédente ; « tous les N jours, semaines ou mois » reste en jours du calendrier. « Changer la façon de compter » fait compter les prochaines dates autrement, à partir de la dernière carte faite : les cartes déjà faites ne bougent pas. L’échéance « N jours après » compte les jours de travail.',
    );
    expect(R.REPEATS_HELP).not.toContain('Les dates des répétitions restent comptées en jours du calendrier');
    expect(DM.DUE_HELP).toContain(
      'Une échéance « tous les N jours de travail » compte les jours de travail de la personne responsable de la carte suivante (sinon ceux de l’équipe), N jours de travail après l’échéance précédente ; « tous les N jours, semaines ou mois » reste en jours du calendrier. « Changer la façon de compter » fait compter la prochaine échéance autrement, à partir de celle de la carte, qui ne bouge pas.',
    );
  });
  it('3.7 les boutons et titres du geste, mot pour mot [rouge attendu]', () => {
    expect(R.REPEAT_MODE_BUTTON).toBe('Changer la façon de compter…');
    expect(R.REPEAT_MODE_TITLE).toBe('Changer la façon de compter');
    expect(R.REPEAT_MODE_CONFIRM).toBe('Changer à partir d’aujourd’hui');
  });
  it('3.7 aucune apostrophe droite ni mot interdit dans les phrases des deux fichiers de messages et de l’aperçu [rouge attendu : les phrases neuves n’existent pas]', () => {
    const all = [...stringsOf(R), ...stringsOf(DM), ...stringsOf(MC)];
    expect(all.length).toBeGreaterThan(70);
    expect(R.REPEAT_MODE_BUTTON).toBeDefined();
    for (const [k, v] of all) {
      expect(v, k).not.toContain("'");
      expect(v, k).not.toMatch(FORBIDDEN);
    }
  });
});

describe('3.8 — l’ouverture lit les jours avant le plan seulement quand une répétition compte en jours de travail', () => {
  const rep = (over: Record<string, unknown>) => repeat({ dueOffset: null, ...over });
  it('3.8 needsDaysBeforePlan : vrai pour une répétition « jours de travail » en service et lisible, faux sinon [rouge attendu]', () => {
    const need = OP.needsDaysBeforePlan;
    expect(typeof need).toBe('function');
    expect(need([rep({ unit: unit('workday') })])).toBe(true);
    expect(need([rep({ unit: 'day' }), rep({ unit: 'week' }), rep({ unit: 'month' })])).toBe(false);
    expect(need([rep({ unit: 'day', dueOffset: 3 })])).toBe(false);
    expect(need([rep({ unit: unit('workday'), paused: true })])).toBe(false);
    expect(need([rep({ unit: unit('workday'), archivedAt: '2026-08-01T00:00:00.000Z' })])).toBe(false);
    expect(need([rep({ unit: unit('workday'), readable: false })])).toBe(false);
    expect(need([])).toBe(false);
  });
  it('3.8 needsDaysForMissed : vrai si une répétition demandée est en jours de travail ou a une échéance [rouge attendu]', () => {
    const need = OP.needsDaysForMissed;
    expect(typeof need).toBe('function');
    const reps = [rep({ id: 'a', unit: 'day' }), rep({ id: 'b', unit: unit('workday') }), rep({ id: 'c', unit: 'week', dueOffset: 2 })];
    expect(need(reps, [{ repeatId: 'a' }])).toBe(false);
    expect(need(reps, [{ repeatId: 'b' }])).toBe(true);
    expect(need(reps, [{ repeatId: 'c' }])).toBe(true);
  });
  it('3.8 une répétition du calendrier sans échéance ne lit aucun jour au plan [témoin : vert avant et après]', () => {
    const asked: (string | null)[] = [];
    const days: DueDaysOf = (who) => {
      asked.push(who);
      return daysOf(who);
    };
    const plan = OP.planOpenings(ctxOf(days), [rep({ unit: 'day', every: 7 })], '2026-08-10');
    expect(plan[0]?.due).toBe('2026-08-10');
    expect(asked).toEqual([]);
  });
});

describe('3.9 — l’échéance qui se répète compte avec la personne de la carte créée', () => {
  const rule = { unit: unit('workday'), every: 2, anchorDay: 7 };
  it('3.9 responsable vidé, valeur par défaut Claire : jours de Claire (mardi 11 fermé → mercredi 12) [rouge attendu]', () => {
    const asked: (string | null)[] = [];
    const days: DueDaysOf = (who) => {
      asked.push(who);
      return daysOf(who);
    };
    const r = planDue(ctxOf(days), { id: I, typeKey: 'action', fields: { echeance: '2026-08-07' } } as never, rule, '2026-08-07');
    expect(r).toMatchObject({ ok: true, due: '2026-08-12', counted: { origin: 'jours de Claire' } });
    expect(asked).toContain('Claire');
  });
  it('3.9 carte avec Paul : jours de Paul (lundi 10 et mardi 11 travaillés → mardi 11) [rouge attendu]', () => {
    const r = planDue(ctxOf(daysOf), { id: I, typeKey: 'action', fields: { echeance: '2026-08-07', responsable: 'Paul' } } as never, rule, '2026-08-07');
    expect(r).toMatchObject({ ok: true, due: '2026-08-11', counted: { origin: 'jours de Paul' } });
  });
  it('3.9 jours non lus : rien n’avance, la raison est dite [rouge attendu]', () => {
    const r = planDue(ctxOf(undefined), { id: I, typeKey: 'action', fields: { echeance: '2026-08-07' } } as never, rule, '2026-08-07');
    expect(r.ok).toBe(false);
    const limited = dueDaysFrom({ calendars: { team: null, people: [], project: null } as never, readsPeople: false, me: 'Basile' }, '2026-08-07');
    const l = planDue(ctxOf(limited), { id: I, typeKey: 'action', fields: { echeance: '2026-08-07' } } as never, rule, '2026-08-07');
    expect(l).toEqual({ ok: false, why: `${dueUnreadFor('Claire')}.` });
  });
});

describe('3.10 — geste « Changer la façon de compter… » d’une carte qui se répète', () => {
  const prev = (a: Record<string, unknown>) => MC.previewRepeatModeChange!(a);
  const dialog = (a: Record<string, unknown>) => renderToStaticMarkup(createElement(RepeatModeChangeDialog, { onConfirm: () => undefined, onClose: () => undefined, ...a } as never));

  it('3.10 le bouton est sur la ligne d’une répétition lisible, en service ou en pause [rouge attendu]', () => {
    for (const paused of [false, true]) {
      const out = panel(ui({}, { cardRepeats: [repeat({ paused })] }));
      expect(out).toContain('data-testid="repeat-mode-change"');
      expect(out).toContain('Changer la façon de compter…');
    }
  });
  it('3.10 absent : illisible, mise de côté, sans droit d’écrire, et jamais dans la fenêtre « Modifier » [rouge attendu par le premier cas ; absences : vraies avant]', () => {
    expect(panel(ui({}, { cardRepeats: [repeat()] }))).toContain('repeat-mode-change'); // sans le bouton, les absences ci-dessous ne prouveraient rien
    expect(panel(ui({}, { cardRepeats: [repeat({ readable: false })] }))).not.toContain('repeat-mode-change');
    expect(panel(ui({}, { cardRepeats: [repeat({ archivedAt: '2026-08-02T10:00:00.000Z' })] }))).not.toContain('repeat-mode-change');
    expect(panel(ui({ manage: false }, { cardRepeats: [repeat()] }))).not.toContain('repeat-mode-change');
    expect(panel(ui({ writable: false }, { cardRepeats: [repeat()] }))).not.toContain('repeat-mode-change');
    expect(editor(repeat())).not.toContain('repeat-mode-change');
  });
  it('3.10 jours du calendrier → jours de travail (1.19) : la fenêtre ne propose que « jours de travail » ; point de départ, prochaine date, bandeau [rouge attendu]', () => {
    const r = repeat({ unit: 'day', every: 7, firstOn: '2026-08-03', lastOn: '2026-08-10' });
    const out = dialog({ repeat: r, today: '2026-08-12', who: null, days: okDays(), initial: { unit: 'workday', every: 5 } });
    expect(out).toContain('Changer la façon de compter');
    expect(optionValues(out, 'repeat-mode-unit')).toEqual(['workday']);
    expect(out).toContain('Les prochaines dates compteront en jours de travail (jours de l’équipe), à partir de la dernière carte faite, le 10/08/2026 : prochaine carte le 17/08/2026. Les cartes déjà faites ne bougent pas.');
    expect(out).toContain('Si le bandeau du tableau propose encore « Créer aussi les cartes manquées » pour cette carte, utilisez-le d’abord : après le changement, ces dates ne seront plus créées.');
    expect(out).not.toContain('ne seront plus proposées'); // aucune date de l'ancienne façon sans carte
    expect(out).toContain('data-testid="repeat-mode-confirm"');
    expect(out).toContain('Changer à partir d’aujourd’hui');
    expect(out).toContain('Annuler');
    noStraightApostrophe(out);
  });
  it('3.10 jours de travail → calendrier : jours, semaines, mois proposés ; dates de l’ancienne façon listées avant le geste (1.20) [rouge attendu]', () => {
    const r = repeat({ unit: unit('workday'), every: 2, firstOn: '2026-08-03', lastOn: '2026-08-03', dueOffset: null });
    const out = dialog({ repeat: r, today: '2026-08-10', who: null, days: okDays(), initial: { unit: 'week', every: 1 } });
    expect(optionValues(out, 'repeat-mode-unit')).toEqual(['day', 'week', 'month']);
    expect(out).toContain('Les prochaines dates compteront en jours du calendrier, à partir de la dernière carte faite, le 03/08/2026 : prochaine carte le 10/08/2026, puis le 17/08/2026. Les cartes déjà faites ne bougent pas.');
    expect(out).toContain('Ces dates n’ont pas donné de carte et ne seront plus proposées : 5 et 7 août.');
    expect(out).toContain('Pour les créer d’abord, annulez : l’ouverture du tableau les crée ou les propose, une fois par lancement de l’application, si la répétition est en marche.');
    noStraightApostrophe(out);
  });
  it('3.10 passage aux mois : la date d’après et le jour gardé sont dits (1.19) [rouge attendu]', () => {
    const r = repeat({ unit: unit('workday'), every: 2, firstOn: '2027-01-27', lastOn: '2027-01-29', dueOffset: null });
    const out = dialog({ repeat: r, today: '2027-02-01', who: null, days: okDays(), initial: { unit: 'month', every: 1 } });
    expect(out).toContain('prochaine carte le 28/02/2027, puis le 28/03/2027 : la carte reviendra le 28 de chaque mois.');
  });
  it('3.10 première date reportée, ou jamais faite : point de départ = la première date, gardée même un samedi, et dite [rouge attendu]', () => {
    const moved = dialog({ repeat: repeat({ unit: 'day', every: 7, firstOn: '2026-08-31', lastOn: '2026-08-10' }), today: '2026-08-12', who: null, days: okDays(), initial: { unit: 'workday', every: 5 } });
    expect(moved).toContain('à partir de la première date, le 31/08/2026 : prochaine carte le 31/08/2026');
    expect(moved).not.toContain('le 17/08/2026');
    const sat = dialog({ repeat: repeat({ unit: 'day', every: 7, firstOn: '2026-08-15', lastOn: null }), today: '2026-08-12', who: null, days: okDays(), initial: { unit: 'workday', every: 5 } });
    expect(sat).toContain('prochaine carte le 15/08/2026 : elle tombe un jour non travaillé.');
  });
  it('3.10 l’aperçu pur : D0, point de départ, dates perdues sans D0, répétition en pause (1.19, 1.20) [rouge attendu]', () => {
    const a = prev({ repeat: repeat({ unit: 'day', every: 7, lastOn: '2026-08-10' }), newUnit: unit('workday'), newEvery: 5, today: '2026-08-12', who: null, days: okDays() });
    expect(a).toMatchObject({ ok: true, firstOn: '2026-08-17', from: 'last', lost: { dates: [], older: 0 } });
    const b = prev({ repeat: repeat({ unit: 'day', every: 7, lastOn: '2026-08-10' }), newUnit: unit('workday'), newEvery: 5, today: '2026-08-31', who: null, days: okDays() });
    expect(b).toMatchObject({ ok: true, firstOn: '2026-08-31', lost: { dates: ['2026-08-17', '2026-08-24'] } }); // jamais 31 (RC1-4)
    const c = prev({ repeat: repeat({ unit: 'week', every: 1, lastOn: '2026-08-03', paused: true }), newUnit: unit('workday'), newEvery: 5, today: '2026-08-10', who: null, days: okDays() });
    expect(c).toMatchObject({ ok: true, firstOn: '2026-08-10', lost: { dates: [] } });
    expect(c.request).toMatchObject({ paused: true });
    const month = prev({ repeat: repeat({ unit: unit('workday'), every: 2, firstOn: '2027-01-27', lastOn: '2027-01-29' }), newUnit: 'month', newEvery: 1, today: '2027-02-01', who: null, days: okDays() });
    expect(month).toMatchObject({ ok: true, firstOn: '2027-02-28', afterNext: '2027-03-28', keptDay: 28 });
  });
  it('3.10 « Changer à partir d’aujourd’hui » envoie UN seul saveRepeat, avec les valeurs de la répétition enregistrée ; « Annuler » n’envoie rien [rouge attendu]', async () => {
    const saved = repeat({ unit: 'day', every: 7, lastOn: '2026-08-10', column: COL, dueOffset: 3, paused: false });
    const pv = prev({ repeat: saved, newUnit: unit('workday'), newEvery: 5, today: '2026-08-12', who: null, days: okDays() });
    const saveRepeat = vi.fn(async () => undefined);
    const out = await MC.confirmRepeatModeChange!({ saveRepeat }, pv);
    expect(out).toEqual({ ok: true });
    expect(saveRepeat).toHaveBeenCalledTimes(1);
    expect(saveRepeat).toHaveBeenCalledWith({ id: C, templateId: T, column: COL, unit: 'workday', every: 5, firstOn: '2026-08-17', dueOffset: 3, paused: false, modeChangeOn: '2026-08-12' });
    // La fenêtre montre « Annuler » ; sans confirmation, aucun appel (rien d'envoyé à l'aperçu seul).
    const never = vi.fn(async () => undefined);
    dialog({ repeat: saved, today: '2026-08-12', who: null, days: okDays(), initial: { unit: 'workday', every: 5 }, onConfirm: never });
    expect(never).not.toHaveBeenCalled();
  });
});

describe('3.11 — compte qui ne lit pas les jours de la personne du modèle', () => {
  const prev = (a: Record<string, unknown>) => MC.previewRepeatModeChange!(a);
  const dialog = (a: Record<string, unknown>) => renderToStaticMarkup(createElement(RepeatModeChangeDialog, { onConfirm: () => undefined, onClose: () => undefined, ...a } as never));
  const calendarRepeat = repeat({ unit: 'day', every: 7, lastOn: '2026-08-10' });
  const workRepeat = repeat({ unit: unit('workday'), every: 2, firstOn: '2026-08-03', lastOn: '2026-08-03', dueOffset: null });
  it('3.11 vers les jours de travail : aucune date calculée, le changement n’est pas proposé, la phrase est dite [rouge attendu]', () => {
    const unreadPeople = 'Les jours de travail de Claire ne se lisent pas depuis ce compte : la façon de compter n’est pas changée ici ; un compte qui lit ces jours peut la changer.';
    const a = prev({ repeat: calendarRepeat, newUnit: unit('workday'), newEvery: 5, today: '2026-08-12', who: 'Claire', days: { ok: false, why: dueUnreadFor('Claire') } });
    expect(a).toEqual({ ok: false, sentence: unreadPeople });
    expect(R.modeUnreadPeople('Claire')).toBe(unreadPeople);
    const b = prev({ repeat: calendarRepeat, newUnit: unit('workday'), newEvery: 5, today: '2026-08-12', who: 'Claire', days: null });
    expect(b).toEqual({ ok: false, sentence: 'Les jours de travail n’ont pas pu être lus : la façon de compter n’est pas changée.' });
    expect(R.MODE_UNREAD_DAYS).toBe('Les jours de travail n’ont pas pu être lus : la façon de compter n’est pas changée.');
    const out = dialog({ repeat: calendarRepeat, today: '2026-08-12', who: 'Claire', days: { ok: false, why: dueUnreadFor('Claire') }, initial: { unit: 'workday', every: 5 } });
    expect(out).toContain(unreadPeople);
    expect(out).not.toContain('data-testid="repeat-mode-confirm"');
    noStraightApostrophe(out);
  });
  it('3.11 vers les jours du calendrier : proposé, la prochaine date dite, aucune liste, la phrase ; jamais une liste comptée avec les jours de l’équipe [rouge attendu]', () => {
    const a = prev({ repeat: workRepeat, newUnit: 'week', newEvery: 1, today: '2026-08-10', who: 'Claire', days: { ok: false, why: dueUnreadFor('Claire') } });
    expect(a).toMatchObject({ ok: true, firstOn: '2026-08-10', lost: null });
    const pf = 'Les jours de travail de Claire ne se lisent pas depuis ce compte : les dates de l’ancienne façon qui n’ont pas donné de carte ne sont pas listées, et ne seront plus proposées.';
    expect(R.listUnreadPeople('Claire')).toBe(pf);
    expect(a.sentences).toContain(pf);
    const b = prev({ repeat: workRepeat, newUnit: 'week', newEvery: 1, today: '2026-08-10', who: 'Claire', days: null });
    expect(b).toMatchObject({ ok: true, lost: null });
    const unread = 'Les jours de travail n’ont pas pu être lus : les dates de l’ancienne façon qui n’ont pas donné de carte ne sont pas listées, et ne seront plus proposées.';
    expect(R.LIST_UNREAD_DAYS).toBe(unread);
    expect(b.sentences).toContain(unread);
    const out = dialog({ repeat: workRepeat, today: '2026-08-10', who: 'Claire', days: { ok: false, why: dueUnreadFor('Claire') }, initial: { unit: 'week', every: 1 } });
    expect(out).toContain('data-testid="repeat-mode-confirm"');
    expect(out).toContain(pf);
    expect(out).not.toMatch(/5 et 7 août/);
    noStraightApostrophe(out);
  });
});

describe('3.12 — échéance qui se répète : bouton et fenêtre', () => {
  const prev = (a: Record<string, unknown>) => MC.previewDueModeChange!(a);
  const dialog = (a: Record<string, unknown>) => renderToStaticMarkup(createElement(DueModeChangeDialog, { onConfirm: () => undefined, onClose: () => undefined, ...a } as never));
  const inService = { dueRepeats: [dueRepeat()] };
  it('3.12 le bouton est là quand la série est en service ; absent sans série, sans le droit d’écrire, carte en lecture seule [rouge attendu]', () => {
    const on = section(ui({}, inService));
    expect(on).toContain('data-testid="due-mode-change"');
    expect(on).toContain('Changer la façon de compter…');
    noStraightApostrophe(on);
    expect(section(ui())).not.toContain('due-mode-change');
    expect(section(ui({ dueSet: false }, inService))).not.toContain('due-mode-change');
    expect(section(ui({}, inService), false)).not.toContain('due-mode-change');
  });
  it('3.12 la fenêtre : unités de l’autre mode, phrase de la prochaine échéance avec l’origine, échéance de la carte qui ne bouge pas [rouge attendu]', () => {
    const out = dialog({ repeat: dueRepeat({ unit: 'day', every: 2 }), dueOn: '2026-08-07', who: null, days: okDays(), initial: { unit: 'workday', every: 2 } });
    expect(optionValues(out, 'due-mode-unit')).toEqual(['workday']);
    expect(out).toContain('La prochaine échéance comptera en jours de travail (jours de l’équipe), à partir de l’échéance de cette carte, le 07/08/2026, qui ne bouge pas.');
    expect(out).toContain('data-testid="due-mode-confirm"');
    expect(out).toContain('Changer à partir d’aujourd’hui');
    noStraightApostrophe(out);
    const back = dialog({ repeat: dueRepeat({ unit: unit('workday'), every: 2 }), dueOn: '2026-08-07', who: null, days: okDays(), initial: { unit: 'day', every: 2 } });
    expect(optionValues(back, 'due-mode-unit')).toEqual(['day', 'week', 'month']);
    expect(back).toContain('La prochaine échéance comptera en jours du calendrier, à partir de l’échéance de cette carte, le 07/08/2026, qui ne bouge pas.');
  });
  it('3.12 compte qui ne lit pas les jours de la personne de la carte : le geste reste proposé, la fenêtre dit que l’échéance n’avancera pas depuis ce compte [rouge attendu]', () => {
    const out = dialog({ repeat: dueRepeat({ unit: 'day', every: 2 }), dueOn: '2026-08-07', who: 'Claire', days: { ok: false, why: dueUnreadFor('Claire') }, initial: { unit: 'workday', every: 2 } });
    expect(out).toContain('data-testid="due-mode-confirm"');
    expect(out).toContain('Depuis ce compte, l’échéance n’avancera pas : les jours de travail de Claire ne s’y lisent pas.');
    noStraightApostrophe(out);
  });
  it('3.12 confirmer envoie UN seul setDueRepeat avec modeChange: true, sans l’échéance de la carte [rouge attendu]', async () => {
    const pv = prev({ repeat: dueRepeat({ unit: 'day', every: 2, anchorDay: 7, paused: false }), dueOn: '2026-08-07', newUnit: unit('workday'), newEvery: 2, who: null, days: okDays() });
    expect(pv).toMatchObject({ ok: true });
    const setDueRepeat = vi.fn(async () => undefined);
    expect(await MC.confirmDueModeChange!({ setDueRepeat }, I, pv)).toEqual({ ok: true });
    expect(setDueRepeat).toHaveBeenCalledTimes(1);
    expect(setDueRepeat).toHaveBeenCalledWith(I, { unit: 'workday', every: 2, anchorDay: 7 }, false, true);
  });
});

describe('3.13 — refus du serveur dits tels quels', () => {
  const SENTENCES = [
    'La façon de compter de cette répétition a été changée sur un autre poste : rien n’a été modifié. Rouvrez-la pour voir ce changement, puis refaites votre réglage (s’il n’apparaît pas, mettez l’application à jour).',
    'La façon de compter de cette échéance a été réglée ou changée sur un autre poste : rien n’a été modifié. Rouvrez la carte pour voir ce réglage, puis refaites le vôtre (s’il n’apparaît pas, mettez l’application à jour).',
    'Cette répétition compte déjà ainsi : rien n’a été modifié.',
    'La répétition a changé entre-temps (une carte a été faite) : rouvrez-la et refaites le changement.',
    'L’échéance de cette carte a avancé entre-temps : ouvrez la carte suivante et refaites le changement.',
    'Cette échéance compte déjà ainsi : rien n’a été modifié.',
  ];
  const saved = repeat({ unit: 'day', every: 7, lastOn: '2026-08-10' });
  it('3.13 la fenêtre reste ouverte et dit la phrase ; aucune apostrophe droite, aucun mot interdit [rouge attendu]', async () => {
    for (const s of SENTENCES) {
      expect(s).not.toContain("'");
      expect(s).not.toMatch(FORBIDDEN);
      const pv = MC.previewRepeatModeChange!({ repeat: saved, newUnit: unit('workday'), newEvery: 5, today: '2026-08-12', who: null, days: okDays() });
      const out = await MC.confirmRepeatModeChange!({ saveRepeat: async () => Promise.reject(new Error(s)) }, pv);
      expect(out).toEqual({ ok: false, sentence: s });
      const html = renderToStaticMarkup(createElement(RepeatModeChangeDialog, { repeat: saved, today: '2026-08-12', who: null, days: okDays(), initial: { unit: 'workday', every: 5 }, error: s, onConfirm: () => undefined, onClose: () => undefined } as never));
      expect(html).toContain(s.replace(/’/g, '’'));
      expect(html).toContain('role="alert"');
      expect(html).toContain('data-testid="repeat-mode-confirm"');
      noStraightApostrophe(html);
      const dpv = MC.previewDueModeChange!({ repeat: dueRepeat(), dueOn: '2026-08-07', newUnit: unit('workday'), newEvery: 2, who: null, days: okDays() });
      expect(await MC.confirmDueModeChange!({ setDueRepeat: async () => Promise.reject(new Error(s)) }, I, dpv)).toEqual({ ok: false, sentence: s });
    }
  });
});

describe('3.14 — « Créer aussi les cartes manquées » après un changement', () => {
  const rights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
  const missed = [{ repeatId: C, title: 'Point', dates: ['2026-08-12'], older: 0 }];
  const run = async (repeats: CardRepeatRecord[]) => {
    const seen: string[] = [];
    const call = async (m: string) => {
      seen.push(m);
      if (m === 'automation.beginRun') throw Object.assign(new Error('déjà faite'), { code: 'CONFLICT' });
      throw new Error(`appel inattendu : ${m}`);
    };
    const out = await OP.createMissed(call as never, { ctx: ctxOf(daysOf), repeats, today: '2026-08-12', station: 's', rights, missed });
    return { seen, out };
  };
  it('3.14 la répétition relue a une nouvelle première date : aucune date d’avant n’est envoyée, la raison est dite [rouge attendu]', async () => {
    const changed = repeat({ unit: 'day', every: 5, firstOn: '2026-08-17', dueOffset: null });
    const { seen, out } = await run([changed]);
    expect(seen).not.toContain('automation.beginRun');
    expect(R.REPEAT_NA_CHANGED).toBe('Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau');
    expect(missedLinesOf(out)).toContain('Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau (Point).');
    expect(missedLinesOf(out).join('\n')).not.toContain("'");
  });
  it('3.14 sans changement, la date du bandeau est envoyée comme aujourd’hui [témoin : vert avant et après]', async () => {
    const same = repeat({ unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null });
    const { seen, out } = await run([same]);
    expect(seen.filter((m) => m === 'automation.beginRun')).toHaveLength(1);
    expect(missedLinesOf(out).join('\n')).not.toContain(R.REPEAT_NA_CHANGED); // la raison du changement n’est dite que pour une date d’avant la première date
  });
});

/* ================================================================================================ Relance 1 de CAL-l : R2 à R6 */

describe('relance 1, R2 — « Changer la façon de compter… » de l’échéance quand la carte n’a pas d’échéance', () => {
  const noDue = (u: AutomationsUi) => renderToStaticMarkup(createElement(DueRepeatSection, { item: dueItem({}), def: def as never, projectId: P, ui: u, writable: true }));
  const inService = { dueRepeats: [dueRepeat()] };
  const button = (html: string) => html.match(/<button[^>]*data-testid="due-mode-change"[^>]*>/)?.[0] ?? '';
  it('R2 [rouge attendu] sans échéance, le bouton est grisé et la phrase « DUE_NEEDS_DATE » est dite ; avec échéance, il est actif', () => {
    const out = noDue(ui({}, inService));
    expect(button(out)).toContain('disabled');
    expect(button(out)).toContain('aria-describedby="card-due-why"');
    expect(out).toContain(`id="card-due-why"`);
    expect(out).toContain(DM.DUE_NEEDS_DATE);
    const withDue = section(ui({}, inService));
    expect(button(withDue)).not.toContain('disabled');
    expect(withDue).not.toContain(DM.DUE_NEEDS_DATE);
  });
  it('R2 [rouge attendu] sans le droit de régler, la phrase de la date n’est pas dite pour le bouton absent', () => {
    expect(noDue(ui({ dueSet: false }, inService))).not.toContain('due-mode-change');
  });
});

describe('relance 1, R3 — nombre invalide : jamais remplacé en silence par 1', () => {
  const state = (a: Partial<Parameters<typeof dueToggleState>[0]> = {}) => dueToggleState({ busy: false, canSet: true, hasRepeat: false, due: '2026-08-07', everyValid: true, ...a });
  it('R3 [rouge attendu] case grisée et phrase des nombres tant que le nombre est invalide, à la création seulement', () => {
    expect(state()).toEqual({ disabled: false, why: null });
    expect(state({ everyValid: false })).toEqual({ disabled: true, why: RULE_EVERY_MESSAGE });
    expect(state({ due: null, everyValid: false })).toEqual({ disabled: true, why: DM.DUE_NEEDS_DATE });
    // décocher une série en service reste possible, quel que soit le nombre saisi
    expect(state({ hasRepeat: true, everyValid: false })).toEqual({ disabled: false, why: null });
    expect(state({ canSet: false })).toEqual({ disabled: true, why: null });
    expect(state({ busy: true })).toEqual({ disabled: true, why: null });
  });
});

describe('relance 1, R4 — point final des refus de l’avance (QL-4)', () => {
  const rule = { unit: unit('workday'), every: 2, anchorDay: 7 };
  const item = { id: I, typeKey: 'action', fields: { echeance: '2026-08-07' } } as never;
  it('R4 [rouge attendu] « … ne se lisent pas depuis ce compte. » et « … n’ont pas pu être lus. » avec le point final de la fiche', () => {
    const limited = dueDaysFrom({ calendars: { team: null, people: [], project: null } as never, readsPeople: false, me: 'Basile' }, '2026-08-07');
    const l = planDue(ctxOf(limited), item, rule, '2026-08-07');
    expect(l).toEqual({ ok: false, why: `${dueUnreadFor('Claire')}.` });
    expect(DM.dueRefused((l as { why: string }).why)).toBe('L’échéance n’a pas avancé : les jours de travail de Claire ne se lisent pas depuis ce compte.');
    const none = planDue(ctxOf(undefined), item, rule, '2026-08-07');
    expect(none).toEqual({ ok: false, why: `${DUE_DAYS_UNREAD}.` });
    expect(DM.dueRefused((none as { why: string }).why)).toBe('L’échéance n’a pas avancé : les jours de travail n’ont pas pu être lus.');
  });
  it('R4 [rouge attendu] une lecture qui échoue dit la même phrase, avec son point ; une raison qui a déjà un point n’en prend pas un deuxième', () => {
    const boom = planDue(ctxOf((() => { throw new Error('x'); }) as never), item, rule, '2026-08-07');
    expect(boom).toEqual({ ok: false, why: `${DUE_DAYS_UNREAD}.` });
    const already = planDue(ctxOf((() => ({ ok: false, why: 'Raison déjà finie.' })) as never), item, rule, '2026-08-07');
    expect(already).toEqual({ ok: false, why: 'Raison déjà finie.' });
  });
});

describe('relance 1, R5 — la phrase du mode dans l’échéance qui se répète', () => {
  it('R5 [rouge attendu] série en jours de travail : la phrase renvoie à « Changer la façon de compter » ; série du calendrier : la phrase inverse ; sans série ou sans droit : aucune', () => {
    const work = section(ui({}, { dueRepeats: [dueRepeat({ unit: unit('workday') })] }));
    expect(work).toContain('data-testid="due-repeat-mode"');
    expect(work).toContain(R.REPEAT_MODE_HELP_WORKDAY.trim());
    expect(work).not.toContain(R.REPEAT_MODE_HELP_CALENDAR.trim());
    const cal = section(ui({}, { dueRepeats: [dueRepeat({ unit: 'week' })] }));
    expect(cal).toContain(R.REPEAT_MODE_HELP_CALENDAR.trim());
    expect(cal).not.toContain(R.REPEAT_MODE_HELP_WORKDAY.trim());
    expect(section(ui())).not.toContain('due-repeat-mode');
    expect(section(ui({}, { dueRepeats: [dueRepeat()] }), false)).not.toContain('due-repeat-mode');
    noStraightApostrophe(work);
  });
});

describe('relance 1, R6 — l’aperçu du geste dit la vraie raison', () => {
  const away = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-08-08', to: '2999-12-31', part: 'day' as const }], holidays: () => [] });
  it('R6 + Q4 [rouge attendu] ancienne façon en jours de travail, absence jusqu’en 2999 et rien de dû : aucune phrase des bornes, aucune liste, jamais « Les jours de travail n’ont pas pu être lus »', () => {
    const pv = MC.previewRepeatModeChange!({
      repeat: repeat({ unit: unit('workday'), every: 1, firstOn: '2026-08-03', lastOn: '2026-08-07' }),
      newUnit: unit('week'),
      newEvery: 1,
      today: '2026-08-10',
      who: null,
      days: { ok: true, calendar: away, origin: 'jours de Claire' },
    });
    expect(pv.ok).toBe(true);
    // Relance 2, Q4 : rien n'est dû, la liste des dates perdues est vide ; la fenêtre ne dit pas la prochaine carte puis « la date suivante ne peut pas être comptée ».
    expect(pv.lost).toEqual({ dates: [], older: 0 });
    expect(pv.sentences.join(' ')).toContain('prochaine carte le 14/08/2026');
    expect(pv.sentences.join(' ')).not.toContain(WORKDAY_NONE_MESSAGE);
    expect(pv.sentences.join(' ')).not.toContain('Ces dates n’ont pas donné de carte');
    expect(pv.sentences.join(' ')).not.toContain('Les jours de travail n’ont pas pu être lus');
  });
});

/* ================================================================================================ Relance 1 de CAL-l : R12 (essais faibles) */

// Crochets tenus à la main (voir `fake` en tête) : les composants sont appelés comme des fonctions, leurs gestionnaires sont appelés pour de vrai.
type El = { type: unknown; props: Record<string, unknown> };
const isEl = (n: unknown): n is El => typeof n === 'object' && n !== null && 'props' in n && 'type' in n;
const findAll = (node: unknown, want: (e: El) => boolean, out: El[] = []): El[] => {
  if (Array.isArray(node)) for (const n of node) findAll(n, want, out);
  else if (isEl(node)) {
    if (want(node)) out.push(node);
    findAll(node.props['children'], want, out);
  }
  return out;
};
const byTestId = (tree: unknown, id: string): El[] => findAll(tree, (e) => e.props['data-testid'] === id);
/** Monte un composant : chaque appel du rendu relit l'état gardé (comme un nouveau rendu de React). */
const mount = (component: unknown, props: unknown): (() => unknown) => {
  const slots: (typeof fake.slots)[number][] = [];
  return () => {
    fake.slots = slots;
    fake.i = 0;
    fake.on = true;
    try {
      return (component as (p: unknown) => unknown)(props);
    } finally {
      fake.on = false;
    }
  };
};
/** Appelle pour de vrai le gestionnaire d'un élément trouvé (l'élément doit exister : un outil qui ne trouve rien ne prouverait rien). */
const fire = (e: El | undefined, handler = 'onClick', ...args: unknown[]): void => {
  expect(e, `élément portant ${handler}`).toBeDefined();
  (e!.props[handler] as (...a: unknown[]) => void)(...args);
};
const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const cancelButton = (tree: unknown): El | undefined => findAll(tree, (e) => e.type === Button && e.props['children'] === R.REPEAT_CANCEL)[0];
const dialogsOf = (tree: unknown, kind: unknown): El[] => findAll(tree, (e) => e.type === kind);

/** Globales du navigateur dont les gestionnaires ont besoin (`document.activeElement`, `window.setTimeout`) ; les délais sont relevés puis joués à la main. */
const browser = { timers: [] as (() => void)[], focus: vi.fn(), saved: {} as Record<string, unknown> };
beforeEach(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  browser.saved = { window: g['window'], document: g['document'] };
  browser.timers = [];
  browser.focus = vi.fn();
  g['window'] = { setTimeout: (f: () => void) => void browser.timers.push(f) };
  g['document'] = { activeElement: { focus: browser.focus } };
  fake.days = daysOf;
  fake.reads = [];
});
afterEach(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  g['window'] = browser.saved['window'];
  g['document'] = browser.saved['document'];
  fake.days = null;
  fake.on = false;
});

describe('relance 1, R12 — la personne et les jours que le panneau et la section donnent à la fenêtre du geste (ecrans-3, couverture-5)', () => {
  const calendarRepeat = () => repeat({ unit: 'day', every: 1, firstOn: '2026-08-03', lastOn: '2026-08-10' });
  const openPanel = async (templateFields: Record<string, unknown>, repeats: CardRepeatRecord[] = [calendarRepeat()]) => {
    const u = ui({ me: 'Basile', today: () => '2026-08-10' } as never, { cardRepeats: repeats });
    const render = mount(AutomationRepeatsPanel, { ui: u, editorBoard: async () => ctxOf(undefined, templateFields) });
    fire(byTestId(render(), 'repeat-mode-change')[0]);
    await settle();
    return { render, dialog: dialogsOf(render(), RepeatModeChangeDialog)[0] };
  };
  const openSection = async (fields: Record<string, unknown>) => {
    const u = ui({ me: 'Basile', today: () => '2026-08-10' } as never, { dueRepeats: [dueRepeat()] });
    const render = mount(DueRepeatSection, { item: dueItem(fields), def: def as never, projectId: P, ui: u, writable: true });
    fire(byTestId(render(), 'due-mode-change')[0]);
    await settle();
    return { render, dialog: dialogsOf(render(), DueModeChangeDialog)[0] };
  };

  it('ecrans-3 panneau : modèle sans responsable, valeur par défaut Claire → who = Claire, UNE lecture des jours, jours de Claire, fenêtre comptée avec eux [rouge attendu]', async () => {
    const { dialog } = await openPanel({});
    expect(dialog, 'la fenêtre du geste est ouverte').toBeDefined();
    expect(dialog!.props['who']).toBe('Claire');
    expect(fake.reads).toEqual([['Basile', '2026-08-10', P]]);
    expect(dialog!.props['days']).toMatchObject({ ok: true, origin: 'jours de Claire' });
    expect(dialog!.props['today']).toBe('2026-08-10');
    // La fenêtre rendue avec ces propriétés compte avec Claire (mardi 11 fermé → mercredi 12), pas avec l'équipe (mardi 11).
    const html = renderToStaticMarkup(createElement(RepeatModeChangeDialog, { ...dialog!.props, initial: { unit: unit('workday'), every: 1 } } as never));
    expect(html).toContain('Les prochaines dates compteront en jours de travail (jours de Claire), à partir de la dernière carte faite, le 10/08/2026 : prochaine carte le 12/08/2026.');
    expect(html).not.toContain('jours de l’équipe');
  });
  it('ecrans-3 panneau : responsable posé dans le modèle → ce responsable ; modèle introuvable → aucune personne, jours de l’équipe, une seule lecture chaque fois [rouge attendu]', async () => {
    const paul = await openPanel({ responsable: 'Paul' });
    expect(paul.dialog!.props['who']).toBe('Paul');
    expect(paul.dialog!.props['days']).toMatchObject({ origin: 'jours de Paul' });
    expect(fake.reads).toHaveLength(1);
    fake.reads = [];
    const none = await openPanel({}, [repeat({ templateId: S, unit: 'day', every: 1, lastOn: '2026-08-10' })]);
    expect(none.dialog!.props['who']).toBeNull();
    expect(none.dialog!.props['days']).toMatchObject({ origin: 'jours de l’équipe' });
    expect(fake.reads).toHaveLength(1);
  });
  it('couverture-5 section : carte sans responsable, valeur par défaut Claire → who = Claire, UNE lecture des jours de ce projet ; responsable posé → ce responsable [rouge attendu]', async () => {
    const vide = await openSection({ echeance: '2026-08-07' });
    expect(vide.dialog, 'la fenêtre du geste est ouverte').toBeDefined();
    expect(vide.dialog!.props['who']).toBe('Claire');
    expect(vide.dialog!.props['days']).toMatchObject({ ok: true, origin: 'jours de Claire' });
    expect(vide.dialog!.props['dueOn']).toBe('2026-08-07');
    expect(fake.reads).toEqual([['Basile', '2026-08-10', P]]);
    // La prochaine échéance de la fenêtre est comptée avec les jours de Claire.
    const html = renderToStaticMarkup(createElement(DueModeChangeDialog, { ...vide.dialog!.props, initial: { unit: unit('workday'), every: 2 } } as never));
    expect(html).toContain('jours de Claire');
    expect(html).not.toContain('jours de l’équipe');
    fake.reads = [];
    const paul = await openSection({ echeance: '2026-08-07', responsable: 'Paul' });
    expect(paul.dialog!.props['who']).toBe('Paul');
    expect(paul.dialog!.props['days']).toMatchObject({ origin: 'jours de Paul' });
    expect(fake.reads).toHaveLength(1);
  });
  it('couverture-5 les jours non lus sont transmis tels quels à la fenêtre, panneau comme section [rouge attendu]', async () => {
    fake.days = (who: string | null) => ({ ok: false, why: dueUnreadFor(who ?? '') });
    const { dialog } = await openPanel({});
    expect(dialog!.props['days']).toEqual({ ok: false, why: dueUnreadFor('Claire') });
    const s = await openSection({ echeance: '2026-08-07' });
    expect(s.dialog!.props['days']).toEqual({ ok: false, why: dueUnreadFor('Claire') });
  });
});

describe('relance 1, R12 — « Annuler » n’envoie rien : gestionnaires appelés pour de vrai (ecrans-5, couverture-17)', () => {
  const saved = () => repeat({ unit: 'day', every: 7, lastOn: '2026-08-10', column: COL, dueOffset: 3 });

  it('fenêtre de la carte : « Annuler » et la fermeture de la fenêtre (Échap) appellent onClose, jamais onConfirm ; « Changer… » appelle onConfirm une fois avec l’aperçu [rouge attendu]', () => {
    const props = { repeat: saved(), today: '2026-08-12', who: null, days: okDays(), initial: { unit: unit('workday'), every: 5 }, onConfirm: vi.fn(), onClose: vi.fn() };
    const tree = mount(RepeatModeChangeDialog, props)();
    // Témoin de l'outil : le bouton de confirmation est trouvé et appelle bien onConfirm (sans cela, « rien n'est appelé » ne prouverait rien).
    fire(byTestId(tree, 'repeat-mode-confirm')[0]);
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).toHaveBeenCalledWith(expect.objectContaining({ ok: true, firstOn: '2026-08-17' }));
    expect(props.onClose).not.toHaveBeenCalled();
    props.onConfirm.mockClear();
    fire(cancelButton(tree));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    fire(findAll(tree, (e) => e.type === Modal)[0], 'onClose');
    expect(props.onClose).toHaveBeenCalledTimes(2);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });
  it('fenêtre de l’échéance : « Annuler » et Échap appellent onClose, jamais onConfirm ; « Changer… » appelle onConfirm une fois [rouge attendu]', () => {
    const props = { repeat: dueRepeat({ unit: 'day', every: 2 }), dueOn: '2026-08-07', who: null, days: okDays(), initial: { unit: unit('workday'), every: 2 }, onConfirm: vi.fn(), onClose: vi.fn() };
    const tree = mount(DueModeChangeDialog, props)();
    fire(byTestId(tree, 'due-mode-confirm')[0]);
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    props.onConfirm.mockClear();
    fire(cancelButton(tree));
    fire(findAll(tree, (e) => e.type === Modal)[0], 'onClose');
    expect(props.onClose).toHaveBeenCalledTimes(2);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });
  it('panneau : fenêtre ouverte, « Annuler » → fenêtre fermée, aucun saveRepeat, focus rendu au bouton de la ligne ; confirmer envoie ensuite UN seul saveRepeat et ferme [rouge attendu]', async () => {
    const saveRepeat = vi.fn(async () => undefined);
    const u = ui({ me: 'Basile', today: () => '2026-08-12', saveRepeat } as never, { cardRepeats: [saved()] });
    const render = mount(AutomationRepeatsPanel, { ui: u, editorBoard: async () => ctxOf(undefined, {}) });
    const openIt = async () => {
      fire(byTestId(render(), 'repeat-mode-change')[0]);
      await settle();
      return dialogsOf(render(), RepeatModeChangeDialog)[0]!;
    };
    expect(dialogsOf(render(), RepeatModeChangeDialog)).toHaveLength(0);
    const first = await openIt();
    // Le vrai « Annuler » de la fenêtre ouverte (rendue avec les propriétés que le panneau lui donne), relié au vrai onClose du panneau.
    fire(cancelButton(mount(RepeatModeChangeDialog, first.props)()));
    expect(dialogsOf(render(), RepeatModeChangeDialog)).toHaveLength(0);
    for (const t of browser.timers.splice(0)) t();
    expect(browser.focus).toHaveBeenCalledTimes(1);
    expect(saveRepeat).not.toHaveBeenCalled();
    // Rouverte, puis fermée par Échap : même résultat.
    const again = await openIt();
    fire(findAll(mount(RepeatModeChangeDialog, again.props)(), (e) => e.type === Modal)[0], 'onClose');
    expect(dialogsOf(render(), RepeatModeChangeDialog)).toHaveLength(0);
    expect(saveRepeat).not.toHaveBeenCalled();
    // Rouverte puis confirmée par le vrai bouton : un seul appel avec la ligne enregistrée et la nouvelle façon de compter ; la fenêtre se ferme.
    const third = await openIt();
    fire(byTestId(mount(RepeatModeChangeDialog, { ...third.props, initial: { unit: unit('workday'), every: 5 } })(), 'repeat-mode-confirm')[0]);
    await settle();
    expect(saveRepeat).toHaveBeenCalledTimes(1);
    expect(saveRepeat).toHaveBeenCalledWith(expect.objectContaining({ id: C, unit: 'workday', every: 5, modeChangeOn: '2026-08-12' }));
    expect(dialogsOf(render(), RepeatModeChangeDialog)).toHaveLength(0);
  });
  it('section : « Annuler » → fenêtre fermée, aucun setDueRepeat ; confirmer envoie UN seul setDueRepeat avec modeChange: true [rouge attendu]', async () => {
    const setDueRepeat = vi.fn(async () => undefined);
    const u = ui({ me: 'Basile', today: () => '2026-08-10', setDueRepeat } as never, { dueRepeats: [dueRepeat({ unit: 'day', every: 2 })] });
    const render = mount(DueRepeatSection, { item: dueItem({ echeance: '2026-08-07' }), def: def as never, projectId: P, ui: u, writable: true });
    const openIt = async () => {
      fire(byTestId(render(), 'due-mode-change')[0]);
      await settle();
      return dialogsOf(render(), DueModeChangeDialog)[0]!;
    };
    const first = await openIt();
    fire(cancelButton(mount(DueModeChangeDialog, first.props)()));
    expect(dialogsOf(render(), DueModeChangeDialog)).toHaveLength(0);
    expect(setDueRepeat).not.toHaveBeenCalled();
    const second = await openIt();
    fire(byTestId(mount(DueModeChangeDialog, { ...second.props, initial: { unit: unit('workday'), every: 2 } })(), 'due-mode-confirm')[0]);
    await settle();
    expect(setDueRepeat).toHaveBeenCalledTimes(1);
    expect(setDueRepeat).toHaveBeenCalledWith(I, { unit: 'workday', every: 2, anchorDay: 7 }, false, true);
    expect(dialogsOf(render(), DueModeChangeDialog)).toHaveLength(0);
  });
  it('refus du serveur : la fenêtre RESTE ouverte avec la phrase, panneau comme section, rien n’est fermé [rouge attendu]', async () => {
    const sentence = 'Cette répétition compte déjà ainsi : rien n’a été modifié.';
    const saveRepeat = vi.fn(async () => Promise.reject(new Error(sentence)));
    const pu = ui({ me: 'Basile', today: () => '2026-08-12', saveRepeat } as never, { cardRepeats: [saved()] });
    const panelRender = mount(AutomationRepeatsPanel, { ui: pu, editorBoard: async () => ctxOf(undefined, {}) });
    fire(byTestId(panelRender(), 'repeat-mode-change')[0]);
    await settle();
    const open = dialogsOf(panelRender(), RepeatModeChangeDialog)[0]!;
    fire(byTestId(mount(RepeatModeChangeDialog, { ...open.props, initial: { unit: unit('workday'), every: 5 } })(), 'repeat-mode-confirm')[0]);
    await settle();
    const still = dialogsOf(panelRender(), RepeatModeChangeDialog)[0];
    expect(still, 'la fenêtre reste ouverte').toBeDefined();
    expect(still!.props['error']).toBe(sentence);
    const setDueRepeat = vi.fn(async () => Promise.reject(new Error(sentence.replace('répétition', 'échéance'))));
    const su = ui({ me: 'Basile', today: () => '2026-08-10', setDueRepeat } as never, { dueRepeats: [dueRepeat({ unit: 'day', every: 2 })] });
    const sectionRender = mount(DueRepeatSection, { item: dueItem({ echeance: '2026-08-07' }), def: def as never, projectId: P, ui: su, writable: true });
    fire(byTestId(sectionRender(), 'due-mode-change')[0]);
    await settle();
    const dueOpen = dialogsOf(sectionRender(), DueModeChangeDialog)[0]!;
    fire(byTestId(mount(DueModeChangeDialog, { ...dueOpen.props, initial: { unit: unit('workday'), every: 2 } })(), 'due-mode-confirm')[0]);
    await settle();
    const dueStill = dialogsOf(sectionRender(), DueModeChangeDialog)[0];
    expect(dueStill, 'la fenêtre reste ouverte').toBeDefined();
    expect(dueStill!.props['error']).toBe('Cette échéance compte déjà ainsi : rien n’a été modifié.');
    // La fenêtre de l'échéance rendue avec l'erreur dit la phrase en alerte, avec le bouton de confirmation (comme celle de la carte en 3.13).
    const html = renderToStaticMarkup(createElement(DueModeChangeDialog, { ...dueStill!.props, initial: { unit: unit('workday'), every: 2 } } as never));
    expect(html).toContain('role="alert"');
    expect(html).toContain('Cette échéance compte déjà ainsi : rien n’a été modifié.');
    expect(html).toContain('data-testid="due-mode-confirm"');
    noStraightApostrophe(html);
  });
});

describe('relance 1, R12 — `use-open-repeats` appelle bien les deux prédicats (ecrans-6)', () => {
  const nodeFs = 'node:fs';
  const source = async (): Promise<string> =>
    ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string })
      .readFileSync(new URL('../../src/renderer/features/projects/views/use-open-repeats.ts', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
  it('ecrans-6 à l’ouverture : needsDaysBeforePlan(state.cardRepeats) commande la lecture des jours, AVANT planOpenings [rouge attendu]', async () => {
    const src = await source();
    const at = src.indexOf('planOpenings(ctx');
    expect(at, 'planOpenings est appelé').toBeGreaterThan(-1);
    const before = src.slice(0, at);
    expect(before).toMatch(/if \(needsDaysBeforePlan\(state\.cardRepeats\)\) ctx\.dueDays = await readDays\(\);\s*const planned = $/);
    expect(before).toMatch(/const readDays = \(\) => loadDueDays\(scope\.me \?\? '', today, cur\.projectId\);/);
  });
  it('ecrans-6 « Créer aussi les cartes manquées » (makeMissed) : needsDaysForMissed(state.cardRepeats, wanted) commande la lecture, AVANT createMissed [rouge attendu]', async () => {
    const src = await source();
    const at = src.indexOf('const makeMissed');
    expect(at, 'makeMissed existe').toBeGreaterThan(-1);
    const body = src.slice(at);
    const read = body.search(/if \(needsDaysForMissed\(state\.cardRepeats, wanted\)\) ctx\.dueDays = await loadDueDays\(scope\.me \?\? '', today, cur\.projectId\);/);
    const create = body.indexOf('await createMissed(');
    expect(read, 'la lecture des jours est conditionnée par needsDaysForMissed').toBeGreaterThan(-1);
    expect(create, 'createMissed est appelé').toBeGreaterThan(-1);
    expect(read).toBeLessThan(create);
  });
});

describe('relance 1, R12 — mots interdits avec lettres accentuées (ecrans-7)', () => {
  it('ecrans-7 la détection voit « événement(s) » et « règle(s) » en début, milieu et fin de phrase, en minuscules et en capitales [rouge attendu avec l’ancien \\b]', () => {
    for (const phrase of ['Un événement est noté.', 'Aucun événement.', 'Des événements, ici.', 'Voir l’événement', 'ÉVÉNEMENTS', 'Les règles ci-dessous', 'Une règle.', 'Un évènement.']) expect(phrase, phrase).toMatch(FORBIDDEN);
    // Pas de faux positif au milieu d'un autre mot.
    for (const phrase of ['Les prochaines dates', 'Une description', 'Les jours de travail', 'Quotation']) expect(phrase, phrase).not.toMatch(FORBIDDEN);
  });
});

describe('relance 1, R12 — les délais de l’e2e comprennent la garde de minuit (ecrans-4)', () => {
  const nodeFs = 'node:fs';
  it('ecrans-4 chaque test.setTimeout de cal-cadence-jours.spec.ts ajoute MIDNIGHT_WAIT, et MIDNIGHT_WAIT couvre l’attente maximale de stableToday() (600 s + 5 s) [rouge attendu]', async () => {
    const spec = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../e2e/cal-cadence-jours.spec.ts', import.meta.url), 'utf8');
    expect(spec).toMatch(/const MIDNIGHT_WAIT = 10 \* 60_000 \+ 5_000;/);
    // La garde attend au plus 600 s avant minuit, plus 5 s : MIDNIGHT_WAIT est cette borne même.
    expect(spec).toMatch(/if \(untilMidnight <= MIDNIGHT_WAIT - 5_000\) await new Promise\(\(r\) => setTimeout\(r, untilMidnight \+ 5_000\)\);/);
    const timeouts = [...spec.matchAll(/test\.setTimeout\(([^)]*)\)/g)].map((m) => m[1]!);
    const tests = [...spec.matchAll(/^test\(/gm)];
    expect(tests.length).toBeGreaterThanOrEqual(3);
    expect(timeouts).toHaveLength(tests.length);
    for (const t of timeouts) expect(t).toMatch(/^\d[\d_]* \+ MIDNIGHT_WAIT$/);
  });
});
