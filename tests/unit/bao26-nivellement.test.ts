/**
 * BAO-26, étape 4 — lissage (nivellement) de la charge d'un projet (UC-18). Domaine pur : `proposeLeveling` sur la charge réelle
 * (`computeWorkloadDetailed`), les marges réelles (`criticalPath`) et le plan réel des suivantes (`planSuccessorShift`). Toutes les dates et
 * toutes les valeurs attendues sont **écrites à la main** d'après le calendrier de l'essai (mars et avril 2027, lundi à vendredi, fériés de métropole : seul le lundi de Pâques, 29 mars, tombe dans ces semaines) ;
 * aucune n'est recalculée par la fonction essayée.
 *
 * Semaines : du lundi 1er mars (S1), du lundi 8 mars (S2), du lundi 15 mars (S3), du lundi 22 mars (S4) 2027.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ShiftLink } from '../../src/core/domain/successor-shift';
import { calendarFor, type PersonCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance, workloadDaysResolver } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { levelTasksOf, proposeLeveling, type LevelingResult, type LevelTask } from '../../src/core/leveling/leveling';
import { LEVEL_RULES, MARGIN_WORDS } from '../../src/core/leveling/messages';
import { readFileSync } from 'node:fs';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao26-lissage', version: '1.0.0' });
const state = resolveFinanceConfig(def);

let seq = 0;
function action(ref: string, fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'action',
    ref,
    title: `Tâche ${ref}`,
    state: 'a_faire',
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
    ...over,
  } as unknown as Item;
}
const t = (ref: string, who: string, charge: number, debut: string, echeance: string, over: Partial<Item> = {}) =>
  action(ref, { responsable: who, charge, debut, echeance }, over);
const link = (pred: string, succ: string): ShiftLink => ({ pred: `id-${pred}`, succ: `id-${succ}` });
const person = (name: string, over: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, rhythm: null, off: [], worked: [], rhythms: [], account: null, ...over });

interface Run {
  items: Item[];
  links?: ShiftLink[];
  capacities: Record<string, number>;
  people?: PersonCalendarData[];
  today?: string;
  max?: number;
  patch?: (tasks: LevelTask[]) => LevelTask[];
}
function run(r: Run): { result: LevelingResult; tasks: LevelTask[] } {
  const calendars: WorkcalCalendars = { team: null, people: r.people ?? [], project: null };
  const days = workloadDaysResolver({ calendars });
  const summary = computeWorkloadDetailed(def, state, r.items, r.capacities, { calendars }).summary;
  const team = calendarFor(null, calendars).calendar;
  const built = levelTasksOf(def, r.items, state.config?.workload, () => false, (i) => (typeof i.fields.responsable === 'string' ? days(i.fields.responsable).calendar : null));
  const tasks = r.patch ? r.patch(built) : built;
  const result = proposeLeveling({ workload: summary, tasks, links: r.links ?? [], calendar: team, days, ...(r.today ? { today: r.today } : {}), ...(r.max ? { max: r.max } : {}) });
  return { result, tasks };
}
const ok = (r: LevelingResult) => {
  if (r.status !== 'ok') throw new Error(`statut ${r.status}`);
  return r;
};
/** Charge après application des propositions données, recomptée par la charge du produit (les dates écrites comme l'écran les écrirait). */
function loadAfter(items: Item[], capacities: Record<string, number>, moves: { id: string; after: { start: string; end: string } }[], people: PersonCalendarData[] = []) {
  const byId = new Map(moves.map((m) => [m.id, m.after]));
  const next = items.map((i) => (byId.has(i.id) ? { ...i, fields: { ...i.fields, debut: byId.get(i.id)!.start, echeance: byId.get(i.id)!.end } } : i));
  return computeWorkloadDetailed(def, state, next, capacities, { calendars: { team: null, people, project: null } }).summary;
}
const cell = (s: ReturnType<typeof loadAfter>, who: string, week: string) => s.resources.find((r) => r.resource === who)?.cells.find((c) => c.period === week)?.load ?? 0;
const neverEarlier = (r: Extract<LevelingResult, { status: 'ok' }>) => {
  for (const p of r.proposals) for (const m of [p, ...p.followers]) {
    expect(m.after.start >= m.before.start).toBe(true);
    expect(m.after.end >= m.before.end).toBe(true);
    expect(m.days).toBeGreaterThan(0);
  }
};

