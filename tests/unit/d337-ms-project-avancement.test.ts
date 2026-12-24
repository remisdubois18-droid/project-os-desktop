/**
 * Échange de l'avancement avec Microsoft Project (D-337), noyau : lecture du XML de projet (réel, référence n° 0, décalages), écriture et relecture,
 * planning d'un projet → XML de projet (`planningToMspdi`), avancement repris à l'import (`assignProgress`), MPX (champs 56 à 59), et report du
 * travail en retard au recalcul (`statusDate` de `reschedule`).
 *
 * Valeurs comptées à la main. Calendrier lundi à vendredi ; janvier 2027 : lundi 4, 11, 18, 25.
 */
import { describe, expect, it } from 'vitest';
import type { ImportRowPreview } from '../../src/core/contracts/api/imports';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { reschedule, type RescheduleTask } from '../../src/core/domain/reschedule';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { mspdiXml, planningFromMpx } from '../../src/core/formats/mspdi-writer';
import { planningToMspdi } from '../../src/core/formats/planning-mspdi';
import type { CsvTable } from '../../src/core/imports/csv';
import { parseMpx } from '../../src/core/imports/mpx';
import { MSPDI_TASK_HEADERS, mspdiTaskTable, parseMspdi } from '../../src/core/imports/mspdi';
import { assignProgress, readProgressCells, progressColumns } from '../../src/core/imports/progress';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const NS = 'http://schemas.microsoft.com/project';

describe('lecture du XML de projet : réel, référence n° 0, décalages', () => {
  const xml =
    `<Project xmlns="${NS}"><Tasks>` +
    '<Task><UID>1</UID><ID>1</ID><Name>A</Name><Start>2027-01-04T08:00:00</Start><Finish>2027-01-08T17:00:00</Finish><PercentComplete>100</PercentComplete>' +
    '<ActualStart>2027-01-04T08:00:00</ActualStart><ActualFinish>2027-01-07T17:00:00</ActualFinish>' +
    '<Baseline><Number>1</Number><Start>2026-12-01T08:00:00</Start><Finish>2026-12-02T17:00:00</Finish></Baseline>' +
    '<Baseline><Number>0</Number><Start>2027-01-04T08:00:00</Start><Finish>2027-01-06T17:00:00</Finish></Baseline></Task>' +
    '<Task><UID>2</UID><ID>2</ID><Name>B</Name><Start>2027-01-11T08:00:00</Start><Finish>2027-01-15T17:00:00</Finish>' +
    '<PredecessorLink><PredecessorUID>1</PredecessorUID><Type>3</Type><LinkLag>9600</LinkLag><LagFormat>7</LagFormat></PredecessorLink>' +
    '<PredecessorLink><PredecessorUID>3</PredecessorUID><Type>1</Type><LinkLag>-2400</LinkLag><LagFormat>5</LagFormat></PredecessorLink>' +
    '<PredecessorLink><PredecessorUID>4</PredecessorUID><Type>1</Type><LinkLag>500</LinkLag><LagFormat>19</LagFormat></PredecessorLink></Task>' +
    '</Tasks></Project>';
  const p = parseMspdi(xml);
  it('début et fin réels ; référence n° 0 seulement ; tâche sans rien : null', () => {
    expect(p.tasks[0]).toMatchObject({ actualStart: '2027-01-04', actualFinish: '2027-01-07', baselineStart: '2027-01-04', baselineFinish: '2027-01-06' });
    expect(p.tasks[1]).toMatchObject({ actualStart: null, actualFinish: null, baselineStart: null, baselineFinish: null });
  });
  it('décalage en jours de 8 h (4 800 dixièmes de minute = 1 jour), négatif permis ; un décalage en pourcentage n’est pas lu', () => {
    expect(p.tasks[1]!.predecessors).toEqual([
      { uid: '1', type: 'SS', lagDays: 2 },
      { uid: '3', type: 'FS', lagDays: -0.5 },
      { uid: '4', type: 'FS', lagUnread: true }, // D-424 : marqué non lu (compté à l'import des liens)
    ]);
  });
  it('table des tâches : quatre colonnes de plus, en fin de table', () => {
    const t = mspdiTaskTable(p);
    expect(t.headers.slice(-4)).toEqual(['Début réel', 'Fin réelle', 'Début de référence', 'Fin de référence']);
    expect(t.headers.slice(0, 15)).toEqual([...MSPDI_TASK_HEADERS].slice(0, 15));
    expect(t.rows[0]!.cells.slice(-4)).toEqual(['2027-01-04', '2027-01-07', '2027-01-04', '2027-01-06']);
    expect(t.rows[1]!.cells.slice(-4)).toEqual(['', '', '', '']);
  });
  it('écrit puis relu : réel, référence, décalage, contrainte, tâche inactive, début du projet', () => {
    const out = mspdiXml({
      name: 'x.xml',
      title: 'X',
      startDate: '2027-01-04',
      resources: [],
      tasks: [
        { ...p.tasks[0]!, constraintStart: null },
        { ...p.tasks[1]!, predecessors: [{ uid: '1', type: 'SS', lagDays: 2 }], constraintStart: '2027-01-11', inactive: true, durationHours: 40 },
      ],
    });
    expect(out).toContain('<Name>B</Name><Active>0</Active>');
    expect(out).toContain('<Duration>PT40H0M0S</Duration><DurationFormat>7</DurationFormat>');
    expect(out).toContain('<ConstraintType>4</ConstraintType><ConstraintDate>2027-01-11T08:00:00</ConstraintDate>');
    expect(out).toContain('<StartDate>2027-01-04T08:00:00</StartDate>');
    const again = parseMspdi(out);
    expect(again.issues).toEqual([]);
    expect(again.tasks[0]).toMatchObject({ actualStart: '2027-01-04', actualFinish: '2027-01-07', baselineStart: '2027-01-04', baselineFinish: '2027-01-06' });
    expect(again.tasks[1]!.predecessors).toEqual([{ uid: '1', type: 'SS', lagDays: 2 }]);
  });
});

