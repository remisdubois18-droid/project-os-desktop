/**
 * « Garder comme schéma » (D-746) : le réseau montré devient un schéma du projet, chaque case reliée à sa tâche. C'est une copie du jour : les
 * enchaînements ajoutés ensuite n'y paraissent pas, mais le statut, le responsable et l'échéance affichés suivent la tâche.
 */
import { DIAGRAM_LIMITS, diagramVersionOf, type DiagramModel } from '../../../../core/diagrams';
import { formatDateFr } from '../../../../core/domain/dates';
import { typesWithTrait } from '../../../../core/domain/method-model';
import { cutText } from '../../../../core/domain/text';
import { call } from '../../../api/client';
import { requestOpenDiagram } from '../../../components/diagram/open-request';
import type { ProjectContext } from '../../types';
import { placeNetwork } from './network-drawing';
import { KEEP_NOTHING, keepTooMany, keptTitle } from './network-messages';
import { buildNetwork, type Network, type NetworkInput } from './network-model';

const BOX = { w: 230, h: 72 };
/** Place prise par une case : le statut, le responsable et l'échéance s'écrivent dessous. */
const TAKEN = { w: BOX.w, h: 116 };

/** Texte sur une ligne, à la longueur qu'un schéma accepte. */
const oneLine = (text: string): string => cutText(text.replace(/[\p{Cc}\u2028\u2029]+/gu, ' '), DIAGRAM_LIMITS.labelChars);

export function networkDiagram(network: Network): DiagramModel {
  const layout = placeNetwork(network, TAKEN);
  const far = Math.max(layout.width, layout.height, 1);
  // Un réseau démesuré est réduit en entier, cases comprises : elles ne se couvrent pas.
  const ratio = Math.min(1, DIAGRAM_LIMITS.coord / far);
  const names = new Map(network.boxes.map((b, i) => [b.id, `t${i + 1}`]));
  const model: Omit<DiagramModel, 'schemaVersion'> = {
    kind: 'procedure',
    show: ['state', 'assignee', 'due'],
    nodes: network.boxes.map((b) => {
      const at = layout.spots.get(b.id)!;
      return { id: names.get(b.id)!, label: oneLine(b.title), shape: 'step', ...(b.critical ? { color: 'orange' as const } : {}), x: Math.trunc(at.x * ratio), y: Math.trunc(at.y * ratio), w: Math.trunc(BOX.w * ratio), h: Math.trunc(BOX.h * ratio), itemId: b.id };
    }),
    edges: network.links.map((l) => ({ from: names.get(l.from)!, to: names.get(l.to)!, ...(l.label ? { label: l.label } : {}) })),
  };
  return { schemaVersion: diagramVersionOf(model), ...model };
}

/** Crée le schéma et l'ouvre dans « Schémas » ; rend la phrase d'un refus, ou `null`. */
export async function keepNetwork(ctx: ProjectContext, input: NetworkInput, today: string): Promise<string | null> {
  const network = buildNetwork(input);
  if (network.boxes.length === 0) return KEEP_NOTHING;
  if (network.boxes.length > DIAGRAM_LIMITS.nodes) return keepTooMany(DIAGRAM_LIMITS.nodes);
  const projectId = ctx.project.id;
  const created = await call('documents.createDiagram', { projectId, typeKey: typesWithTrait(ctx.method.definition, 'document')[0]!.key, title: keptTitle(formatDateFr(today)), content: networkDiagram(network) });
  requestOpenDiagram(projectId, created.item.id);
  ctx.showTab('diagrams');
  return null;
}
