/**
 * Recalcul du planning (audit du 2026-12-11, FUN-05, US-051 ; D-323) — `reschedule` du noyau (`src/core/domain/reschedule.ts`).
 *
 * 1. Cinq plannings de référence au format XML de Microsoft Project (`tests/fixtures/planning-ms-project/`, voir son LISEZMOI) : chaque tâche part du
 *    début du projet avec sa durée, le recalcul « dès que possible » doit rendre le début et la fin écrits dans le fichier (dates calculées à la main
 *    selon les règles de Microsoft Project ; le fichier s'ouvre dans Microsoft Project pour les comparer).
 * 2. Les règles propres au produit : mode « seulement repousser » (date écrite = début au plus tôt), tâches jamais déplacées, liens ignorés, boucle,
 *    calendrier de la personne, jours de l'équipe non lus.
 *
 * Valeurs comptées à la main, jamais recalculées par la fonction essayée. Calendrier lundi à vendredi ; janvier 2027 : lundi 4, 11, 18.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { criticalPath } from '../../src/core/domain/critical-path';
import type { DependencyType } from '../../src/core/domain/link-timing';
import { reschedule, type RescheduleLink, type RescheduleTask } from '../../src/core/domain/reschedule';
import { addWorkdays, createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';
import { elements, firstElement, innerText, parseXml, rootElement, type XmlElement } from '../../src/core/documents/xml';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const DIR = join(__dirname, '..', 'fixtures', 'planning-ms-project');

// ---------- Lecture des fichiers de référence (seulement ce dont l'essai a besoin) ----------

const txt = (e: XmlElement | undefined, name: string): string => {
  const c = e ? firstElement(e, name) : undefined;
  return c ? innerText(c).trim() : '';
};
const day = (stamp: string): string => stamp.slice(0, 10);
const MSPDI_TYPES: Record<string, DependencyType> = { '0': 'ff', '1': 'fs', '2': 'sf', '3': 'ss' };

interface Reference {
  title: string;
  projectStart: string;
  calendar: WorkCalendar;
  tasks: { id: string; name: string; days: number; milestone: boolean; notBefore: string | null; start: string; finish: string }[];
  links: RescheduleLink[];
}

function readReference(file: string): Reference {
  const root = rootElement(parseXml(readFileSync(join(DIR, file), 'utf8')));
  const cal = firstElement(firstElement(root, 'Calendars')!, 'Calendar')!;
  const closed: { from: string; to: string }[] = [];
  const weekdays: number[] = [];
  for (const wd of elements(firstElement(cal, 'WeekDays')!, 'WeekDay')) {
    const type = Number(txt(wd, 'DayType'));
    const working = txt(wd, 'DayWorking') === '1';
    if (type === 0 && !working) {
      const tp = firstElement(wd, 'TimePeriod')!;
      closed.push({ from: day(txt(tp, 'FromDate')), to: day(txt(tp, 'ToDate')) });
    } else if (type >= 1 && working) weekdays.push(type === 1 ? 7 : type - 1); // 1 = dimanche dans le format
  }
  const tasks: Reference['tasks'] = [];
  const links: RescheduleLink[] = [];
  for (const t of elements(firstElement(root, 'Tasks')!, 'Task')) {
    const id = txt(t, 'UID');
    const hours = Number(/^PT(\d+)H/.exec(txt(t, 'Duration'))![1]);
    tasks.push({
      id,
      name: txt(t, 'Name'),
      days: hours / 8,
      milestone: txt(t, 'Milestone') === '1',
      notBefore: txt(t, 'ConstraintType') === '4' ? day(txt(t, 'ConstraintDate')) : null,
      start: day(txt(t, 'Start')),
      finish: day(txt(t, 'Finish')),
    });
    for (const l of elements(t, 'PredecessorLink')) {
      expect(txt(l, 'LagFormat')).toBe('7'); // décalages en jours
      links.push({ pred: txt(l, 'PredecessorUID'), succ: id, type: MSPDI_TYPES[txt(l, 'Type')]!, lag: Number(txt(l, 'LinkLag')) / 4800 });
    }
  }
  return {
    title: txt(root, 'Title'),
    projectStart: day(txt(root, 'StartDate')),
    calendar: createWorkCalendar({ weekdays, closed }),
    tasks,
    links,
  };
}

const files = readdirSync(DIR)
  .filter((f) => f.endsWith('.xml'))
  .sort();

describe('cinq plannings de référence (XML de Microsoft Project)', () => {
  it('il y a bien cinq fichiers de référence', () => {
    expect(files).toHaveLength(5);
  });

  for (const file of files) {
    it(`${file} : chaque tâche, partie du début du projet, est recalculée aux dates du fichier`, () => {
      const ref = readReference(file);
      // Point de départ : toutes les tâches au début du projet, avec leur durée (comme une saisie sans aucun lien).
      const tasks: RescheduleTask[] = ref.tasks.map((t) => ({
        id: t.id,
        start: ref.projectStart,
        end: t.milestone ? ref.projectStart : addWorkdays(ref.calendar, ref.projectStart, t.days - 1),
        milestone: t.milestone,
        category: 'todo',
        calendar: null,
        notBefore: t.notBefore,
      }));
      const plan = reschedule({ tasks, links: ref.links, calendar: ref.calendar, projectStart: ref.projectStart });
      expect(plan.status).toBe('ok');
      if (plan.status !== 'ok') return;
      const after = new Map(tasks.map((t) => [t.id, { start: t.start, end: t.end }]));
      for (const m of plan.moves) after.set(m.id, { start: m.start, end: m.end });
      const got = ref.tasks.map((t) => `${t.name} ${after.get(t.id)!.start} ${after.get(t.id)!.end}`);
      const want = ref.tasks.map((t) => `${t.name} ${t.start} ${t.finish}`);
      expect(got).toEqual(want);
      expect(plan.fixed).toEqual([]);
      expect(plan.finishAfter).toBe(ref.tasks.reduce((m, t) => (t.finish > m ? t.finish : m), ref.projectStart));
    });
  }

  it('01 : après recalcul, le chemin critique est A, B, D, E ; C a 1 jour de marge', () => {
    const ref = readReference('01-chaine-simple.xml');
    const cpm = criticalPath({
      calendar: ref.calendar,
      tasks: ref.tasks.map((t) => ({ id: t.id, start: t.start, end: t.finish, milestone: t.milestone })),
      links: ref.links,
    });
    expect(cpm.lateLinks).toEqual([]);
    expect(cpm.tasks.filter((t) => t.critical).map((t) => ref.tasks.find((r) => r.id === t.id)!.name)).toEqual(['A', 'B', 'D', 'E (jalon)']);
    expect(cpm.tasks.find((t) => t.id === '3')!.totalFloat).toBe(1);
  });
});

// ---------- Règles propres au produit ----------

const task = (id: string, start: string | null, end: string | null, extra: Partial<RescheduleTask> = {}): RescheduleTask => ({
  id,
  start,
  end,
  milestone: false,
  category: 'todo',
  calendar: null,
  ...extra,
});
const fs = (pred: string, succ: string, extra: Partial<RescheduleLink> = {}): RescheduleLink => ({ pred, succ, ...extra });

describe('mode « seulement repousser » : la date écrite sert de début au plus tôt', () => {
  it('une tâche en retard sur son prédécesseur est repoussée ; une tâche déjà assez loin ne bouge pas', () => {
    // A 4-8 ; B écrite 6-7 (chevauche A) → 11-12 ; C écrite 20-21, après B : elle reste (jamais avancée).
    const plan = reschedule({
      calendar: week,
      tasks: [
        task('A', '2027-01-04', '2027-01-08'),
        task('B', '2027-01-06', '2027-01-07', { notBefore: '2027-01-06' }),
        task('C', '2027-01-20', '2027-01-21', { notBefore: '2027-01-20' }),
      ],
      links: [fs('A', 'B'), fs('B', 'C')],
    });
    expect(plan).toEqual({
      status: 'ok',
      moves: [{ id: 'B', days: 3, before: { start: '2027-01-06', end: '2027-01-07' }, start: '2027-01-11', end: '2027-01-12' }],
      fixed: [],
      ignoredLinks: 0,
      finishBefore: '2027-01-21',
      finishAfter: '2027-01-21',
    });
  });

  it('sans début au plus tôt (dès que possible), la même tâche C est avancée juste après B', () => {
    const plan = reschedule({
      calendar: week,
      tasks: [task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-11', '2027-01-12'), task('C', '2027-01-20', '2027-01-21')],
      links: [fs('A', 'B'), fs('B', 'C')],
    });
    expect(plan.status === 'ok' && plan.moves).toEqual([{ id: 'C', days: -5, before: { start: '2027-01-20', end: '2027-01-21' }, start: '2027-01-13', end: '2027-01-14' }]);
    expect(plan.status === 'ok' && plan.finishAfter).toBe('2027-01-14');
  });

  it('une tâche sans lien ni contrainte ni début du projet reste où elle est', () => {
    const plan = reschedule({ calendar: week, tasks: [task('A', '2027-01-20', '2027-01-21')], links: [] });
    expect(plan.status === 'ok' && plan.moves).toEqual([]);
  });

  it('le repoussement se propage le long de la chaîne, avec la durée gardée en jours de travail', () => {
    // A allongée jusqu'au 13 ; B (3 j) et C (2 j) suivent.
    const plan = reschedule({
      calendar: week,
      tasks: [
        task('A', '2027-01-04', '2027-01-13'),
        task('B', '2027-01-11', '2027-01-13', { notBefore: '2027-01-11' }),
        task('C', '2027-01-14', '2027-01-15', { notBefore: '2027-01-14' }),
      ],
      links: [fs('A', 'B'), fs('B', 'C')],
    });
    expect(plan.status === 'ok' && plan.moves.map((m) => `${m.id} ${m.start} ${m.end} ${m.days}`)).toEqual(['B 2027-01-14 2027-01-18 3', 'C 2027-01-19 2027-01-20 3']);
  });
});

describe('tâches jamais déplacées', () => {
  for (const [category, reason] of [
    ['done', 'done'],
    ['active', 'started'],
  ] as const) {
    it(`tâche ${category} : dite, pas déplacée, et ses successeurs partent de ses dates réelles`, () => {
      const plan = reschedule({
        calendar: week,
        tasks: [task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-06', '2027-01-07', { category }), task('C', '2027-01-07', '2027-01-07')],
        links: [fs('A', 'B'), fs('B', 'C')],
      });
      expect(plan.status === 'ok' && plan.fixed).toEqual([{ id: 'B', reason, days: 3 }]);
      // C suit B à ses dates écrites (fin le 7) : dès le 8.
      expect(plan.status === 'ok' && plan.moves).toEqual([{ id: 'C', days: 1, before: { start: '2027-01-07', end: '2027-01-07' }, start: '2027-01-08', end: '2027-01-08' }]);
    });
  }

  it('tâche annulée : hors du calcul, elle ne retient plus ses successeurs (liens ignorés)', () => {
    const plan = reschedule({
      calendar: week,
      tasks: [task('A', '2027-01-04', '2027-01-29', { category: 'cancelled' }), task('B', '2027-01-06', '2027-01-07')],
      links: [fs('A', 'B')],
    });
    expect(plan.status === 'ok' && plan.moves).toEqual([]);
    expect(plan.status === 'ok' && plan.fixed).toEqual([]);
    expect(plan.status === 'ok' && plan.ignoredLinks).toBe(1);
  });

  it('dates non modifiables (locked) : jamais déplacée, dite', () => {
    const plan = reschedule({ calendar: week, tasks: [task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-06', '2027-01-07', { locked: true })], links: [fs('A', 'B')] });
    expect(plan.status === 'ok' && plan.fixed).toEqual([{ id: 'B', reason: 'locked', days: 3 }]);
  });

  it('tâche récapitulative : jamais déplacée', () => {
    const plan = reschedule({
      calendar: week,
      tasks: [task('A', '2027-01-04', '2027-01-08'), task('P', '2027-01-06', '2027-01-07', { hasChildren: true })],
      links: [fs('A', 'P')],
    });
    expect(plan.status === 'ok' && plan.fixed).toEqual([{ id: 'P', reason: 'parent', days: 3 }]);
    expect(plan.status === 'ok' && plan.moves).toEqual([]);
  });

  it('une tâche fixe qu’un lien voudrait avancer n’est pas citée', () => {
    const plan = reschedule({ calendar: week, tasks: [task('A', '2027-01-04', '2027-01-05'), task('B', '2027-01-20', '2027-01-20', { category: 'done' })], links: [fs('A', 'B')] });
    expect(plan.status === 'ok' && plan.fixed).toEqual([]);
  });
});

describe('liens, boucles et calendriers', () => {
  it('liens vers un autre projet, vers une tâche inconnue ou sans dates : ignorés et comptés', () => {
    const plan = reschedule({
      calendar: week,
      tasks: [task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-04', '2027-01-04'), task('N', null, null)],
      links: [fs('X', 'B', { external: true }), fs('Y', 'B'), fs('N', 'B'), fs('A', 'B')],
    });
    expect(plan.status === 'ok' && plan.ignoredLinks).toBe(3);
    expect(plan.status === 'ok' && plan.moves.map((m) => `${m.id} ${m.start}`)).toEqual(['B 2027-01-11']);
  });

  it('un second lien entre les deux mêmes tâches est ignoré et compté', () => {
    const plan = reschedule({ calendar: week, tasks: [task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-04', '2027-01-04')], links: [fs('A', 'B', { type: 'ss' }), fs('A', 'B')] });
    expect(plan.status === 'ok' && plan.ignoredLinks).toBe(1);
    expect(plan.status === 'ok' && plan.moves).toEqual([]);
  });

  it('date écrite un jour non travaillé : le début est calé sur un jour de travail et la durée en jours de travail est gardée', () => {
    // B écrite du samedi 9 au vendredi 15 (5 jours de travail), après A qui finit le mardi 12 : du mercredi 13 au mardi 19 (5 jours).
    const plan = reschedule({ calendar: week, tasks: [task('A', '2027-01-04', '2027-01-12'), task('B', '2027-01-09', '2027-01-15')], links: [fs('A', 'B')] });
    expect(plan.status === 'ok' && plan.moves.map((m) => `${m.start} ${m.end}`)).toEqual(['2027-01-13 2027-01-19']);
  });

  it('calendrier très creux et dates lointaines : réponse rapide et juste (recherche par bonds, jamais un jour à la fois)', () => {
    // B : personne qui ne travaille que le lundi ; A finit le vendredi 6 février 2060 ; B (1 jour) passe au lundi 9 février 2060.
    const monday = createWorkCalendar({ weekdays: [1] });
    const t0 = Date.now();
    const plan = reschedule({ calendar: week, tasks: [task('A', '2060-02-02', '2060-02-06'), task('B', '2027-01-04', '2027-01-04', { calendar: monday })], links: [fs('A', 'B')] });
    expect(plan.status === 'ok' && plan.moves.map((m) => `${m.start} ${m.end}`)).toEqual(['2060-02-09 2060-02-09']);
    expect(Date.now() - t0).toBeLessThan(3000);
  });

  it('dépendances en boucle : refus, avec les tâches de la boucle', () => {
    const plan = reschedule({
      calendar: week,
      tasks: [task('A', '2027-01-04', '2027-01-05'), task('B', '2027-01-06', '2027-01-07'), task('C', '2027-01-08', '2027-01-08')],
      links: [fs('A', 'B'), fs('B', 'A'), fs('B', 'C')],
    });
    expect(plan).toEqual({ status: 'cycle', ids: ['A', 'B'] });
  });

  it('jours de l’équipe non lus : aucun calcul', () => {
    expect(reschedule({ calendar: null, tasks: [task('A', '2027-01-04', '2027-01-05')], links: [] })).toEqual({ status: 'no_calendar' });
  });

  it('la durée et le déplacement se comptent sur les jours de la personne en charge', () => {
    // B : personne qui travaille lundi, mardi, mercredi ; écrite lundi 4 → mercredi 6 (3 jours). A finit le 8 : B passe au lundi 11 → mercredi 13.
    const lmm = createWorkCalendar({ weekdays: [1, 2, 3] });
    const plan = reschedule({
      calendar: week,
      tasks: [task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-04', '2027-01-06', { calendar: lmm })],
      links: [fs('A', 'B')],
    });
    expect(plan.status === 'ok' && plan.moves).toEqual([{ id: 'B', days: 3, before: { start: '2027-01-04', end: '2027-01-06' }, start: '2027-01-11', end: '2027-01-13' }]);
  });

  it('début du projet : aucune tâche ne commence avant', () => {
    const plan = reschedule({ calendar: week, tasks: [task('A', '2027-01-04', '2027-01-05')], links: [], projectStart: '2027-01-06' });
    expect(plan.status === 'ok' && plan.moves.map((m) => `${m.start} ${m.end}`)).toEqual(['2027-01-06 2027-01-07']);
  });

  it('un jalon suit son prédécesseur le jour même (au soir), sa contrainte porte sur sa date', () => {
    const plan = reschedule({
      calendar: week,
      tasks: [task('A', '2027-01-04', '2027-01-08'), task('J', '2027-01-04', '2027-01-04', { milestone: true }), task('K', '2027-01-04', '2027-01-04', { milestone: true, notBefore: '2027-01-12' })],
      links: [fs('A', 'J')],
    });
    expect(plan.status === 'ok' && plan.moves.map((m) => `${m.id} ${m.start} ${m.end}`).sort()).toEqual(['J 2027-01-08 2027-01-08', 'K 2027-01-12 2027-01-12']);
  });
});
