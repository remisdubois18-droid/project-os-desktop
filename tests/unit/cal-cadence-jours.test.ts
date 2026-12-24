/**
 * CAL-l, étape 1 (rouges) — noyau pur de la cadence « tous les N jours de travail » et du changement de la façon de compter (D-183 (1), D-184 QL-1 à QL-4 ;
 * D-136 Q1, Q3, Q4 (a), Q6 (a) ; fiche, essais 1.1 à 1.21). Horloge absente, dates écrites en dur, `TZ=Europe/Paris`, calendriers passés en paramètre.
 * Les attendus sont recomptés à la main d'après le calendrier posé (lundi 2026-08-03 ; jamais calculés par la fonction essayée).
 *
 * NOMS ET SIGNATURES ATTENDUS (choisis par ce fichier ; le code de (e) les suit, ou la fiche et ce fichier changent ensemble) :
 *
 * `src/core/domain/automation-dates.ts`
 *   REPEAT_UNITS = ['day', 'workday', 'week', 'month'] ; type RepeatUnit ; RepeatRule.unit : RepeatUnit
 *   repeatModeOf(unit: RepeatUnit): 'calendar' | 'workday'                              (`switch` exhaustif)
 *   WORKDAY_BOUNDS_MESSAGE = 'Pour compter en jours de travail, la date va du 1er janvier 2000 au 31 décembre 2999.'
 *   nextWorkdayOccurrence(cal: WorkCalendar, every: number, from: string): string | null   (from + every jours de travail, `null` hors 2000 à 2999 ; jamais d'exception)
 *   advanceWorkdayDates(cal: WorkCalendar, every: number, due: string | null, start: string | null, today: string)
 *      : { ok: true; due: string; start: string | null; skipped: number } | { ok: false; why: string }   (même sens que `advanceDates`)
 *   validateRule / readRule acceptent 'workday' ; nextOccurrence, firstOnOrAfter, advanceDates, lastIndexOnOrBefore, isOnSequence ne comptent jamais 'workday'
 *   en jours du calendrier : `null`, `null`, `null`, `-1`, `false`.
 *
 * `src/core/domain/automation-repeat.ts` (réexporte WORKDAY_BOUNDS_MESSAGE)
 *   validateRepeat / readRepeat acceptent 'workday' ; borne : firstOn de 2000-01-01 à 2999-12-31 en jours de travail (phrase WORKDAY_BOUNDS_MESSAGE)
 *   isOccurrenceOf, planOpening : 'workday' → `false` / `{ due: null, missed: [], older: 0 }`
 *   planWorkdayOpening(r: CardRepeatRule, cal: WorkCalendar | null, lastDone: string | null, today: string)
 *      : { ok: true; due: string | null; missed: string[]; older: number; dueOff: boolean } | { ok: false; why: string }
 *      suite enchaînée : chaque date vient N jours de travail après la précédente ; départ = lastDone si elle n'est pas avant firstOn, sinon firstOn (gardée telle
 *      quelle, `dueOff` vrai si `due` n'est pas un jour travaillé) ; `cal` nul (jours non lus), borne atteinte ou garde-fou de 11 000 dates : `{ ok: false, why }`.
 *   isWorkdayOccurrence(r: CardRepeatRule, cal: WorkCalendar, day: string, doneOn: readonly string[]): boolean   (contrôle pur de la date, règle R1-8)
 *   templateAssigneeOf(def: MethodDefinition, typeKey: string, fields: Record<string, unknown>): string | null
 *   modeChangeStart(newRule: { unit: RepeatUnit; every: number }, current: { firstOn: string; lastOn: string | null }, today: string, cal: WorkCalendar | null)
 *      : { ok: true; firstOn: string; from: 'last' | 'first'; after: string | null; keptDay: number | null } | { ok: false; why: string }
 *      `after` : la date d'après D0 (semaines et mois seulement) ; `keptDay` : jour du mois gardé (mois seulement). `cal` n'est lu que vers les jours de travail.
 *   datesDroppedByModeChange(oldRepeat: CardRepeatRule, lastOn: string | null, today: string, d0: string, cal: WorkCalendar | null)
 *      : { ok: true; dates: string[]; older: number } | { ok: false; why: string }   (après le point de départ, jusqu'à aujourd'hui, strictement avant D0)
 *   judgeModeChange(input: ModeChangeJudgeInput): { ok: true } | { ok: false; why: string }   (sans calendrier ; voir plus bas)
 */
import { describe, expect, it, vi } from 'vitest';
import {
  REPEAT_UNITS,
  WORKDAY_BOUNDS_MESSAGE,
  WORKDAY_NONE_MESSAGE,
  advanceDates,
  advanceWorkdayDates,
  firstOnOrAfter,
  isOnSequence,
  lastIndexOnOrBefore,
  nextOccurrence,
  nextWorkdayOccurrence,
  occurrenceAt,
  readRule,
  repeatModeOf,
  validateRule,
  type RepeatRule,
} from '../../src/core/domain/automation-dates';
import {
  datesDroppedByModeChange,
  isOccurrenceOf,
  isModeChangeOperation,
  isWorkdayOccurrence,
  judgeModeChange,
  modeChangeStart,
  planOpening,
  planWorkdayOpening,
  readRepeat,
  sequenceOf,
  templateAssigneeOf,
  validateRepeat,
  type CardRepeatRule,
} from '../../src/core/domain/automation-repeat';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { addWorkdays, createWorkCalendar, isWorkday, type WorkCalendar } from '../../src/core/domain/workdays';
import { cadenceCalendars, chargePretCalendars } from '../e2e/helpers/cal-l-calendriers';

const week = (closed: { from: string; to: string; part?: 'day' | 'am' | 'pm' }[] = []): WorkCalendar => createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed, holidays: () => [] });
const seven = (): WorkCalendar => createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7], holidays: () => [] });
const wd = (every: number, firstOn: string, dueOffset: number | null = null): CardRepeatRule => ({ unit: 'workday', every, firstOn, dueOffset });
const cal7 = (every: number, firstOn: string): CardRepeatRule => ({ unit: 'day', every, firstOn, dueOffset: null });
const rule = (unit: string, every: number, anchorDay = 1): RepeatRule => ({ unit, every, anchorDay }) as unknown as RepeatRule;
const NO_DATE = /\d{4}-\d{2}-\d{2}/;
const STRAIGHT = /'/;

