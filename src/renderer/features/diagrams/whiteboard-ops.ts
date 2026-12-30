/**
 * Opérations d'édition d'un tableau blanc (chantier TABLEAU-BLANC, étape TB-4), **pures** : aucun import de React ni de la
 * brique d'affichage. Même contrat que les opérations des schémas (`model-ops.ts`) : chaque geste rend un modèle neuf
 * **revalidé par le noyau** (`checkWhiteboard`), l'élément à sélectionner ensuite et la phrase annoncée au lecteur d'écran ;
 * un geste impossible ne change rien et dit pourquoi, avec la phrase du noyau. Le modèle reçu n'est jamais modifié.
 *
 * Mémoire : `checkWhiteboard` rend une copie neuve ; elle sert **à valider seulement**. L'opération rend `next`, copie
 * superficielle où les éléments, flèches et tracés non touchés restent les mêmes objets : la pile d'annulation partage les
 * listes de points entre ses états (essai `tableau-blanc-4-annulation`).
 *
 * Identifiants : l'appelant donne l'identifiant d'un élément ou d'un tracé nouveau ; le noyau refuse un identifiant en
 * double ou déjà porté (éléments et tracés partagent l'espace des identifiants). L'éditeur le tire de `newWhiteboardId`,
 * qui passe à l'aide commune `freeId` (`model-ops.ts`, exportée par TB-D17) l'union des identifiants des éléments **et**
 * des tracés.
 *
 * Images (étape TB-7) : `addImage` reçoit une image **déjà ré-encodée** (`whiteboard-image-input.ts`) ; le noyau la revalide
 * comme le reste. La version du format suit les images, et c'est l'opération qui l'écrit (le noyau ne la choisit jamais) :
 * 3 dès la première image, 2 quand la dernière est retirée (le champ `images` disparaît alors). Les images non touchées
 * restent les mêmes objets d'un état à l'autre : la pile d'annulation ne recopie jamais leurs octets.
 */
import { PosError } from '../../../core/contracts/errors';
import { checkWhiteboard, DIAGRAM_LIMITS, displayLabel, whiteboardImageText, whiteboardNodeColor, whiteboardVersionOf, type DiagramColor, type WhiteboardEdge, type WhiteboardImage, type WhiteboardModel, type WhiteboardNode, type WhiteboardShape, type WhiteboardStroke, type WhiteboardStrokeWidth } from '../../../core/diagrams';
import { cleanLabel, freeId } from './model-ops';

/** Libellé de la couleur par défaut d'un élément : celle que rend la règle du noyau (`whiteboardNodeColor`), jamais recopiée (CH-12 ;
 * relecture du moment C de TB-5). */
export function defaultColorLabel(shape: WhiteboardShape, colorLabels: Readonly<Record<DiagramColor, string>>): string {
  return colorLabels[whiteboardNodeColor({ shape })];
}

export type WhiteboardOpResult = { ok: true; model: WhiteboardModel; selected: string | null; /** Plusieurs éléments à choisir ensuite (D-592) ; absent : `selected` seul. */ selection?: readonly string[]; message: string } | { ok: false; message: string };

/** États gardés pour l'annulation : même valeur voulue que `UNDO_MAX` de l'éditeur des schémas (`DiagramEditor.tsx`). */
export const WHITEBOARD_UNDO_MAX = 50;

/** Pile d'annulation après un geste : `base` (le modèle d'avant) en haut, 50 états au plus ; la pile reçue n'est pas modifiée. */
export function pushUndo(stack: readonly WhiteboardModel[], base: WhiteboardModel): WhiteboardModel[] {
  return [...stack.slice(-(WHITEBOARD_UNDO_MAX - 1)), base];
}

/**
 * Premier identifiant libre d'un élément (`n1`, `n2`…) ou, avec le préfixe `s`, d'un tracé : libre parmi les éléments **et**
 * les tracés (le noyau refuse un tracé qui porte l'identifiant d'un élément, et réciproquement).
 */
export function newWhiteboardId(model: Pick<WhiteboardModel, 'nodes' | 'strokes' | 'images' | 'sections'>, prefix: 'n' | 's' | 'i' | 'z' = 'n'): string {
  return freeId(new Set([...model.nodes.map((n) => n.id), ...model.strokes.map((s) => s.id), ...(model.images ?? []).map((i) => i.id), ...(model.sections ?? []).map((z) => z.id)]), prefix);
}

