/**
 * T12c (UC-37) — noyau des règles d'échéance : chaque seuil (N = 1 et N = 30 compris), carte sans échéance, échéance changée = clé neuve, jour et clé de
 * forme stricte (date réelle), tolérance d'un jour, garde-fous, validation de la règle, phrases. Aucune horloge : le jour est toujours un paramètre.
 */
import { describe, expect, it } from 'vitest';
import {
  dueFireKey,
  dueGuard,
  dueMatches,
  isDueTrigger,
  isNearDay,
  matches,
  triggerMatches,
  validateDay,
  validateFireKey,
  validateRuleSpec,
  type DueTrigger,
} from '../../src/core/domain/automation-rules';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { ruleSentence, skippedSummary, RULE_SUMMARY, WHEN_CHOICES, type NameLookup } from '../../src/core/domain/automation-rule-text';

const TODAY = '2026-03-10';
const IN = (days: number): DueTrigger => ({ kind: 'dueIn', days });
const TODAY_T: DueTrigger = { kind: 'dueToday' };
const OVER: DueTrigger = { kind: 'overdue' };
const COL = '00000000-0000-4000-8000-0000000000a1';

// CAL-d (D-132 (1), PD-1 à PD-4) : « dans N jours ou moins » compte les jours de travail, le jour même et le jour d'échéance compris. Le mardi 10 mars 2026,
// lundi à vendredi, sans férié : le calendrier est explicite (jamais « celui du jour »).
const CAL = calendarFor(null, { team: null, people: [], project: null }, { asOf: TODAY }).calendar;
const WORK = { cal: CAL };

describe('T12c : seuils (en jours de travail, CAL-d)', () => {
  it('« dans N jours ou moins » : jours de travail de aujourd’hui à l’échéance, bornes comprises ; l’échéance du jour compte 1 (PD-3) ; sans calendrier, la règle n’agit pas (PD-4)', () => {
    expect(dueMatches(IN(3), '2026-03-10', TODAY, WORK)).toBe(true); // compte 1
    expect(dueMatches(IN(3), '2026-03-11', TODAY, WORK)).toBe(true); // compte 2
    expect(dueMatches(IN(3), '2026-03-12', TODAY, WORK)).toBe(true); // compte 3 : mardi, mercredi, jeudi
    expect(dueMatches(IN(3), '2026-03-13', TODAY, WORK)).toBe(false); // compte 4
    expect(dueMatches(IN(3), '2026-03-12', TODAY)).toBe(false);
    expect(dueMatches(IN(3), '2026-03-12', TODAY, { cal: null })).toBe(false);
  });
  it('le passé : agit si la règle existait avant l’échéance (PD-2), jamais sinon', () => {
    expect(dueMatches(IN(3), '2026-03-09', TODAY, { ...WORK, ruleFrom: '2026-03-01' })).toBe(true);
    expect(dueMatches(IN(3), '2026-03-09', TODAY, { ...WORK, ruleFrom: '2026-03-10' })).toBe(false);
  });
  it('N = 1 : le jour d’échéance travaillé seulement ; N = 30 : 30 jours de travail, mois et fin d’année franchis', () => {
    expect(dueMatches(IN(1), '2026-03-10', TODAY, WORK)).toBe(true);
    expect(dueMatches(IN(1), '2026-03-11', TODAY, WORK)).toBe(false);
    // Comptés à la main du mardi 10 mars : 4 + 5 + 5 + 5 (jusqu'au vendredi 3 avril) + 4 (le lundi de Pâques 6 avril est férié) + 5 = 28 au vendredi 17 avril.
    expect(dueMatches(IN(30), '2026-04-21', TODAY, WORK)).toBe(true); // mardi 21 avril : 30e jour de travail
    expect(dueMatches(IN(30), '2026-04-22', TODAY, WORK)).toBe(false);
    const NEW_YEAR = calendarFor(null, { team: null, people: [], project: null }, { asOf: '2026-12-31' }).calendar;
    expect(dueMatches(IN(2), '2027-01-04', '2026-12-31', { cal: NEW_YEAR })).toBe(true); // jeudi 31, lundi 4 (le vendredi 1er janvier est férié, le week-end ne compte pas)
    expect(dueMatches(IN(1), '2027-01-04', '2026-12-31', { cal: NEW_YEAR })).toBe(false);
  });
  it('« aujourd’hui » et « dépassée »', () => {
    expect(dueMatches(TODAY_T, '2026-03-10', TODAY)).toBe(true);
    expect(dueMatches(TODAY_T, '2026-03-11', TODAY)).toBe(false);
    expect(dueMatches(TODAY_T, '2026-03-09', TODAY)).toBe(false);
    expect(dueMatches(OVER, '2026-03-09', TODAY)).toBe(true);
    expect(dueMatches(OVER, '2026-03-10', TODAY)).toBe(false);
    expect(dueMatches(OVER, '2020-01-01', TODAY)).toBe(true);
  });
  it('une carte sans échéance, ou à échéance illisible, ne correspond jamais', () => {
    for (const t of [IN(3), TODAY_T, OVER]) for (const due of [null, undefined, '', 'demain', '2026-02-30', 20260310, {}, []]) expect(dueMatches(t, due, TODAY, WORK), `${t.kind} ${String(due)}`).toBe(false);
    expect(dueMatches(OVER, '2026-03-09', 'pas-un-jour')).toBe(false);
  });
  it('le fuseau n’y change rien : seules des dates civiles sont comparées ; « dans 2 jours » selon le jour de la semaine (sept jours)', () => {
    // Échéance le jeudi 12 mars : lundi 9 (4), mardi 10 (3), mercredi 11 (2) → seuls mercredi et jeudi agissent pour N = 2 ; le samedi 14 est après l'échéance.
    for (const [d, want] of [['2026-03-08', false], ['2026-03-09', false], ['2026-03-10', false], ['2026-03-11', true], ['2026-03-12', true]] as const) expect(dueMatches(IN(2), '2026-03-12', d, WORK), d).toBe(want);
  });
});

