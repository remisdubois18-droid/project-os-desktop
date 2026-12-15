/**
 * BAO-4 relance D-264, étape R-d (UC-18) — alerte « à replanifier » et propositions de date de fin calculées par le produit, sans IA
 * (`src/core/timesheets/replan.ts`, pur : ni base, ni horloge). Réponse du propriétaire (D-264, question 4) : le reste d'une tâche dont la
 * fin est passée reste « non planifié », avec une alerte qui dit de la replanifier, et des propositions qu'une personne valide ou non.
 * Valeurs écrites à la main ; jour du serveur : jeudi 8 octobre 2026 (rythme lundi à vendredi, aucun férié en octobre 2026).
 * Mutations visées : départ au lendemain, jours non travaillés comptés, alerte sur un élément terminé.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

// Relance 7 (n1, R6-D1) : deux enveloppes transparentes (elles appellent la vraie fonction) — `workWeight` compte les jours parcourus par
// l'épuisement (borne qui ne dépend pas de la machine ; au-delà de `steps.cap`, l'enveloppe s'arrête net au lieu de parcourir des siècles),
// `rhythmOnly` prouve que P2 emploie la semaine normale de la charge.
const steps = vi.hoisted(() => ({ n: 0, cap: Number.POSITIVE_INFINITY }));
vi.mock('../../src/core/domain/workdays', async (orig) => {
  const m = await orig<typeof import('../../src/core/domain/workdays')>();
  return {
    ...m,
    workWeight: (...args: Parameters<typeof m.workWeight>) => {
      steps.n += 1;
      if (steps.n > steps.cap) throw new Error(`plus de ${steps.cap} jours parcourus`);
      return m.workWeight(...args);
    },
  };
});
vi.mock('../../src/core/finance/workload', async (orig) => {
  const m = await orig<typeof import('../../src/core/finance/workload')>();
  return { ...m, rhythmOnly: vi.fn(m.rhythmOnly) };
});

import { createWorkCalendar, workWeightBetween } from '../../src/core/domain/workdays';
import { rhythmOnly } from '../../src/core/finance/workload';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { Item } from '../../src/core/contracts/entities';
import { itemDates, lateItems, lateItemsText, proposeEnd, REPLAN_HORIZON_DAYS, type ReplanCandidate } from '../../src/core/timesheets/replan';
import { summarize } from '../../src/core/timesheets/summary';

const WEEK = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const TODAY = '2026-10-08';
const base = { remaining: 6, planned: 10, start: '2026-09-24', end: '2026-10-07', asOf: TODAY, unit: 'j', calendar: WEEK, daysLabel: 'jours de Claire', owner: 'Claire', shared: false, capacity: null };
const cand = (over: Partial<ReplanCandidate>): ReplanCandidate => ({ itemId: 'x', ref: 'A-1', title: 'Migration', status: 'open', remaining: 6, start: '2026-09-24', end: '2026-10-07', ...over });

afterEach(() => vi.useRealTimers());

describe('R-d — éléments à replanifier', () => {
  it('ouvert, fin avant aujourd’hui, reste positif : listé ; reste nul, terminé, annulé, fin aujourd’hui, sans date : non', () => {
    const rows = [
      cand({ itemId: 'late' }),
      cand({ itemId: 'zero', remaining: 0 }),
      cand({ itemId: 'none', remaining: null }),
      cand({ itemId: 'done', status: 'done' }),
      cand({ itemId: 'cancelled', status: 'cancelled', remaining: null }),
      cand({ itemId: 'today', end: TODAY }),
      cand({ itemId: 'undated', start: null, end: null }),
      cand({ itemId: 'start-only', start: '2026-10-07', end: null }),
    ];
    expect(lateItems(rows, TODAY).map((r) => r.itemId)).toEqual(['late', 'start-only']);
  });

  it('phrase de l’alerte : sur des éléments, jamais sur une personne', () => {
    expect(lateItemsText(0)).toBeNull();
    expect(lateItemsText(1)).toBe('1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.');
    expect(lateItemsText(3)).toBe('3 éléments à replanifier : leur fin est passée et il leur reste du travail ; mettez leur date à jour pour réduire l’écart.');
  });

  it('dates d’un élément : les champs de la charge (`workloadDateKeys`), une valeur qui n’est pas une date est ignorée', () => {
    const def = withRecommendedFinance({ ...simpleMethod, key: 'test.bao4.rd', version: '1.0.0' });
    const workload = resolveFinanceConfig(def).config!.workload!;
    expect(itemDates(def, workload, { typeKey: 'action', fields: { debut: '2026-09-24', echeance: '2026-10-07' } })).toEqual({ start: '2026-09-24', end: '2026-10-07' });
    expect(itemDates(def, workload, { typeKey: 'action', fields: { debut: 'demain', echeance: '2026-10-07' } })).toEqual({ start: null, end: '2026-10-07' });
    expect(itemDates(def, workload, { typeKey: 'inconnu', fields: { debut: '2026-09-24' } })).toEqual({ start: null, end: null });
  });
});

describe('R-d — P1 « au rythme prévu »', () => {
  it('10 j prévus sur 10 jours de travail (1 j par jour), 6 j restants : le 6e jour de travail à partir d’aujourd’hui inclus, week-end sauté', () => {
    // Jeudi 8 (1), vendredi 9 (2), lundi 12 (3), mardi 13 (4), mercredi 14 (5), jeudi 15 (6).
    const p = proposeEnd(base).pace;
    expect(p).toMatchObject({ date: '2026-10-15', rhythm: 1 });
    expect(p.text).toBe(
      'Au rythme prévu : 10 j sur 10 jours de travail du 24/09/2026 au 07/10/2026 (jours de Claire), soit 1 j par jour de travail ; les 6 j restants, comptés à partir du 08/10/2026 inclus, finissent le 15/10/2026.',
    );
  });

  it('jours du calendrier (jours de travail non lus) : chaque jour compte, et c’est dit', () => {
    // 10 j sur 14 jours (24/09 → 07/10) : 0,71 j par jour ; 6 j → 8,4 jours : le 9e jour, vendredi 16.
    const p = proposeEnd({ ...base, calendar: null, daysLabel: 'jours du calendrier (jours de travail non lus)' }).pace;
    expect(p.date).toBe('2026-10-16');
    expect(p.text).toContain('(jours du calendrier (jours de travail non lus))');
  });

  it('non calculable : sans prévu, sans début, ou aucun jour de travail sur la période prévue — une phrase, jamais une date', () => {
    expect(proposeEnd({ ...base, planned: null }).pace).toEqual({ date: null, text: 'Au rythme prévu : pas de proposition, l’élément n’a pas de charge prévue.' });
    expect(proposeEnd({ ...base, start: null }).pace).toEqual({ date: null, text: 'Au rythme prévu : pas de proposition, l’élément n’a pas de date de début (le rythme prévu ne se calcule pas).' });
    const closed = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-09-24', to: '2026-10-07' }] });
    expect(proposeEnd({ ...base, calendar: closed }).pace).toEqual({
      date: null,
      text: 'Au rythme prévu : pas de proposition, aucun jour de travail du 24/09/2026 au 07/10/2026 (jours de Claire).',
    });
  });

  it('demi-journées : un jour à 0,5 compte pour une demi-journée de travail', () => {
    // 10 j sur 10 jours, 1,5 j restant ; jeudi 8 en demi-journée (0,5) → il faut encore vendredi 9 (1) : fin le 9.
    const half = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: TODAY, to: TODAY, part: 'pm' }] });
    expect(proposeEnd({ ...base, remaining: 1.5, calendar: half }).pace.date).toBe('2026-10-09');
  });
});

describe('R-d — P2 « selon la capacité »', () => {
  it('capacité 2 j par semaine de 5 jours de travail (0,4 j par jour), 6 j restants : 15 jours de travail → mercredi 28 octobre (rythme pris sur la première semaine entière, celle du 12)', () => {
    // Octobre : 8, 9 (2) ; 12-16 (7) ; 19-23 (12) ; 26, 27, 28 (15).
    const r = proposeEnd({ ...base, capacity: { value: 2, period: 'week' } });
    expect(r.capacity).toMatchObject({ date: '2026-10-28', rhythm: 0.4 });
    expect(r.capacity.text).toBe(
      'Selon la capacité : 2 j par semaine pour Claire, sur 5 jours de travail d’une semaine normale (rythme de la semaine du 12/10/2026, sans fermeture ni jour férié) (jours de Claire), soit 0,4 j par jour de travail ; les 6 j restants, comptés à partir du 08/10/2026 inclus, finissent le 28/10/2026. Cette capacité ne tient pas compte des autres charges de Claire.',
    );
  });

  it('sans capacité, ou sans personne en charge : pas de proposition, la phrase dit pourquoi', () => {
    expect(proposeEnd(base).capacity).toEqual({ date: null, text: 'Selon la capacité : pas de proposition, aucune capacité saisie pour Claire dans l’unité et la période de la méthode (rubrique « Charge »).' });
    expect(proposeEnd({ ...base, owner: null }).capacity).toEqual({ date: null, text: 'Selon la capacité : pas de proposition, l’élément n’a pas de personne en charge.' });
  });

  it('relecture m5 — charge du projet non lue : « capacité non lue », jamais « aucune capacité saisie »', () => {
    expect(proposeEnd({ ...base, capacity: 'unread' }).capacity).toEqual({
      date: null,
      text: 'Selon la capacité : pas de proposition, capacité non lue (la charge du projet, rubrique « Charge », n’est pas lisible par ce compte).',
    });
  });

  it('relecture m3 — aujourd’hui vendredi 9, lundi 5 à jeudi 8 fermés : le rythme vient de la semaine entière du 12 (0,4 j par jour), pas du seul vendredi', () => {
    // Ancienne règle : 2 j sur le seul vendredi = 2 j par jour → fin le mardi 13. Règle : 0,4 j par jour, 15 jours de travail :
    // 9 (1) ; 12-16 (6) ; 19-23 (11) ; 26, 27, 28, 29 (15) → jeudi 29 octobre.
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-10-05', to: '2026-10-08' }] });
    const r = proposeEnd({ ...base, asOf: '2026-10-09', calendar: cal, capacity: { value: 2, period: 'week' } }).capacity;
    expect(r).toMatchObject({ date: '2026-10-29', rhythm: 0.4 });
    expect(r.text).toContain('sur 5 jours de travail d’une semaine normale (rythme de la semaine du 12/10/2026, sans fermeture ni jour férié)');
  });

  it('relecture m3 — semaine en cours entièrement fermée : le rythme vient de la semaine suivante, et les jours fermés ne comptent pas', () => {
    // Lundi 5 au vendredi 9 fermés ; 0,4 j par jour ; 15 jours de travail : 12-16 (5), 19-23 (10), 26-30 (15) → vendredi 30 octobre.
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-10-05', to: '2026-10-09' }] });
    const r = proposeEnd({ ...base, asOf: '2026-10-05', calendar: cal, capacity: { value: 2, period: 'week' } }).capacity;
    expect(r).toMatchObject({ date: '2026-10-30', rhythm: 0.4 });
    // Relance 6 (r1) : la semaine du lundi 5 commence le jour du serveur ; comptée sur le rythme seul, sa fermeture ne la réduit plus.
    expect(r.text).toContain('sur 5 jours de travail d’une semaine normale (rythme de la semaine du 05/10/2026, sans fermeture ni jour férié)');
  });

  it('relance 6 (r1) — aujourd’hui vendredi 9, lundi 12 à jeudi 15 fermés : le rythme vient d’une semaine normale (0,4 j par jour), pas de la semaine du 12 réduite à un jour', () => {
    // Règle de m3 : 2 j sur le seul vendredi 16 = 2 j par jour → 9 (2), 16 (4), 19 (6) : lundi 19 octobre. Règle : 0,4 j par jour,
    // 15 jours de travail, les jours fermés ne comptent pas : 9 (1) ; 16 (2) ; 19-23 (7) ; 26-30 (12) ; 2, 3, 4 novembre (15) → mercredi 4 novembre.
    // (La consigne de la coordination dit « fin vers le 29/10 » : c'est la fin sans les quatre jours fermés ; écart dit au journal.)
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-10-12', to: '2026-10-15' }] });
    const r = proposeEnd({ ...base, asOf: '2026-10-09', calendar: cal, capacity: { value: 2, period: 'week' } }).capacity;
    expect(r).toMatchObject({ date: '2026-11-04', rhythm: 0.4 });
    expect(r.text).toContain('sur 5 jours de travail d’une semaine normale (rythme de la semaine du 12/10/2026, sans fermeture ni jour férié)');
  });

  it('relance 6 (r1) — jours fériés et jour travaillé noté ne changent pas la semaine normale ; rythme de deux semaines : leur moyenne', () => {
    const holidays = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => ['2026-10-12', '2026-10-13'], worked: ['2026-10-17'] });
    expect(proposeEnd({ ...base, calendar: holidays, capacity: { value: 2, period: 'week' } }).capacity).toMatchObject({ rhythm: 0.4 });
    // Semaines de 5 et de 3 jours (ancre : lundi 5 octobre 2026) : semaine normale = 4 jours → 0,5 j par jour.
    const two = createWorkCalendar({ weeks: [[1, 2, 3, 4, 5], [1, 2, 3]], anchor: '2026-10-05' });
    const t = proposeEnd({ ...base, calendar: two, capacity: { value: 2, period: 'week' } }).capacity;
    expect(t).toMatchObject({ rhythm: 0.5 });
    expect(t.text).toContain('sur 4 jours de travail d’une semaine normale');
  });

  it('relance 7 (R6-D1) — même semaine normale des deux côtés : P2 lit le rythme par `rhythmOnly` de la charge (`finance/workload.ts`), jamais par une copie', () => {
    // Rythme de deux semaines (5 et 3 jours, ancre lundi 5 octobre), changé au 2 novembre (4 jours), lundi 12 férié, fermeture du 13 au 16,
    // samedi 17 noté travaillé : rien de cela ne compte dans la semaine normale, seul le rythme.
    const cal = createWorkCalendar({
      weeks: [[1, 2, 3, 4, 5], [1, 2, 3]],
      anchor: '2026-10-05',
      holidays: () => ['2026-10-12'],
      closed: [{ from: '2026-10-13', to: '2026-10-16' }],
      worked: ['2026-10-17'],
      periods: [{ from: '2026-11-02', weeks: [[1, 2, 3, 4]] }],
    });
    const spy = vi.mocked(rhythmOnly);
    spy.mockClear();
    const r = proposeEnd({ ...base, calendar: cal, capacity: { value: 2, period: 'week' } }).capacity;
    expect(spy).toHaveBeenCalledWith(cal);
    // Côté charge : la semaine normale de la fenêtre (lundi 12, deux semaines du rythme) = poids du rythme seul ÷ 2 = (5 + 3) ÷ 2 = 4.
    const normal = workWeightBetween(rhythmOnly(cal), '2026-10-12', '2026-10-25') / 2;
    expect(normal).toBe(4);
    // Côté « À replanifier » : la même semaine, dite dans la phrase et employée pour le rythme.
    expect(r).toMatchObject({ rhythm: 2 / normal });
    expect(r.text).toContain(`sur ${normal} jours de travail d’une semaine normale (rythme de la semaine du 12/10/2026, sans fermeture ni jour férié)`);
    // Après le changement de rythme (4 jours) : même lecture des deux côtés.
    const later = proposeEnd({ ...base, asOf: '2026-11-02', calendar: cal, capacity: { value: 2, period: 'week' } }).capacity;
    expect(workWeightBetween(rhythmOnly(cal), '2026-11-02', '2026-11-08')).toBe(4);
    expect(later).toMatchObject({ rhythm: 0.5 });
  });

  it('relecture m3 — capacité au mois : le premier mois entier (novembre quand on est le 8 octobre)', () => {
    // Novembre 2026 : 21 jours du lundi au vendredi ; 21 j par mois → 1 j par jour ; 6 j : 8, 9, 12, 13, 14, 15 → jeudi 15 octobre.
    const r = proposeEnd({ ...base, capacity: { value: 21, period: 'month' } }).capacity;
    expect(r).toMatchObject({ date: '2026-10-15', rhythm: 1 });
    expect(r.text).toContain('sur 21 jours de travail du mois de novembre 2026 selon le rythme (sans fermeture ni jour férié)');
  });
});

describe('R-d — bornes (relecture m2 et m4)', () => {
  it('m2 — une fin au 02/10/1999 avec des temps : date lue (même borne que la charge), élément « À replanifier », jours hors 2000-2999 en jours du calendrier', () => {
    const def = withRecommendedFinance({ ...simpleMethod, key: 'test.bao4.rd.m2', version: '1.0.0' });
    const workload = resolveFinanceConfig(def).config!.workload!;
    const item = { id: 'old', projectId: 'p', typeKey: 'action', ref: 'A-1', title: 'Ancienne', state: 'a_faire', fields: { charge: 10, debut: '1999-09-27', echeance: '1999-10-02' }, deletedAt: null } as unknown as Item;
    expect(itemDates(def, workload, item)).toEqual({ start: '1999-09-27', end: '1999-10-02' });
    const rows = summarize(def, workload, [item], [{ itemId: 'old', personId: 'm', day: '1999-09-28', quantity: 4, unit: 'j' }], []).rows.map((r) => ({ ...r, ...itemDates(def, workload, item) }));
    expect(lateItems(rows, TODAY).map((r) => r.itemId)).toEqual(['old']);
    // Du lundi 27/09/1999 au samedi 02/10/1999 : 6 jours du calendrier (le calendrier ne se lit pas avant 2000) ; 10 j ÷ 6.
    const p = proposeEnd({ ...base, start: '1999-09-27', end: '1999-10-02' }).pace;
    expect(p.date).not.toBeNull();
    expect(p.text).toContain('10 j sur 6 jours de travail du 27/09/1999 au 02/10/1999 (jours de Claire ; hors des années 2000 à 2999, chaque jour du calendrier compte)');
  });

  it('m4 — reste qui ne s’épuise pas dans les 10 ans : aucune proposition, une phrase ; calendrier fermé jusqu’en 2999 : de même, sans parcourir mille ans', () => {
    const far = proposeEnd({ ...base, remaining: 1e6 }).pace;
    expect(far.date).toBeNull();
    expect(far.text).toMatch(/^Au rythme prévu : pas de proposition, les 1\s000\s000 j restants ne finissent pas dans les 10 ans à partir du 08\/10\/2026 à 1 j par jour de travail \(jours de Claire\)\.$/u);
    // 3 653 jours de travail à 1 j par jour : le dernier jour de l'horizon est encore proposé.
    expect(proposeEnd({ ...base, calendar: null, planned: 14, remaining: 3653 }).pace.date).toBe('2036-10-07');
    const shut = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: TODAY, to: '2999-12-31' }] });
    const r = proposeEnd({ ...base, calendar: shut, capacity: { value: 2, period: 'week' } });
    expect(r.pace.date).toBeNull();
    expect(r.pace.text).toContain('ne finissent pas dans les 10 ans');
    // Relance 6 (r1) : le rythme vient d'une semaine normale (0,4 j par jour) ; c'est l'épuisement qui ne tient pas dans les 10 ans.
    expect(r.capacity.date).toBeNull();
    expect(r.capacity.text).toBe('Selon la capacité : pas de proposition, les 6 j restants ne finissent pas dans les 10 ans à partir du 08/10/2026 à 0,4 j par jour de travail (jours de Claire).');
  });

  it('m4 — cas extrême : 50 éléments, début en l’an 1001, reste immense, calendrier fermé jusqu’en 2999 ; jours parcourus bornés par l’horizon de 10 ans', () => {
    // Relance 7 (n1) : un compte de pas, pas une mesure du temps (l'ancienne borne « moins d'une seconde » rougissait sous charge).
    // L'épuisement lit un jour par pas (`workWeight`) ; P1 et P2 l'appellent chacun au plus une fois par élément, sur au plus
    // `REPLAN_HORIZON_DAYS` jours. Sans l'horizon, chaque épuisement parcourrait les jours jusqu'en 2999 (environ 355 000).
    const shut = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: TODAY, to: '2999-12-31' }] });
    expect(REPLAN_HORIZON_DAYS).toBe(3653);
    steps.n = 0;
    steps.cap = 50 * 2 * REPLAN_HORIZON_DAYS;
    try {
      for (let i = 0; i < 50; i += 1) {
        const r = proposeEnd({ ...base, remaining: 1e12, planned: 1, start: '1001-01-01', calendar: shut, capacity: { value: 0.001, period: 'month' } });
        expect(r.pace.date).toBeNull();
        expect(r.capacity.date).toBeNull();
      }
      expect(steps.n).toBeGreaterThan(0);
      expect(steps.n).toBeLessThanOrEqual(steps.cap);
    } finally {
      steps.cap = Number.POSITIVE_INFINITY;
    }
  });
});

describe('R-d — règles communes', () => {
  it('élément à plusieurs affectés : calendrier et capacité de la personne en charge, et c’est dit', () => {
    expect(proposeEnd(base).note).toBeNull();
    expect(proposeEnd({ ...base, shared: true }).note).toBe('L’élément est affecté à plusieurs personnes : les propositions emploient les jours et la capacité de la personne en charge (Claire).');
  });

  it('jour de référence : `asOf` du serveur, jamais l’horloge de l’écran', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-01T12:00:00Z') });
    expect(proposeEnd(base).pace.date).toBe('2026-10-15');
    expect(lateItems([cand({})], TODAY).length).toBe(1);
  });
});