export const refuse = (message: string): WhiteboardOpResult => ({ ok: false, message });

/**
 * Met le modèle en ordre avant la validation : version due par le contenu (`whiteboardVersionOf`, D-592), et groupe d'un seul membre
 * défait. Un modèle déjà en ordre est rendu tel quel : la pile d'annulation partage ses listes.
 */
function tidy(model: WhiteboardModel): WhiteboardModel {
  const members = new Map<string, number>();
  for (const m of [...model.nodes, ...(model.images ?? [])]) if (m.group !== undefined) members.set(m.group, (members.get(m.group) ?? 0) + 1);
  const alone = (m: { group?: string | undefined }) => m.group !== undefined && members.get(m.group) === 1;
  let next = model;
  if (next.nodes.some(alone)) next = { ...next, nodes: next.nodes.map((n) => (alone(n) ? without(n, 'group') : n)) };
  if (next.images?.some(alone)) next = { ...next, images: next.images.map((i) => (alone(i) ? without(i, 'group') : i)) };
  const schemaVersion = whiteboardVersionOf(next);
  return next.schemaVersion === schemaVersion ? next : { ...next, schemaVersion };
}

/** Revalide le modèle modifié par le noyau (validation seule) et rend le modèle mis en ordre ; la règle enfreinte est dite. */
export function finish(draft: WhiteboardModel, selected: string | null, message: string): WhiteboardOpResult {
  const next = tidy(draft);
  try {
    checkWhiteboard(next);
  } catch (e) {
    return refuse(PosError.is(e) ? e.message.replace(/^Schéma refusé : /, '') : 'Ce changement n’est pas possible.');
  }
  return { ok: true, model: next, selected, message };
}

/** Nom d'un élément dans une phrase : sa première ligne. */
export const q = (node: Pick<WhiteboardNode, 'label'>) => `« ${displayLabel(node.label.split('\n')[0] ?? '')} »`;
const LOCKED = ' est verrouillé : déverrouillez-le d’abord.';
const find = (model: WhiteboardModel, id: string) => model.nodes.find((n) => n.id === id);
const withNode = (model: WhiteboardModel, id: string, change: (n: WhiteboardNode) => WhiteboardNode): WhiteboardModel => ({ ...model, nodes: model.nodes.map((n) => (n.id === id ? change(n) : n)) });
export const without = <T extends object, K extends keyof T>(value: T, key: K): T => {
  const copy = { ...value };
  delete copy[key];
  return copy;
};

/** Texte collé dans un champ de plusieurs lignes : lignes gardées, tabulations et autres signes de contrôle changés en espaces. */
export const plainLines = (text: string): string => text.replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, ' ');

/**
 * Texte d'une note tel que l'écran le range : lignes vides (ou faites d'espaces) des deux bouts retirées. Rien d'autre :
 * retour chariot, tabulation, contrôle et bornes restent jugés par le noyau (`noteTextProblem`), qui les refuse en le disant.
 */
export function cleanNoteText(text: string): string {
  const lines = text.split('\n');
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === '') start++;
  while (end > start && lines[end - 1]!.trim() === '') end--;
  return lines.slice(start, end).join('\n');
}

/** Texte d'un élément tel que l'écran le range : une note garde ses lignes ; chaque ligne d'une forme ou d'un texte suit la règle des schémas (`cleanLabel`). */
export function textFor(shape: WhiteboardShape, text: string): string {
  if (shape === 'note') return cleanNoteText(text);
  const lines = cleanNoteText(plainLines(text));
  return lines.includes('\n') ? lines.split('\n').map(cleanLabel).join('\n') : cleanLabel(lines);
}

/** Position d'un geste : arrondie à l'unité ; une valeur non finie est refusée ; les bornes sont celles du noyau. */
const spot = (v: number) => (Number.isFinite(v) ? Math.round(v) : null);

/** Ajoute une forme, une note ou un texte à `(x, y)` (coin haut gauche), à la taille par défaut de sa forme. */
export function addElement(model: WhiteboardModel, id: string, shape: WhiteboardShape, x: number, y: number, text = ''): WhiteboardOpResult {
  const px = spot(x);
  const py = spot(y);
  if (px === null || py === null) return refuse('Position non valide.');
  const node: WhiteboardNode = { id, label: textFor(shape, text), shape, x: px, y: py };
  return finish({ ...model, nodes: [...model.nodes, node] }, id, `${q(node)} ajouté.`);
}