describe('T12c : clé de marque', () => {
  it('échéance + seuil ; échéance changée = clé neuve ; seuil changé = clé neuve', () => {
    expect(dueFireKey(IN(3), '2026-03-12')).toBe('2026-03-12:in3');
    expect(dueFireKey(IN(3), '2026-03-13')).not.toBe(dueFireKey(IN(3), '2026-03-12'));
    expect(dueFireKey(IN(4), '2026-03-12')).not.toBe(dueFireKey(IN(3), '2026-03-12'));
    expect(dueFireKey(TODAY_T, '2026-03-12')).toBe('2026-03-12:today');
    expect(dueFireKey(OVER, '2026-03-12')).toBe('2026-03-12:overdue');
    expect(dueFireKey(OVER, '2026-02-30')).toBeNull();
  });
  it('une clé reçue : forme stricte et date réelle', () => {
    for (const ok of ['2026-03-12:in1', '2026-03-12:in30', '2026-03-12:today', '2026-03-12:overdue']) expect(validateFireKey(ok).ok, ok).toBe(true);
    for (const bad of ['', '2026-03-12', '2026-03-12:in0', '2026-03-12:in31', '2026-03-12:in03', '2026-02-30:today', '2026-13-01:today', '2026-00-10:today', '../x', '2026-03-12:today\n', ' 2026-03-12:today', 'x'.repeat(10_000), ['2026-03-12:today'], { k: 1 }, null, undefined, 12])
      expect(validateFireKey(bad as never).ok, String(bad).slice(0, 30)).toBe(false);
  });
});

describe('T12c : jour reçu', () => {
  it('date réelle entre 2000 et 2999 ; les dates impossibles et les formes hostiles sont refusées', () => {
    expect(validateDay('2026-03-10').ok).toBe(true);
    for (const bad of ['9999-12-31', '2026-13-40', '2026-02-30', '2026-00-10', '1999-12-31', '3000-01-01', '../', '2026-3-1', '', ' 2026-03-10', '2026-03-10 ', [], {}, null, 20260310]) expect(validateDay(bad as never).ok, String(bad)).toBe(false);
  });
  it('tolérance d’un jour civil autour de l’horloge qui écrit', () => {
    expect(isNearDay('2026-03-10', '2026-03-10')).toBe(true);
    expect(isNearDay('2026-03-09', '2026-03-10')).toBe(true);
    expect(isNearDay('2026-03-11', '2026-03-10')).toBe(true);
    expect(isNearDay('2026-03-12', '2026-03-10')).toBe(false);
    expect(isNearDay('2026-03-08', '2026-03-10')).toBe(false);
    expect(isNearDay('2026-02-30', '2026-03-10')).toBe(false);
  });
});

