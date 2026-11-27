/**
 * Ishikawa dessinée (ANALYSES-DESSIN, étape AD-2 ; D-264 question 1) — aide pure. `IshikawaData` (`model.ts`) devient une
 * **carte d'idées (`mindmap`) existante** du chantier SCHEMAS : aucune sorte nouvelle, aucun SVG écrit ici. Le dessin est une
 * **vue calculée** des mêmes données : rien n'est rangé, rien ne change dans l'analyse.
 *
 * - L'effet est la racine, à droite ; les familles sont posées en alternance au-dessus et au-dessous de l'axe ; les causes sont
 *   les enfants de leur famille, empilées en s'éloignant de l'axe.
 * - Chaque texte passe par `drawingLabel` (même règle que `cleanLabel`, « … » si raccourci).
 * - Le modèle passe par `checkDiagram` ; seule la **copie validée** est dessinée (`diagramSvg`) et mise en plan (`diagramOutline`).
 * Limite : pas d'arête centrale au trait près ; chaque famille est reliée directement à l'effet.
 */
import { checkDiagram, DIAGRAM_SCHEMA_VERSION, type DiagramModel } from '../diagrams/model';
import { diagramOutline } from '../diagrams/outline';
import { diagramSvg } from '../diagrams/svg-writer';
import { drawingLabel, drawingLabelShortened } from './drawing-label';
import type { IshikawaData } from './model';

export const ISHIKAWA_EFFECT_ID = 'effet';
/** Écart entre deux colonnes de familles ; écart de l'axe ; pas entre deux causes ; retrait d'une cause sous sa famille. */
const COLUMN = 240;
const AXIS_GAP = 60;
const FAMILY_H = 48;
const CAUSE_STEP = 56;
const CAUSE_INDENT = 20;
const EFFECT = { w: 220, h: 96 };
const EFFECT_GAP = 40;

type Node = DiagramModel['nodes'][number];

/** Modèle non encore validé, et vrai si un texte au moins a été raccourci. */
export function ishikawaModel(data: IshikawaData): { model: DiagramModel; shortened: boolean } {
  let shortened = drawingLabelShortened(data.effect);
  const columns = Math.ceil(data.families.length / 2);
  const nodes: Node[] = [{ id: ISHIKAWA_EFFECT_ID, label: drawingLabel(data.effect), x: columns * COLUMN + EFFECT_GAP, y: -EFFECT.h / 2, w: EFFECT.w, h: EFFECT.h, color: 'red' }];
  data.families.forEach((family, i) => {
    const above = i % 2 === 0;
    const x = Math.floor(i / 2) * COLUMN;
    const y = above ? -AXIS_GAP - FAMILY_H : AXIS_GAP;
    const id = `f${i + 1}`;
    if (drawingLabelShortened(family.label)) shortened = true;
    nodes.push({ id, label: drawingLabel(family.label), x, y, parent: ISHIKAWA_EFFECT_ID, color: 'blue' });
    family.causes.forEach((cause, k) => {
      if (drawingLabelShortened(cause)) shortened = true;
      nodes.push({ id: `${id}c${k + 1}`, label: drawingLabel(cause), x: x + CAUSE_INDENT, y: above ? y - (k + 1) * CAUSE_STEP : y + (k + 1) * CAUSE_STEP, parent: id });
    });
  });
  return { model: { schemaVersion: DIAGRAM_SCHEMA_VERSION, kind: 'mindmap', nodes, edges: [] }, shortened };
}

export interface IshikawaDrawing {
  svg: string;
  width: number;
  height: number;
  /** Plan textuel (affiché sous l'image). */
  outline: string;
  /** Vrai si un texte est raccourci dans le dessin (l'écran dit « texte complet dans le tableau »). */
  shortened: boolean;
}

/** Dessin de l'Ishikawa par le chemin du noyau : modèle validé, puis SVG et plan de la copie validée. */
export function ishikawaDrawing(data: IshikawaData, title: string): IshikawaDrawing {
  const { model, shortened } = ishikawaModel(data);
  const checked = checkDiagram(model);
  if (checked.kind !== 'mindmap') throw new Error('Ishikawa : le dessin attend une carte d’idées.');
  const drawn = diagramSvg(checked, { title });
  return { svg: drawn.svg, width: drawn.width, height: drawn.height, outline: diagramOutline(checked), shortened };
}
