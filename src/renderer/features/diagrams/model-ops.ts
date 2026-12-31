/**
 * Opérations d'édition d'un schéma (chantier SCHEMAS), **pures** : aucun import de React ni de la brique d'affichage. Chaque
 * geste de l'écran (clavier, souris, panneau) passe par ici : il rend un modèle neuf **revalidé par le noyau**
 * (`checkDiagram`), le nœud à sélectionner ensuite et la phrase annoncée au lecteur d'écran ; un geste impossible ne change
 * rien et dit pourquoi. Le modèle reçu n'est jamais modifié.
 */
import { PosError } from '../../../core/contracts/errors';
import { foldText } from '../../../core/domain/text';
import { checkDiagram, DIAGRAM_COLORS, DIAGRAM_LIMITS, DIAGRAM_SHOWN_DATA, diagramVersionOf, displayLabel, isTreeKind, nodeBox, samePerson, SHAPE_NAMES, type DiagramColor, type DiagramEdge, type DiagramModel, type DiagramNode, type DiagramShape, type DiagramShownData } from '../../../core/diagrams';

/** `selection` : plusieurs nœuds à choisir ensuite (D-960) ; `selected` vaut alors `null`. */
export type OpResult = { ok: true; model: DiagramModel; selected: string | null; selection?: readonly string[]; message: string } | { ok: false; message: string };

/** Pas d'un déplacement au clavier (Alt + flèche) ; grand pas avec Maj. */
export const MOVE_STEP = 20;
export const MOVE_BIG_STEP = 100;
export const GAP_X = 80;
export const GAP_Y = 16;

/** Texte simple d'un libellé : caractères de contrôle et sauts de ligne en espaces, espaces réunies, 300 unités au plus (borne du
 * modèle), coupé **entre deux signes** : un caractère hors du plan de base à cheval sur la borne est retiré entier. */
export function cleanLabel(text: string): string {
  const flat = text
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
  let cut = Math.min(flat.length, DIAGRAM_LIMITS.labelChars);
  if (cut < flat.length && /[\uD800-\uDBFF]/.test(flat.charAt(cut - 1))) cut -= 1;
  return flat.slice(0, cut).trim();
}

const q = (text: string) => `« ${displayLabel(text)} »`;
export const refuse = (message: string): OpResult => ({ ok: false, message });

/** Revalide le modèle modifié : la borne ou la règle enfreinte est dite avec la phrase du noyau. */
export function finish(next: DiagramModel, selected: string | null, message: string): OpResult {
  try {
    const checked = checkDiagram({ ...next, schemaVersion: diagramVersionOf(next) });
    // TABLEAU-BLANC (TB-3) : ces opérations ne valent que pour la carte et la procédure ; un tableau blanc n'y entre jamais.
    if (checked.kind === 'whiteboard') return refuse('Opération réservée aux cartes, procédures et organigrammes.');
    return { ok: true, model: checked, selected, message };
  } catch (e) {
    return refuse(PosError.is(e) ? e.message.replace(/^Schéma refusé : /, '') : 'Ce changement n’est pas possible.');
  }
}

export function freeId(used: ReadonlySet<string>, prefix: string): string {
  for (let k = 1; ; k++) if (!used.has(`${prefix}${k}`)) return `${prefix}${k}`;
}

/** Premier identifiant libre de la forme `n1`, `n2`… */
export function newNodeId(model: DiagramModel): string {
  return freeId(new Set(model.nodes.map((n) => n.id)), 'n');
}

const find = (model: DiagramModel, id: string) => model.nodes.find((n) => n.id === id);
const withNode = (model: DiagramModel, id: string, change: (n: DiagramNode) => DiagramNode): DiagramModel => ({ ...model, nodes: model.nodes.map((n) => (n.id === id ? change(n) : n)) });
export const without = <T extends object, K extends keyof T>(value: T, key: K): T => {
  const copy = { ...value };
  delete copy[key];
  return copy;
};

/** Flèche nouvelle : à angle droit quand toutes celles du schéma le sont déjà (D-1175). */
export const newLink = (model: DiagramModel, from: string, to: string, label = ''): DiagramEdge => ({ from, to, ...(label ? { label } : {}), ...(allElbow(model) ? { route: 'elbow' as const } : {}) });
export const allElbow = (model: DiagramModel): boolean => model.edges.length > 0 && model.edges.every((e) => e.route === 'elbow');

