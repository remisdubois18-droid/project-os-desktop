/**
 * FINITIONS-D280 F2 (BAO-2 demande 6, UC-16) — Gantt en arbre : chaque parent suivi de ses sous-éléments en retrait, barre de parent calculée par
 * `computeWbsRollups` (jamais écrite), mention `ownOutside`, pli en mémoire de l'écran, filtre qui garde les ancêtres ; calcul et plan de
 * repoussement sur les dates propres, inchangés ; un projet sans sous-élément donne exactement les lignes et les barres d'avant. Dates d'octobre
 * 2031 (13 = lundi), valeurs écrites à la main.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import viewSource from '../../src/renderer/features/projects/gantt/GanttView.tsx?raw';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ScheduledTask } from '../../src/core/domain/critical-path';
import { GanttFold } from '../../src/renderer/features/projects/gantt/GanttFold';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { buildGanttModel, type GanttModelInput } from '../../src/renderer/features/projects/gantt/gantt-model';
import { ganttTasks } from '../../src/renderer/features/projects/gantt/gantt-tasks';

const def = {
  objectTypes: [
    { key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' },
    { key: 'jalon', label: 'Jalon', traits: ['milestone'], fields: [], roles: { due: 'echeance' }, workflow: 'wf' },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'fini', category: 'done' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, n: number, debut: string | null, echeance: string | null, extra: Partial<Item> = {}): Item =>
  ({
    id,
    projectId: 'p',
    typeKey: 'carte',
    ref: `R-${n}`,
    title: `Titre ${id}`,
    state: 'afaire',
    fields: { ...(debut ? { debut } : {}), ...(echeance ? { echeance } : {}) },
    phase: null,
    rev: 1,
    deletedAt: null,
    ...extra,
  }) as unknown as Item;
const input = (items: Item[], extra: Partial<GanttModelInput> = {}): GanttModelInput => ({ def, viewItems: items, kept: items, projectItems: items, links: [], phases: null, ...extra });
const noSchedule = new Map<string, ScheduledTask>();

// P (dates propres 13-14) ⊃ A (13-15), B ; B (sans dates propres) ⊃ C (16-22). R sans parent (20-21). Références dans le désordre de l'ordre voulu.
const P = item('P', 2, '2031-10-13', '2031-10-14');
const A = item('A', 5, '2031-10-13', '2031-10-15', { parentId: 'P' });
const B = item('B', 3, null, null, { parentId: 'P' });
const C = item('C', 4, '2031-10-16', '2031-10-22', { parentId: 'B' });
const R = item('R', 1, '2031-10-20', '2031-10-21');
const tree = [P, A, B, C, R];

describe('projet sans sous-élément : exactement comme avant', () => {
  it('mêmes lignes (aucun champ d’arbre), même ordre, mêmes barres', () => {
    const flat = [item('x', 2, '2031-10-14', '2031-10-15'), item('y', 1, '2031-10-13', '2031-10-13'), item('z', 3, null, null), item('j', 4, null, '2031-10-17', { typeKey: 'jalon' })];
    const m = buildGanttModel(input(flat, { collapsed: new Set(['x']) }));
    const base = { phase: false, category: 'todo', assignee: null };
    expect(m.rows).toEqual([
      { id: 'y', ref: 'R-1', title: 'Titre y', start: '2031-10-13', end: '2031-10-13', milestone: false, ...base },
      { id: 'x', ref: 'R-2', title: 'Titre x', start: '2031-10-14', end: '2031-10-15', milestone: false, ...base },
      { id: 'j', ref: 'R-4', title: 'Titre j', start: '2031-10-17', end: '2031-10-17', milestone: true, ...base },
    ]);
    for (const r of m.rows) expect(Object.keys(r).sort()).toEqual(['assignee', 'category', 'end', 'id', 'milestone', 'phase', 'ref', 'start', 'title']);
    expect(m.unplanned.map((i) => i.id)).toEqual(['z']);
    const tasks = ganttTasks(m, noSchedule);
    expect(tasks.map((t) => Object.keys(t).sort())).toEqual(Array(3).fill(['end', 'id', 'posCancelled', 'posCritical', 'posPhase', 'start', 'text', 'type']));
    expect(tasks.map((t) => [t.text, t.type])).toEqual([
      ['R-1 Titre y', 'task'],
      ['R-2 Titre x', 'task'],
      ['R-4 Titre j', 'milestone'],
    ]);
  });

  it('un parent hors de la vue (outsideIds) ne fait pas d’arbre : l’enfant reste une ligne ordinaire', () => {
    const dehors = item('d', 9, '2031-10-13', '2031-10-13');
    const enfant = item('e', 1, '2031-10-14', '2031-10-14', { parentId: 'd' });
    const m = buildGanttModel({ ...input([enfant]), projectItems: [enfant, dehors] });
    expect(m.rows.map((r) => [r.id, r.level])).toEqual([['e', undefined]]);
  });
});

describe('arbre : parent puis sous-éléments en retrait, barre calculée', () => {
  it('ordre, niveaux, parent affiché, barre du parent = sous-éléments (jamais ses dates propres)', () => {
    const m = buildGanttModel(input(tree));
    expect(m.rows.map((r) => [r.id, r.level, r.parentRow, r.start, r.end, !!r.hasChildren, r.expanded])).toEqual([
      ['R', 1, null, '2031-10-20', '2031-10-21', false, undefined],
      ['P', 1, null, '2031-10-13', '2031-10-22', true, true],
      ['B', 2, 'P', '2031-10-16', '2031-10-22', true, true],
      ['C', 3, 'B', '2031-10-16', '2031-10-22', false, undefined],
      ['A', 2, 'P', '2031-10-13', '2031-10-15', false, undefined],
    ]);
    const p = m.rows.find((r) => r.id === 'P')!;
    expect(p.own).toEqual({ start: '2031-10-13', end: '2031-10-14' });
    expect(p.ownOutside).toBe(true);
    const b = m.rows.find((r) => r.id === 'B')!;
    expect(b.own).toBeNull();
    expect(b.ownOutside).toBe(false);
    expect(m.unplanned).toEqual([]);
  });

  it('dates propres qui couvrent : pas de mention', () => {
    const m = buildGanttModel(input([item('P', 1, '2031-10-01', '2031-10-31'), item('A', 2, '2031-10-13', '2031-10-15', { parentId: 'P' })]));
    expect(m.rows[0]).toMatchObject({ id: 'P', start: '2031-10-13', end: '2031-10-15', hasChildren: true, ownOutside: false });
    expect(ganttTasks(m, noSchedule)[0]!.text).toBe('R-1 Titre P');
  });

  it('barres de SVAR : parent marqué `posParent`, mention dans son texte, dates calculées ; aucune hiérarchie de SVAR', () => {
    const tasks = ganttTasks(buildGanttModel(input(tree)), noSchedule);
    const p = tasks.find((t) => t.id === 'P')!;
    expect(p.posParent).toBe(true);
    expect(p.text).toBe(`R-2 Titre P (${M.OWN_OUTSIDE})`);
    expect(p.start).toEqual(new Date(2031, 9, 13));
    expect(p.end).toEqual(new Date(2031, 9, 23));
    expect(tasks.find((t) => t.id === 'A')!.posParent).toBeUndefined();
    for (const t of tasks) expect(t.parent).toBeUndefined();
  });

  it('plier un parent cache ses descendants (état passé par l’écran, rien d’enregistré)', () => {
    const m = buildGanttModel(input(tree, { collapsed: new Set(['P']) }));
    expect(m.rows.map((r) => [r.id, r.expanded])).toEqual([
      ['R', undefined],
      ['P', false],
    ]);
    const m2 = buildGanttModel(input(tree, { collapsed: new Set(['B']) }));
    expect(m2.rows.map((r) => r.id)).toEqual(['R', 'P', 'B', 'A']);
    expect(m2.rows.find((r) => r.id === 'B')!.expanded).toBe(false);
    // La barre d'un parent plié reste celle de tous ses sous-éléments.
    expect(m.rows.find((r) => r.id === 'P')).toMatchObject({ start: '2031-10-13', end: '2031-10-22' });
  });

  it('filtre : un élément retenu garde ses ancêtres, marqués hors filtre ; la barre du parent reste celle de tous ses sous-éléments', () => {
    const m = buildGanttModel(input(tree, { kept: [C] }));
    expect(m.rows.map((r) => [r.id, !!r.outOfFilter])).toEqual([
      ['P', true],
      ['B', true],
      ['C', false],
    ]);
    expect(m.rows[0]).toMatchObject({ start: '2031-10-13', end: '2031-10-22' });
  });

  it('sous-élément annulé : hors de la barre du parent (règle de `wbs-rollup`), mais toujours montré', () => {
    const m = buildGanttModel(input([item('P', 1, null, null), item('A', 2, '2031-10-13', '2031-10-14', { parentId: 'P' }), item('X', 3, '2031-10-20', '2031-10-30', { parentId: 'P', state: 'annule' })]));
    expect(m.rows.map((r) => [r.id, r.start, r.end])).toEqual([
      ['P', '2031-10-13', '2031-10-14'],
      ['A', '2031-10-13', '2031-10-14'],
      ['X', '2031-10-20', '2031-10-30'],
    ]);
  });

  it('parent sans aucune date (ni propre ni calculée) : non planifié ; ses sous-éléments datés restent montrés', () => {
    const m = buildGanttModel(input([item('P', 1, null, null), item('A', 2, null, null, { parentId: 'P' }), item('Q', 3, '2031-10-13', '2031-10-14')]));
    expect(m.unplanned.map((i) => i.id)).toEqual(['P', 'A']);
    expect(m.rows.map((r) => r.id)).toEqual(['Q']);
  });

  it('repoussement inchangé ; chemin critique sur la barre calculée du parent, ses liens valent pour ses sous-éléments (D-329 (2))', () => {
    const m = buildGanttModel(input(tree, { links: [{ id: 'l', projectId: 'p', fromId: 'R', toId: 'P', kind: 'depends_on', createdAt: '', createdBy: '' } as never] }));
    const flat = tree.map((i) => ({ ...i, parentId: undefined }) as unknown as Item);
    const f = buildGanttModel(input(flat, { links: [{ id: 'l', projectId: 'p', fromId: 'R', toId: 'P', kind: 'depends_on', createdAt: '', createdBy: '' } as never] }));
    expect(m.cpmLinks).toEqual(f.cpmLinks);
    expect(m.planTasks).toEqual(f.planTasks);
    // Barres calculées : P du 13 (A) au 22 (C) ; B (sans date propre) du 16 au 22. Les feuilles gardent leurs dates.
    expect(m.cpmTasks.find((t) => t.id === 'P')).toMatchObject({ start: '2031-10-13', end: '2031-10-22', milestone: false });
    expect(m.cpmTasks.find((t) => t.id === 'B')).toMatchObject({ start: '2031-10-16', end: '2031-10-22' });
    expect(m.cpmTasks.filter((t) => !['P', 'B'].includes(t.id))).toEqual(f.cpmTasks.filter((t) => !['P', 'B'].includes(t.id)));
    // P précède R (fin → début) : chaque sous-élément de P précède aussi R ; sans arbre, seul le lien écrit.
    expect(f.cpmTreeLinks).toEqual(f.cpmLinks);
    expect(m.cpmTreeLinks[0]).toEqual({ pred: 'P', succ: 'R' });
    expect(m.cpmTreeLinks.slice(1).map((l) => `${l.pred}>${l.succ}`).sort()).toEqual(['A>R', 'B>R', 'C>R']);
    // Un lien vers un parent reste une flèche, comme aujourd'hui.
    expect(m.links).toEqual([{ id: 'l', pred: 'P', succ: 'R' }]);
  });
});

describe('écran : bouton plier / déplier, barre de parent jamais déplacée', () => {
  it('un vrai bouton, `aria-expanded`, nom lu', () => {
    const open = renderToStaticMarkup(createElement(GanttFold, { refText: 'R-2', expanded: true, onToggle: () => undefined }));
    expect(open).toContain('<button type="button"');
    expect(open).toContain('aria-expanded="true"');
    expect(open).toContain('aria-label="Replier R-2"');
    const shut = renderToStaticMarkup(createElement(GanttFold, { refText: 'R-2', expanded: false, onToggle: () => undefined }));
    expect(shut).toContain('aria-expanded="false"');
    expect(shut).toContain('aria-label="Déplier R-2"');
  });

  it('souris et clavier : la barre d’un parent est refusée avant toute écriture, avec une phrase', () => {
    expect(viewSource).toContain('if (row.hasChildren) return say(M.PARENT_FIXED);');
    expect(viewSource).toMatch(/if \(row\.hasChildren\) \{\n\s+L\.say\(M\.PARENT_FIXED\);\n\s+return false;/);
    expect(viewSource).toContain('<GanttFold refText={r.ref} expanded={r.expanded} onToggle={() => toggleFold(r.id)} />');
    // Les seules touches lues : Alt + flèches (et Maj pour allonger), dont haut et bas pour ranger la ligne (D-945).
    expect(viewSource.match(/onKeyDown=/g)?.length).toBe(1);
    expect(viewSource.match(/e\.key [!=]==/g)?.length).toBe(4);
  });
});