export function renameElement(model: WhiteboardModel, id: string, text: string): WhiteboardOpResult {
  const node = find(model, id);
  if (!node) return refuse('Élément introuvable.');
  const label = textFor(node.shape, text);
  if (label === node.label) return refuse('Texte inchangé.');
  return finish(withNode(model, id, (n) => ({ ...n, label })), id, `${q(node)} renommé en ${q({ label })}.`);
}

/** Supprime un élément et les flèches qui le touchent ; les tracés ne changent pas. */
export function removeElement(model: WhiteboardModel, id: string): WhiteboardOpResult {
  const node = find(model, id);
  if (!node) return refuse('Élément introuvable.');
  if (node.locked) return refuse(`${q(node)}${LOCKED}`);
  const edges = model.edges.filter((e) => e.from !== id && e.to !== id);
  const next: WhiteboardModel = { ...model, nodes: model.nodes.filter((n) => n.id !== id), edges: edges.length === model.edges.length ? model.edges : edges };
  return finish(next, null, `${q(node)} supprimé.`);
}

/** Pose un élément à une position (fin d'un glisser). */
export function placeElement(model: WhiteboardModel, id: string, x: number, y: number): WhiteboardOpResult {
  const node = find(model, id);
  if (!node) return refuse('Élément introuvable.');
  if (node.locked) return refuse(`${q(node)}${LOCKED}`);
  const px = spot(x);
  const py = spot(y);
  if (px === null || py === null) return refuse('Position non valide.');
  return finish(withNode(model, id, (n) => ({ ...n, x: px, y: py })), id, `${q(node)} déplacé.`);
}

/** Déplace un élément d'un pas (clavier, TB-5). */
export function moveElement(model: WhiteboardModel, id: string, dx: number, dy: number): WhiteboardOpResult {
  const node = find(model, id);
  if (!node) return refuse('Élément introuvable.');
  const where = dx > 0 ? 'vers la droite' : dx < 0 ? 'vers la gauche' : dy > 0 ? 'vers le bas' : 'vers le haut';
  const r = placeElement(model, id, node.x + dx, node.y + dy);
  return r.ok ? { ...r, message: `${q(node)} déplacé ${where}.` } : r;
}

/** Nouveau cadre d'un élément (fin d'un redimensionnement : la position peut changer avec la taille). */
export function resizeElement(model: WhiteboardModel, id: string, box: { x: number; y: number; w: number; h: number }): WhiteboardOpResult {
  const node = find(model, id);
  if (!node) return refuse('Élément introuvable.');
  if (node.locked) return refuse(`${q(node)}${LOCKED}`);
  const [x, y, w, h] = [spot(box.x), spot(box.y), spot(box.w), spot(box.h)];
  if (x === null || y === null || w === null || h === null) return refuse('Taille non valide.');
  return finish(withNode(model, id, (n) => ({ ...n, x, y, w, h })), id, `${q(node)} redimensionné.`);
}

export function setElementColor(model: WhiteboardModel, id: string, color: DiagramColor | null): WhiteboardOpResult {
  const node = find(model, id);
  if (!node) return refuse('Élément introuvable.');
  return finish(withNode(model, id, (n) => (color === null ? without(n, 'color') : { ...n, color })), id, `Couleur de ${q(node)} changée.`);
}

/** Relie une note à une tâche existante (seul l'identifiant est rangé), ou la délie (`null`) ; une forme est refusée par le noyau. */
export function setNoteItem(model: WhiteboardModel, id: string, itemId: string | null): WhiteboardOpResult {
  const node = find(model, id);
  if (!node) return refuse('Élément introuvable.');
  return finish(withNode(model, id, (n) => (itemId === null ? without(n, 'itemId') : { ...n, itemId })), id, itemId === null ? `${q(node)} n’est plus reliée à une tâche.` : `${q(node)} reliée à une tâche.`);
}