describe('lissage : deux tâches en surcharge la même semaine', () => {
  // Claire : 5 j par semaine. A-1 (5 j, 1er → 5 mars) est critique : A-3 (Dan) la suit dès le lundi 8. A-2 (3 j, 1er → 3 mars) n'a aucun lien :
  // marge jusqu'à la fin du projet (vendredi 19 mars). S1 : 8 j pour 5 j.
  const items = [t('A-1', 'Claire', 5, '2027-03-01', '2027-03-05'), t('A-2', 'Claire', 3, '2027-03-01', '2027-03-03'), t('A-3', 'Dan', 2, '2027-03-08', '2027-03-19')];
  const links = [link('A-1', 'A-3')];
  it('la moins critique (A-2) est repoussée dans sa marge libre, juste assez : au lundi 8 mars, durée gardée (3 jours de travail)', () => {
    const r = ok(run({ items, links, capacities: { Claire: 5 } }).result);
    expect(r.before).toBe(1);
    expect(r.proposals).toHaveLength(1);
    const p = r.proposals[0]!;
    expect(p).toMatchObject({ ref: 'A-2', days: 5, before: { start: '2027-03-01', end: '2027-03-03' }, after: { start: '2027-03-08', end: '2027-03-10' }, margin: 'free', resource: 'Claire', period: '2027-03-01', followers: [] });
    expect(p.reason).toBe('Surcharge de Claire — Semaine du 01/03/2027 : 8 j pour une capacité de 5 j');
    expect(MARGIN_WORDS[p.margin]).toBe('dans sa marge libre');
    expect(r.remaining).toEqual([]);
    neverEarlier(r);
    // Recompté par la charge du produit : plus de surcharge (S1 : 5 j, S2 : 3 j).
    const after = loadAfter(items, { Claire: 5 }, r.proposals);
    expect(after.alerts).toEqual([]);
    expect(cell(after, 'Claire', '2027-03-01')).toBe(5);
    expect(cell(after, 'Claire', '2027-03-08')).toBe(3);
  });
  it('deux tâches avec de la marge libre : la moins critique (la plus grande marge totale) est repoussée, pas l’autre', () => {
    // A-1 (5 j, 1er → 5 mars) a 3 jours de marge (A-3 la suit le jeudi 11) ; A-2 (3 j) en a 12. A-1 repoussée de 3 résoudrait aussi S1 :
    // c'est pourtant A-2, la moins critique, qui est proposée.
    const items2 = [t('A-1', 'Claire', 5, '2027-03-01', '2027-03-05'), t('A-2', 'Claire', 3, '2027-03-01', '2027-03-03'), t('A-3', 'Dan', 2, '2027-03-11', '2027-03-19')];
    const r = ok(run({ items: items2, links: [link('A-1', 'A-3')], capacities: { Claire: 5 } }).result);
    expect(r.proposals.map((p) => [p.ref, p.days, p.margin])).toEqual([['A-2', 5, 'free']]);
  });
  it('résultat stable : même entrée, même proposition ; l’ordre des éléments reçus n’y change rien', () => {
    const a = run({ items, links, capacities: { Claire: 5 } }).result;
    const b = run({ items, links, capacities: { Claire: 5 } }).result;
    const c = run({ items: [...items].reverse(), links, capacities: { Claire: 5 } }).result;
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });
});

