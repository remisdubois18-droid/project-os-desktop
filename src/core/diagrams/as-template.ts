/**
 * Un schéma gardé comme modèle (D-687) : son dessin seul. Les liens vers les tâches et les votes appartiennent au projet d'où il vient ;
 * ils ne passent ni dans le modèle, ni de là dans un autre projet.
 */
import { checkDiagram, encodeDiagram, type AnyDiagramModel } from './model';
import { DIAGRAM_LIMITS } from './model-rules';
import { PosError } from '../contracts/errors';
import { whiteboardVersionOf } from './whiteboard-model';

export const DIAGRAM_TEMPLATE_TITLE_MAX = 200;
/** Plus court qu'un schéma de projet : un modèle voyage d'un seul tenant dans l'équipe. */
export const DIAGRAM_TEMPLATE_MAX_BYTES = DIAGRAM_LIMITS.maxBytes / 2;

export function asDiagramTemplate(value: unknown): AnyDiagramModel {
  const model = checkDiagram(value);
  if (model.kind !== 'whiteboard') return checkDiagram({ ...model, nodes: model.nodes.map(({ itemId: _task, ...n }) => n) });
  const nodes = model.nodes.map(({ itemId: _task, votes: _votes, ...n }) => n);
  return checkDiagram({ ...model, nodes, schemaVersion: whiteboardVersionOf({ ...model, nodes }) });
}

/** Modèle prêt à ranger : texte JSON, dans l'ordre du format. */
export function encodeDiagramTemplate(value: unknown): { model: AnyDiagramModel; text: string } {
  const { model, bytes } = encodeDiagram(asDiagramTemplate(value));
  if (bytes.byteLength > DIAGRAM_TEMPLATE_MAX_BYTES) throw new PosError('VALIDATION', `Ce schéma est trop lourd pour un modèle (${DIAGRAM_TEMPLATE_MAX_BYTES / 1024 / 1024} Mio au plus). ${model.kind === 'whiteboard' ? 'Retirez des images ou des tracés' : 'Retirez des éléments'}, puis recommencez.`);
  return { model, text: new TextDecoder().decode(bytes) };
}
