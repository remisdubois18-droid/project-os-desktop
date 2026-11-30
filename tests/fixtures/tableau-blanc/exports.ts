/**
 * Modèles d'essai de TB-6 (exports du tableau blanc sur le produit assemblé). Le pire cas de taille (34 Mio de SVG) n'est
 * pas recopié : il est repris de `models.ts` (`worstCaseSvgWhiteboard`), construction de `tableau-blanc-r1-taille`.
 */
import type { WhiteboardModel } from '../../../src/core/diagrams/whiteboard-model';

/** Lignes des notes du tableau blanc d'export : chacune doit paraître au moins deux fois dans le PDF (figure, puis plan). */
export const EXPORT_NOTE_LINES = ['Appeler la structure', 'avant jeudi', 'Relire le devis', 'Commander les chaises'] as const;

/**
 * Tableau blanc d'export : deux notes (dont une sur deux lignes, une sur deux lignes colorée), une forme, un texte, une
 * flèche à libellé entre deux éléments, deux tracés au crayon (dont un fléché). Assez de chemins pour le PDF (`paths > 10`).
 */
export function exportWhiteboard(): WhiteboardModel {
  return {
    schemaVersion: 2,
    kind: 'whiteboard',
    nodes: [
      { id: 'n1', label: `${EXPORT_NOTE_LINES[0]}\n${EXPORT_NOTE_LINES[1]}`, shape: 'note', x: 0, y: 0 },
      { id: 'n2', label: `${EXPORT_NOTE_LINES[2]}\n${EXPORT_NOTE_LINES[3]}`, shape: 'note', color: 'green', x: 320, y: 0 },
      { id: 'e1', label: 'Salle des fêtes', shape: 'rect', color: 'blue', x: 0, y: 220 },
      { id: 'e2', label: 'Atelier de quartier', shape: 'text', x: 0, y: -80 },
    ],
    edges: [{ from: 'n1', to: 'n2', label: 'ensuite' }],
    strokes: [
      { id: 's1', color: 'red', width: 'medium', points: [40, 380, 90, 400, 150, 380, 210, 420, 270, 390] },
      { id: 's2', color: 'neutral', width: 'thin', points: [320, 260, 460, 300], arrow: true },
    ],
  };
}

/** Écart entre les deux notes éloignées : le dessin dépasse alors `DIAGRAM_PNG_LIMITS.maxSide` (16 384 points) de côté. */
export const FAR_APART = 17_000;

/** Tableau blanc de quelques éléments dont le dessin dépasse 16 384 points de côté : deux notes éloignées, une flèche. */
export function farApartWhiteboard(): WhiteboardModel {
  return {
    schemaVersion: 2,
    kind: 'whiteboard',
    nodes: [
      { id: 'n1', label: 'Côté ouest', shape: 'note', x: 0, y: 0 },
      { id: 'n2', label: 'Côté est', shape: 'note', color: 'purple', x: FAR_APART, y: 0 },
    ],
    edges: [{ from: 'n1', to: 'n2' }],
    strokes: [],
  };
}
