/** D-943 : les pages du Gantt imprimé, règle pure. */
import { describe, expect, it } from 'vitest';
import { arrowPath, GANTT_PRINT_MAX_PAGES, ganttPrintHtml, type GanttPrintInput, type GanttPrintRow } from '../../src/core/documents/gantt-print';

const row = (id: string, start: string, end: string, more: Partial<GanttPrintRow> = {}): GanttPrintRow => ({ id, ref: id.toUpperCase(), title: `Tâche ${id}`, start, end, milestone: false, depth: 0, parent: false, critical: false, percent: 0, reference: null, ...more });
const input = (more: Partial<GanttPrintInput>): GanttPrintInput => ({ projectName: 'Atelier', subtitle: 'Planning', footer: 'Produit', level: 'week', fit: 'page', rows: [], links: [], showCritical: false, ...more });
const count = (html: string, re: RegExp) => [...html.matchAll(re)].length;

describe('pages', () => {
  const long = [row('a', '2027-01-04', '2027-01-08'), row('b', '2027-12-13', '2027-12-17')];
  it('toute la période sur la largeur d’une page : une seule page, l’échelle s’élargit d’elle-même', () => {
    const { html, pages } = ganttPrintHtml(input({ rows: long, level: 'day' }));
    expect(pages).toBe(1);
    expect(html).toContain('>janv. 27<');
    expect(html).toContain('Page 1 / 1');
  });
  it('à l’échelle de l’écran : la période est coupée en pages, le tableau est répété, chaque barre est sur sa page', () => {
    const { html, pages } = ganttPrintHtml(input({ rows: long, fit: 'pages' }));
    expect(pages).toBeGreaterThan(2);
    expect(count(html, /A · Tâche a/g)).toBe(pages);
    expect(count(html, /height="2.9"/g)).toBe(2);
    expect(html).toContain(`Page ${pages} / ${pages}`);
  });
  it('par jour, un mois garde ses jours ; une date hors de 2000 à 2999 est refusée en nommant l’élément', () => {
    expect(ganttPrintHtml(input({ level: 'day', fit: 'pages', rows: [row('a', '2027-02-01', '2027-02-26')] })).html).toContain('>3/2<');
    expect(() => ganttPrintHtml(input({ rows: [row('a', '2027-02-01', '9999-12-31')] }))).toThrow('A a une date hors de 2000 à 2999');
  });
  it('des lignes en trop passent à la page suivante ; trop de pages : refus qui dit quoi faire', () => {
    const many = Array.from({ length: 60 }, (_, i) => row(`t${i}`, '2027-01-04', '2027-01-08'));
    expect(ganttPrintHtml(input({ rows: many })).pages).toBe(3);
    expect(() => ganttPrintHtml(input({ level: 'day', fit: 'pages', rows: [...many, row('z', '2047-01-04', '2047-01-08')] }))).toThrow(`on en imprime ${GANTT_PRINT_MAX_PAGES} au plus`);
    expect(() => ganttPrintHtml(input({}))).toThrow('Aucun élément daté');
  });
});

describe('dessin', () => {
  it('chemin critique, référence, avancement, jalon, dépendance et décalage, chacun dans la légende', () => {
    const rows = [
      row('a', '2027-01-04', '2027-01-08', { critical: true, percent: 40, reference: { start: '2027-01-01', end: '2027-01-05' } }),
      row('b', '2027-01-11', '2027-01-15', { critical: true }),
      row('j', '2027-01-15', '2027-01-15', { milestone: true }),
    ];
    const { html } = ganttPrintHtml(input({ rows, showCritical: true, links: [{ pred: 'a', succ: 'b', type: 'fs', lag: 0 }, { pred: 'b', succ: 'j', type: 'ff', lag: -2 }, { pred: 'a', succ: 'absent', type: 'fs', lag: 0 }] }));
    expect(count(html, /data-link=/g)).toBe(2);
    expect(html).toContain('− 2 j');
    expect(count(html, /data-reference/g)).toBe(1);
    for (const word of ['Tâche', 'Avancement', 'Chemin critique', 'Jalon', 'Référence', 'Dépendance']) expect(html).toContain(`>${word}<`);
    expect(html).not.toContain('Tâche récapitulative');
    expect(ganttPrintHtml(input({ rows: [row('a', '2027-01-04', '2027-01-08')] })).html).not.toContain('>Chemin critique<');
  });
  it('un titre est du texte, jamais une balise', () => {
    const { html } = ganttPrintHtml(input({ projectName: '<script>1</script>', rows: [row('a', '2027-01-04', '2027-01-08', { title: '</text><image href="x"/>' })] }));
    expect(html).not.toMatch(/<script|<image/);
    expect(html).toContain("script-src 'none'");
  });
  it('une flèche part du bon bout et arrive au bon bout, pour les quatre types', () => {
    const p = { left: 10, right: 20, mid: 3 };
    const s = { left: 30, right: 40, mid: 9 };
    const ends = (type: 'fs' | 'ss' | 'ff' | 'sf', a = p, b = s) => {
      const { points, toRight } = arrowPath(type, a, b);
      return [points[0]![0], points.at(-1)![0], toRight];
    };
    expect(ends('fs')).toEqual([20, 30, true]);
    expect(ends('ss')).toEqual([10, 30, true]);
    expect(ends('ff')).toEqual([20, 40, false]);
    expect(ends('sf')).toEqual([10, 40, false]);
    // Successeur prévu trop tôt : la flèche fait le tour.
    expect(arrowPath('fs', s, p).points).toHaveLength(6);
  });
});
