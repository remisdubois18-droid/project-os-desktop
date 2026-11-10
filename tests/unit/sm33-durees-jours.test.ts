/**
 * SM-33 (D-132 (2), D-136, D-145) — durées d'étape en jours de travail : règle pure.
 * Dates écrites en dur, aucun appel à l'horloge. Le 4e paramètre de `suggestMilestoneDates` (le compteur d'une étape) n'existe pas encore :
 * le typecheck reste à 0 par un type élargi (écart dit à la fiche, journal).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { suggestMilestoneDates, type MilestoneSuggestion, type PhaseTiming } from '../../src/core/domain/phases';
import { HOLIDAY_KEYS } from '../../src/core/domain/public-holidays';
import { calendarFor, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { addWorkdays, isWorkday } from '../../src/core/domain/workdays';
import { evaluateExpression } from '../../src/core/domain/expressions';

type Counting = { unit: 'calendar' | 'work'; calendar: ReturnType<typeof calendarFor>['calendar'] | null };
type Suggest = (def: MethodDefinition, phases: readonly PhaseTiming[], createdAt: string, counting?: (phaseKey: string) => Counting | null) => Map<string, MilestoneSuggestion>;
// Écart dit à la fiche : le 4e paramètre n'existe pas encore ; le typecheck reste à 0 par ce type élargi.
const suggest = suggestMilestoneDates as unknown as Suggest;

const method = (durations: (number | undefined)[]): MethodDefinition =>
  ({ phases: durations.map((d, i) => ({ key: `p${i + 1}`, label: `Phase ${i + 1}`, ...(d ? { suggestedDurationDays: d } : {}) })) }) as unknown as MethodDefinition;
const timing = (key: string, over: Partial<PhaseTiming> = {}): PhaseTiming => ({ key, status: 'pending', enteredAt: null, exitedAt: null, plannedEnd: null, ...over });

const teamOnly: WorkcalCalendars = { team: { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] }, people: [], project: null };
const teamCal = calendarFor(null, teamOnly, { asOf: '2026-11-02' }).calendar;
const work = (cal: Counting['calendar'] = teamCal): Counting => ({ unit: 'work', calendar: cal });

describe('SM-33 : le calendrier de l’équipe du plan (11 novembre férié)', () => {
  it('le 11 novembre 2026 est un férié proposé d’office, le lundi 2 novembre est travaillé', () => {
    expect(HOLIDAY_KEYS.length).toBeGreaterThan(0);
    expect(isWorkday(teamCal, '2026-11-11')).toBe(false);
    expect(isWorkday(teamCal, '2026-11-02')).toBe(true);
  });
});

describe('SM-33 critère (1) : sans unité, jours du calendrier', () => {
  it('20 jours dès le lundi 2 novembre 2026 donnent le dimanche 22 novembre (aucun compteur)', () => {
    const s = suggest(method([20]), [timing('p1')], '2026-11-02');
    expect(s.get('p1')).toEqual({ suggestedEnd: '2026-11-22', suggestionBasis: '20 jours après la création du projet (02/11/2026)' });
  });
  it('même résultat avec le compteur « calendrier » et avec un compteur absent pour l’étape (critère (5))', () => {
    expect(suggest(method([20]), [timing('p1')], '2026-11-02', () => ({ unit: 'calendar', calendar: teamCal })).get('p1')).toEqual({
      suggestedEnd: '2026-11-22',
      suggestionBasis: '20 jours après la création du projet (02/11/2026)',
    });
    expect(suggest(method([20]), [timing('p1')], '2026-11-02', () => null).get('p1')!.suggestedEnd).toBe('2026-11-22');
  });
});

describe('SM-33 critère (2) : jours de travail', () => {
  it('20 jours de travail dès le lundi 2 novembre 2026, 11 novembre férié, donnent le mardi 1er décembre, égal à addWorkdays', () => {
    const s = suggest(method([20]), [timing('p1')], '2026-11-02', () => work());
    expect(s.get('p1')!.suggestedEnd).toBe('2026-12-01');
    expect(s.get('p1')!.suggestedEnd).toBe(addWorkdays(teamCal, '2026-11-02', 20));
    expect(s.get('p1')!.suggestionBasis).toBe('20 jours de travail après la création du projet (02/11/2026)');
  });
  it('sans le férié (jour travaillé quand même), la date serait le 30 novembre : c’est bien le calendrier qui compte', () => {
    const open = calendarFor(null, { ...teamOnly, team: { ...teamOnly.team!, worked: [{ from: '2026-11-11', to: '2026-11-11', part: 'day' }] } }, { asOf: '2026-11-02' }).calendar;
    expect(suggest(method([20]), [timing('p1')], '2026-11-02', () => work(open)).get('p1')!.suggestedEnd).toBe('2026-11-30');
  });
  it('un jour : singulier ; la chaîne continue par la date suggérée de l’étape précédente, comptée aussi en jours de travail', () => {
    const s = suggest(method([1, 3]), [timing('p1'), timing('p2')], '2026-11-06', () => work()); // vendredi
    expect(s.get('p1')).toEqual({ suggestedEnd: '2026-11-09', suggestionBasis: '1 jour de travail après la création du projet (06/11/2026)' });
    expect(s.get('p2')).toEqual({ suggestedEnd: '2026-11-13', suggestionBasis: '3 jours de travail après la date suggérée du jalon précédent (09/11/2026)' });
  });
  it('le compteur est demandé étape par étape : une étape en jours de travail, une autre non', () => {
    const s = suggest(method([5, 5]), [timing('p1'), timing('p2')], '2026-11-02', (k) => (k === 'p1' ? work() : null));
    expect(s.get('p1')!.suggestedEnd).toBe('2026-11-09');
    expect(s.get('p2')!.suggestedEnd).toBe(addDays('2026-11-09', 5));
  });
  it('la date prévue, l’entrée et la sortie ne sont jamais modifiées par le calcul (critère (4))', () => {
    const phases = [timing('p1', { status: 'active', enteredAt: '2026-11-02', plannedEnd: '2027-01-01' })];
    const before = structuredClone(phases);
    expect(suggest(method([20]), phases, '2026-11-02', () => work()).get('p1')!.suggestedEnd).toBe('2026-12-01');
    expect(phases).toEqual(before);
  });
  it('un calendrier qui ne compte pas jusqu’au bout (2999) : pas de suggestion, jamais d’exception', () => {
    const s = suggest(method([10]), [timing('p1')], '2999-12-30', () => work());
    expect(s.get('p1')).toEqual({ suggestedEnd: null, suggestionBasis: null });
  });
});

describe('SM-33 critère (3) : les formules existantes ne changent pas', () => {
  it('add_days et days_between comptent toujours en jours du calendrier', () => {
    expect(evaluateExpression({ op: 'add_days', date: { value: '2026-11-02' }, days: { value: 20 } } as never, {}, '')).toBe('2026-11-22');
    expect(evaluateExpression({ op: 'days_between', from: { value: '2026-11-02' }, to: { value: '2026-11-22' } } as never, {}, '')).toBe(20);
  });
});