describe('lissage : marge totale, puis aucune marge', () => {
  it('marge libre nulle : A-1 est repoussée dans sa marge totale, avec sa suivante A-4 repoussée juste assez ; la fin du projet ne bouge pas', () => {
    // A-0 (Claire, 5 j, S1) est critique : A-5 (Dan) la suit dès le lundi 8 et finit le 19 (fin du projet). A-1 (Claire, 3 j, 1er → 3 mars) est
    // suivie de A-4 (Dan, 1 j, jeudi 4 mars) : marge libre nulle, marge totale jusqu'au 19.
    const items = [
      t('A-0', 'Claire', 5, '2027-03-01', '2027-03-05'),
      t('A-1', 'Claire', 3, '2027-03-01', '2027-03-03'),
      t('A-4', 'Dan', 1, '2027-03-04', '2027-03-04'),
      t('A-5', 'Dan', 2, '2027-03-08', '2027-03-19'),
    ];
    const r = ok(run({ items, links: [link('A-0', 'A-5'), link('A-1', 'A-4')], capacities: { Claire: 5 } }).result);
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({
      ref: 'A-1',
      days: 5,
      after: { start: '2027-03-08', end: '2027-03-10' },
      margin: 'total',
      followers: [{ ref: 'A-4', days: 5, before: { start: '2027-03-04', end: '2027-03-04' }, after: { start: '2027-03-11', end: '2027-03-11' } }],
    });
    expect(r.remaining).toEqual([]);
    neverEarlier(r);
  });
  it('d’abord la marge libre : A-2 (marge libre de 7 jours) passe avant A-1, moins critique mais dont la marge libre est nulle', () => {
    // A-1 (Claire, 3 j) est suivie de A-4 (Dan, jeudi 4 mars) : marge libre 0, marge totale 11. A-2 (Claire, 3 j) est suivie de A-6
    // (Dan, 15 → 19 mars) : marges libre et totale de 7. S1 : 6 j pour 5 j. A-2 repoussée de 3 (4 → 8 mars) résout S1 sans rien bouger d'autre.
    const items = [
      t('A-1', 'Claire', 3, '2027-03-01', '2027-03-03'),
      t('A-2', 'Claire', 3, '2027-03-01', '2027-03-03'),
      t('A-4', 'Dan', 1, '2027-03-04', '2027-03-04'),
      t('A-6', 'Dan', 1, '2027-03-15', '2027-03-19'),
    ];
    const r = ok(run({ items, links: [link('A-1', 'A-4'), link('A-2', 'A-6')], capacities: { Claire: 5 } }).result);
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({ ref: 'A-2', days: 3, after: { start: '2027-03-04', end: '2027-03-08' }, margin: 'free', followers: [] });
  });
  it('aucune marge : proposée à part, « repousse la fin du projet », après les propositions dans les marges', () => {
    // A-1 (5 j) et A-2 (3 j, 3 → 5 mars) finissent toutes deux le 5 mars, fin du projet : aucune marge. À égalité, l'ordre des références.
    const items = [t('A-1', 'Claire', 5, '2027-03-01', '2027-03-05'), t('A-2', 'Claire', 3, '2027-03-03', '2027-03-05')];
    const r = ok(run({ items, capacities: { Claire: 5 } }).result);
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({ ref: 'A-1', days: 3, after: { start: '2027-03-04', end: '2027-03-10' }, margin: 'end' });
    expect(MARGIN_WORDS.end).toBe('repousse la fin du projet');
    expect(r.remaining).toEqual([]);
    neverEarlier(r);
  });
});

describe('lissage : jamais proposés', () => {
  it('terminé, annulé, jalon, déjà commencé, sous-éléments : jamais proposés ; la surcharge restante est dite avec la raison de chacun', () => {
    // S1 de Claire (capacité 2 j) : A-1 jalon, A-2 commencée (le 1er, jour de l'écran le 2), A-3 a un sous-élément (A-7, hors de la semaine),
    // A-4 terminée et A-5 annulée (hors de la charge) ; A-6 sans début. Charge comptée : A-1 1 + A-2 1 + A-3 1 + A-6 1 = 4 j pour 2 j.
    const items = [
      t('A-1', 'Claire', 1, '2027-03-03', '2027-03-03'),
      t('A-2', 'Claire', 1, '2027-03-01', '2027-03-04'),
      t('A-3', 'Claire', 1, '2027-03-03', '2027-03-04'),
      t('A-4', 'Claire', 5, '2027-03-03', '2027-03-04', { state: 'terminee' }),
      t('A-5', 'Claire', 5, '2027-03-03', '2027-03-04', { state: 'annulee' }),
      action('A-6', { responsable: 'Claire', charge: 1, echeance: '2027-03-04' }),
      t('A-7', 'Dan', 1, '2027-03-22', '2027-03-26', { parentId: 'id-A-3' }),
    ];
    const { result } = run({ items, capacities: { Claire: 2 }, today: '2027-03-02', patch: (ts) => ts.map((x) => (x.ref === 'A-1' ? { ...x, milestone: true } : x)) });
    const r = ok(result);
    expect(r.proposals).toEqual([]);
    expect(r.remaining).toHaveLength(1);
    expect(r.remaining[0]).toMatchObject({ resource: 'Claire', period: '2027-03-01', load: 4, capacity: 2, text: 'Claire — Semaine du 01/03/2027 : 4 j pour une capacité de 2 j (dépassement de 2 j)' });
    expect(r.remaining[0]!.kept.map((k) => [k.ref, k.reason])).toEqual([
      ['A-1', 'milestone'],
      ['A-2', 'started'],
      ['A-3', 'parent'],
      ['A-6', 'no_dates'],
    ]);
  });
  it('une suivante terminée qui ne respecterait plus son lien : le repoussement au-delà de la marge libre est refusé', () => {
    // A-1 (Claire, 3 j) est suivie de A-9 (terminée, jeudi 4 mars) ; A-0 (Claire, 5 j) critique. Aucun repoussement possible de A-1 ; A-0 ne peut
    // repousser que la fin du projet.
    const items = [
      t('A-0', 'Claire', 5, '2027-03-01', '2027-03-05'),
      t('A-1', 'Claire', 3, '2027-03-01', '2027-03-03'),
      t('A-9', 'Dan', 1, '2027-03-04', '2027-03-04', { state: 'terminee' }),
      t('A-8', 'Dan', 1, '2027-03-19', '2027-03-19'),
    ];
    const r = ok(run({ items, links: [link('A-1', 'A-9')], capacities: { Claire: 5 } }).result);
    expect(r.proposals.map((p) => p.ref)).not.toContain('A-1');
    expect(r.proposals.map((p) => p.ref)).not.toContain('A-9');
  });
});

