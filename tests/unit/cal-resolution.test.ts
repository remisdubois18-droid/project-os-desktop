/**
 * CAL-b (D-136 Q1, Q6, D-142 ; PD-5) : extensions du domaine (demi-journées, rythme de deux semaines ancré sur un lundi) et résolution
 * unique `calendarFor` : personne → projet porté → équipe → départ lundi-vendredi ; fermetures de l'équipe appliquées à la personne ; une
 * seule règle de comparaison des noms (espaces de bord retirés). Dates écrites en dur, aucune horloge.
 */
import { describe, expect, it } from 'vitest';
import { calendarFor, normalizeName, sameName, DEFAULT_WEEKDAYS, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { addWorkdays, countWorkdays, createWorkCalendar, isWorkday, workParts, workWeight, workWeightBetween, workdaysLeft } from '../../src/core/domain/workdays';

const MON_FRI = [1, 2, 3, 4, 5];

describe('CAL-b : demi-journées (Q6)', () => {
  const cal = createWorkCalendar({ weeks: [[1, 2, { day: 3, part: 'am' }, 4, 5]] });
  it('mercredi après-midi non travaillé : le jour compte 1 pour une alerte, 0,5 pour la charge', () => {
    expect(isWorkday(cal, '2026-08-05')).toBe(true);
    expect(workParts(cal, '2026-08-05')).toEqual({ am: true, pm: false });
    expect(workWeight(cal, '2026-08-05')).toBe(0.5);
    expect(workWeight(cal, '2026-08-06')).toBe(1);
    expect(workWeight(cal, '2026-08-08')).toBe(0);
    expect(countWorkdays(cal, '2026-08-03', '2026-08-07')).toBe(5);
    expect(workWeightBetween(cal, '2026-08-03', '2026-08-07')).toBe(4.5);
    expect(workdaysLeft(cal, '2026-08-05', '2026-08-10')).toBe(4); // mer (matin), jeu, ven, lun
  });
  it('une absence le matin seulement laisse l’après-midi ; matin et après-midi absents = jour fermé ; « travaillé quand même » l’emporte', () => {
    const c = createWorkCalendar({
      weekdays: MON_FRI,
      closed: [{ from: '2026-08-03', to: '2026-08-03', part: 'am' }, { from: '2026-08-04', to: '2026-08-04', part: 'am' }, { from: '2026-08-04', to: '2026-08-04', part: 'pm' }, { from: '2026-08-05', to: '2026-08-05' }],
      worked: [{ day: '2026-08-05', part: 'pm' }],
    });
    expect(workParts(c, '2026-08-03')).toEqual({ am: false, pm: true });
    expect(workWeight(c, '2026-08-03')).toBe(0.5);
    expect(isWorkday(c, '2026-08-04')).toBe(false);
    expect(workParts(c, '2026-08-05')).toEqual({ am: false, pm: true });
    expect(isWorkday(c, '2026-08-05')).toBe(true);
  });
  it('un rythme sans aucune demi-journée travaillée est refusé ; jour ou part invalide refusés', () => {
    expect(() => createWorkCalendar({ weeks: [[]] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weeks: [[{ day: 8, part: 'am' }]] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weeks: [[{ day: 1, part: 'soir' as never }]] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, weeks: [[1]] })).toThrow(RangeError);
    expect(() => createWorkCalendar({})).toThrow(RangeError);
  });
});

describe('CAL-b : rythme de deux semaines ancré sur un lundi (Q6)', () => {
  // Paul : lundi à jeudi, et un vendredi sur deux (la semaine du lundi 2026-12-28 est « longue »).
  const A = [1, 2, 3, 4, 5];
  const B = [1, 2, 3, 4];
  const cal = createWorkCalendar({ weeks: [A, B], anchor: '2026-12-28' });
  it('franchit 2026-2027 sans passer par la parité des semaines ISO (2026 et 2032 ont 53 semaines)', () => {
    expect(isWorkday(cal, '2026-12-31')).toBe(true);
    expect(isWorkday(cal, '2027-01-01')).toBe(true); // vendredi de la semaine d'ancrage
    expect(isWorkday(cal, '2027-01-08')).toBe(false); // vendredi de la semaine suivante
    expect(isWorkday(cal, '2027-01-15')).toBe(true);
    expect(isWorkday(cal, '2027-01-09')).toBe(false);
  });
  it('avant l’ancre, le rythme continue vers le passé', () => {
    expect(isWorkday(cal, '2026-12-25')).toBe(false); // vendredi de la semaine « courte » qui précède
    expect(isWorkday(cal, '2026-12-18')).toBe(true);
    expect(isWorkday(cal, '2020-01-03')).toBe(false); // semaine de parité courte : vendredi non travaillé
  });
  it('le compte sur plusieurs semaines suit le rythme', () => {
    expect(countWorkdays(cal, '2027-01-04', '2027-01-15')).toBe(4 + 5);
    expect(addWorkdays(cal, '2027-01-07', 1)).toBe('2027-01-11');
  });
  it('l’ancre doit être un lundi, requise pour deux semaines, interdite pour une ; plus de deux semaines refusé', () => {
    expect(() => createWorkCalendar({ weeks: [A, B], anchor: '2026-12-29' })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weeks: [A, B] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weeks: [A], anchor: '2026-12-28' })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weeks: [A, B, A], anchor: '2026-12-28' })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weeks: [A, B], anchor: '1999-12-27' })).toThrow(RangeError);
  });
  it('une des deux semaines peut être vide, pas les deux', () => {
    const half = createWorkCalendar({ weeks: [[2], []], anchor: '2026-12-28' });
    expect(isWorkday(half, '2026-12-29')).toBe(true);
    expect(isWorkday(half, '2027-01-05')).toBe(false);
    expect(() => createWorkCalendar({ weeks: [[], []], anchor: '2026-12-28' })).toThrow(RangeError);
  });
});