/** Flèche d'un élément vers un autre. */
export function linkElements(model: WhiteboardModel, from: string, to: string, label?: string): WhiteboardOpResult {
  const a = find(model, from);
  const b = find(model, to);
  if (!a || !b) return refuse('Élément introuvable.');
  if (from === to) return refuse('Un élément ne se relie pas à lui-même.');
  if (model.edges.some((e) => e.from === from && e.to === to)) return refuse(`${q(a)} et ${q(b)} sont déjà reliés.`);
  const text = label === undefined ? '' : cleanLabel(label);
  const edge: WhiteboardEdge = text ? { from, to, label: text } : { from, to };
  return finish({ ...model, edges: [...model.edges, edge] }, from, `${q(a)} relié à ${q(b)}.`);
}

export function unlinkElements(model: WhiteboardModel, from: string, to: string): WhiteboardOpResult {
  if (!model.edges.some((e) => e.from === from && e.to === to)) return refuse('Aucune flèche entre ces deux éléments.');
  const a = find(model, from);
  const b = find(model, to);
  return finish({ ...model, edges: model.edges.filter((e) => !(e.from === from && e.to === to)) }, from, `Flèche retirée entre ${q(a ?? { label: '' })} et ${q(b ?? { label: '' })}.`);
}

export function setArrowLabel(model: WhiteboardModel, from: string, to: string, label: string): WhiteboardOpResult {
  if (!model.edges.some((e) => e.from === from && e.to === to)) return refuse('Aucune flèche entre ces deux éléments.');
  const text = cleanLabel(label);
  return finish({ ...model, edges: model.edges.map((e) => (e.from === from && e.to === to ? (text ? { from, to, label: text } : { from, to }) : e)) }, from, text ? `Libellé de la flèche : « ${text} ».` : 'Libellé de la flèche retiré.');
}

/**
 * Ajoute un tracé à main levée. Les points viennent du crayon (`components/diagram/whiteboard-ink-points.ts` : simplifiés,
 * arrondis, coupés aux bornes d'un tracé) ; le noyau juge le reste (nombre de tracés, total des points, arrondi) : un
 * tracé qui ferait dépasser une borne est refusé avec sa phrase, jamais rangé.
 */
export function addStroke(model: WhiteboardModel, id: string, points: readonly number[], color: DiagramColor, width: WhiteboardStrokeWidth, arrow = false): WhiteboardOpResult {
  const stroke: WhiteboardStroke = { id, color, width, points: [...points], ...(arrow ? { arrow: true } : {}) };
  return finish({ ...model, strokes: [...model.strokes, stroke] }, null, arrow ? 'Flèche libre tracée.' : 'Tracé ajouté.');
}

/** Gomme : retire un tracé entier. */
export function eraseStroke(model: WhiteboardModel, ids: readonly string[]): WhiteboardOpResult {
  const kept = model.strokes.filter((s) => !ids.includes(s.id));
  if (kept.length === model.strokes.length) return refuse('Tracé introuvable.');
  return finish({ ...model, strokes: kept }, null, model.strokes.length - kept.length > 1 ? 'Tracés effacés.' : 'Tracé effacé.');
}

/* ------------------------------------------------------------------ Images (étape TB-7) */

const findImage = (model: WhiteboardModel, id: string) => model.images?.find((i) => i.id === id);
/** Nom d'une image dans une phrase : ce que le plan en dit (« Image : … » ou « Image sans description »). */
const qi = (image: Pick<WhiteboardImage, 'label'>) => whiteboardImageText(image);

/**
 * Modèle portant ces images : champ `images` s'il en reste, absent sinon ; la version suit (`whiteboardVersionOf`). Les clés gardent
 * l'ordre du format.
 */
function withImages(model: WhiteboardModel, images: WhiteboardImage[]): WhiteboardModel {
  const next: WhiteboardModel = { schemaVersion: model.schemaVersion, kind: model.kind, nodes: model.nodes, edges: model.edges, strokes: model.strokes, ...(images.length > 0 ? { images } : {}), ...(model.sections ? { sections: model.sections } : {}) };
  return { ...next, schemaVersion: whiteboardVersionOf(next) };
}
const withImage = (model: WhiteboardModel, id: string, change: (i: WhiteboardImage) => WhiteboardImage): WhiteboardModel => withImages(model, (model.images ?? []).map((i) => (i.id === id ? change(i) : i)));

/**
 * Taille dessinée d'une image posée : la sienne, réduite (ou agrandie) en gardant ses proportions pour tenir dans les bornes
 * des tailles du modèle ; une image trop allongée pour y tenir en proportion est bornée côté par côté.
 */