describe('T12c : la règle', () => {
  it('trois déclencheurs d’échéance valides ; N hors 1..30, N décimal, clé inconnue : refusés en entier', () => {
    const rule = (when: unknown) => validateRuleSpec({ when, only: [], then: [{ kind: 'done', done: true }] });
    expect(rule({ kind: 'dueIn', days: 1 }).ok).toBe(true);
    expect(rule({ kind: 'dueIn', days: 30 }).ok).toBe(true);
    expect(rule({ kind: 'dueToday' }).ok).toBe(true);
    expect(rule({ kind: 'overdue' }).ok).toBe(true);
    for (const bad of [{ kind: 'dueIn', days: 0 }, { kind: 'dueIn', days: 31 }, { kind: 'dueIn', days: 2.5 }, { kind: 'dueIn', days: '3' }, { kind: 'dueIn' }, { kind: 'dueIn', days: 3, extra: 1 }, { kind: 'dueToday', days: 3 }, { kind: 'overdue', x: 1 }, { kind: 'dueSoon' }])
      expect(rule(bad).ok, JSON.stringify(bad)).toBe(false);
  });
  it('une règle d’échéance garde toutes les bornes de T12a (3 actions, 2 conditions, jamais l’échéance ni le responsable)', () => {
    const ok = validateRuleSpec({ when: { kind: 'overdue' }, only: [{ kind: 'notDone' }, { kind: 'label', label: COL, has: false }], then: [{ kind: 'archive' }] });
    expect(ok.ok).toBe(true);
    expect(validateRuleSpec({ when: { kind: 'overdue' }, only: [{ kind: 'notDone' }, { kind: 'notDone' }, { kind: 'notDone' }], then: [{ kind: 'archive' }] }).ok).toBe(false);
    for (const kind of ['due', 'setDue', 'assignee', 'step', 'transition']) expect(validateRuleSpec({ when: { kind: 'overdue' }, only: [], then: [{ kind }] }).ok, kind).toBe(false);
  });
  it('une règle d’échéance ne se réveille jamais sur un geste ; une règle d’événement n’est jamais une règle d’échéance', () => {
    const card = { columnId: COL, done: false, labelIds: new Set<string>() };
    for (const t of [IN(3), TODAY_T, OVER]) {
      expect(isDueTrigger(t)).toBe(true);
      for (const kind of ['card.created', 'card.moved', 'card.labelAdded', 'card.done'] as const) expect(triggerMatches(t, { kind, labelId: COL }, card), `${t.kind} ${kind}`).toBe(false);
      expect(matches({ when: t, only: [], then: [{ kind: 'archive' }] }, { kind: 'card.done' }, card)).toBe(false);
    }
    for (const t of [{ kind: 'done' }, { kind: 'arrives', column: COL }, { kind: 'labelAdded', label: COL }] as const) expect(isDueTrigger(t)).toBe(false);
  });
  it('garde-fous : pause, mise de côté, désactivée, à corriger, carte à étapes, plafond', () => {
    const base = { paused: false, enabled: true, archived: false, readable: true, cardOnSteps: false, usedInHour: 0, cap: 100 };
    expect(dueGuard(base)).toEqual({ run: true });
    expect(dueGuard({ ...base, paused: true })).toEqual({ run: false, why: 'paused' });
    expect(dueGuard({ ...base, archived: true })).toEqual({ run: false, why: 'archived' });
    expect(dueGuard({ ...base, enabled: false })).toEqual({ run: false, why: 'disabled' });
    expect(dueGuard({ ...base, readable: false })).toEqual({ run: false, why: 'unreadable' });
    expect(dueGuard({ ...base, cardOnSteps: true })).toEqual({ run: false, why: 'steps' });
    expect(dueGuard({ ...base, usedInHour: 99 })).toEqual({ run: true });
    expect(dueGuard({ ...base, usedInHour: 100 })).toEqual({ run: false, why: 'cap' });
  });
});

describe('T12c : phrases', () => {
  const names: NameLookup = { column: (id) => (id === COL ? 'À faire' : null), label: () => 'À relancer' };
  it('« Quand l’échéance d’une carte est dans 3 jours ou moins, alors poser l’étiquette… »', () => {
    expect(ruleSentence({ when: IN(3), only: [], then: [{ kind: 'label', mode: 'add', label: COL }] }, names)).toBe('Quand l’échéance d’une carte est dans 3 jours de travail ou moins, alors poser l’étiquette « À relancer »');
    expect(ruleSentence({ when: IN(1), only: [], then: [{ kind: 'archive' }] }, names)).toBe('Quand l’échéance d’une carte est dans 1 jour de travail ou moins, alors l’archiver');
    expect(ruleSentence({ when: TODAY_T, only: [{ kind: 'notDone' }], then: [{ kind: 'done', done: true }] }, names)).toBe('Quand l’échéance d’une carte est aujourd’hui, seulement si elle n’est pas terminée, alors la cocher « Terminé »');
    expect(ruleSentence({ when: OVER, only: [], then: [{ kind: 'move', column: COL }] }, names)).toBe('Quand l’échéance d’une carte est dépassée, alors la ranger dans « À faire »');
  });
  it('l’éditeur propose les trois échéances en plus des trois déclencheurs de T12a ; les résumés du Journal restent sans nombre ni nom', () => {
    expect(WHEN_CHOICES.map((c) => c.kind)).toEqual(['arrives', 'labelAdded', 'done', 'dueIn', 'dueToday', 'overdue']);
    for (const s of [...Object.values(RULE_SUMMARY), skippedSummary('cap'), skippedSummary('lent')]) expect(s, s).not.toMatch(/\d/);
  });
});