describe('lissage : jours de travail', () => {
  it('demi-journées : Claire ne travaille que le matin le vendredi ; A-2 repoussée d’un jour, sa charge suit les demi-journées', () => {
    // Rythme de Claire : lundi à jeudi en journée, vendredi matin (4,5 jours, sa période pleine) ; capacité 4,5 j. A-1 3 j (1er → 3 mars),
    // A-2 3 j du jeudi 4 au vendredi 5 (poids 1 + 0,5). S1 : 6 j. Repoussée d'un jour : vendredi 5 (0,5) → lundi 8 (1) : S1 1 j, S2 2 j.
    const claire = person('Claire', { rhythm: { weeks: [[...[1, 2, 3, 4].map((day) => ({ day, part: 'day' as const })), { day: 5, part: 'am' as const }]], anchor: null } });
    // A-1 est critique (A-3 la suit dès le lundi 8) : A-2, qui a de la marge jusqu'au 19, est repoussée.
    const items = [t('A-1', 'Claire', 3, '2027-03-01', '2027-03-03'), t('A-2', 'Claire', 3, '2027-03-04', '2027-03-05'), t('A-3', 'Dan', 1, '2027-03-08', '2027-03-19')];
    const r = ok(run({ items, links: [link('A-1', 'A-3')], capacities: { Claire: 4.5 }, people: [claire] }).result);
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({ ref: 'A-2', days: 1, after: { start: '2027-03-05', end: '2027-03-08' }, margin: 'free' });
    const after = loadAfter(items, { Claire: 4.5 }, r.proposals, [claire]);
    expect(cell(after, 'Claire', '2027-03-01')).toBe(4);
    expect(cell(after, 'Claire', '2027-03-08')).toBe(2);
    expect(after.alerts).toEqual([]);
  });
  it('capacité réduite des jours non travaillés : Claire absente du lundi 8 au mercredi 10, sa capacité de S2 est 2 j ; A-2 va plus loin', () => {
    // A-0 critique (Claire, 5 j, S1 ; suivie de A-5 jusqu'au 26 mars). A-2 (Claire, 3 j, 1er → 3 mars). B-1 (Claire, 1 j, jeudi 11 mars).
    // Jours de Claire après le 3 : 4, 5, 11, 12, 15, 16… Repoussée de 5 : 11 → 15 (S2 : 2 j + B-1 1 j = 3 j > 2 j, refusé) ;
    // de 6 : 12 → 16 (S2 : 1 j + 1 j = 2 j, S3 : 2 j).
    const claire = person('Claire', { off: [{ from: '2027-03-08', to: '2027-03-10', part: 'day' }] });
    const items = [
      t('A-0', 'Claire', 5, '2027-03-01', '2027-03-05'),
      t('A-2', 'Claire', 3, '2027-03-01', '2027-03-03'),
      t('B-1', 'Claire', 1, '2027-03-11', '2027-03-11'),
      t('A-5', 'Dan', 2, '2027-03-08', '2027-03-26'),
    ];
    const r = ok(run({ items, links: [link('A-0', 'A-5')], capacities: { Claire: 5 }, people: [claire] }).result);
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({ ref: 'A-2', days: 6, after: { start: '2027-03-12', end: '2027-03-16' }, margin: 'free' });
    const after = loadAfter(items, { Claire: 5 }, r.proposals, [claire]);
    expect(cell(after, 'Claire', '2027-03-08')).toBe(2);
    expect(cell(after, 'Claire', '2027-03-15')).toBe(2);
    expect(after.alerts).toEqual([]);
  });
});

