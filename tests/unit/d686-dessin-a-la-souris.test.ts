/** D-686 : cases placées à la main, flèches qui les suivent, retour au rangement automatique, comparaison de versions. */
import { describe, expect, it } from 'vitest';
import { WorkflowSchema as WorkflowContract, type WorkflowDef } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { simpleMethod } from '../../src/core/methods/builtin';
import { workflowElement } from '../../src/core/packs/elements';
import { completeWorkflow } from '../../src/core/packs/insert';
import { ANY_STATE, chainPassages, isPlaced, placeStates, snapPlace, unplaceStates } from '../../src/core/studio/workflow-graph';
import { layoutStates, type StateLayout } from '../../src/renderer/components/diagram/state-layout';

const FLUX: WorkflowDef = {
  key: 'visa',
  label: 'Visa',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'vise', label: 'Visé', category: 'done' },
  ],
  transitions: [
    { from: ['a_faire'], to: 'en_cours' },
    { from: ['en_cours'], to: 'a_faire' },
    { from: ['a_faire'], to: 'vise' },
    { from: '*', to: 'vise' },
  ],
};
const PLACES = new Map([
  ['a_faire', { x: 10, y: 10 }],
  ['en_cours', { x: 300, y: 10 }],
  ['vise', { x: 600, y: 10 }],
  [ANY_STATE, { x: 600, y: 200 }],
]);
const size = { w: 120, h: 50 };
const LABEL = { w: 60, h: 28 };