describe('CAL-l 1.1 — l’unité « jours de travail »', () => {
  it('[rouge attendu] « workday » est acceptée par la règle et par la répétition, lue en base', () => {
    expect(validateRule({ unit: 'workday', every: 3, anchorDay: 1 })).toEqual({ ok: true, value: { unit: 'workday', every: 3, anchorDay: 1 } });
    expect(readRule('workday', 365, 1)).toEqual({ unit: 'workday', every: 365, anchorDay: 1 });
    expect(readRule('workday', 366, 1)).toBeNull();
    expect(validateRepeat({ unit: 'workday', every: 3, firstOn: '2026-08-03', dueOffset: null })).toEqual({ ok: true, value: { unit: 'workday', every: 3, firstOn: '2026-08-03', dueOffset: null } });
    expect(readRepeat('workday', 2, '2026-08-03', 1)).toEqual(wd(2, '2026-08-03', 1));
  });
  it('[témoin : vert avant et après] une unité inconnue reste refusée', () => {
    // « year » est acceptée depuis D-564.
    expect(validateRule({ unit: 'quarter' as never, every: 1, anchorDay: 1 }).ok).toBe(false);
    expect(validateRepeat({ unit: 'quarter' as never, every: 1, firstOn: '2026-08-03', dueOffset: null }).ok).toBe(false);
  });
});

describe('CAL-l 1.2 — bornes de la première date en jours de travail', () => {
  it('[rouge attendu] hors de 2000 à 2999, refusée avec la phrase ; les bornes elles-mêmes sont acceptées', () => {
    expect(WORKDAY_BOUNDS_MESSAGE).toBe('Pour compter en jours de travail, la date va du 1er janvier 2000 au 31 décembre 2999.');
    expect(validateRepeat({ unit: 'workday', every: 2, firstOn: '1999-12-31', dueOffset: null })).toEqual({ ok: false, message: WORKDAY_BOUNDS_MESSAGE });
    expect(validateRepeat({ unit: 'workday', every: 2, firstOn: '3000-01-01', dueOffset: null })).toEqual({ ok: false, message: WORKDAY_BOUNDS_MESSAGE });
    expect(validateRepeat({ unit: 'workday', every: 2, firstOn: '2000-01-01', dueOffset: null }).ok).toBe(true);
    expect(validateRepeat({ unit: 'workday', every: 2, firstOn: '2999-12-31', dueOffset: null }).ok).toBe(true);
  });
  it('[témoin : vert avant et après] en jours du calendrier, la date n’a pas cette borne', () => {
    expect(validateRepeat({ unit: 'day', every: 2, firstOn: '1999-12-31', dueOffset: null }).ok).toBe(true);
  });
});

describe('CAL-l 1.3 — la suite enchaînée (lundi 2026-08-03, tous les 2)', () => {
  it('[rouge attendu] en jours de travail : 05, 07, 11, 13 ; en jours du calendrier : 05, 07, 09, 11', () => {
    const cal = week();
    const out: (string | null)[] = [];
    let d = '2026-08-03';
    for (let i = 0; i < 4; i++) {
      d = nextWorkdayOccurrence(cal, 2, d)!;
      out.push(d);
    }
    expect(out).toEqual(['2026-08-05', '2026-08-07', '2026-08-11', '2026-08-13']);
    const cals: string[] = [];
    let c = '2026-08-03';
    for (let i = 0; i < 4; i++) {
      c = nextOccurrence({ unit: 'day', every: 2, anchorDay: 3 }, c)!;
      cals.push(c);
    }
    expect(cals).toEqual(['2026-08-05', '2026-08-07', '2026-08-09', '2026-08-11']);
  });
});

describe('CAL-l 1.4 — plan d’ouverture enchaîné', () => {
  it('[rouge attendu] rien de fait, aujourd’hui lundi 10 : la carte du vendredi 07, manquées 03 et 05', () => {
    const p = planWorkdayOpening(wd(2, '2026-08-03'), week(), null, '2026-08-10');
    expect(p).toMatchObject({ ok: true, due: '2026-08-07', missed: ['2026-08-03', '2026-08-05'], older: 0 });
  });
  it('[rouge attendu] fait le 05, aujourd’hui mardi 11 : la carte du 11, manquée 07', () => {
    const p = planWorkdayOpening(wd(2, '2026-08-03'), week(), '2026-08-05', '2026-08-11');
    expect(p).toMatchObject({ ok: true, due: '2026-08-11', missed: ['2026-08-07'], older: 0 });
  });
  it('[rouge attendu] jours non lus (calendrier absent) : aucune date, la raison est dite', () => {
    const p = planWorkdayOpening(wd(2, '2026-08-03'), null, null, '2026-08-10');
    expect(p.ok).toBe(false);
    expect(!p.ok && p.why.length > 0).toBe(true);
  });
});

describe('CAL-l 1.4 bis — dernière carte faite AVANT la première date (relance 1, R12, noyau-1) : la suite repart de la première date, jamais de la dernière carte', () => {
  it('[rouge attendu] première date lundi 31/08, dernière carte le 10, aujourd’hui le 31 : la carte du 31, aucune manquée (une suite enchaînée depuis le 10 donnerait 17 et 24)', () => {
    expect(planWorkdayOpening(wd(5, '2026-08-31'), week(), '2026-08-10', '2026-08-31')).toMatchObject({ ok: true, due: '2026-08-31', missed: [], older: 0 });
  });
  it('[rouge attendu] première date mardi 01/09, dernière carte le 10, aujourd’hui le 01/09 : la carte du 01/09 (depuis le 10 : 31/08)', () => {
    expect(planWorkdayOpening(wd(5, '2026-09-01'), week(), '2026-08-10', '2026-09-01')).toMatchObject({ ok: true, due: '2026-09-01', missed: [], older: 0 });
  });
  it('[rouge attendu] mardi 08/09 : la carte du 08/09, manquée 01/09 (depuis le 10 : 07/09)', () => {
    expect(planWorkdayOpening(wd(5, '2026-09-01'), week(), '2026-08-10', '2026-09-08')).toMatchObject({ ok: true, due: '2026-09-08', missed: ['2026-09-01'], older: 0 });
  });
  it('[rouge attendu] aujourd’hui le 20/08, avant la première date : rien (depuis le 10 : la carte du 17)', () => {
    expect(planWorkdayOpening(wd(5, '2026-09-01'), week(), '2026-08-10', '2026-08-20')).toMatchObject({ ok: true, due: null, missed: [], older: 0 });
  });
  it('[témoin : vert avant et après] dernière carte faite le 01/09 (la première date) : la suite repart d’elle, le 08/09', () => {
    expect(planWorkdayOpening(wd(5, '2026-09-01'), week(), '2026-09-01', '2026-09-08')).toMatchObject({ ok: true, due: '2026-09-08', missed: [], older: 0 });
  });
});