describe('MPX : réel et référence (champs 56 à 59)', () => {
  it('lus par numéro de champ, écrits en XML de projet', () => {
    const mpx = ['MPX,Microsoft Project for Windows,4.0,ANSI', '61,90,98,1,50,51,44,56,57,58,59', '70,1,1,A,2027-01-04,2027-01-08,40%,2027-01-04,2027-01-06,2027-01-05,'].join('\r\n');
    const p = parseMpx(mpx);
    expect(p.tasks.table.headers.slice(-4)).toEqual(['Début de référence', 'Fin de référence', 'Début réel', 'Fin réelle']);
    const t = planningFromMpx(p).tasks[0]!;
    expect(t).toMatchObject({ percentComplete: 40, actualStart: '2027-01-05', actualFinish: null, baselineStart: '2027-01-04', baselineFinish: '2027-01-06' });
  });
});

const def = {
  objectTypes: [
    { key: 'tache', label: 'Tâche', traits: [], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' },
    { key: 'jalon', label: 'Jalon', traits: ['milestone'], fields: [], roles: { date: 'jour' }, workflow: 'wf' },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
  views: [],
} as unknown as MethodDefinition;
const item = (id: string, fields: Record<string, string>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'tache', ref: `T-${id}`, title: `Tâche ${id}`, state: 'afaire', fields, phase: null, rev: 1, deletedAt: null, ...extra }) as unknown as Item;
const dep = (id: string, fromId: string, toId: string, extra: Partial<Link> = {}): Link => ({ id, projectId: 'p', fromId, toId, kind: 'depends_on', ...extra }) as unknown as Link;

describe('planning d’un projet → XML de projet (planningToMspdi)', () => {
  const P = item('1', {});
  const A = item('2', { debut: '2027-01-04', echeance: '2027-01-08', qui: 'Alice' }, { parentId: '1', percentComplete: 40, actualStart: '2027-01-04' });
  const B = item('3', { debut: '2027-01-11', echeance: '2027-01-12' }, { parentId: '1' });
  const J = item('4', { jour: '2027-01-15' }, { typeKey: 'jalon', title: 'Fin' });
  const X = item('5', { debut: '2027-01-18', echeance: '2027-01-19' }, { state: 'annule' });
  const N = item('6', {});
  const links = [dep('l1', '3', '2', { dependencyType: 'ss', lagDays: 1 }), dep('l2', '4', '3'), dep('l3', '3', 'ailleurs'), { ...dep('l4', '3', '2'), kind: 'relates_to' } as Link];
  const run = (calendar = week, reference: Map<string, { start: string; end: string } | null | 'absent'> | null = null) =>
    planningToMspdi({ def, viewItems: [P, A, B, J, X, N], projectItems: [P, A, B, J, X, N], links, calendar, reference, today: '2027-01-29' });

  it('arbre (parent sans date propre : barre calculée), jalon, tâche annulée inactive, élément sans date non écrit', () => {
    const r = run();
    expect(r.tasks.map((t) => [t.name, t.outlineLevel, t.outlineNumber, t.summary, t.milestone, t.start, t.finish, t.inactive ?? false])).toEqual([
      ['Tâche 1', 1, '1', true, false, '2027-01-04', '2027-01-12', false],
      ['Tâche 2', 2, '1.1', false, false, '2027-01-04', '2027-01-08', false],
      ['Tâche 3', 2, '1.2', false, false, '2027-01-11', '2027-01-12', false],
      ['Fin', 1, '2', false, true, '2027-01-15', '2027-01-15', false],
      ['Tâche 5', 1, '3', false, false, '2027-01-18', '2027-01-19', true],
    ]);
    expect(r.unplanned).toBe(1);
    expect(r.startDate).toBe('2027-01-04');
  });
  it('liens : type et décalage, autre nature et autre projet exclus (comptés) ; durées en jours de 8 h ; contrainte ; ressource', () => {
    const r = run();
    const t = (name: string) => r.tasks.find((x) => x.name === name)!;
    expect(t('Tâche 3').predecessors).toEqual([{ uid: t('Tâche 2').uid, type: 'SS', lagDays: 1 }]);
    expect(t('Fin').predecessors).toEqual([{ uid: t('Tâche 3').uid, type: 'FS' }]);
    expect([r.links, r.ignoredLinks]).toEqual([2, 1]);
    expect([t('Tâche 2').durationHours, t('Tâche 3').durationHours, t('Fin').durationHours]).toEqual([40, 16, 0]);
    // Commencée : ni contrainte (le réel la place) ; non commencée : « Ne pas commencer avant » sa date ; parent : rien.
    expect([t('Tâche 2').constraintStart, t('Tâche 3').constraintStart, t('Fin').constraintStart, t('Tâche 1').constraintStart]).toEqual([null, '2027-01-11', '2027-01-15', null]);
    expect(t('Tâche 2')).toMatchObject({ percentComplete: 40, actualStart: '2027-01-04', resourceNames: ['Alice'] });
    expect(t('Tâche 1')).toMatchObject({ percentComplete: null, actualStart: null, resourceNames: [] });
    expect(r.resources).toEqual([{ uid: '1', id: '1', name: 'Alice', initials: '', group: '', email: '' }]);
  });
  it('avec calendrier : durée de référence en heures de travail (jalon : 0), écrite dans la référence n° 0', () => {
    const r = run(week, new Map<string, { start: string; end: string } | null | 'absent'>([['3', { start: '2027-01-08', end: '2027-01-11' }], ['4', { start: '2027-01-14', end: '2027-01-14' }]]));
    const t = (name: string) => r.tasks.find((x) => x.name === name)!;
    expect([t('Tâche 3').baselineDurationHours, t('Fin').baselineDurationHours, t('Tâche 2').baselineDurationHours]).toEqual([16, 0, null]);
    const xml = mspdiXml({ name: 'p.xml', title: 'p', resources: r.resources, tasks: r.tasks, startDate: r.startDate });
    expect(xml).toContain('<Baseline><Number>0</Number><Start>2027-01-08T08:00:00</Start><Finish>2027-01-11T17:00:00</Finish><Duration>PT16H0M0S</Duration><DurationFormat>7</DurationFormat></Baseline>');
  });
  it('sans calendrier : aucune durée (sauf un jalon) ; référence écrite en référence n° 0 (jalon : sa date)', () => {
    const r = run(null as never, new Map<string, { start: string; end: string } | null | 'absent'>([['3', { start: '2027-01-08', end: '2027-01-11' }], ['4', { start: '2027-01-14', end: '2027-01-14' }], ['2', 'absent']]));
    const t = (name: string) => r.tasks.find((x) => x.name === name)!;
    expect(t('Tâche 2').durationHours).toBeNull();
    expect(t('Fin').durationHours).toBe(0);
    expect(t('Tâche 3')).toMatchObject({ baselineStart: '2027-01-08', baselineFinish: '2027-01-11' });
    expect(t('Fin')).toMatchObject({ baselineStart: '2027-01-14', baselineFinish: '2027-01-14' });
    expect(t('Tâche 2')).toMatchObject({ baselineStart: null, baselineFinish: null });
    expect(r.withReference).toBe(2);
  });
});

describe('avancement repris à l’import (assignProgress)', () => {
  const headers = ['Nom', '% achevé', 'Récapitulative', 'Début réel', 'Fin réelle', 'Début de référence', 'Fin de référence'];
  const table = (rows: string[][]): CsvTable => ({ headers, headerLine: 0, rows: rows.map((cells, i) => ({ line: i + 1, cells, issue: null })), emptyLines: 0, issues: [] });
  const row = (status: ImportRowPreview['status'], itemId?: string) =>
    ({ index: 0, line: 1, status, decision: status === 'create' ? 'create' : 'update', changes: [], warnings: [], warningDetails: [], match: itemId ? { itemId, ref: 'T-1', by: 'title' } : null }) as unknown as ImportRowPreview;
  const TODAY = '2027-01-20';

  it('cellules : « 50 % » lu, récapitulative sans avancement, fin réelle sans pourcentage = 100 %, pourcentage illisible dit', () => {
    const c = progressColumns({ headers })!;
    expect(readProgressCells(['a', '50 %', 'Non', '2027-01-04', '', '', ''], c)).toEqual({ percentComplete: 50, actualStart: '2027-01-04', actualEnd: null });
    expect(readProgressCells(['a', '50', 'Oui', '2027-01-04', '', '', ''], c)).toBeNull();
    expect(readProgressCells(['a', '', 'Non', '2027-01-04', '2027-01-08', '', ''], c)).toEqual({ percentComplete: 100, actualStart: '2027-01-04', actualEnd: '2027-01-08' });
    expect(readProgressCells(['a', 'beaucoup', 'Non', '', '', '', ''], c)).toEqual({ why: 'le pourcentage achevé « beaucoup » n’est pas un nombre de 0 à 100.' });
  });
  it('création : avancement et référence posés ; refus du noyau : non repris, avertissement ; rien : aucun avancement', () => {
    const rows = [row('create'), row('create'), row('create')];
    const n = assignProgress(rows, table([
      ['a', '40', 'Non', '2027-01-04', '', '2027-01-06', ''],
      ['b', '40', 'Non', '', '', '', ''],
      ['c', '0', 'Non', '', '', '', ''],
    ]), () => undefined, TODAY);
    expect(n).toBe(1);
    expect(rows[0]).toMatchObject({ progress: { percentComplete: 40, actualStart: '2027-01-04', actualEnd: null }, reference: { start: '2027-01-06', end: '2027-01-06' } });
    expect(rows[1]!.progress).toBeUndefined();
    expect(rows[1]!.warnings).toEqual(['Avancement non repris : Une tâche avancée a un début réel : indiquez le jour où elle a commencé.']);
    expect(rows[2]!.progress).toBeUndefined();
    expect(rows[2]!.warnings).toEqual([]);
  });
  it('ligne rapprochée inchangée dont l’avancement diffère : mise à jour, changement « Avancement » ; mêmes valeurs : rien', () => {
    const current = { id: 'x', percentComplete: 20, actualStart: '2027-01-04' } as unknown as Item;
    const rows = [row('unchanged', 'x')];
    assignProgress(rows, table([['a', '60', 'Non', '2027-01-04', '', '', '']]), () => current, TODAY);
    expect(rows[0]).toMatchObject({ status: 'update', decision: 'update', progress: { percentComplete: 60 } });
    expect(rows[0]!.changes).toEqual([{ label: 'Avancement', before: '20 %, début réel 04/01/2027', after: '60 %, début réel 04/01/2027' }]);
    const same = [row('unchanged', 'x')];
    assignProgress(same, table([['a', '20', 'Non', '2027-01-04', '', '', '']]), () => current, TODAY);
    expect(same[0]).toMatchObject({ status: 'unchanged', changes: [] });
    expect(same[0]!.progress).toBeUndefined();
  });
  it('relecture : cellules d’avancement vides n’effacent rien ; date illisible ou hors 2000-2999 dite ; tâche parente (déjà ou par l’import) : non reprise', () => {
    const c = progressColumns({ headers })!;
    expect(readProgressCells(['a', '', 'Non', '', '', '2027-01-06', ''], c)).toBeNull();
    expect(readProgressCells(['a', '40', 'Non', '2027-02-30', '', '', ''], c)).toEqual({ why: 'la date « 2027-02-30 » de la colonne « Début réel » n’est pas une date lisible (2000 à 2999).' });
    expect(readProgressCells(['a', '100', 'Non', '2027-01-04', '1999-12-31', '', ''], c)).toMatchObject({ why: expect.stringContaining('Fin réelle') });
    const current = { id: 'x', percentComplete: 20, actualStart: '2027-01-04' } as unknown as Item;
    const empty = [row('unchanged', 'x')];
    assignProgress(empty, table([['a', '', 'Non', '', '', '', '']]), () => current, TODAY);
    expect(empty[0]).toMatchObject({ status: 'unchanged', changes: [], warnings: [] });
    expect(empty[0]!.progress).toBeUndefined();
    const parent = [row('unchanged', 'x')];
    assignProgress(parent, table([['a', '60', 'Non', '2027-01-04', '', '', '']]), () => current, TODAY, (id) => id === 'x');
    expect(parent[0]!.progress).toBeUndefined();
    expect(parent[0]!.warnings).toEqual(['Avancement non repris : cette tâche a des sous-tâches : son avancement se calcule depuis elles.']);
    const planned = [row('create'), { ...row('create'), parentIndex: 0 } as ImportRowPreview];
    assignProgress(planned, table([['p', '50', 'Non', '2027-01-04', '', '', ''], ['f', '50', 'Non', '2027-01-04', '', '', '']]), () => undefined, TODAY);
    expect(planned[0]!.progress).toBeUndefined();
    expect(planned[0]!.warnings).toHaveLength(1);
    expect(planned[1]).toMatchObject({ progress: { percentComplete: 50 } });
  });
});

describe('recalcul : report du travail en retard après le jour d’état (statusDate)', () => {
  const t = (id: string, start: string, end: string, extra: Partial<RescheduleTask> = {}): RescheduleTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...extra });
  // Jour d'état : mercredi 13 janvier 2027 ; le travail reprend jeudi 14.
  const STATUS = '2027-01-13';

  it('tâche commencée à 40 % de 5 jours (4-8 janvier) : reste ceil(5 × 0,6) = 3 jours, du jeudi 14 au lundi 18 ; son successeur suit (mardi 19, mercredi 20)', () => {
    const plan = reschedule({
      tasks: [t('A', '2027-01-04', '2027-01-08', { actualStart: '2027-01-04', percentComplete: 40 }), t('B', '2027-01-11', '2027-01-12', { notBefore: '2027-01-11' })],
      links: [{ pred: 'A', succ: 'B' }],
      calendar: week,
      statusDate: STATUS,
    });
    expect(plan.status).toBe('ok');
    if (plan.status !== 'ok') return;
    expect(plan.moves).toEqual([
      { id: 'A', actual: true, late: true, days: 6, before: { start: '2027-01-04', end: '2027-01-08' }, start: '2027-01-04', end: '2027-01-18' },
      { id: 'B', days: 6, before: { start: '2027-01-11', end: '2027-01-12' }, start: '2027-01-19', end: '2027-01-20' },
    ]);
  });
  it('tâche non commencée en retard : début reporté au jeudi 14 (durée gardée) ; finie, commencée par son état, ou à venir : rien', () => {
    const plan = reschedule({
      tasks: [
        t('L', '2027-01-11', '2027-01-12'),
        t('D', '2027-01-04', '2027-01-05', { category: 'done' }),
        t('S', '2027-01-04', '2027-01-05', { category: 'active' }),
        t('F', '2027-01-18', '2027-01-19'),
        t('E', '2027-01-04', '2027-01-06', { actualStart: '2027-01-04', actualEnd: '2027-01-06', percentComplete: 100 }),
      ],
      links: [],
      calendar: week,
      statusDate: STATUS,
    });
    if (plan.status !== 'ok') throw new Error(plan.status);
    expect(plan.moves).toEqual([{ id: 'L', late: true, days: 3, before: { start: '2027-01-11', end: '2027-01-12' }, start: '2027-01-14', end: '2027-01-15' }]);
  });
  it('tâche commencée dont le reste tient avant sa fin prévue : rien ; en retard sur son rythme mais fin à venir : rien non plus ; sans jour d’état : comme avant', () => {
    // 11-22 janvier, 10 jours, 30 % : reste 7 jours du jeudi 14 au vendredi 22 = sa fin prévue.
    const tasks = [t('A', '2027-01-11', '2027-01-22', { actualStart: '2027-01-11', percentComplete: 30 })];
    const plan = reschedule({ tasks, links: [], calendar: week, statusDate: STATUS });
    expect(plan.status === 'ok' && plan.moves).toEqual([]);
    // 10 % : la fin n'est pas passée. La repousser quand même la repousserait encore à chaque recalcul, le reste étant lu sur la durée déjà allongée
    // (défaut planning-12 de la relecture d'ensemble).
    const behind = reschedule({ tasks: [{ ...tasks[0]!, percentComplete: 10 }], links: [], calendar: week, statusDate: STATUS });
    expect(behind.status === 'ok' && behind.moves).toEqual([]);
    const late = [t('L', '2027-01-11', '2027-01-12')];
    const before = reschedule({ tasks: late, links: [], calendar: week });
    expect(before.status === 'ok' && before.moves).toEqual([]);
  });
});