describe('CAL-b : calendarFor (personne → projet porté → équipe → départ)', () => {
  const team = { rhythm: null, closed: [{ from: '2026-08-06', to: '2026-08-06', part: 'day' as const }], worked: [], alsaceMoselle: false, holidaysOff: [] };
  const claire = { name: 'Claire', rhythm: { weeks: [[{ day: 1, part: 'day' as const }, { day: 2, part: 'day' as const }, { day: 3, part: 'day' as const }, { day: 4, part: 'day' as const }]], anchor: null }, off: [], worked: [] };
  const base: WorkcalCalendars = { team: null, people: [], project: null };

  it('départ lundi-vendredi quand rien n’est réglé ; fériés de métropole proposés d’office', () => {
    const r = calendarFor(null, base);
    expect(r.origin).toBe('default');
    expect(DEFAULT_WEEKDAYS).toEqual(MON_FRI);
    expect(workdaysLeft(r.calendar, '2026-08-06', '2026-08-10')).toBe(3);
    expect(isWorkday(r.calendar, '2027-05-06')).toBe(false);
  });
  it('équipe réglée : ses fermetures comptent ; origine « team »', () => {
    const r = calendarFor('Qui que ce soit', { ...base, team });
    expect(r.origin).toBe('team');
    expect(r.person).toBeNull();
    expect(workdaysLeft(r.calendar, '2026-08-04', '2026-08-10')).toBe(4); // mar, mer, ven, lun (jeudi fermé)
  });
  it('Q1 : personne nommée avec ses jours (lundi-jeudi) ; les fermetures de l’équipe valent aussi pour elle', () => {
    const r = calendarFor('Claire', { team, people: [claire], project: null });
    expect(r.origin).toBe('person');
    expect(r.person).toBe('Claire');
    expect(isWorkday(r.calendar, '2026-08-07')).toBe(false); // vendredi : pas son jour
    expect(isWorkday(r.calendar, '2026-08-06')).toBe(false); // jeudi fermé par l'équipe
    expect(workdaysLeft(r.calendar, '2026-08-04', '2026-08-10')).toBe(3); // mar, mer, lun
  });
  it('Q1 : sauf si elle note qu’elle travaille ce jour-là', () => {
    const c = { ...claire, worked: [{ from: '2026-08-06', to: '2026-08-06', part: 'day' as const }] };
    const r = calendarFor('Claire', { team, people: [c], project: null });
    expect(isWorkday(r.calendar, '2026-08-06')).toBe(true);
  });
  it('un nom sans jours renseignés (prestataire) ou sans nom : les jours de l’équipe', () => {
    for (const name of ['Prestataire', null, undefined, '', '   ']) {
      const r = calendarFor(name, { team, people: [claire], project: null });
      expect(r.origin).toBe('team');
      expect(isWorkday(r.calendar, '2026-08-07')).toBe(true);
    }
  });
  it('PD-5 : une seule règle des noms, espaces de bord retirés, ni casse ni accents', () => {
    expect(normalizeName('  Claire ')).toBe('Claire');
    expect(sameName(' Claire', 'Claire  ')).toBe(true);
    expect(sameName('claire', 'Claire')).toBe(false);
    expect(sameName('Clairé', 'Claire')).toBe(false);
    expect(calendarFor('  Claire ', { team, people: [claire], project: null }).origin).toBe('person');
    expect(calendarFor('CLAIRE', { team, people: [claire], project: null }).origin).toBe('team');
  });
  it('un jour d’absence de la personne retire la journée, et sa demi-journée seulement la demi-journée', () => {
    const c = { ...claire, off: [{ from: '2026-08-10', to: '2026-08-10', part: 'pm' as const }, { from: '2026-08-11', to: '2026-08-12', part: 'day' as const }] };
    const r = calendarFor('Claire', { team, people: [c], project: null });
    expect(workWeight(r.calendar, '2026-08-10')).toBe(0.5);
    expect(isWorkday(r.calendar, '2026-08-11')).toBe(false);
  });
  it('un jour de travail de l’équipe (samedi travaillé) vaut pour la personne, sauf un jour d’absence qu’elle a noté', () => {
    const t = { ...team, worked: [{ from: '2026-08-08', to: '2026-08-08', part: 'day' as const }, { from: '2026-08-15', to: '2026-08-15', part: 'day' as const }] };
    const c = { ...claire, off: [{ from: '2026-08-15', to: '2026-08-15', part: 'day' as const }] };
    const r = calendarFor('Claire', { team: t, people: [c], project: null });
    expect(isWorkday(r.calendar, '2026-08-08')).toBe(true);
    expect(isWorkday(r.calendar, '2026-08-15')).toBe(false);
  });
  it('calendrier porté par un projet : passe avant l’équipe, après la personne de l’espace ; vide, il n’est jamais lu', () => {
    const lent = { team: { ...team, closed: [{ from: '2026-12-26', to: '2026-12-26', part: 'day' as const }] }, people: [{ ...claire, name: 'Marie' }] };
    const forEquipe = calendarFor('Autre', { team, people: [], project: lent });
    expect(forEquipe.origin).toBe('project');
    expect(isWorkday(forEquipe.calendar, '2026-12-26')).toBe(false);
    expect(isWorkday(forEquipe.calendar, '2026-08-06')).toBe(true); // la fermeture de l'équipe de Marie ne s'applique pas : celle du prêteur
    const forMarie = calendarFor('Marie', { team, people: [], project: lent });
    expect(forMarie.origin).toBe('project');
    expect(forMarie.person).toBe('Marie');
    expect(isWorkday(forMarie.calendar, '2026-08-07')).toBe(false);
    const local = calendarFor('Claire', { team, people: [claire], project: lent });
    expect(local.origin).toBe('person');
    expect(calendarFor('Autre', { team, people: [], project: null }).origin).toBe('team');
  });
  it('origine de chaque jour : fermeture de l’équipe, jour de la personne, projet, départ', () => {
    const r = calendarFor('Claire', { team, people: [claire], project: null });
    expect(r.originOf('2026-08-06')).toBe('team'); // fermeture de l'équipe
    expect(r.originOf('2026-08-07')).toBe('person'); // vendredi : décidé par le rythme de Claire
    const d = calendarFor(null, base);
    expect(d.originOf('2026-08-07')).toBe('default');
    expect(d.originOf('2027-05-06')).toBe('team'); // férié : jour fermé de l'équipe, même proposé d'office
  });
  it('le calendrier rendu ne dépend jamais de l’horloge : même entrée, même sortie', () => {
    const a = calendarFor('Claire', { team, people: [claire], project: null });
    const b = calendarFor('Claire', { team, people: [claire], project: null });
    expect(countWorkdays(a.calendar, '2026-01-01', '2027-12-31')).toBe(countWorkdays(b.calendar, '2026-01-01', '2027-12-31'));
  });
});