describe('CAL-l 1.5 — une fermeture saisie après coup sur un jour passé ne recrée aucune carte', () => {
  it('[rouge attendu] fait le mercredi 05, puis mardi 04 fermé : jeudi 06 rien à créer ; vendredi 07 : 07', () => {
    const cal = week([{ from: '2026-08-04', to: '2026-08-04' }]);
    // Témoin de la crainte : recompté depuis le 03, le mardi 04 fermé donnerait le 06 (seconde carte pour la même place).
    expect(addWorkdays(cal, '2026-08-03', 2)).toBe('2026-08-06');
    const r = wd(2, '2026-08-03');
    expect(planWorkdayOpening(r, cal, '2026-08-05', '2026-08-06')).toMatchObject({ ok: true, due: null, missed: [], older: 0 });
    expect(planWorkdayOpening(r, cal, '2026-08-05', '2026-08-07')).toMatchObject({ ok: true, due: '2026-08-07', missed: [], older: 0 });
  });
});

describe('CAL-l 1.6 — la première date un jour non travaillé est gardée et dite', () => {
  it('[rouge attendu] samedi 2026-08-08, tous les 2 : 08 (non travaillé), puis mardi 11', () => {
    const r = wd(2, '2026-08-08');
    expect(planWorkdayOpening(r, week(), null, '2026-08-08')).toMatchObject({ ok: true, due: '2026-08-08', dueOff: true });
    expect(planWorkdayOpening(r, week(), '2026-08-08', '2026-08-11')).toMatchObject({ ok: true, due: '2026-08-11', dueOff: false });
    expect(nextWorkdayOccurrence(week(), 2, '2026-08-08')).toBe('2026-08-11');
  });
});

describe('CAL-l 1.7 — une demi-journée compte 1', () => {
  it('[rouge attendu] du vendredi 07, tous les 2 : lundi 10 fermé l’après-midi → mardi 11 ; fermé toute la journée → mercredi 12', () => {
    expect(nextWorkdayOccurrence(week([{ from: '2026-08-10', to: '2026-08-10', part: 'pm' }]), 2, '2026-08-07')).toBe('2026-08-11');
    expect(nextWorkdayOccurrence(week([{ from: '2026-08-10', to: '2026-08-10', part: 'day' }]), 2, '2026-08-07')).toBe('2026-08-12');
  });
});

describe('CAL-l 1.8 — fériés et rythme daté', () => {
  const calHolidays = (removed: string[]): WorkCalendar => createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: (y) => holidayDates(y, { removed: y === 2027 ? removed : [] }) });
  it('[rouge attendu] Ascension jeudi 2027-05-06 : du mercredi 05, tous les 1 → vendredi 07 ; Ascension retirée pour 2027 → jeudi 06', () => {
    expect(nextWorkdayOccurrence(calHolidays([]), 1, '2027-05-05')).toBe('2027-05-07');
    expect(nextWorkdayOccurrence(calHolidays(['ascension']), 1, '2027-05-05')).toBe('2027-05-06');
  });
  it('[rouge attendu] équipe lundi à jeudi à partir du lundi 2031-09-08 : du jeudi 2031-09-04, tous les 2 → 08, 10, 15 (12 sans le rythme daté)', () => {
    const dated = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], periods: [{ from: '2031-09-08', weekdays: [1, 2, 3, 4] }], holidays: () => [] });
    const plain = week();
    const chain = (cal: WorkCalendar) => {
      const out: string[] = [];
      let d = '2031-09-04';
      for (let i = 0; i < 3; i++) {
        d = nextWorkdayOccurrence(cal, 2, d)!;
        out.push(d);
      }
      return out;
    };
    expect(chain(dated)).toEqual(['2031-09-08', '2031-09-10', '2031-09-15']);
    expect(chain(plain)).toEqual(['2031-09-08', '2031-09-10', '2031-09-12']);
  });
});

describe('CAL-l 1.9 — contrôle pur de la date (règle de R1-8), tous les 2, première date lundi 03', () => {
  const r = wd(2, '2026-08-03');
  const cal = week();
  it('[rouge attendu] sans date faite : 03 est vraie, un samedi 08 pris comme première date aussi', () => {
    expect(isWorkdayOccurrence(r, cal, '2026-08-03', [])).toBe(true);
    expect(isWorkdayOccurrence(wd(2, '2026-08-08'), cal, '2026-08-08', [])).toBe(true);
  });
  it('[rouge attendu] 05 après 03 : vrai ; 06 après 03 : faux ; date d’avant la première : faux', () => {
    expect(isWorkdayOccurrence(r, cal, '2026-08-05', ['2026-08-03'])).toBe(true);
    expect(isWorkdayOccurrence(r, cal, '2026-08-06', ['2026-08-03'])).toBe(false);
    expect(isWorkdayOccurrence(r, cal, '2026-08-01', [])).toBe(false);
  });
  it('[rouge attendu] aucune date faite, 07 (k = 2 depuis 03) : vrai', () => {
    expect(isWorkdayOccurrence(r, cal, '2026-08-07', [])).toBe(true);
  });
  it('[rouge attendu] dates faites 03 et 11, manquée 05 : jugée depuis 03, vraie ; 07 jugée depuis 05 une fois 05 faite : vraie', () => {
    expect(isWorkdayOccurrence(r, cal, '2026-08-05', ['2026-08-03', '2026-08-11'])).toBe(true);
    expect(isWorkdayOccurrence(r, cal, '2026-08-07', ['2026-08-03', '2026-08-05', '2026-08-11'])).toBe(true);
  });
});

describe('CAL-l 1.9 bis — dates faites AVANT la première date (relance 1, R12, noyau-1), tous les 5, première date mardi 01/09, faites 03/08 et 10/08', () => {
  const r = wd(5, '2026-09-01');
  const done = ['2026-08-03', '2026-08-10'];
  const cal = week();
  it('[rouge attendu] le jugement compte depuis la première date, jamais depuis la date faite du 10 (07/09 est de la suite du 10, pas de celle-ci ; 08/09 et 15/09 sont de la suite du 01/09) ; une date d’avant la première reste fausse', () => {
    expect(isWorkdayOccurrence(r, cal, '2026-09-01', done)).toBe(true);
    expect(isWorkdayOccurrence(r, cal, '2026-09-08', done)).toBe(true);
    expect(isWorkdayOccurrence(r, cal, '2026-09-15', done)).toBe(true);
    expect(isWorkdayOccurrence(r, cal, '2026-09-07', done)).toBe(false);
    expect(isWorkdayOccurrence(r, cal, '2026-08-31', done)).toBe(false);
  });
});

