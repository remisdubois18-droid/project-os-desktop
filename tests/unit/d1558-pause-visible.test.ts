/** D-1558 : l'interruption d'une tâche, hors du Gantt. Règles de dessin et pages imprimées. Janvier 2027, lundi 4. */
import { describe, expect, it } from 'vitest';
import { ganttPrintHtml, type GanttPrintRow } from '../../src/core/documents/gantt-print';
import { timelinePrintDocument, type TimelinePrintLevel } from '../../src/core/documents/timeline-print';
import { tailTitle } from '../../src/core/domain/calendar-spans';
import { cutBar, shownPauses } from '../../src/core/domain/task-pauses';

const SPAN = { start: '2027-01-04', end: '2027-01-12' };
const MID = { from: '2027-01-06', to: '2027-01-07' };
const week = (monday: number) => Array.from({ length: 7 }, (_, k) => `2027-01-${String(monday + k).padStart(2, '0')}`);

describe('trous d’une barre', () => {
  it('place du trou, et du titre dans la plus longue partie travaillée', () => {
    expect(cutBar(SPAN, [MID])).toEqual({ holes: [{ from: 2, days: 2, text: 'Tâche interrompue du 06/01/2027 au 07/01/2027' }], room: { from: 4, days: 5 } });
    expect(cutBar(SPAN, [])).toBeNull();
  });
  it('un morceau de barre : le trou est coupé à ce qui se voit, ou absent', () => {
    expect(cutBar({ start: '2027-01-07', end: '2027-01-12' }, [MID])).toMatchObject({ holes: [{ from: 0, days: 1 }], room: { from: 1, days: 5 } });
    expect(cutBar({ start: '2027-01-08', end: '2027-01-12' }, [MID])).toBeNull();
    expect(cutBar({ start: '2027-01-06', end: '2027-01-07' }, [MID])).toMatchObject({ holes: [{ from: 0, days: 2 }], room: { days: 0 } });
  });
  it('un parent n’en montre pas, ni une tâche déplacée hors de ses arrêts', () => {
    const of = shownPauses([{ id: 'p', pauses: [MID] }, { id: 'e', parentId: 'p', pauses: [MID] }]);
    expect([of('p', SPAN), of('e', SPAN), of('e', { start: '2027-01-07', end: '2027-01-12' })]).toEqual([[], [MID], []]);
  });
});

describe('titre dans une semaine du calendrier', () => {
  it('sans arrêt : au premier jour de la semaine ; rien si seule la fin y tombe', () => {
    expect(tailTitle(week(4), SPAN)).toEqual({ day: '2027-01-04', days: 7 });
    expect(tailTitle(week(11), SPAN)).toEqual({ day: '2027-01-11', days: 1 });
    expect(tailTitle(week(4), { start: '2027-01-01', end: '2027-01-04' })).toBeNull();
  });
  it('avec un arrêt : dans la plus longue partie ; rien si l’arrêt va jusqu’à la fin', () => {
    expect(tailTitle(week(4), SPAN, [MID])).toEqual({ day: '2027-01-08', days: 3 });
    expect(tailTitle(week(4), SPAN, [{ from: '2027-01-07', to: '2027-01-07' }])).toEqual({ day: '2027-01-04', days: 3 });
    expect(tailTitle(week(11), SPAN, [{ from: '2027-01-08', to: '2027-01-11' }])).toBeNull();
  });
});

describe('à l’impression', () => {
  const frise = (level: TimelinePrintLevel, pauses = [MID], end = SPAN.end) =>
    timelinePrintDocument({ projectName: 'P', viewLabel: 'Planning', level, groupBy: 'none', groups: [{ label: null, rows: [{ ref: 'A-1', title: 'Rédiger', start: SPAN.start, end, pauses }] }], unplanned: [], footer: '' }).tables[0]!.rows[0]!;
  it('frise : un tiret pendant l’arrêt, ses dates après le titre', () => {
    expect(frise('day')).toEqual(['A-1 · Rédiger (interrompue du 06/01/2027 au 07/01/2027)', '4/1/2027', '12/1/2027', '█', '█', '–', '–', '█', '█', '█', '█', '█']);
    expect(frise('day', [])[0]).toBe('A-1 · Rédiger');
  });
  it('frise par semaine : un tiret seulement si toute la semaine est interrompue', () => {
    expect(frise('week').slice(3)).toEqual(['█', '█']);
    expect(frise('week', [{ from: '2027-01-11', to: '2027-01-17' }], '2027-01-20').slice(3)).toEqual(['█', '–', '█']);
  });
  it('Gantt : le trou à sa place dans la barre, et sa légende seulement s’il y en a un', () => {
    const row: GanttPrintRow = { id: 'a', ref: 'A-1', title: 'Rédiger', start: SPAN.start, end: SPAN.end, milestone: false, depth: 0, parent: false, critical: false, percent: 0, reference: null, pauses: [MID] };
    const html = (r: GanttPrintRow) => ganttPrintHtml({ projectName: 'P', subtitle: '', footer: '', level: 'day', fit: 'page', rows: [r], links: [], showCritical: false }).html;
    const cut = html(row);
    const [, left, width] = /<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="2.9"/.exec(cut)!.map(Number) as [number, number, number];
    const [, from, size] = /<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="3.4"/.exec(cut)!.map(Number) as [number, number, number];
    expect((from - left) / width).toBeCloseTo(2 / 9, 2);
    expect(size / width).toBeCloseTo(2 / 9, 2);
    expect(cut).toContain('>Interruption<');
    expect(html({ ...row, pauses: [] })).not.toMatch(/data-pause|>Interruption</);
  });
});