/** Place libre à partir de (x, y) : descend tant qu'un nœud occupe déjà l'endroit. */
function freeSpot(model: DiagramModel, x: number, y: number, h: number): { x: number; y: number } {
  let at = y;
  for (let guard = 0; guard <= model.nodes.length; guard++) {
    const hit = model.nodes.find((n) => {
      const b = nodeBox(model, n);
      return Math.abs(b.x - x) < b.w && at < b.y + b.h && at + h > b.y;
    });
    if (!hit) break;
    const b = nodeBox(model, hit);
    at = b.y + b.h + GAP_Y;
  }
  return { x, y: at };
}

/**
 * Ajoute une branche (carte d'idées : enfant du nœud choisi, ou de la première racine) ou une étape (procédure : après le
 * nœud choisi, reliée à lui, dans le même couloir). Schéma vide : le nœud devient le point de départ.
 */
export function addBranch(model: DiagramModel, selectedId: string | null, label: string): OpResult {
  const text = cleanLabel(label);
  const id = newNodeId(model);
  const anchor = (selectedId ? find(model, selectedId) : undefined) ?? (isTreeKind(model.kind) ? model.nodes.find((n) => n.parent === undefined) : model.nodes[model.nodes.length - 1]);
  if (!anchor) {
    const first: DiagramNode = isTreeKind(model.kind) ? { id, label: text, x: 0, y: 0 } : { id, label: text, shape: 'start', x: 0, y: 0 };
    return finish({ ...model, nodes: [first] }, id, `${q(text)} ajouté.`);
  }
  const box = nodeBox(model, anchor);
  if (model.kind === 'orgchart') {
    // À droite de l'équipe déjà en place, sous le responsable.
    const team = model.nodes.filter((n) => n.parent === anchor.id).map((n) => nodeBox(model, n));
    const last = team.reduce<(typeof team)[number] | null>((a, b) => (a && a.x >= b.x ? a : b), null);
    const spot = freeSpot(model, last ? last.x + last.w + GAP_Y : box.x, last ? last.y : box.y + box.h + GAP_X, box.h);
    return finish({ ...model, nodes: [...model.nodes, { id, label: text, x: spot.x, y: spot.y, parent: anchor.id }] }, id, `${q(text)} ajouté sous ${q(anchor.label)}.`);
  }
  if (model.kind === 'mindmap') {
    const spot = freeSpot(model, box.x + box.w + GAP_X, box.y, nodeBox(model, { id, label: text, x: 0, y: 0 }).h);
    const node: DiagramNode = { id, label: text, x: spot.x, y: spot.y, parent: anchor.id };
    return finish({ ...model, nodes: [...model.nodes, node] }, id, `Branche ${q(text)} ajoutée sous ${q(anchor.label)}.`);
  }
  const base: DiagramNode = { id, label: text, shape: 'step', x: 0, y: 0, ...(anchor.lane !== undefined ? { lane: anchor.lane } : {}) };
  const spot = freeSpot(model, box.x + box.w + GAP_X, box.y, nodeBox(model, base).h);
  return finish({ ...model, nodes: [...model.nodes, { ...base, x: spot.x, y: spot.y }], edges: [...model.edges, newLink(model, anchor.id, id)] }, id, `Étape ${q(text)} ajoutée après ${q(anchor.label)}.`);
}

/** Ajoute un nœud libre : sans parent (carte d'idées), sans lien (procédure). */
export function addFree(model: DiagramModel, label: string): OpResult {
  const text = cleanLabel(label);
  const id = newNodeId(model);
  let bottom = 0;
  let left = 0;
  for (const n of model.nodes) {
    const b = nodeBox(model, n);
    bottom = Math.max(bottom, b.y + b.h + 2 * GAP_Y);
    left = Math.min(left, b.x);
  }
  const node: DiagramNode = isTreeKind(model.kind) ? { id, label: text, x: left, y: bottom } : { id, label: text, shape: 'step', x: left, y: bottom };
  return finish({ ...model, nodes: [...model.nodes, node] }, id, `${q(text)} ajouté, sans lien.`);
}

export function renameNode(model: DiagramModel, id: string, label: string): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  const text = cleanLabel(label);
  if (text === node.label) return refuse('Libellé inchangé.');
  return finish(withNode(model, id, (n) => ({ ...n, label: text })), id, `${q(node.label)} renommé en ${q(text)}.`);
}