describe('CAL-l 1.10 — échéance qui se répète', () => {
  it('[rouge attendu] échéance vendredi 07, tous les 2, cochée le 07 → mardi 11, aucune période sautée ; début mercredi 05 → dimanche 09 (écart de deux jours du calendrier gardé)', () => {
    expect(advanceWorkdayDates(week(), 2, '2026-08-07', null, '2026-08-07')).toEqual({ ok: true, due: '2026-08-11', start: null, skipped: 0 });
    expect(advanceWorkdayDates(week(), 2, '2026-08-07', '2026-08-05', '2026-08-07')).toEqual({ ok: true, due: '2026-08-11', start: '2026-08-09', skipped: 0 });
  });
  it('[rouge attendu] échéance lundi 03, cochée jeudi 13 → 13, trois périodes sautées (05, 07, 11 passées)', () => {
    expect(advanceWorkdayDates(week(), 2, '2026-08-03', null, '2026-08-13')).toEqual({ ok: true, due: '2026-08-13', start: null, skipped: 3 });
  });
});

describe('CAL-l 1.11 — bornes, sans exception', () => {
  it('[rouge attendu] première date 2999-12-30, tous les 2 : non exécutée, avec sa phrase, sans exception', () => {
    let p: ReturnType<typeof planWorkdayOpening> | undefined;
    expect(() => {
      p = planWorkdayOpening(wd(2, '2999-12-30'), seven(), null, '2999-12-31');
    }).not.toThrow();
    // Relance 1, R6 : la date du jour est due et se crée ; seule la date d’après ne peut pas être comptée.
    expect(p).toEqual({ ok: true, due: '2999-12-30', missed: [], older: 0, dueOff: false });
  });
  it('[rouge attendu] absence jusqu’au 31/12/2999 notée pour un départ (relance 1, R6) : la date du jour et les manquées sont créées ; sans date due, la phrase des bornes', () => {
    const away = week([{ from: '2026-08-08', to: '2999-12-31' }]);
    // dernière carte le 05 : le 06 (manquée) et le 07 (vendredi, la date) sont dues ; la suivante tomberait après l’an 2999
    expect(planWorkdayOpening(wd(1, '2026-08-03'), away, '2026-08-05', '2026-08-10')).toEqual({ ok: true, due: '2026-08-07', missed: ['2026-08-06'], older: 0, dueOff: false });
    // rien n’a été fait depuis le 03 : le 03 (première date), le 04, le 05, le 06 et le 07 sont dues ; le 07 est la date, les autres sont manquées
    expect(planWorkdayOpening(wd(1, '2026-08-03'), away, null, '2026-08-10')).toEqual({ ok: true, due: '2026-08-07', missed: ['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06'], older: 0, dueOff: false });
    // aucune date n’est due : la phrase des bornes reste
    expect(planWorkdayOpening(wd(1, '2026-08-03'), away, '2026-08-07', '2026-08-10')).toEqual({ ok: false, why: WORKDAY_NONE_MESSAGE });
    // les dates de l’ancienne façon, comptées avant un changement, ne tombent pas non plus
    expect(datesDroppedByModeChange(wd(1, '2026-08-03'), '2026-08-05', '2026-08-10', '2026-08-11', away)).toEqual({ ok: true, dates: ['2026-08-06', '2026-08-07'], older: 0 });
    // Relance 2, Q4 : rien n'est dû (la suivante est hors bornes) → aucune date perdue, pas la phrase des bornes.
    expect(datesDroppedByModeChange(wd(1, '2026-08-03'), '2026-08-07', '2026-08-10', '2026-08-11', away)).toEqual({ ok: true, dates: [], older: 0 });
  });
  it('[rouge attendu] échéance 2999-12-31, tous les 1 : { ok: false }, sans exception', () => {
    let a: ReturnType<typeof advanceWorkdayDates> | undefined;
    expect(() => {
      a = advanceWorkdayDates(seven(), 1, '2999-12-31', null, '2999-12-31');
    }).not.toThrow();
    expect(a!.ok).toBe(false);
    expect(nextWorkdayOccurrence(seven(), 1, '2999-12-31')).toBeNull();
  });
  it('[rouge attendu] garde-fou des 11 000 dates : de 2000-01-01 à 2999-12-31, tous les jours de travail → { ok: false }, sans exception', () => {
    let p: ReturnType<typeof planWorkdayOpening> | undefined;
    expect(() => {
      p = planWorkdayOpening(wd(1, '2000-01-01'), week(), null, '2999-12-31');
    }).not.toThrow();
    expect(p!.ok).toBe(false);
    // Relance 2, Q4 : trop de dates reste une raison dite par `datesDroppedByModeChange` (le plan ne se calcule pas).
    const dropped = datesDroppedByModeChange(wd(1, '2000-01-01'), null, '2999-12-31', '2999-12-31', week());
    expect(dropped.ok).toBe(false);
    expect(dropped).toEqual({ ok: false, why: (p as { why: string }).why });
  });
});

describe('CAL-l 1.12 — les fonctions du calendrier ne comptent jamais « jours de travail » en jours du calendrier', () => {
  const w = rule('workday', 2, 3);
  it('[rouge attendu] null, -1 ou false, ou rien à faire', () => {
    expect(nextOccurrence(w, '2026-08-03')).toBeNull();
    expect(firstOnOrAfter(w, '2026-08-03', '2026-08-10')).toBeNull();
    expect(advanceDates(w, '2026-08-03', null, '2026-08-03')).toBeNull();
    expect(lastIndexOnOrBefore(w, '2026-08-03', '2026-08-10')).toBe(-1);
    expect(isOnSequence(w, '2026-08-03', '2026-08-05')).toBe(false);
    expect(isOccurrenceOf(wd(2, '2026-08-03'), '2026-08-05')).toBe(false);
    expect(planOpening(wd(2, '2026-08-03'), null, '2026-08-10')).toEqual({ due: null, missed: [], older: 0 });
  });
});

describe('CAL-l 1.13 — les cadences du calendrier sont inchangées', () => {
  it('[témoin : vert avant et après] jours, semaines, mois (jour d’ancrage 31), avance et plan d’ouverture', () => {
    expect(nextOccurrence({ unit: 'day', every: 3, anchorDay: 3 }, '2026-08-03')).toBe('2026-08-06');
    expect(nextOccurrence({ unit: 'week', every: 2, anchorDay: 3 }, '2026-08-03')).toBe('2026-08-17');
    expect(nextOccurrence({ unit: 'month', every: 1, anchorDay: 31 }, '2027-01-31')).toBe('2027-02-28');
    expect(nextOccurrence({ unit: 'month', every: 1, anchorDay: 31 }, '2027-02-28')).toBe('2027-03-31');
    expect(advanceDates({ unit: 'month', every: 1, anchorDay: 31 }, '2027-01-31', null, '2027-01-31')).toEqual({ due: '2027-02-28', start: null, skipped: 0 });
    expect(planOpening(cal7(2, '2026-08-03'), null, '2026-08-10')).toEqual({ due: '2026-08-09', missed: ['2026-08-03', '2026-08-05', '2026-08-07'], older: 0 });
    expect(isOccurrenceOf(cal7(2, '2026-08-03'), '2026-08-07')).toBe(true);
    expect(isOccurrenceOf(cal7(2, '2026-08-03'), '2026-08-06')).toBe(false);
  });
});