describe('lissage : surcharge impossible, borne', () => {
  it('surcharge impossible à résoudre : réduite autant que possible, puis dite', () => {
    // A-1 : 11 j en 5 jours (2,2 j par jour) pour une capacité de 5 j : toute semaine qui en garde 3 jours est en surcharge. Repoussée de 1 :
    // S1 8,8 ; de 2 (3 → 9 mars) : S1 6,6 et S2 4,4 ; de 3 : S2 6,6 (nouvelle surcharge, refusé). Elle part de 2 jours ; S1 reste à 6,6 j.
    const items = [t('A-1', 'Claire', 11, '2027-03-01', '2027-03-05'), t('A-2', 'Dan', 1, '2027-03-26', '2027-03-26')];
    const r = ok(run({ items, capacities: { Claire: 5 } }).result);
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({ ref: 'A-1', days: 2, after: { start: '2027-03-03', end: '2027-03-09' }, margin: 'free' });
    expect(r.remaining).toEqual([
      { resource: 'Claire', period: '2027-03-01', periodLabel: 'Semaine du 01/03/2027', load: 6.6, capacity: 5, text: 'Claire — Semaine du 01/03/2027 : 6,6 j pour une capacité de 5 j (dépassement de 1,6 j)', kept: [] },
    ]);
  });
  it('rien à déplacer : la surcharge est dite avec « aucun jour où le repousser »', () => {
    // A-1 (Claire, 5 j) et A-2 (Claire, 1 j) le même lundi, capacité 1 j : A-1 seule dépasse toute semaine ; A-2, repoussée, ne résout pas
    // S1 mais la réduit (elle part d'une semaine) ; A-1 n'a aucun jour où aller sans surcharge.
    const items = [t('A-1', 'Claire', 5, '2027-03-01', '2027-03-01'), t('A-2', 'Claire', 1, '2027-03-01', '2027-03-01'), t('A-3', 'Dan', 1, '2027-03-26', '2027-03-26')];
    const r = ok(run({ items, capacities: { Claire: 1 } }).result);
    expect(r.proposals.map((p) => [p.ref, p.after.start])).toEqual([['A-2', '2027-03-08']]);
    expect(r.remaining).toHaveLength(1);
    expect(r.remaining[0]!.kept).toEqual([{ id: 'id-A-1', ref: 'A-1', reason: 'no_room' }]);
  });
  it('borne du nombre d’éléments déplacés : au plus `max`, et la borne est dite', () => {
    // Six tâches d'un jour le lundi 1er mars, capacité 1 j, même marge : dans l'ordre des références, chacune une semaine plus loin que la
    // précédente ; A-6 reste (la semaine n'a plus que sa charge, 1 j). La semaine du 29 mars (lundi de Pâques férié) a une capacité de 0,8 j :
    // 1 j n'y tient pas, A-4 va à la semaine du 5 avril.
    const items = [1, 2, 3, 4, 5, 6].map((n) => t(`A-${n}`, 'Claire', 1, '2027-03-01', '2027-03-01')).concat([t('Z-1', 'Dan', 1, '2027-06-30', '2027-06-30')]);
    const all = ok(run({ items, capacities: { Claire: 1 } }).result);
    expect(all.bounded).toBe(false);
    expect(all.proposals.map((p) => [p.ref, p.after.start])).toEqual([
      ['A-1', '2027-03-08'],
      ['A-2', '2027-03-15'],
      ['A-3', '2027-03-22'],
      ['A-4', '2027-04-05'],
      ['A-5', '2027-04-12'],
    ]);
    const two = ok(run({ items, capacities: { Claire: 1 }, max: 2 }).result);
    expect(two.bounded).toBe(true);
    expect(two.proposals.map((p) => p.ref)).toEqual(['A-1', 'A-2']);
  });
  it('jours de l’équipe non lus : aucun lissage ; charge non configurée : aucun lissage', () => {
    const items = [t('A-1', 'Claire', 5, '2027-03-01', '2027-03-05')];
    const summary = computeWorkloadDetailed(def, state, items, { Claire: 1 }, { calendars: { team: null, people: [], project: null } }).summary;
    const days = workloadDaysResolver(undefined);
    expect(proposeLeveling({ workload: summary, tasks: [], links: [], calendar: null, days }).status).toBe('no_calendar');
    expect(proposeLeveling({ workload: { ...summary, configured: false, period: null }, tasks: [], links: [], calendar: calendarFor(null, { team: null, people: [], project: null }).calendar, days }).status).toBe('not_configured');
  });
});

describe('guide', () => {
  it('les règles de l’écran sont au guide (chapitre 6, « Lisser la charge »), mot pour mot', () => {
    const guide = readFileSync('docs/guide/06-risques-budget.md', 'utf8').replace(/\s+/g, ' ');
    const section = guide.slice(guide.indexOf('### Lisser la charge'), guide.indexOf('## Ressources : taux, affectations et coût'));
    expect(section.length).toBeGreaterThan(100);
    for (const rule of LEVEL_RULES) expect(section).toContain(rule);
  });
});