/** Supprime un nœud ; dans une carte d'idées, ses sous-branches partent avec lui. Les liens qui les touchent sont retirés. */
export function removeNode(model: DiagramModel, id: string): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  const gone = new Set([id]);
  if (model.kind === 'mindmap') {
    // Descendants : passes successives sur la liste (bornées par le nombre de nœuds), sans récursion.
    for (let grew = true; grew; ) {
      grew = false;
      for (const n of model.nodes) {
        if (n.parent !== undefined && gone.has(n.parent) && !gone.has(n.id)) {
          gone.add(n.id);
          grew = true;
        }
      }
    }
  }
  // Organigramme : l'équipe reste, sous le responsable du dessus.
  const team = model.kind === 'orgchart' ? model.nodes.filter((n) => n.parent === id).length : 0;
  const rest = model.nodes.filter((n) => !gone.has(n.id)).map((n) => (n.parent !== id ? n : node.parent === undefined ? without(n, 'parent') : { ...n, parent: node.parent }));
  const next: DiagramModel = { ...model, nodes: rest, edges: model.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)) };
  const extra = gone.size - 1;
  const selected = node.parent !== undefined && !gone.has(node.parent) ? node.parent : (next.nodes[0]?.id ?? null);
  return finish(next, selected, `${q(node.label)} supprimé${extra > 0 ? `, avec ${extra} sous-branche${extra > 1 ? 's' : ''}` : ''}${team > 0 ? ` ; son équipe est rattachée ${node.parent === undefined ? 'en haut de l’organigramme' : 'au responsable du dessus'}` : ''}.`);
}

export function linkNodes(model: DiagramModel, from: string, to: string, label?: string): OpResult {
  const a = find(model, from);
  const b = find(model, to);
  if (!a || !b) return refuse('Forme introuvable.');
  if (from === to) return refuse('Une forme ne se relie pas à elle-même.');
  if (model.edges.some((e) => e.from === from && e.to === to)) return refuse(`${q(a.label)} et ${q(b.label)} sont déjà reliés.`);
  const text = label === undefined ? '' : cleanLabel(label);
  return finish({ ...model, edges: [...model.edges, newLink(model, from, to, text)] }, from, `${q(a.label)} relié à ${q(b.label)}.`);
}

export function unlinkNodes(model: DiagramModel, from: string, to: string): OpResult {
  if (!model.edges.some((e) => e.from === from && e.to === to)) return refuse('Aucun lien entre ces deux formes.');
  const a = find(model, from);
  const b = find(model, to);
  return finish({ ...model, edges: model.edges.filter((e) => !(e.from === from && e.to === to)) }, from, `Lien retiré entre ${q(a?.label ?? '')} et ${q(b?.label ?? '')}.`);
}

export function setLinkLabel(model: DiagramModel, from: string, to: string, label: string): OpResult {
  if (!model.edges.some((e) => e.from === from && e.to === to)) return refuse('Aucun lien entre ces deux formes.');
  const text = cleanLabel(label);
  return finish({ ...model, edges: model.edges.map((e) => (e.from === from && e.to === to ? (text ? { ...e, label: text } : without(e, 'label')) : e)) }, from, text ? `Libellé du lien : ${q(text)}.` : 'Libellé du lien retiré.');
}

/** Sens de la disposition : une rangée, de haut en bas (D-961), ou plusieurs rangées quand une seule serait trop longue (D-1423). */
export type LayoutWay = 'across' | 'down' | 'rows';

/** Schéma disposé automatiquement ; les flèches passées à angle droit pour contourner une étape sont annoncées (D-1276). */
export function arranged(before: DiagramModel, { model, rows: count }: { model: DiagramModel; rows: number }, way: LayoutWay, selection: readonly string[]): OpResult {
  const bent = model.edges.filter((e) => e.route === 'elbow').length - before.edges.filter((e) => e.route === 'elbow').length;
  const rows = count > 1;
  const around = bent > 0 ? ` ${bent > 1 ? `${bent} flèches passent` : 'Une flèche passe'} à angle droit pour ${rows ? 'changer de rangée ou ' : ''}contourner une étape.` : '';
  const words = way === 'down' || before.kind === 'orgchart' ? 'de haut en bas' : rows ? 'sur plusieurs rangées qui se lisent de gauche à droite' : way === 'rows' ? 'de gauche à droite : une seule rangée suffit' : 'de gauche à droite';
  return { ok: true, model, selected: null, selection, message: `Schéma disposé automatiquement, ${words}.${around}` };
}

