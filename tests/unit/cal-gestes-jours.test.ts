/**
 * CAL-f (UC-16, UC-15 ; D-136 Q1, Q3, Q4 (a) ; D-164) — les deux nombres qui écrivent une date comptent des jours de travail : le bouton
 * « échéance dans N jours » (aujourd'hui exclu) et l'échéance « N jours après » d'une carte qui se répète (la date de la répétition exclue).
 * Règles pures, horloge et dates écrites en dur (mercredi 2026-08-05, samedi 2026-08-08), calendriers de l'équipe ou d'une personne sans
 * changement de rythme. L'écran ne devine jamais : jours non lus = échéance non posée, le reste du geste se fait, la phrase le dit.
 */
import { describe, expect, it } from 'vitest';
import {
  DUE_DAYS_UNREAD,
  DUE_NO_WORKDAY,
  dueInWorkdays,
  planButtonRun,
  type ButtonSpec,
  type DueDaysOf,
  type PlanCard,
  type PlanRights,
  type PlanState,
} from '../../src/core/domain/automation-steps';
import { dueOfOccurrence } from '../../src/core/domain/automation-repeat';
import { createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';

const COL = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a01';
const TPL = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a09';
const WED = '2026-08-05';
const SAT = '2026-08-08';
const ALL: PlanRights = { place: true, setDone: true, labels: true, edit: true, archive: true, comment: true, create: true };

const week = (extra: { closed?: { from: string; to: string }[] } = {}): WorkCalendar =>
  createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: (extra.closed ?? []).map((c) => ({ ...c, part: 'day' as const })), holidays: () => [] });
const sevenDays = (): WorkCalendar => createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7], holidays: () => [] });

/** Calendriers par personne ; une personne inconnue a les jours de l'équipe. `calls` garde les noms demandés. */
function daysOf(people: Record<string, WorkCalendar>, team: WorkCalendar = week(), calls: (string | null)[] = []): DueDaysOf {
  return (who) => {
    calls.push(who);
    const own = who === null ? undefined : people[who];
    return own ? { ok: true, calendar: own, origin: `jours de ${who}` } : { ok: true, calendar: team, origin: 'jours de l’équipe' };
  };
}

const base = (over: Partial<PlanState> = {}): PlanState => ({ columns: [{ id: COL, label: 'À faire', archived: false }], labelNames: [], me: 'Camille', templates: [], ...over });
const card = (over: Partial<PlanCard> = {}): PlanCard => ({
  id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1b01', ref: 'C-1', title: 'Carte 1', columnId: COL, done: false, hasDoneBox: true, onSteps: false, archived: false, deleted: false, canEdit: true,
  labelNames: [], due: null, assignee: null, ...over,
});
const board = (steps: unknown[]): ButtonSpec => ({ target: { kind: 'column', column: COL, doneOnly: false }, steps } as ButtonSpec);
const lines = (spec: ButtonSpec, cards: PlanCard[], state: PlanState, today = WED) => planButtonRun(spec, cards, state, ALL, today);