describe('CAL-l 1.14 — mode d’une unité', () => {
  it('[rouge attendu] day, week, month : calendrier ; workday : jours de travail ; toute unité a un mode', () => {
    expect(REPEAT_UNITS).toEqual(['day', 'workday', 'week', 'weekdays', 'month', 'monthday', 'year']);
    expect(repeatModeOf('day')).toBe('calendar');
    expect(repeatModeOf('week')).toBe('calendar');
    expect(repeatModeOf('month')).toBe('calendar');
    expect(repeatModeOf('workday')).toBe('workday');
    for (const u of REPEAT_UNITS) expect(['calendar', 'workday']).toContain(repeatModeOf(u));
  });
});

describe('CAL-l 1.15 — personne de la carte créée (templateAssigneeOf)', () => {
  const def = {
    objectTypes: [
      { key: 'tache', label: 'Tâche', fields: [{ key: 'resp', label: 'Responsable', type: 'text', defaultValue: 'Claire' }], roles: { assignee: 'resp' } },
      { key: 'note', label: 'Note', fields: [{ key: 'texte', label: 'Texte', type: 'text' }], roles: {} },
    ],
  } as never;
  it('[rouge attendu] valeur de la carte ; clé absente (responsable vidé) → valeur par défaut du champ ; type sans rôle → null ; espaces seuls → null', () => {
    expect(templateAssigneeOf(def, 'tache', { resp: 'Paul' })).toBe('Paul');
    expect(templateAssigneeOf(def, 'tache', {})).toBe('Claire');
    expect(templateAssigneeOf(def, 'note', { texte: 'x' })).toBeNull();
    expect(templateAssigneeOf(def, 'inconnu', {})).toBeNull();
    expect(templateAssigneeOf(def, 'tache', { resp: '   ' })).toBeNull();
  });
});

describe('CAL-l 1.16 — aucune lecture de l’horloge', () => {
  it('[témoin : vert avant et après] ni Date.now ni new Date() sans argument', () => {
    const Real = Date;
    let reads = 0;
    class Spy extends Real {
      constructor(...a: unknown[]) {
        if (a.length === 0) reads++;
        super(...(a as []));
      }
      static override now(): number {
        reads++;
        return Real.now();
      }
    }
    vi.stubGlobal('Date', Spy);
    try {
      const cal = week();
      const r = wd(2, '2026-08-03');
      const calls: (() => unknown)[] = [
        () => nextOccurrence({ unit: 'day', every: 2, anchorDay: 3 }, '2026-08-03'),
        () => planOpening(cal7(2, '2026-08-03'), null, '2026-08-10'),
        () => validateRepeat({ unit: 'day', every: 2, firstOn: '2026-08-03', dueOffset: null }),
        () => (typeof nextWorkdayOccurrence === 'function' ? nextWorkdayOccurrence(cal, 2, '2026-08-03') : null),
        () => (typeof planWorkdayOpening === 'function' ? planWorkdayOpening(r, cal, null, '2026-08-10') : null),
        () => (typeof isWorkdayOccurrence === 'function' ? isWorkdayOccurrence(r, cal, '2026-08-05', []) : null),
        () => (typeof modeChangeStart === 'function' ? modeChangeStart({ unit: 'week', every: 1 }, { firstOn: '2026-08-03', lastOn: '2026-08-10' }, '2026-08-12', null) : null),
        () => (typeof judgeModeChange === 'function' ? judgeModeChange({ kind: 'card', stored: null, unit: 'day', firstOn: '2026-08-03', modeChangeOn: null, lastOn: null }) : null),
      ];
      for (const c of calls) c();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(reads).toBe(0);
  });
});

describe('CAL-l 1.17 — calendriers des e2e', () => {
  const JOURS = ['2031-03-10', '2031-03-11', '2031-03-12', '2031-03-13', '2031-03-14', '2031-03-15', '2031-03-16', '2031-01-01', '2031-12-30', '2031-04-16', '2031-05-06'];
  // Relance 1, R12 (noyau-3, couverture-13) : fin décembre 2031, le jeudi 2032-01-01 (férié de l’année suivante) tombe dans la fenêtre ; un helper qui ne retire
  // les fériés que de l’année de J (ou de y−1 et y) le laisse fermé. Cadence : 2031-12-28 (J+4), 12-29 (J+3), 12-31 (J+1). Charge : W1 ou W2 contient le 01/01/2032.
  const JOURS_CADENCE = [...JOURS, '2031-12-28', '2031-12-29', '2031-12-31'];
  const JOURS_CHARGE = [...JOURS, '2031-04-09', '2031-04-30', '2031-12-17', '2031-12-22', '2031-12-24'];
  const calOf = (team: unknown): WorkCalendar => calendarFor(null, { team: team as never, people: [], project: null }).calendar;
  const add = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  it('[prouvé par mutation du helper (relance 1, R12 et R13) : fériés d’une seule année, fermeture déplacée, W1 décalée, rythme sans dimanche] cadenceCalendars(J) : J−2 et J+2 non travaillés ; J−3, J−1, J, J+1, J+3 et J+4 travaillés', () => {
    for (const j of JOURS_CADENCE) {
      const cal = calOf(cadenceCalendars(j).team);
      for (const n of [-2, 2]) expect(isWorkday(cal, add(j, n)), `${j} ${n}`).toBe(false);
      for (const n of [-3, -1, 0, 1, 3, 4]) expect(isWorkday(cal, add(j, n)), `${j} ${n}`).toBe(true);
    }
  });
  it('[prouvé par mutation du helper (relance 1, R12 et R13) : fériés d’une seule année, fermeture déplacée, W1 décalée, rythme sans dimanche] chargePretCalendars(J) : W1 et W2 sont les semaines qui suivent celle de J ; Paul 5 puis 0, Marie 5 puis 5', () => {
    for (const j of JOURS_CHARGE) {
      const k = chargePretCalendars(j);
      const paul = calOf(k.paul);
      const marie = calOf(k.marie);
      expect(new Date(`${k.w1}T00:00:00Z`).getUTCDay(), j).toBe(1);
      expect(add(k.w2, 0) > add(k.w1, 6) && k.w1 > j && add(k.w1, -7) <= j, j).toBe(true);
      expect(add(k.w1, 0) === add(k.w2, -7), j).toBe(true);
      const count = (cal: WorkCalendar, from: string) => Array.from({ length: 7 }, (_, i) => isWorkday(cal, add(from, i))).filter(Boolean).length;
      expect([count(paul, k.w1), count(paul, k.w2), count(marie, k.w1), count(marie, k.w2)], j).toEqual([5, 0, 5, 5]);
    }
  });
});

describe('CAL-l 1.18 — l’exemple du propriétaire (D-184 QL-2) : tous les 5 jours de travail depuis le lundi 2026-08-03, cartes du 03 et du 10 faites', () => {
  const r = wd(5, '2026-08-03');
  const done = '2026-08-10';
  it('[rouge attendu] fermeture ponctuelle du mercredi 05 saisie le 12 : le 12 rien à créer, jamais de carte au 11, le lundi 17 la carte du 17', () => {
    const cal = week([{ from: '2026-08-05', to: '2026-08-05' }]);
    // Témoin de la crainte : recompté depuis le 03 sans le 05, on tomberait le 11.
    expect(addWorkdays(cal, '2026-08-03', 5)).toBe('2026-08-11');
    expect(planWorkdayOpening(r, cal, done, '2026-08-11')).toMatchObject({ ok: true, due: null });
    expect(planWorkdayOpening(r, cal, done, '2026-08-12')).toMatchObject({ ok: true, due: null, missed: [] });
    expect(planWorkdayOpening(r, cal, done, '2026-08-17')).toMatchObject({ ok: true, due: '2026-08-17', missed: [] });
  });
  it('[rouge attendu] fermeture récurrente (rythme daté de l’équipe lundi, mardi, jeudi, vendredi depuis le 03) : le 17 rien, le mardi 18 la carte du 18', () => {
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], periods: [{ from: '2026-08-03', weekdays: [1, 2, 4, 5] }], holidays: () => [] });
    expect(planWorkdayOpening(r, cal, done, '2026-08-17')).toMatchObject({ ok: true, due: null });
    expect(planWorkdayOpening(r, cal, done, '2026-08-18')).toMatchObject({ ok: true, due: '2026-08-18', missed: [] });
  });
});