const routed = (e: DiagramEdge, elbow: boolean): DiagramEdge => (elbow ? { ...e, route: 'elbow' } : without(e, 'route'));
/** Tracé d'une flèche : à angle droit, ou droit (D-1175). La flèche reste choisie. */
export function setLinkRoute(model: DiagramModel, from: string, to: string, elbow: boolean): OpResult {
  if (!model.edges.some((e) => e.from === from && e.to === to)) return refuse('Aucun lien entre ces deux formes.');
  return finish({ ...model, edges: model.edges.map((e) => (e.from === from && e.to === to ? routed(e, elbow) : e)) }, null, elbow ? 'Flèche à angle droit.' : 'Flèche droite.');
}

/** Tracé de toutes les flèches du schéma ; le choix des formes ne change pas. */
export function setAllRoutes(model: DiagramModel, elbow: boolean, selection: readonly string[]): OpResult {
  if (model.edges.length === 0) return refuse('Ce schéma n’a pas encore de flèche.');
  const r = finish({ ...model, edges: model.edges.map((e) => routed(e, elbow)) }, null, elbow ? 'Toutes les flèches sont à angle droit ; les prochaines le seront aussi.' : 'Toutes les flèches sont droites.');
  return r.ok ? { ...r, selection } : r;
}

const clamp = (v: number) => Math.max(-DIAGRAM_LIMITS.coord, Math.min(DIAGRAM_LIMITS.coord, Math.round(v)));

/** Pose un nœud à une position (fin d'un glisser, disposition) : bornée aux limites du modèle. */
export function placeNode(model: DiagramModel, id: string, x: number, y: number): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  if (!Number.isFinite(x) || !Number.isFinite(y)) return refuse('Position non valide.');
  return finish(withNode(model, id, (n) => ({ ...n, x: clamp(x), y: clamp(y) })), id, `${q(node.label)} déplacé.`);
}

/** Déplace un nœud d'un pas (clavier). */
export function moveNode(model: DiagramModel, id: string, dx: number, dy: number): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  const where = dx > 0 ? 'vers la droite' : dx < 0 ? 'vers la gauche' : dy > 0 ? 'vers le bas' : 'vers le haut';
  const r = placeNode(model, id, node.x + dx, node.y + dy);
  return r.ok ? { ...r, message: `${q(node.label)} déplacé ${where}.` } : r;
}

export function setNodeColor(model: DiagramModel, id: string, color: DiagramColor | null): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  if (color !== null && !(DIAGRAM_COLORS as readonly string[]).includes(color)) return refuse('Couleur inconnue.');
  return finish(withNode(model, id, (n) => (color === null ? without(n, 'color') : { ...n, color })), id, `Couleur de ${q(node.label)} changée.`);
}

export const SHAPE_LABELS = SHAPE_NAMES;

export function setNodeShape(model: DiagramModel, id: string, shape: DiagramShape): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  if (model.kind !== 'procedure') return refuse('Les formes (début, étape, décision, document…) sont réservées à la procédure.');
  // La taille reprise d'un fichier Visio vaut pour sa forme d'origine.
  return finish(withNode(model, id, (n) => ({ ...without(without(n, 'w'), 'h'), shape })), id, `${q(node.label)} : ${SHAPE_LABELS[shape].toLowerCase()}.`);
}

/** Organigramme : fonction d'une personne. */
export function setNodeDetail(model: DiagramModel, id: string, detail: string): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  const text = cleanLabel(detail);
  return finish(withNode(model, id, (n) => (text === '' ? without(n, 'detail') : { ...n, detail: text })), id, text === '' ? `Fonction de ${q(node.label)} retirée.` : `Fonction de ${q(node.label)} : ${q(text)}.`);
}

/** Organigramme : responsable d'une personne ; `null` : en haut. Une boucle est refusée par le noyau. */
export function setNodeParent(model: DiagramModel, id: string, parentId: string | null): OpResult {
  const node = find(model, id);
  const parent = parentId === null ? null : find(model, parentId);
  if (!node || parent === undefined) return refuse('Forme introuvable.');
  if (model.kind !== 'orgchart') return refuse('Le responsable se choisit dans un organigramme.');
  return finish(withNode(model, id, (n) => (parent === null ? without(n, 'parent') : { ...n, parent: parent.id })), id, parent ? `${q(node.label)} dépend maintenant de ${q(parent.label)}.` : `${q(node.label)} est en haut de l’organigramme.`);
}

