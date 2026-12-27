/**
 * Schéma proposé par l'IA (D-721) : carte d'idées, procédure ou organigramme. La réponse ne donne que des textes et des liens ; les identifiants
 * sont refaits ici et les places calculées par l'écran (`layoutDiagram`). Le résultat passe par `checkDiagram`, comme tout schéma.
 */
import { checkDiagram, DIAGRAM_LIMITS, diagramVersionOf, type DiagramKind, type DiagramModel, type DiagramNode, type DiagramShape } from '../../diagrams';
import { plural } from '../../domain/text';
import { listOf, plain, PROPOSE_SYSTEM_COMMON, proposeText, replyObject, said, sizeFor, textsOf } from './common';

export const DIAGRAM_NODES_MAX = 150;
const EDGES_MAX = 400;

const SHAPES: ReadonlyMap<string, DiagramShape> = new Map([
  ['debut', 'start'], ['etape', 'step'], ['decision', 'decision'], ['fin', 'end'], ['document', 'document'], ['donnees', 'data'], ['base', 'database'],
  ['sous-processus', 'subprocess'], ['manuel', 'manual'], ['attente', 'delay'], ['renvoi', 'reference'], ['commentaire', 'note'],
]);

const FORMS: Readonly<Record<DiagramKind, string>> = {
  mindmap:
    'Tu dessines une carte d’idées. Forme attendue : {"titre": "…", "elements": [{"id": "1", "texte": "idée centrale", "dans": null}, {"id": "2", "texte": "branche", "dans": "1"}]}. ' +
    'Une seule idée centrale, sans « dans » ; toutes les autres citent l’élément dont elles partent. Des textes de quelques mots.',
  procedure:
    'Tu dessines une procédure. Forme attendue : {"titre": "…", "couloirs": [{"id": "a", "nom": "Accueil"}], "elements": [{"id": "1", "texte": "Demande reçue", "forme": "debut", "couloir": "a"}], "liens": [{"de": "1", "vers": "2", "texte": "Oui"}]}. ' +
    '« forme » vaut debut, etape, decision, fin, document, donnees, base, sous-processus, manuel, attente, renvoi ou commentaire. ' +
    'Un couloir par acteur, seulement s’il y en a plusieurs. Une décision pose une question, et chaque lien qui en sort porte sa réponse. Un seul début, au moins une fin.',
  orgchart:
    'Tu dessines un organigramme. Forme attendue : {"titre": "…", "elements": [{"id": "1", "texte": "personne ou poste", "fonction": "Direction", "dans": null}, {"id": "2", "texte": "…", "fonction": "…", "dans": "1"}]}. ' +
    '« dans » cite le responsable direct. N’invente aucun nom de personne : sans nom donné, écris le poste dans « texte » et laisse « fonction » vide.',
};

export function buildDiagramRequest(p: { need: string; kind: DiagramKind; token: string; maxTokens: number }): { system: string; text: string } {
  return {
    system: `${PROPOSE_SYSTEM_COMMON}${FORMS[p.kind]}`,
    text: proposeText([`Propose ${sizeFor(p.maxTokens, 20, 40, 60)} éléments au plus.`], p.need, p.token),
  };
}

export interface ProposedDiagram {
  title: string;
  /** Sans place : tous les éléments sont à l'origine, l'écran les range. */
  content: DiagramModel;
  warnings: string[];
}

const LABEL = DIAGRAM_LIMITS.labelChars;