describe('CAL-l 1.19 — prochaine date d’un changement de façon de compter (modeChangeStart)', () => {
  const cur = { firstOn: '2026-08-03', lastOn: '2026-08-10' as string | null };
  it('[rouge attendu] « tous les 7 jours », cartes 03 et 10, changement le mercredi 12 pour 5 jours de travail → 17 ; avec une fermeture le vendredi 14 → 18', () => {
    expect(modeChangeStart({ unit: 'workday', every: 5 }, cur, '2026-08-12', week())).toMatchObject({ ok: true, firstOn: '2026-08-17', from: 'last', after: null, keptDay: null });
    expect(modeChangeStart({ unit: 'workday', every: 5 }, cur, '2026-08-12', week([{ from: '2026-08-14', to: '2026-08-14' }]))).toMatchObject({ ok: true, firstOn: '2026-08-18', from: 'last' });
  });
  it('[rouge attendu] depuis les jours de travail : pour « toutes les semaines » → 17 (semaine d’après 24) ; pour « tous les 2 jours » → 12 (aujourd’hui compris) ; aucun jour lu nécessaire', () => {
    expect(modeChangeStart({ unit: 'week', every: 1 }, cur, '2026-08-12', null)).toMatchObject({ ok: true, firstOn: '2026-08-17', from: 'last', after: '2026-08-24', keptDay: null });
    expect(modeChangeStart({ unit: 'day', every: 2 }, cur, '2026-08-12', null)).toMatchObject({ ok: true, firstOn: '2026-08-12', from: 'last' });
  });
  it('[rouge attendu] aucune carte faite : première date jeudi 20 gardée ; première date lundi 03 jamais faite, pour 2 jours de travail le 12 → 13', () => {
    expect(modeChangeStart({ unit: 'day', every: 2 }, { firstOn: '2026-08-20', lastOn: null }, '2026-08-12', null)).toMatchObject({ ok: true, firstOn: '2026-08-20', from: 'first' });
    expect(modeChangeStart({ unit: 'workday', every: 2 }, { firstOn: '2026-08-03', lastOn: null }, '2026-08-12', week())).toMatchObject({ ok: true, firstOn: '2026-08-13', from: 'first' });
  });
  it('[rouge attendu] dernière carte faite le 10, changement le lundi 31 pour 5 jours de travail → 31 (17, 24, 31)', () => {
    expect(modeChangeStart({ unit: 'workday', every: 5 }, cur, '2026-08-31', week())).toMatchObject({ ok: true, firstOn: '2026-08-31', from: 'last' });
  });
  it('[rouge attendu] première date reportée au lundi 31 après les cartes du 03 et du 10 : changement le 12 → 31, depuis la première date (jamais 17)', () => {
    const r = modeChangeStart({ unit: 'workday', every: 5 }, { firstOn: '2026-08-31', lastOn: '2026-08-10' }, '2026-08-12', week());
    expect(r).toMatchObject({ ok: true, firstOn: '2026-08-31', from: 'first' });
  });
  it('[rouge attendu] deux gestes de suite le 12 : jours de travail → 12 ; puis « toutes les semaines » depuis la première date 12 → 12, puis 19 (jamais 17)', () => {
    expect(modeChangeStart({ unit: 'workday', every: 2 }, cur, '2026-08-12', week())).toMatchObject({ ok: true, firstOn: '2026-08-12', from: 'last' });
    expect(modeChangeStart({ unit: 'week', every: 1 }, { firstOn: '2026-08-12', lastOn: '2026-08-10' }, '2026-08-12', null)).toMatchObject({ ok: true, firstOn: '2026-08-12', from: 'first', after: '2026-08-19' });
  });
  it('[rouge attendu] mois : carte du vendredi 2027-01-29 faite, changement le lundi 2027-02-01 pour « tous les mois » → 2027-02-28 (jour gardé 28), puis 2027-03-28 et 2027-04-28', () => {
    const r = modeChangeStart({ unit: 'month', every: 1 }, { firstOn: '2027-01-04', lastOn: '2027-01-29' }, '2027-02-01', null);
    expect(r).toMatchObject({ ok: true, firstOn: '2027-02-28', from: 'last', after: '2027-03-28', keptDay: 28 });
    const written = { unit: 'month' as const, every: 1, firstOn: '2027-02-28' };
    expect(occurrenceAt(sequenceOf(written), written.firstOn, 1)).toBe('2027-03-28');
    expect(occurrenceAt(sequenceOf(written), written.firstOn, 2)).toBe('2027-04-28');
  });
  it('[rouge attendu] bornes : prochaine date après 2999-12-31 ou sans jour de travail avant, et jours non lus vers les jours de travail → { ok: false } avec une phrase, sans exception', () => {
    let a: unknown;
    let b: unknown;
    let c: unknown;
    expect(() => {
      a = modeChangeStart({ unit: 'workday', every: 2 }, { firstOn: '2999-12-01', lastOn: '2999-12-30' }, '2999-12-31', seven());
      b = modeChangeStart({ unit: 'week', every: 1 }, { firstOn: '2999-12-01', lastOn: '2999-12-30' }, '2999-12-31', null);
      c = modeChangeStart({ unit: 'workday', every: 2 }, cur, '2026-08-12', null);
    }).not.toThrow();
    for (const x of [a, b, c]) {
      const y = x as { ok: boolean; why?: string };
      expect(y.ok).toBe(false);
      expect(typeof y.why === 'string' && y.why.length > 0).toBe(true);
    }
  });
});