const numbers = (path: string): number[] => (path.match(/-?[\d.]+/g) ?? []).map(Number);
const along = (path: string) => {
  const [x0, y0, cx, cy, x1, y1] = numbers(path) as [number, number, number, number, number, number];
  return Array.from({ length: 101 }, (_, i) => i / 100).map((t) => ({ x: (1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1, y: (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1 }));
};
const inside = (b: StateLayout['boxes'][number], p: { x: number; y: number }) => p.x > b.x + 1 && p.x < b.x + b.w - 1 && p.y > b.y + 1 && p.y < b.y + b.h - 1;

describe('places gardées dans la méthode', () => {
  it('ne changent aucune règle, passent le contrat et s’effacent d’un geste', () => {
    const placed = placeStates(FLUX, PLACES);
    expect(WorkflowContract.parse(placed)).toEqual(placed);
    expect(placed.transitions).toBe(FLUX.transitions);
    expect(placed.anyAt).toEqual({ x: 600, y: 200 });
    expect([isPlaced(FLUX), isPlaced(placed)]).toEqual([false, true]);
    expect(unplaceStates(placed)).toEqual(FLUX);
  });
  it('restent sur la grille et dans le dessin', () => {
    expect(snapPlace(-40, 23)).toEqual({ x: 10, y: 20 });
    expect(snapPlace(9999, 9999)).toEqual({ x: 4000, y: 4000 });
    expect(WorkflowContract.safeParse({ ...FLUX, anyAt: { x: -1, y: 0 } }).success).toBe(false);
  });
  it('une comparaison de versions dit une seule ligne, jamais une par statut', () => {
    const before = { ...simpleMethod, workflows: [FLUX, ...simpleMethod.workflows.slice(1)] };
    const names = (after: WorkflowDef) => diffMethods(before, { ...before, workflows: [after, ...before.workflows.slice(1)] }).changes.map((d) => d.name);
    expect(names(placeStates(FLUX, PLACES))).toEqual(['Dessin des statuts de « Visa »']);
    expect(names({ ...FLUX, anyAt: { x: 10, y: 10 } })).toEqual(['Dessin des statuts de « Visa »']);
    expect(names(FLUX)).toEqual([]);
  });
  it('un statut apporté par un pack arrive sans la place de son dessin d’origine', () => {
    const element = { workflow: placeStates(FLUX, PLACES), fields: [] };
    const target = { ...simpleMethod, workflows: [{ ...FLUX, states: FLUX.states.slice(0, 2), transitions: [FLUX.transitions![0]!] }, ...simpleMethod.workflows] };
    const done = completeWorkflow(target, 'visa', element, { states: ['vise'], transitions: [] });
    expect(done.definition!.workflows[0]!.states.at(-1)).toEqual({ key: 'vise', label: 'Visé', category: 'done' });
  });
  it('un ensemble de statuts exporté ne porte aucune place : une version plus ancienne le lit encore', () => {
    const def = { ...simpleMethod, workflows: [placeStates(FLUX, PLACES), ...simpleMethod.workflows] };
    expect(workflowElement(def, 'visa').workflow).toEqual(FLUX);
    expect(isPlaced(def.workflows[0]!)).toBe(true);
  });
  it('dessiner des statuts libres : chacun mène au suivant, un statut annulé se prend depuis tout statut', () => {
    const { transitions: _t, ...free } = FLUX;
    const w = { ...free, initial: 'en_cours', states: [...FLUX.states, { key: 'annule', label: 'Annulé', category: 'cancelled' as const }] };
    expect(chainPassages(w).transitions).toEqual([
      { from: ['en_cours'], to: 'a_faire' },
      { from: ['a_faire'], to: 'vise' },
      { from: '*', to: 'annule' },
    ]);
  });
});

describe('dessin des cases placées', () => {
  const boxes = [...PLACES].map(([id, at]) => ({ id, at, ...size }));
  const arrows = [
    ['a_faire', 'en_cours'],
    ['en_cours', 'a_faire'],
    ['a_faire', 'vise'],
    [ANY_STATE, 'vise'],
  ].map(([from, to]) => ({ from: from!, to: to!, ...LABEL }));
  const at = layoutStates(boxes, arrows, 400);

  it('garde chaque case où elle a été posée, quelle que soit la largeur', () => {
    expect(at.boxes.map((b) => [b.id, b.x, b.y])).toEqual([...PLACES].map(([id, p]) => [id, p.x, p.y]));
    expect(at.width).toBeGreaterThanOrEqual(720);
  });
  it('chaque flèche va d’un bord à l’autre sans traverser de case, et les noms ne se cachent pas', () => {
    const labels = at.arrows.map((a) => ({ x: a.x - LABEL.w / 2, y: a.y - LABEL.h / 2, ...LABEL }));
    for (const a of at.arrows) {
      const points = along(a.path);
      for (const b of at.boxes)
        expect(
          points.some((p) => inside(b, p)),
          `${a.from} > ${a.to} dans ${b.id}`,
        ).toBe(false);
      const [target, end] = [at.boxes.find((b) => b.id === a.to)!, points.at(-1)!];
      expect(end.x >= target.x - 2 && end.x <= target.x + target.w + 2 && end.y >= target.y - 2 && end.y <= target.y + target.h + 2).toBe(true);
    }
    labels.forEach((a, i) => {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= at.width && a.y + a.h <= at.height).toBe(true);
      for (const b of labels.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    });
  });
  it('un statut ajouté après coup va sous les autres, sans rien déplacer', () => {
    const more = layoutStates([...boxes, { id: 'neuf', ...size }, { id: 'neuf2', ...size }], arrows, 400);
    expect(more.boxes.slice(0, 4)).toEqual(at.boxes);
    expect(more.boxes[4]!.y).toBeGreaterThan(250);
    expect(more.boxes[5]!.x).toBeGreaterThanOrEqual(more.boxes[4]!.x + size.w);
  });
  it('deux cases posées l’une sur l’autre restent dessinables', () => {
    const piled = layoutStates(
      boxes.map((b) => ({ ...b, at: { x: 10, y: 10 } })),
      arrows,
      400,
    );
    expect(piled.arrows).toHaveLength(4);
    for (const a of piled.arrows) expect(numbers(a.path).every(Number.isFinite)).toBe(true);
  });
});