/** `null` : la réponse ne porte aucun élément lisible. */
export function readDiagramReply(raw: string, kind: DiagramKind): ProposedDiagram | null {
  const reply = replyObject(raw);
  if (!reply) return null;
  const warnings: string[] = [];
  const isTree = kind !== 'procedure';
  const lanes = new Map<string, { id: string; label: string }>();
  if (!isTree) {
    const told = listOf(reply['couloirs'], DIAGRAM_LIMITS.lanes);
    if (told.over > 0) warnings.push(`${plural(told.over, 'couloir de trop n’est pas repris', 'couloirs de trop ne sont pas repris')} : leurs éléments sont sans couloir.`);
    for (const row of told.rows) {
      const [id, label] = [said(row['id'], 60), said(row['nom'], LABEL)];
      if (id && label && !lanes.has(id)) lanes.set(id, { id: `c${lanes.size + 1}`, label });
    }
  }
  const list = listOf(reply['elements'], DIAGRAM_NODES_MAX);
  const idOf = new Map<string, string>();
  const nodes: { node: DiagramNode; parent: string }[] = [];
  let silent = 0;
  for (const row of list.rows) {
    const label = said(row['texte'], LABEL);
    if (!label) {
      silent += 1;
      continue;
    }
    const id = `n${nodes.length + 1}`;
    const told = said(row['id'], 60);
    if (told && !idOf.has(told)) idOf.set(told, id);
    const node: DiagramNode = { id, label, x: 0, y: 0 };
    if (kind === 'procedure') {
      node.shape = SHAPES.get(plain(said(row['forme'], 40))) ?? 'step';
      const lane = lanes.get(said(row['couloir'], 60));
      if (lane) node.lane = lane.id;
    }
    const detail = kind === 'orgchart' ? said(row['fonction'], LABEL) : '';
    if (detail) node.detail = detail;
    nodes.push({ node, parent: isTree ? said(row['dans'], 60) : '' });
  }
  if (nodes.length === 0) return null;

  let unlinked = 0;
  const edges: DiagramModel['edges'] = [];
  if (isTree) {
    const parentOf = new Map<string, string>();
    const root = nodes[0]!.node.id;
    for (const { node, parent } of nodes) {
      const wanted = parent ? idOf.get(parent) : undefined;
      // Un parent absent, soi-même ou l'un de ses propres descendants : la carte d'idées raccroche au centre, l'organigramme laisse en tête.
      let loops = wanted === undefined;
      for (let at = wanted; at !== undefined && !loops; at = parentOf.get(at)) loops = at === node.id;
      if (parent && loops) unlinked += 1;
      const kept = loops ? undefined : wanted;
      if (kept !== undefined) parentOf.set(node.id, kept);
    }
    // Une seule idée centrale : les autres têtes partent de la première tête.
    if (kind === 'mindmap') {
      let top = root;
      while (parentOf.has(top)) top = parentOf.get(top)!;
      for (const { node } of nodes) if (node.id !== top && !parentOf.has(node.id)) parentOf.set(node.id, top);
    }
    for (const { node } of nodes) {
      const p = parentOf.get(node.id);
      if (p !== undefined) node.parent = p;
    }
  } else {
    const links = listOf(reply['liens'], EDGES_MAX);
    unlinked += links.over;
    const seen = new Set<string>();
    for (const row of links.rows) {
      const from = idOf.get(textsOf(row['de'], 1, 60)[0] ?? '');
      const to = idOf.get(textsOf(row['vers'], 1, 60)[0] ?? '');
      const pair = `${from} ${to}`;
      if (from === undefined || to === undefined || from === to || seen.has(pair)) {
        unlinked += 1;
        continue;
      }
      seen.add(pair);
      const label = said(row['texte'], LABEL);
      edges.push({ from, to, ...(label ? { label } : {}) });
    }
  }
  const usedLanes = new Set(nodes.map(({ node }) => node.lane));
  const keptLanes = [...lanes.values()].filter((l) => usedLanes.has(l.id));
  const bare = { kind, nodes: nodes.map(({ node }) => node), edges, ...(keptLanes.length > 0 ? { lanes: keptLanes } : {}) };
  if (list.over > 0) warnings.push(`${plural(list.over, 'élément de trop n’est pas repris', 'éléments de trop ne sont pas repris')} : un schéma proposé en a ${DIAGRAM_NODES_MAX} au plus.`);
  if (silent > 0) warnings.push(`${plural(silent, 'élément sans texte n’est pas repris', 'éléments sans texte ne sont pas repris')}.`);
  if (unlinked > 0) warnings.push(`${plural(unlinked, 'lien impossible n’est pas repris', 'liens impossibles ne sont pas repris')}.`);
  return { title: said(reply['titre'], 200), content: checkDiagram({ schemaVersion: diagramVersionOf(bare), ...bare }) as DiagramModel, warnings };
}