describe('CAL-r : rythme à périodes (Demande 21) — rythme de base avant la première période, origine jour par jour', () => {
  const dy = (d: number) => ({ day: d, part: 'day' as const });
  const rh = (days: number[]) => ({ weeks: [days.map(dy)], anchor: null });
  const teamOf = (days: number[] | null, extra: Partial<{ closed: { from: string; to: string; part: 'day' }[]; worked: { from: string; to: string; part: 'day' }[] }> = {}) => ({
    rhythm: days ? rh(days) : null, closed: extra.closed ?? [], worked: extra.worked ?? [], alsaceMoselle: false, holidaysOff: [],
  });
  const person = (rhythms: { from: string; rhythm: ReturnType<typeof rh> | null }[], extra: Partial<{ rhythm: ReturnType<typeof rh> | null; off: { from: string; to: string; part: 'day' }[] }> = {}) => ({
    name: 'Claire', rhythm: extra.rhythm ?? null, off: extra.off ?? [], worked: [], rhythms,
  });

  it('équipe du lundi au jeudi, dernière période de la personne du lundi au vendredi : le vendredi 2031-08-08 n’est pas travaillé (avant la période), le 2031-09-05 l’est', () => {
    const cals: WorkcalCalendars = { team: teamOf([1, 2, 3, 4]), people: [person([{ from: '2031-09-01', rhythm: rh(MON_FRI) }])], project: null };
    for (const options of [{}, { asOf: '2031-08-08' }, { asOf: '2032-06-01' }]) {
      const c = calendarFor('Claire', cals, options).calendar;
      expect(isWorkday(c, '2031-08-08'), JSON.stringify(options)).toBe(false);
      expect(isWorkday(c, '2031-08-07'), JSON.stringify(options)).toBe(true);
      expect(isWorkday(c, '2031-09-05'), JSON.stringify(options)).toBe(true);
    }
  });
  it('dès qu’une personne a une période, son champ `rhythm` n’est jamais lu : avant la période, le calendrier de base', () => {
    const cals: WorkcalCalendars = { team: null, people: [person([{ from: '2031-09-01', rhythm: rh([1, 2, 3, 4]) }], { rhythm: rh([1]) })], project: null };
    const c = calendarFor('Claire', cals).calendar;
    expect(isWorkday(c, '2031-08-08')).toBe(true); // départ lundi-vendredi, pas le lundi seul du champ `rhythm`
    expect(isWorkday(c, '2031-09-05')).toBe(false);
    expect(isWorkday(c, '2031-09-04')).toBe(true);
  });
  it('projet porté et période `rhythm: null` : le rythme du projet (jamais celui de l’équipe) avant la première période et après une période nulle', () => {
    const cals: WorkcalCalendars = {
      team: teamOf(MON_FRI),
      project: { team: teamOf([1, 2]), people: [] },
      people: [person([{ from: '2031-09-01', rhythm: rh([1, 2, 3]) }, { from: '2031-12-01', rhythm: null }])],
    };
    const c = calendarFor('Claire', cals).calendar;
    expect(isWorkday(c, '2031-08-04')).toBe(true); // lundi avant la première période : lundi-mardi du projet
    expect(isWorkday(c, '2031-08-06')).toBe(false); // mercredi : le projet ne le travaille pas, l'équipe (lundi-vendredi) le ferait
    expect(isWorkday(c, '2031-09-03')).toBe(true); // mercredi sous la période lundi-mercredi
    expect(isWorkday(c, '2031-12-02')).toBe(true); // mardi, période sans rythme : celui du projet
    expect(isWorkday(c, '2031-12-03')).toBe(false);
    expect(isWorkday(c, '2031-12-05')).toBe(false);
  });
  it('fermetures de l’équipe toujours appliquées, jour travaillé noté de l’équipe valable, absence de la personne, sous chaque rythme', () => {
    const cals: WorkcalCalendars = {
      team: teamOf([1, 2], { closed: [{ from: '2031-09-03', to: '2031-09-03', part: 'day' }, { from: '2031-08-04', to: '2031-08-04', part: 'day' }], worked: [{ from: '2031-09-06', to: '2031-09-06', part: 'day' }] }),
      people: [person([{ from: '2031-09-01', rhythm: rh(MON_FRI) }], { off: [{ from: '2031-09-04', to: '2031-09-04', part: 'day' }] })],
      project: null,
    };
    const c = calendarFor('Claire', cals).calendar;
    expect(isWorkday(c, '2031-09-03')).toBe(false); // fermeture de l'équipe, mercredi sous lundi-vendredi
    expect(isWorkday(c, '2031-09-04')).toBe(false); // absence de Claire
    expect(isWorkday(c, '2031-09-05')).toBe(true);
    expect(isWorkday(c, '2031-09-06')).toBe(true); // samedi travaillé noté par l'équipe
    expect(isWorkday(c, '2031-08-04')).toBe(false); // fermé, avant la période (lundi, rythme de l'équipe)
    expect(isWorkday(c, '2031-08-05')).toBe(true); // mardi, rythme de l'équipe
  });
  it('origine de chaque jour : base avant la période, la personne pendant une période à rythme, la base pour une période nulle, l’équipe pour une fermeture, la personne pour son absence', () => {
    const cals: WorkcalCalendars = {
      team: teamOf(MON_FRI, { closed: [{ from: '2031-09-10', to: '2031-09-10', part: 'day' }] }),
      people: [person([{ from: '2031-09-01', rhythm: rh([1, 2, 3]) }, { from: '2031-12-01', rhythm: null }], { off: [{ from: '2031-09-11', to: '2031-09-11', part: 'day' }] })],
      project: null,
    };
    const r = calendarFor('Claire', cals);
    expect(r.originOf('2031-08-06')).toBe('team'); // avant la première période
    expect(r.originOf('2031-09-03')).toBe('person'); // sous le rythme de la personne
    expect(r.originOf('2031-09-10')).toBe('team'); // fermeture de l'équipe
    expect(r.originOf('2031-09-11')).toBe('person'); // absence
    expect(r.originOf('2031-12-03')).toBe('team'); // période sans rythme : celui de la base
    expect(r.origin).toBe('person');
  });
});
