/** Points de départ d'un tableau blanc (D-592) : des sections titrées, à changer librement. Neutres : aucune méthode n'est imposée. */
import type { DiagramColor } from './model-rules';
import { checkWhiteboard, emptyWhiteboard, WHITEBOARD_KIND, WHITEBOARD_SECTIONS_SCHEMA_VERSION, type WhiteboardModel } from './whiteboard-model';

type Cell = readonly [title: string, color: DiagramColor];
interface Layout {
  key: string;
  label: string;
  hint: string;
  /** Lignes de sections ; vide : tableau blanc vide. */
  rows: readonly (readonly Cell[])[];
}

const [W, H, GAP] = [420, 320, 32];

export const WHITEBOARD_TEMPLATES: readonly Layout[] = [
  { key: 'empty', label: 'Vide', hint: 'rien n’est posé', rows: [] },
  { key: 'ideas', label: 'Idées', hint: 'noter, regrouper, choisir', rows: [[['Idées', 'yellow'], ['Regroupements', 'blue'], ['À retenir', 'green']]] },
  { key: 'review', label: 'Retour d’expérience', hint: 'ce qui a marché, ce qu’on change', rows: [[['Ce qui a bien marché', 'green'], ['Ce qui a gêné', 'orange']], [['À changer', 'blue'], ['Qui fait quoi', 'purple']]] },
  { key: 'choice', label: 'Pour et contre', hint: 'comparer avant de décider', rows: [[['Pour', 'green'], ['Contre', 'orange']], [['Questions ouvertes', 'neutral'], ['Notre choix', 'blue']]] },
  { key: 'effort', label: 'Effort et effet', hint: 'savoir par quoi commencer', rows: [[['Grand effet, peu d’effort', 'green'], ['Grand effet, beaucoup d’effort', 'blue']], [['Petit effet, peu d’effort', 'yellow'], ['Petit effet, beaucoup d’effort', 'neutral']]] },
];

export function whiteboardFromTemplate(key: string): WhiteboardModel {
  const rows = WHITEBOARD_TEMPLATES.find((t) => t.key === key)?.rows ?? [];
  if (rows.length === 0) return emptyWhiteboard();
  const sections = rows.flatMap((row, y) => row.map(([label, color], x) => ({ label, color, x: x * (W + GAP), y: y * (H + GAP), w: W, h: H }))).map((s, k) => ({ id: `z${k + 1}`, ...s }));
  return checkWhiteboard({ schemaVersion: WHITEBOARD_SECTIONS_SCHEMA_VERSION, kind: WHITEBOARD_KIND, nodes: [], edges: [], strokes: [], sections });
}