/** Ajoute une personne de la liste sous la personne choisie ; un nom déjà présent n'est pas ajouté deux fois. */
export function addPerson(model: DiagramModel, selectedId: string | null, name: string): OpResult {
  if (model.nodes.some((n) => samePerson(n.label, name))) return refuse(`${q(name)} est déjà dans l’organigramme.`);
  return addBranch(model, selectedId, name);
}

/** Données des tâches reliées à montrer sur le dessin (D-723), dans l'ordre du produit ; aucune : le champ disparaît. */
export function setShownData(model: DiagramModel, key: DiagramShownData, on: boolean, selected: string | null): OpResult {
  const wanted = DIAGRAM_SHOWN_DATA.filter((k) => (k === key ? on : (model.show?.includes(k) ?? false)));
  return finish(wanted.length === 0 ? without(model, 'show') : { ...model, show: wanted }, selected, on ? 'Donnée affichée sous les formes reliées à une tâche.' : 'Donnée retirée du dessin.');
}

export function setNodeLane(model: DiagramModel, id: string, laneId: string | null): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  if (laneId !== null && !(model.lanes ?? []).some((l) => l.id === laneId)) return refuse('Couloir introuvable.');
  const lane = (model.lanes ?? []).find((l) => l.id === laneId);
  return finish(withNode(model, id, (n) => (laneId === null ? without(n, 'lane') : { ...n, lane: laneId })), id, lane ? `${q(node.label)} placé dans le couloir ${q(lane.label)}.` : `${q(node.label)} sorti de son couloir.`);
}

/** Relie la branche à une tâche existante (seul l'identifiant est rangé), ou la délie (`null`). */
export function setNodeItem(model: DiagramModel, id: string, itemId: string | null): OpResult {
  const node = find(model, id);
  if (!node) return refuse('Forme introuvable.');
  const r = finish(withNode(model, id, (n) => (itemId === null ? without(n, 'itemId') : { ...n, itemId })), id, itemId === null ? `${q(node.label)} n’est plus relié à une tâche.` : `${q(node.label)} relié à une tâche.`);
  return r.ok ? r : refuse('Cette tâche ne peut pas être reliée (identifiant de tâche non valide).');
}

/** Deux couloirs du même nom ne se distinguent ni dans le plan ni dans la liste des acteurs. */
const laneTaken = (model: DiagramModel, text: string, except?: string): boolean => (model.lanes ?? []).some((l) => l.id !== except && foldText(l.label) === foldText(text));
const laneRefused = (text: string) => refuse(`Un couloir ${q(text)} existe déjà. Donnez un autre nom.`);

export function addLane(model: DiagramModel, label: string): OpResult {
  if (model.kind !== 'procedure') return refuse('Une carte d’idées n’a pas de couloir.');
  const text = cleanLabel(label);
  const lanes = model.lanes ?? [];
  if (laneTaken(model, text)) return laneRefused(text);
  const id = freeId(new Set(lanes.map((l) => l.id)), 'l');
  return finish({ ...model, lanes: [...lanes, { id, label: text }] }, null, `Couloir ${q(text)} ajouté.`);
}

export function renameLane(model: DiagramModel, laneId: string, label: string): OpResult {
  const lane = (model.lanes ?? []).find((l) => l.id === laneId);
  if (!lane) return refuse('Couloir introuvable.');
  const text = cleanLabel(label);
  if (laneTaken(model, text, laneId)) return laneRefused(text);
  return finish({ ...model, lanes: (model.lanes ?? []).map((l) => (l.id === laneId ? { ...l, label: text } : l)) }, null, `Couloir ${q(lane.label)} renommé en ${q(text)}.`);
}

/** Retire un couloir ; ses étapes restent, sans couloir. */
export function removeLane(model: DiagramModel, laneId: string): OpResult {
  const lane = (model.lanes ?? []).find((l) => l.id === laneId);
  if (!lane) return refuse('Couloir introuvable.');
  const count = model.nodes.filter((n) => n.lane === laneId).length;
  const next: DiagramModel = { ...model, lanes: (model.lanes ?? []).filter((l) => l.id !== laneId), nodes: model.nodes.map((n) => (n.lane === laneId ? without(n, 'lane') : n)) };
  return finish(next, null, `Couloir ${q(lane.label)} retiré${count > 0 ? ` ; ses ${count} étape${count > 1 ? 's' : ''} reste${count > 1 ? 'nt' : ''}, sans couloir` : ''}.`);
}
