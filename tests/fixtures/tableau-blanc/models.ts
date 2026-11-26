/** Modèles d'essai du chantier TABLEAU-BLANC : un tableau blanc valide et des fabriques de cas limites. */
import type { WhiteboardModel } from '../../../src/core/diagrams/whiteboard-model';

/** Tableau blanc : trois formes, une note sur trois lignes reliée à une tâche, un texte, deux flèches, deux tracés. */
export function sampleWhiteboard(): WhiteboardModel {
  return {
    schemaVersion: 2,
    kind: 'whiteboard',
    nodes: [
      { id: 'e1', label: 'Accueil', shape: 'rect', x: 0, y: 0 },
      { id: 'e2', label: 'Instruction', shape: 'ellipse', color: 'blue', x: 300, y: 0 },
      { id: 'e3', label: 'Complet ?', shape: 'diamond', color: 'orange', x: 300, y: 200, w: 160, h: 100 },
      { id: 'e4', label: 'À faire lundi\nappeler la structure\nrelire le devis', shape: 'note', x: 0, y: 200, itemId: 'tache-secrete-0001' },
      { id: 'e5', label: 'Atelier du 12', shape: 'text', color: 'red', x: 0, y: -80 },
    ],
    edges: [
      { from: 'e1', to: 'e2' },
      { from: 'e2', to: 'e3', label: 'ensuite' },
    ],
    strokes: [
      { id: 't1', color: 'red', width: 'medium', points: [10, 400, 60.5, 420, 120, 400] },
      { id: 't2', color: 'neutral', width: 'thin', points: [500, 50, 600, 50], arrow: true },
    ],
  };
}

/** Tracé de `n` points (2 `n` nombres entiers dans les bornes), décalé par `seed`. */
export function strokePoints(n: number, seed = 0): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push((k + seed) % 1000, ((k + seed) * 7) % 1000);
  return out;
}

/** Libellés hostiles : tout ce qui pourrait sortir d'un attribut ou d'un texte XML. */
export const HOSTILE_TEXTS = ['<script>alert(1)</script>', ']]><svg onload="x">', `" onload="alert(1)`, `' onclick='alert(1)`, '&lt;img src=x onerror=alert(1)&gt;', '</text><foreignObject>', 'javascript:alert(1)', '<a href="https://exemple.invalid">x</a>', 'url(https://exemple.invalid/x)'];

/** Un élément de chaque forme par libellé hostile ; les notes portent le libellé sur deux lignes. */
export function hostileWhiteboard(): WhiteboardModel {
  const shapes = ['rect', 'ellipse', 'diamond', 'note', 'text'] as const;
  return {
    schemaVersion: 2,
    kind: 'whiteboard',
    nodes: HOSTILE_TEXTS.flatMap((label, k) => shapes.map((shape, s) => ({ id: `h${k}-${s}`, label: shape === 'note' ? `${label}\n${label}` : label, shape, x: s * 260, y: k * 180 }))),
    edges: HOSTILE_TEXTS.map((label, k) => ({ from: `h${k}-0`, to: `h${k}-1`, label })),
    strokes: [{ id: 't1', color: 'blue', width: 'thick', points: [0, 0, 50, 50] }],
  };
}