describe('CAL-f — bouton « échéance dans N jours » (jours de travail après aujourd’hui)', () => {
  it('table de Q4 : mercredi 5 + 3 jours de travail = lundi 10, l’origine des jours est dite', () => {
    const plan = lines(board([{ kind: 'due', days: 3 }]), [card()], base({ dueDays: daysOf({}) }));
    expect(plan.willDo[0]!.lines).toEqual(['a pour échéance le 2026-08-10 (jours de l’équipe)']);
  });
  it('N = 0 : aujourd’hui, tel quel ; un jour non travaillé est dit, jamais déplacé', () => {
    const state = base({ dueDays: daysOf({}) });
    expect(lines(board([{ kind: 'due', days: 0 }]), [card()], state, WED).willDo[0]!.lines).toEqual(['a pour échéance le 2026-08-05 (jours de l’équipe)']);
    expect(lines(board([{ kind: 'due', days: 0 }]), [card()], state, SAT).willDo[0]!.lines).toEqual(['a pour échéance le 2026-08-08 (jours de l’équipe) — tombe un jour non travaillé']);
  });
  it('les fermetures de l’équipe comptent (jeudi et vendredi fermés : mercredi + 3 = mercredi suivant)', () => {
    const team = week({ closed: [{ from: '2026-08-06', to: '2026-08-07' }] });
    const plan = lines(board([{ kind: 'due', days: 3 }]), [card()], base({ dueDays: daysOf({}, team) }));
    expect(plan.willDo[0]!.lines).toEqual(['a pour échéance le 2026-08-12 (jours de l’équipe)']);
  });
  it('la semaine de sept jours compte le samedi : mercredi + 3 = samedi', () => {
    const plan = lines(board([{ kind: 'due', days: 3 }]), [card()], base({ dueDays: daysOf({}, sevenDays()) }));
    expect(plan.willDo[0]!.lines).toEqual(['a pour échéance le 2026-08-08 (jours de l’équipe)']);
  });
  it('les jours de la personne nommée responsable de la carte (une absence de Paul le jeudi) ; sinon ceux de l’équipe', () => {
    const calls: (string | null)[] = [];
    const paul = week({ closed: [{ from: '2026-08-06', to: '2026-08-06' }] });
    const state = base({ dueDays: daysOf({ Paul: paul }, week(), calls) });
    const plan = lines(board([{ kind: 'due', days: 2 }]), [card({ assignee: 'Paul' }), card({ id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1b02', ref: 'C-2', assignee: null })], state);
    expect(plan.willDo.map((w) => [w.ref, w.lines[0]])).toEqual([
      ['C-1', 'a pour échéance le 2026-08-10 (jours de Paul)'], // jeudi absent : vendredi 7, lundi 10
      ['C-2', 'a pour échéance le 2026-08-07 (jours de l’équipe)'],
    ]);
    expect(calls).toEqual(['Paul', null]);
  });
  it('les étapes s’appliquent dans l’ordre : le responsable posé AVANT l’échéance fournit les jours, posé APRÈS il ne les fournit pas', () => {
    const paul = week({ closed: [{ from: '2026-08-06', to: '2026-08-06' }] });
    const calls: (string | null)[] = [];
    const state = base({ dueDays: daysOf({ Paul: paul }, week(), calls) });
    const before = lines(board([{ kind: 'assignee', who: 'person', name: 'Paul' }, { kind: 'due', days: 2 }]), [card({ assignee: 'Léa' })], state);
    expect(before.willDo[0]!.lines).toEqual(['a pour responsable Paul', 'a pour échéance le 2026-08-10 (jours de Paul)']);
    expect(calls).toEqual(['Paul']);
    calls.length = 0;
    const after = lines(board([{ kind: 'due', days: 2 }, { kind: 'assignee', who: 'person', name: 'Paul' }]), [card({ assignee: 'Léa' })], state);
    expect(after.willDo[0]!.lines).toEqual(['a pour échéance le 2026-08-07 (jours de l’équipe)', 'a pour responsable Paul']);
    expect(calls).toEqual(['Léa']);
    calls.length = 0;
    lines(board([{ kind: 'assignee', who: 'none' }, { kind: 'due', days: 1 }]), [card({ assignee: 'Léa' })], state);
    expect(calls).toEqual([null]); // « Personne » : les jours de l’équipe
    calls.length = 0;
    lines(board([{ kind: 'assignee', who: 'me' }, { kind: 'due', days: 1 }]), [card({ assignee: 'Léa' })], state);
    expect(calls).toEqual(['Camille']);
  });
  it('« Retirer l’échéance » et « déjà au » restent des dates, sans lecture des jours', () => {
    const calls: (string | null)[] = [];
    const state = base({ dueDays: daysOf({}, week(), calls) });
    expect(lines(board([{ kind: 'due', days: null }]), [card({ due: '2026-08-01' })], state).willDo[0]!.lines).toEqual(['perd son échéance']);
    expect(calls).toEqual([]);
    const same = lines(board([{ kind: 'due', days: 3 }]), [card({ due: '2026-08-10' })], state);
    expect(same.notTouched[0]!.why).toBe('échéance : déjà au 2026-08-10');
  });
});

describe('CAL-f — l’écran ne devine jamais une date écrite (PD-4)', () => {
  const unread: DueDaysOf = () => ({ ok: false, why: 'les jours de travail de Paul ne se lisent pas depuis ce compte' });
  it('jours de la personne non lus : l’échéance n’est pas posée, les autres gestes se font, la raison est dite', () => {
    const plan = lines(board([{ kind: 'done', done: true }, { kind: 'due', days: 3 }]), [card({ assignee: 'Paul' })], base({ dueDays: unread }));
    expect(plan.willDo).toHaveLength(1);
    expect(plan.willDo[0]!.lines).toEqual(['est cochée « Terminé »']);
    expect(plan.willDo[0]!.skippedSteps).toEqual(['échéance non posée : les jours de travail de Paul ne se lisent pas depuis ce compte']);
  });
  it('l’échéance est le seul geste : la carte n’est pas touchée et la raison est dite', () => {
    const plan = lines(board([{ kind: 'due', days: 3 }]), [card({ assignee: 'Paul' })], base({ dueDays: unread }));
    expect(plan.willDo).toEqual([]);
    expect(plan.notTouched[0]!.why).toBe('échéance non posée : les jours de travail de Paul ne se lisent pas depuis ce compte');
  });
  it('aucun calendrier passé (jours non lus) : l’échéance n’est pas posée, même pour N = 0', () => {
    for (const days of [0, 3]) {
      const plan = lines(board([{ kind: 'due', days }]), [card()], base());
      expect(plan.notTouched[0]!.why).toBe(`échéance non posée : ${DUE_DAYS_UNREAD}`);
    }
  });
  it('aucun jour de travail avant la borne (RangeError d’addWorkdays) : rien n’est écrit pour l’échéance, jamais d’exception', () => {
    const never = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-01-01', to: '2999-12-31', part: 'day' }], holidays: () => [] });
    const state = base({ dueDays: daysOf({}, never) });
    expect(() => lines(board([{ kind: 'due', days: 2 }]), [card()], state)).not.toThrow();
    expect(lines(board([{ kind: 'due', days: 2 }]), [card()], state).notTouched[0]!.why).toBe(`échéance non posée : ${DUE_NO_WORKDAY}`);
    expect(dueInWorkdays(WED, 2, null, daysOf({}, never))).toEqual({ due: null, why: DUE_NO_WORKDAY });
  });
  it('un nombre de jours invalide ou une date du jour invalide : non posée, jamais une exception', () => {
    expect(dueInWorkdays('pas-une-date', 2, null, daysOf({}))).toEqual({ due: null, why: DUE_NO_WORKDAY });
    expect(dueInWorkdays(WED, -1, null, daysOf({}))).toEqual({ due: null, why: DUE_NO_WORKDAY });
  });
});

describe('CAL-f — carte neuve d’un bouton de tableau : sa ligne dit l’échéance', () => {
  const newSpec = (steps: unknown[]): ButtonSpec => ({ target: { kind: 'new', template: TPL, column: COL }, steps } as ButtonSpec);
  const state = (dueDays?: DueDaysOf): PlanState => base({ templates: [{ id: TPL, title: 'Point', usable: true, archived: false, assignee: 'Paul' }], ...(dueDays ? { dueDays } : {}) });
  it('le responsable du modèle fournit les jours ; un geste « responsable » qui précède l’échéance les remplace', () => {
    const paul = week({ closed: [{ from: '2026-08-06', to: '2026-08-06' }] });
    const calls: (string | null)[] = [];
    const days = daysOf({ Paul: paul }, week(), calls);
    const a = planButtonRun(newSpec([{ kind: 'due', days: 2 }]), [], state(days), ALL, WED);
    expect(a.willDo[0]!.lines).toEqual(['une carte « Point » est créée dans « À faire »', 'elle a pour échéance le 2026-08-10 (jours de Paul)']);
    const b = planButtonRun(newSpec([{ kind: 'assignee', who: 'none' }, { kind: 'due', days: 2 }]), [], state(days), ALL, WED);
    expect(b.willDo[0]!.lines.at(-1)).toBe('elle a pour échéance le 2026-08-07 (jours de l’équipe)');
    expect(calls).toEqual(['Paul', null]);
  });
  it('jours non lus : la carte est créée sans échéance et la ligne le dit', () => {
    const plan = planButtonRun(newSpec([{ kind: 'due', days: 2 }]), [], state(), ALL, WED);
    expect(plan.creates).toBe(1);
    expect(plan.willDo[0]!.lines).toEqual(['une carte « Point » est créée dans « À faire »', `son échéance n’est pas posée : ${DUE_DAYS_UNREAD}`]);
  });
  it('sans geste d’échéance, la ligne d’avant est inchangée', () => {
    const plan = planButtonRun(newSpec([{ kind: 'done', done: true }]), [], state(daysOf({})), ALL, WED);
    expect(plan.willDo[0]!.lines).toEqual(['une carte « Point » est créée dans « À faire »']);
  });
});

describe('CAL-f — carte qui se répète : « N jours de travail après » le jour de la répétition', () => {
  it('aucune échéance demandée : rien, sans lire les jours', () => {
    expect(dueOfOccurrence({ dueOffset: null }, '2026-08-05', null, daysOf({}))).toBeNull();
  });
  it('le jour même (0) : ce jour, tel quel, avec « tombe un jour non travaillé » le samedi', () => {
    expect(dueOfOccurrence({ dueOffset: 0 }, WED, null, daysOf({}))).toEqual({ due: WED, origin: 'jours de l’équipe', nonWorkday: false });
    expect(dueOfOccurrence({ dueOffset: 0 }, SAT, null, daysOf({}))).toEqual({ due: SAT, origin: 'jours de l’équipe', nonWorkday: true });
  });
  it('N jours de travail après la date (la date exclue) : mercredi 5 + 3 = lundi 10 ; jours de la personne du modèle', () => {
    expect(dueOfOccurrence({ dueOffset: 3 }, WED, null, daysOf({}))).toEqual({ due: '2026-08-10', origin: 'jours de l’équipe', nonWorkday: false });
    const paul = week({ closed: [{ from: '2026-08-06', to: '2026-08-06' }] });
    expect(dueOfOccurrence({ dueOffset: 2 }, WED, 'Paul', daysOf({ Paul: paul }))).toEqual({ due: '2026-08-10', origin: 'jours de Paul', nonWorkday: false });
  });
  it('un samedi de répétition + 1 = lundi (le samedi n’est pas travaillé, la date exclue)', () => {
    expect(dueOfOccurrence({ dueOffset: 1 }, SAT, null, daysOf({}))).toEqual({ due: '2026-08-10', origin: 'jours de l’équipe', nonWorkday: false });
  });
  it('jours non lus ou absents : non posée, la raison est dite', () => {
    expect(dueOfOccurrence({ dueOffset: 3 }, WED, 'Paul', () => ({ ok: false, why: 'pas lus' }))).toEqual({ due: null, why: 'pas lus' });
    expect(dueOfOccurrence({ dueOffset: 3 }, WED, null)).toEqual({ due: null, why: DUE_DAYS_UNREAD });
    expect(dueOfOccurrence({ dueOffset: 0 }, WED, null)).toEqual({ due: null, why: DUE_DAYS_UNREAD });
  });
});

/* ------------------------------------------------------------------------------------------------ Relance 1 (D-166) */

describe('CAL-f relance 1 — constat 3 : la raison d’une échéance non posée n’est jamais perdue', () => {
  const unread: DueDaysOf = () => ({ ok: false, why: 'les jours de travail de Paul ne se lisent pas depuis ce compte' });
  const MOVE_DONE = { kind: 'move', column: COL };
  it('un autre geste déjà sans effet ne cache pas la raison : toutes les raisons, jointes par « ; », dans l’ordre des gestes', () => {
    const plan = lines(board([MOVE_DONE, { kind: 'due', days: 3 }]), [card({ assignee: 'Paul' })], base({ dueDays: unread }));
    expect(plan.willDo).toEqual([]);
    expect(plan.notTouched[0]!.why).toBe('déplacer : déjà dans « À faire » ; échéance non posée : les jours de travail de Paul ne se lisent pas depuis ce compte');
  });
  it('une seule raison : le texte d’avant, inchangé', () => {
    const plan = lines(board([MOVE_DONE]), [card()], base());
    expect(plan.notTouched[0]!.why).toBe('déplacer : déjà dans « À faire »');
  });
});

describe('CAL-f relance 1 — constat 2 : l’aperçu n’annonce jamais une échéance qui ne sera pas écrite (type sans champ d’échéance)', () => {
  const NO_DUE = 'ce type de carte n’a pas d’échéance';
  it('bouton de colonne : l’échéance est un saut dit, les autres gestes se font', () => {
    const plan = lines(board([{ kind: 'done', done: true }, { kind: 'due', days: 3 }]), [card({ hasDue: false })], base({ dueDays: daysOf({}) }));
    expect(plan.willDo[0]!.lines).toEqual(['est cochée « Terminé »']);
    expect(plan.willDo[0]!.skippedSteps).toEqual([`échéance non posée : ${NO_DUE}`]);
  });
  it('l’échéance est le seul geste : la carte n’est pas touchée, la raison est dite (jamais « a pour échéance »)', () => {
    const plan = lines(board([{ kind: 'due', days: 3 }]), [card({ hasDue: false })], base({ dueDays: daysOf({}) }));
    expect(plan.willDo).toEqual([]);
    expect(plan.notTouched[0]!.why).toBe(`échéance non posée : ${NO_DUE}`);
  });
  it('retirer l’échéance d’un type qui n’en a pas : saut dit aussi', () => {
    const plan = lines(board([{ kind: 'due', days: null }]), [card({ hasDue: false, due: null })], base());
    expect(plan.notTouched[0]!.why).toBe(`échéance : ${NO_DUE}`);
  });
  it('carte neuve d’un modèle de type sans échéance : la ligne le dit', () => {
    const spec = { target: { kind: 'new', template: TPL, column: COL }, steps: [{ kind: 'due', days: 2 }] } as ButtonSpec;
    const plan = planButtonRun(spec, [], base({ templates: [{ id: TPL, title: 'Point', usable: true, archived: false, hasDue: false }], dueDays: daysOf({}) }), ALL, WED);
    expect(plan.willDo[0]!.lines).toEqual(['une carte « Point » est créée dans « À faire »', `son échéance n’est pas posée : ${NO_DUE}`]);
  });
});

describe('CAL-f relance 1 — constat 4 : un type sans rôle « responsable » (aperçu et écriture d’accord)', () => {
  const NO_ASSIGNEE = 'responsable : ce type de carte n’en a pas';
  it('l’étape responsable est un saut dit et ne change pas la personne dont on compte les jours', () => {
    const calls: (string | null)[] = [];
    const paul = week({ closed: [{ from: '2026-08-06', to: '2026-08-06' }] });
    const state = base({ dueDays: daysOf({ Paul: paul }, week(), calls) });
    const plan = lines(board([{ kind: 'assignee', who: 'person', name: 'Paul' }, { kind: 'due', days: 2 }, { kind: 'archive' }]), [card({ hasAssignee: false })], state);
    expect(plan.willDo[0]!.lines).toEqual(['a pour échéance le 2026-08-07 (jours de l’équipe)', 'est archivée (restaurable)']);
    expect(plan.willDo[0]!.skippedSteps).toEqual([NO_ASSIGNEE]);
    expect(calls).toEqual([null]);
  });
  it('carte neuve d’un modèle sans rôle responsable : les jours de l’équipe, le saut est dit', () => {
    const calls: (string | null)[] = [];
    const paul = week({ closed: [{ from: '2026-08-06', to: '2026-08-06' }] });
    const spec = { target: { kind: 'new', template: TPL, column: COL }, steps: [{ kind: 'assignee', who: 'person', name: 'Paul' }, { kind: 'due', days: 2 }] } as ButtonSpec;
    const plan = planButtonRun(spec, [], base({ templates: [{ id: TPL, title: 'Point', usable: true, archived: false, hasAssignee: false }], dueDays: daysOf({ Paul: paul }, week(), calls) }), ALL, WED);
    expect(plan.willDo[0]!.lines).toEqual(['une carte « Point » est créée dans « À faire »', 'elle a pour échéance le 2026-08-07 (jours de l’équipe)']);
    expect(plan.willDo[0]!.skippedSteps).toEqual([NO_ASSIGNEE]);
    expect(calls).toEqual([null]);
  });
  it('le seul geste est « responsable » sur un type qui n’en a pas : la carte n’est pas touchée, la raison est dite', () => {
    const plan = lines(board([{ kind: 'assignee', who: 'me' }]), [card({ hasAssignee: false })], base());
    expect(plan.notTouched[0]!.why).toBe(NO_ASSIGNEE);
  });
});
