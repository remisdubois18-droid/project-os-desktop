/**
 * TABLEAU-BLANC TB-4 — annulation (`pushUndo`, `WHITEBOARD_UNDO_MAX` de `whiteboard-ops.ts`) : 50 états au plus, comme
 * l'éditeur des schémas ; les tracés non modifiés sont **partagés** entre les états (aucune copie des listes de points).
 * Preuve principale : identité (`===`) des tracés non touchés sur les 50 états d'un tableau de 100 000 points ; la mesure
 * de la mémoire retenue n'est qu'une borne large (ramasse-miettes appelé avant chaque mesure).
 */
import { describe, expect, it } from 'vitest';
import { WHITEBOARD_LIMITS, type WhiteboardModel } from '../../src/core/diagrams';
import { moveElement, pushUndo, WHITEBOARD_UNDO_MAX, type WhiteboardOpResult } from '../../src/renderer/features/diagrams/whiteboard-ops';
import { sampleWhiteboard, strokePoints } from '../fixtures/tableau-blanc/models';

// Modules du poste chargés par leur nom (la configuration de types de l'écran ne connaît pas Node), comme `bao8-export-ecran`.
const nodeV8 = 'node:v8';
const nodeVm = 'node:vm';
const v8 = (await import(nodeV8)) as { setFlagsFromString(flags: string): void };
const vm = (await import(nodeVm)) as { runInNewContext(code: string): unknown };
v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc') as () => void;
const heapUsed = () => (globalThis as unknown as { process: { memoryUsage(): { heapUsed: number } } }).process.memoryUsage().heapUsed;

/** Tableau blanc de 100 000 points : 20 tracés de 5 000 points. */
const bigBoard = (): WhiteboardModel => ({
  ...sampleWhiteboard(),
  strokes: Array.from({ length: WHITEBOARD_LIMITS.totalPoints / WHITEBOARD_LIMITS.pointsPerStroke }, (_, k) => ({ id: `s${k}`, color: 'neutral' as const, width: 'thin' as const, points: strokePoints(WHITEBOARD_LIMITS.pointsPerStroke, k) })),
});

const ok = (r: WhiteboardOpResult) => {
  if (!r.ok) throw new Error(r.message);
  return r.model;
};

describe('TABLEAU-BLANC TB-4 — pile d’annulation', () => {
  it('50 états au plus ; le plus ancien part ; la pile reçue n’est pas modifiée', () => {
    expect(WHITEBOARD_UNDO_MAX).toBe(50);
    let stack: WhiteboardModel[] = [];
    const states: WhiteboardModel[] = [];
    for (let k = 0; k < 60; k++) {
      const s = { ...sampleWhiteboard(), nodes: [] };
      states.push(s);
      const before = stack;
      stack = pushUndo(stack, s);
      expect(before.length).toBe(Math.min(k, 50));
    }
    expect(stack.length).toBe(50);
    expect(stack[0]).toBe(states[10]);
    expect(stack.at(-1)).toBe(states[59]);
  });

  it('50 gestes sur 100 000 points : chaque tracé est le même objet dans les 50 états ; mémoire retenue sous la borne', () => {
    let model = bigBoard();
    const strokes = model.strokes;
    gc();
    const before = heapUsed();
    let stack: WhiteboardModel[] = [];
    for (let k = 0; k < WHITEBOARD_UNDO_MAX; k++) {
      const next = ok(moveElement(model, 'e1', k % 2 === 0 ? 20 : -20, 0));
      stack = pushUndo(stack, model);
      model = next;
    }
    gc();
    const retained = heapUsed() - before;
    expect(stack.length).toBe(WHITEBOARD_UNDO_MAX);
    for (const state of [...stack, model]) {
      expect(state.strokes.length).toBe(strokes.length);
      state.strokes.forEach((s, i) => {
        expect(s).toBe(strokes[i]);
        expect(s.points).toBe(strokes[i]!.points);
      });
    }
    // Une copie des points par état retiendrait 50 × 200 000 nombres (plus de 75 Mio) ; le partage en retient presque rien.
    expect(retained).toBeLessThan(16 * 1024 * 1024);
  }, 60_000);
});