export function fitImageSize(width: number, height: number): { w: number; h: number } {
  const { minSize, maxSize } = DIAGRAM_LIMITS;
  const k = Math.min(1, maxSize / Math.max(width, height));
  const up = Math.max(1, minSize / Math.min(width * k, height * k));
  const clamp = (v: number) => Math.min(maxSize, Math.max(minSize, Math.round(v)));
  return { w: clamp(width * k * up), h: clamp(height * k * up) };
}

/**
 * Pose une image ré-encodée, centrée sur `(cx, cy)`, à sa taille (bornée par `fitImageSize`). Le noyau juge le reste :
 * octets, type, dimensions de l'en-tête, nombre, poids et total des points des images.
 */
export function addImage(model: WhiteboardModel, id: string, image: Pick<WhiteboardImage, 'mime' | 'data' | 'width' | 'height'>, cx: number, cy: number): WhiteboardOpResult {
  const size = fitImageSize(image.width, image.height);
  const px = spot(cx - size.w / 2);
  const py = spot(cy - size.h / 2);
  if (px === null || py === null) return refuse('Position non valide.');
  const placed: WhiteboardImage = { id, mime: image.mime, data: image.data, width: image.width, height: image.height, x: px, y: py, w: size.w, h: size.h };
  return finish(withImages(model, [...(model.images ?? []), placed]), id, 'Image ajoutée, sans description. F2 pour la décrire.');
}

/** Supprime une image ; sans image, le tableau blanc revient à la version 2 du format. */
export function removeImage(model: WhiteboardModel, id: string): WhiteboardOpResult {
  const image = findImage(model, id);
  if (!image) return refuse('Image introuvable.');
  if (image.locked) return refuse('Cette image est verrouillée : déverrouillez-la d’abord.');
  return finish(withImages(model, (model.images ?? []).filter((i) => i.id !== id)), null, `${qi(image)} : supprimée.`);
}

/** Pose une image à une position (fin d'un glisser). */
export function placeImage(model: WhiteboardModel, id: string, x: number, y: number): WhiteboardOpResult {
  const image = findImage(model, id);
  if (!image) return refuse('Image introuvable.');
  if (image.locked) return refuse('Cette image est verrouillée : déverrouillez-la d’abord.');
  const px = spot(x);
  const py = spot(y);
  if (px === null || py === null) return refuse('Position non valide.');
  return finish(withImage(model, id, (i) => ({ ...i, x: px, y: py })), id, `${qi(image)} : déplacée.`);
}

/** Déplace une image d'un pas (clavier). */
export function moveImage(model: WhiteboardModel, id: string, dx: number, dy: number): WhiteboardOpResult {
  const image = findImage(model, id);
  if (!image) return refuse('Image introuvable.');
  const where = dx > 0 ? 'vers la droite' : dx < 0 ? 'vers la gauche' : dy > 0 ? 'vers le bas' : 'vers le haut';
  const r = placeImage(model, id, image.x + dx, image.y + dy);
  return r.ok ? { ...r, message: `${qi(image)} : déplacée ${where}.` } : r;
}

/** Taille dessinée d'une image (largeur et hauteur du panneau) ; les bornes sont celles du noyau. */
export function resizeImage(model: WhiteboardModel, id: string, w: number, h: number): WhiteboardOpResult {
  const image = findImage(model, id);
  if (!image) return refuse('Image introuvable.');
  if (image.locked) return refuse('Cette image est verrouillée : déverrouillez-la d’abord.');
  const pw = spot(w);
  const ph = spot(h);
  if (pw === null || ph === null) return refuse('Taille non valide.');
  if (pw === image.w && ph === image.h) return refuse('Taille inchangée.');
  return finish(withImage(model, id, (i) => ({ ...i, w: pw, h: ph })), id, `${qi(image)} : ${pw} × ${ph}.`);
}

/** Description d'une image, lue par le lecteur d'écran ; vide : la description est retirée. */
export function describeImage(model: WhiteboardModel, id: string, text: string): WhiteboardOpResult {
  const image = findImage(model, id);
  if (!image) return refuse('Image introuvable.');
  const label = cleanLabel(text);
  if (label === (image.label ?? '')) return refuse('Description inchangée.');
  return finish(withImage(model, id, (i) => (label ? { ...i, label } : without(i, 'label'))), id, label ? `Description de l’image : « ${label} ».` : 'Description de l’image retirée.');
}
