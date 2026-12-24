/** Tableau libre dans les nombres montrés ailleurs que sur son tableau : encart « Cartes », carte de la page Projets, rapports. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { ReportWidget } from '../../src/core/contracts/api/portfolio-reports';
import { viewCardEntries } from '../../src/core/domain/cockpit';
import { boardMethod_1_2_0 as board } from '../../src/core/methods/builtin/board-1.2.0';
import { simpleMethod } from '../../src/core/methods/builtin';
import { emptyReport } from '../../src/core/portfolio/report-templates';
import { reportRows, runReport, type ReportFact } from '../../src/core/portfolio/reporting';
import { workCountsLine } from '../../src/renderer/features/projects/progress-counts';

const item = (id: string, typeKey: string, state: string | null = null): Item => ({ id, projectId: 'p', typeKey, ref: id, title: id, state, fields: {}, deletedAt: null }) as unknown as Item;
const marks = { done: new Set(['C-2', 'A-1']), archived: new Set(['C-3', 'A-2']) };

describe('encart d’une vue du tableau de bord', () => {
  const cards = [item('C-1', 'carte'), item('C-2', 'carte'), item('C-3', 'carte')];
  const refs = (opts: Partial<Parameters<typeof viewCardEntries>[3]>) => viewCardEntries(board, ['carte'], cards, { limit: 10, ...opts });
  it('ni carte cochée « Terminé », ni carte archivée ; le total suit', () => {
    expect(refs({ marks })).toMatchObject({ total: 1, entries: [{ ref: 'C-1' }] });
  });
  it('un encart qui demande les éléments terminés montre la carte cochée, jamais l’archivée', () => {
    expect(refs({ marks, categories: ['done'] }).entries.map((e) => e.ref)).toEqual(['C-2']);
    expect(refs({ marks, categories: ['todo', 'done'] }).entries.map((e) => e.ref)).toEqual(['C-1', 'C-2']);
  });
  it('un type à statuts n’est jamais jugé par les repères du tableau (D-66)', () => {
    const actions = [item('A-1', 'action', 'a_faire'), item('A-2', 'action', 'en_cours'), item('A-3', 'action', 'terminee')];
    expect(viewCardEntries(simpleMethod, ['action'], actions, { limit: 10, marks }).entries.map((e) => e.ref)).toEqual(['A-1', 'A-2']);
  });
});

describe('page Projets', () => {
  const counts = (over: object) => ({ total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0, ...over });
  it('un projet sans statuts dit combien il a d’éléments, jamais « 0 terminé »', () => {
    expect(workCountsLine({ counts: counts({ total: 3, none: 3 }), work: { open: 0, done: 0, cancelled: 0 } })).toEqual({ text: '3 éléments', title: 'Aucun de ces éléments n’a de statut : ils ne comptent pas dans l’avancement.' });
  });
  it('les autres projets gardent leurs nombres, même à zéro', () => {
    expect(workCountsLine({ counts: counts({ total: 4, todo: 1, done: 1, none: 2 }), work: { open: 1, done: 1, cancelled: 0 } }).text).toBe('1 en cours ou à faire · 1 terminé');
    expect(workCountsLine({ counts: counts({}), work: { open: 0, done: 0, cancelled: 0 } }).text).toBe('0 en cours ou à faire · 0 terminé');
  });
});

describe('rapports', () => {
  const fact = (id: string, late: number | null, blocked: number | null): ReportFact => ({
    source: 'projects', id, projectId: id, ref: id, title: id, project: id, due: null, late, blocked, done: 0, counted: 0, nums: {}, currency: null, dims: { project: { key: id, label: id } },
  });
  const w: ReportWidget = { id: 'a', title: '', kind: 'bar', source: 'projects', measures: ['blocked', 'late'], group: 'project', split: null, filters: [], wide: false };
  const def = emptyReport('€', [w]);
  const facts = [fact('Idées', null, null), fact('Paie', 2, 0)];
  it('un projet dont la méthode ne suit ni retard ni blocage n’a pas de valeur, et le cadre le dit (D-577)', () => {
    const r = runReport(facts, def, []).widgets[0]!;
    expect(r.groups.map((g) => [g.label, ...g.values])).toEqual([['Paie', 0, 2], ['Idées', null, null]]);
    expect(r.totals).toEqual([0, 2]);
    expect(r.notes).toEqual(['1 projet dont la méthode ne suit pas les retards.', '1 projet dont la méthode ne suit pas les blocages.']);
    expect(reportRows(facts, def, [], 'a')!.rows.map((x) => [x.title, x.late, x.values])).toEqual([['Paie', true, [0, 2]], ['Idées', false, [null, null]]]);
  });
  it('aucun projet : zéro, pas « sans valeur »', () => {
    expect(runReport([], def, []).widgets[0]!.totals).toEqual([0, 0]);
  });
});
