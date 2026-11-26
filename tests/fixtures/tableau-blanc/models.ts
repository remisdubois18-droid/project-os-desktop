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

/** Nombre de notes à lignes de 13 signes du pire cas : le plus grand qui laisse le fichier sous 4 Mio (mesuré : 4 194 292 octets). */
export const WORST_CASE_WIDE_NOTES = 1468;

/**
 * Pire cas de taille du SVG trouvé aux bornes du modèle (relance 1, m1), fichier admis (4 Mio au plus une fois écrit) :
 * - 2 000 notes hautes de 2 000 (123 lignes dessinées chacune), remplies de « & » (un octet rangé, cinq octets écrits) ;
 *   `wide` notes ont des lignes de 13 signes (1 599 signes), les autres des lignes de 12 signes (1 476 signes) : toutes
 *   remplissent leurs 123 lignes, et le fichier arrive juste sous 4 Mio ;
 * - 10 000 flèches à libellé de deux lignes pleines (56 « & »), entre trois notes d'un coin et les autres ;
 * - un tracé posé au coin opposé, pour que toutes les coordonnées écrites soient longues.
 * Les tracés (100 000 points) et les pastilles de tâche rendent moins d'octets écrits par octet rangé que le texte d'une
 * note : ils n'entrent pas dans ce cas (mesures au journal de la fiche).
 */
export function worstCaseSvgWhiteboard(wide = WORST_CASE_WIDE_NOTES): WhiteboardModel {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';
  const id = (k: number) => (k < 64 ? alphabet[k]! : alphabet[Math.floor(k / 64) - 1]! + alphabet[k % 64]!);
  const nodes: WhiteboardModel['nodes'] = [];
  for (let k = 0; k < 2000; k++) {
    const near = k < 3;
    const signsPerLine = k < wide ? 13 : 12;
    nodes.push({ id: id(k), label: '&'.repeat(123 * signsPerLine), shape: 'note', x: near ? 11111.11 : 99999.99, y: near ? 11111.11 : 99999.99, w: 20 + 7 * signsPerLine, h: 2000 });
  }
  const edges: WhiteboardModel['edges'] = [];
  for (let k = 0; k < 10_000; k++) {
    const near = id(k % 3);
    const far = id(3 + (Math.floor(k / 6) % 1997));
    edges.push(Math.floor(k / 3) % 2 === 0 ? { from: near, to: far, label: '&'.repeat(56) } : { from: far, to: near, label: '&'.repeat(56) });
  }
  return { schemaVersion: 2, kind: 'whiteboard', nodes, edges, strokes: [{ id: '---', color: 'red', width: 'thin', points: [-100000, -100000, -99999.9, -99999.9] }] };
}