describe('CAL-l 1.20 — dates de l’ancienne façon qui ne seront plus proposées (après le point de départ, jusqu’à aujourd’hui, strictement avant D0)', () => {
  it('[rouge attendu] « tous les 2 jours » depuis le lundi 03, carte du 03 faite, changement le lundi 10 pour jours de travail (D0 = 11) : 05, 07 et 09 ; carte du 09 faite : aucune', () => {
    const old = cal7(2, '2026-08-03');
    expect(datesDroppedByModeChange(old, '2026-08-03', '2026-08-10', '2026-08-11', null)).toEqual({ ok: true, dates: ['2026-08-05', '2026-08-07', '2026-08-09'], older: 0 });
    expect(datesDroppedByModeChange(old, '2026-08-09', '2026-08-10', '2026-08-11', null)).toEqual({ ok: true, dates: [], older: 0 });
  });
  it('[rouge attendu] ancienne règle en jours de travail (RC1-1) : « tous les 2 jours de travail », carte du 03 faite, changement le lundi 10 pour « toutes les semaines » (D0 = 10) : 05 et 07 ; jours absents : { ok: false }, aucune date', () => {
    const old = wd(2, '2026-08-03');
    expect(datesDroppedByModeChange(old, '2026-08-03', '2026-08-10', '2026-08-10', week())).toEqual({ ok: true, dates: ['2026-08-05', '2026-08-07'], older: 0 });
    const none = datesDroppedByModeChange(old, '2026-08-03', '2026-08-10', '2026-08-10', null);
    expect(none.ok).toBe(false);
    expect('dates' in none).toBe(false);
  });
  it('[rouge attendu] D0 retiré (RC1-4, RC2-3) : « tous les 7 jours » depuis le 03, carte du 10 faite, changement le lundi 31 (D0 = 31) : 17 et 24, jamais 31', () => {
    expect(datesDroppedByModeChange(cal7(7, '2026-08-03'), '2026-08-10', '2026-08-31', '2026-08-31', null)).toEqual({ ok: true, dates: ['2026-08-17', '2026-08-24'], older: 0 });
  });
  it('[rouge attendu] date égale à D0 : « toutes les semaines » depuis le lundi 03, carte du 03 faite, changement le lundi 10 pour 5 jours de travail (D0 = 10) : aucune', () => {
    expect(datesDroppedByModeChange({ unit: 'week', every: 1, firstOn: '2026-08-03', dueOffset: null }, '2026-08-03', '2026-08-10', '2026-08-10', null)).toEqual({ ok: true, dates: [], older: 0 });
  });
});

describe('CAL-l 1.20 bis — dernière carte faite AVANT la première date (relance 1, R12, noyau-1)', () => {
  it('[rouge attendu] ancienne règle en jours de travail : « tous les 3 jours de travail » dès le mercredi 12, dernière carte le 10, changement le mercredi 19 (D0 = 20) : 12 et 17 (depuis le 10 : 13 et 18)', () => {
    expect(datesDroppedByModeChange(wd(3, '2026-08-12'), '2026-08-10', '2026-08-19', '2026-08-20', week())).toEqual({ ok: true, dates: ['2026-08-12', '2026-08-17'], older: 0 });
  });
  it('[témoin : vert avant et après] ancienne règle du calendrier : « tous les 7 jours » dès le lundi 31/08, dernière carte le 10/08, changement le mardi 08/09 (D0 = 09/09) : 31/08 et 07/09', () => {
    expect(datesDroppedByModeChange(cal7(7, '2026-08-31'), '2026-08-10', '2026-09-08', '2026-09-09', null)).toEqual({ ok: true, dates: ['2026-08-31', '2026-09-07'], older: 0 });
  });
});

describe('CAL-l 1.21 — contrôle pur du changement (judgeModeChange, sans argument de calendrier)', () => {
  const IMPLICIT_CARD =
    'La façon de compter de cette répétition a été changée sur un autre poste : rien n’a été modifié. Rouvrez-la pour voir ce changement, puis refaites votre réglage (s’il n’apparaît pas, mettez l’application à jour).';
  const IMPLICIT_DUE =
    'La façon de compter de cette échéance a été réglée ou changée sur un autre poste : rien n’a été modifié. Rouvrez la carte pour voir ce réglage, puis refaites le vôtre (s’il n’apparaît pas, mettez l’application à jour).';
  const SAME_CARD = 'Cette répétition compte déjà ainsi : rien n’a été modifié.';
  const SAME_DUE = 'Cette échéance compte déjà ainsi : rien n’a été modifié.';
  const PAST = 'La prochaine date ne peut pas être passée : rouvrez la répétition et refaites le changement.';
  const CHANGED = 'La répétition a changé entre-temps (une carte a été faite) : rouvrez-la et refaites le changement.';
  const ASIDE = 'Cette répétition est mise de côté : remettez-la en service avant de changer sa façon de compter.';
  const ADVANCED = 'L’échéance de cette carte a avancé entre-temps : ouvrez la carte suivante et refaites le changement.';
  const NOT_SET = 'Cochez d’abord « Répéter l’échéance » : il n’y a pas de façon de compter à changer.';
  const card = (o: Record<string, unknown> = {}) =>
    judgeModeChange({ kind: 'card', stored: { unit: 'day', state: 'active' }, unit: 'workday', firstOn: '2026-08-10', modeChangeOn: '2026-08-07', lastOn: '2026-08-06', ...o } as never);
  const due = (o: Record<string, unknown> = {}) =>
    judgeModeChange({ kind: 'due', stored: { unit: 'day', state: 'active' }, unit: 'workday', modeChange: true, advancedFromCard: false, ...o } as never);
  const clean = (r: { ok: boolean; why?: string }) => {
    expect(r.why ?? '').not.toMatch(NO_DATE);
    expect(r.why ?? '').not.toMatch(STRAIGHT);
  };

  it('[rouge attendu] carte, sans marque et autre mode : refus « changée sur un autre poste » ; échéance de même (« réglée ou changée »)', () => {
    const c = card({ modeChangeOn: null });
    expect(c).toEqual({ ok: false, why: IMPLICIT_CARD });
    clean(c as never);
    const d = due({ modeChange: false });
    expect(d).toEqual({ ok: false, why: IMPLICIT_DUE });
    clean(d as never);
  });
  it('[rouge attendu] carte mise de côté, autre mode, sans marque : refus du changement implicite aussi', () => {
    expect(card({ modeChangeOn: null, stored: { unit: 'day', state: 'aside' } })).toEqual({ ok: false, why: IMPLICIT_CARD });
  });
  it('[rouge attendu] marque et même mode : « compte déjà ainsi » (carte et échéance)', () => {
    expect(card({ unit: 'week' })).toEqual({ ok: false, why: SAME_CARD });
    expect(due({ unit: 'month' })).toEqual({ ok: false, why: SAME_DUE });
  });
  it('[rouge attendu] firstOn avant le jour du geste : refus ; firstOn égal ou antérieur à la dernière carte faite : « a changé entre-temps »', () => {
    expect(card({ firstOn: '2026-08-06', lastOn: null })).toEqual({ ok: false, why: PAST });
    expect(card({ lastOn: '2026-08-10' })).toEqual({ ok: false, why: CHANGED });
    expect(card({ lastOn: '2026-08-12' })).toEqual({ ok: false, why: CHANGED });
    clean(card({ firstOn: '2026-08-06', lastOn: null }) as never);
  });
  it('[rouge attendu] répétition mise de côté : refus ; en pause : accepté ; en service : accepté', () => {
    expect(card({ stored: { unit: 'day', state: 'aside' } })).toEqual({ ok: false, why: ASIDE });
    expect(card({ stored: { unit: 'day', state: 'paused' } })).toEqual({ ok: true });
    expect(card()).toEqual({ ok: true });
  });
  it('[rouge attendu] sans marque et même mode : accepté (modification ordinaire) ; répétition illisible : comportement d’aujourd’hui (acceptée)', () => {
    expect(card({ modeChangeOn: null, unit: 'week' })).toEqual({ ok: true });
    expect(due({ modeChange: false, unit: 'week' })).toEqual({ ok: true });
    expect(card({ stored: 'unreadable', modeChangeOn: null })).toEqual({ ok: true });
    expect(due({ stored: 'unreadable', modeChange: false })).toEqual({ ok: true });
  });
  it('[rouge attendu] changement marqué sur une répétition absente ou illisible (relance 1, R12, couverture-15) : rien à comparer, accepté même si la date serait refusée ailleurs', () => {
    // Carte : la date serait « passée » (06 < 07) et antérieure à la dernière carte faite (10) si une répétition était lue ; absente ou illisible, le juge ne refuse rien.
    expect(card({ stored: null, firstOn: '2026-08-06', lastOn: '2026-08-10' })).toEqual({ ok: true });
    expect(card({ stored: 'unreadable', firstOn: '2026-08-06', lastOn: '2026-08-10' })).toEqual({ ok: true });
    expect(card({ stored: 'unreadable' })).toEqual({ ok: true });
    // Échéance marquée : illisible → acceptée (jamais « Cochez d’abord » ni « a avancé »), même quand une avance part de la carte ; absente → refusée (voir plus bas).
    expect(due({ stored: 'unreadable' })).toEqual({ ok: true });
    expect(due({ stored: 'unreadable', advancedFromCard: true })).toEqual({ ok: true });
  });
  it('[rouge attendu] échéance marquée sans série en service : « a avancé entre-temps » si une avance non annulée part de la carte, sinon « Cochez d’abord… »', () => {
    expect(due({ stored: null, advancedFromCard: true })).toEqual({ ok: false, why: ADVANCED });
    expect(due({ stored: null, advancedFromCard: false })).toEqual({ ok: false, why: NOT_SET });
    expect(due({ stored: { unit: 'day', state: 'aside' }, advancedFromCard: false })).toEqual({ ok: false, why: NOT_SET });
    clean(due({ stored: null, advancedFromCard: true }) as never);
    clean(due({ stored: null }) as never);
  });
  it('[rouge attendu] échéance marquée en service, autre mode : acceptée ; échéance sans série, sans marque : acceptée (création)', () => {
    expect(due()).toEqual({ ok: true });
    expect(due({ stored: null, modeChange: false })).toEqual({ ok: true });
    expect(card({ stored: null, modeChangeOn: null })).toEqual({ ok: true });
  });
});

/* ================================================================================================ Relance 1, R1 : isModeChangeOperation */

describe('CAL-l relance 1, R1 — isModeChangeOperation (prédicat pur : l’écriture porte-t-elle la marque du changement de la façon de compter ?)', () => {
  it('[rouge attendu] `automation.saveRepeat` avec `modeChangeOn` (une date) et `automation.setDueRepeat` avec `modeChange: true` sont des changements', () => {
    expect(isModeChangeOperation('automation.saveRepeat', { unit: 'workday', every: 2, modeChangeOn: '2026-08-12' })).toBe(true);
    expect(isModeChangeOperation('automation.setDueRepeat', { itemId: 'x', rule: { unit: 'workday', every: 2, anchorDay: 1 }, modeChange: true })).toBe(true);
  });
  it('[rouge attendu] sans marque, ou marque vide ou fausse : jamais un changement', () => {
    expect(isModeChangeOperation('automation.saveRepeat', { unit: 'workday', every: 2 })).toBe(false);
    expect(isModeChangeOperation('automation.saveRepeat', { unit: 'workday', modeChangeOn: undefined })).toBe(false);
    expect(isModeChangeOperation('automation.saveRepeat', { unit: 'workday', modeChangeOn: null })).toBe(false);
    expect(isModeChangeOperation('automation.saveRepeat', { unit: 'workday', modeChangeOn: '' })).toBe(false);
    expect(isModeChangeOperation('automation.setDueRepeat', { itemId: 'x', rule: null })).toBe(false);
    expect(isModeChangeOperation('automation.setDueRepeat', { itemId: 'x', modeChange: false })).toBe(false);
  });
  it('[rouge attendu] la marque d’une autre méthode ne compte pas ; paramètres absents ou illisibles : faux, sans exception', () => {
    expect(isModeChangeOperation('automation.setDueRepeat', { modeChangeOn: '2026-08-12' })).toBe(false);
    expect(isModeChangeOperation('automation.saveRepeat', { modeChange: true })).toBe(false);
    expect(isModeChangeOperation('automation.archiveRepeat', { modeChangeOn: '2026-08-12', modeChange: true })).toBe(false);
    for (const bad of [null, undefined, 'x', 3, [], true]) {
      expect(isModeChangeOperation('automation.saveRepeat', bad)).toBe(false);
      expect(isModeChangeOperation('automation.setDueRepeat', bad)).toBe(false);
    }
  });
});
