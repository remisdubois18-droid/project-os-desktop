/**
 * Modèle d'un schéma du produit (chantier SCHEMAS, UC-16 et UC-21) : carte d'idées (`mindmap`), procédure
 * (`procedure`) ou organigramme (`orgchart`, D-724). Format **du produit**, versionné (`schemaVersion`), indépendant de la brique d'affichage : le format
 * de la brique n'est jamais rangé. Le champ `kind` aiguille aussi vers le tableau blanc (`whiteboard`, `schemaVersion: 2`),
 * défini dans `whiteboard-model.ts` : les portes de ce fichier (`checkDiagram`, `diagramModelSchema`, lecture, écriture)
 * le reconnaissent par un renvoi explicite sur `kind === 'whiteboard'`, jamais par une branche par défaut.
 *
 * Un fichier de schéma est une **entrée non fiable** (autre poste, copie de travail modifiée hors de l'application) :
 * - la taille en octets est contrôlée **avant** tout décodage et toute analyse JSON (`parseDiagramBytes`) ;
 * - le nombre de nœuds, de liens et de couloirs est contrôlé **avant** l'analyse de chaque élément ;
 * - puis `zod` strict partout (clé inconnue refusée), nombres finis et bornés, identifiants par motif, couleur et forme
 *   dans des listes fermées, texte sans caractère de contrôle ;
 * - enfin la structure : identifiants uniques, liens vers des nœuds présents, arbre sans cycle, couloirs déclarés.
 * Tout refus est une `PosError('VALIDATION')` en français ; rien n'est corrigé en silence.
 *
 * Fonctions pures : aucune entrée-sortie, aucun accès au poste.
 */
import { z } from 'zod';
import { PosError } from '../contracts/errors';
import { coord, DIAGRAM_COLORS, DIAGRAM_LIMITS, id, ITEM_ID_PATTERN, labelProblem, newerFormatIn, refusal, size, strict, tooBig } from './model-rules';
import { checkWhiteboard, WHITEBOARD_KIND, whiteboardModelSchema, type WhiteboardModel } from './whiteboard-model';

/** Version du format rangé d'une carte d'idées ou d'une procédure sans rien de plus. */
export const DIAGRAM_SCHEMA_VERSION = 1;
/**
 * Version écrite dès qu'un schéma porte un organigramme, une forme ajoutée ou des données affichées (D-722 à D-724).
 * Un schéma sans rien de cela reste en version 1 : une application plus ancienne l'ouvre encore.
 */
export const DIAGRAM_RICH_SCHEMA_VERSION = 2;
/** Version écrite dès qu'une flèche est à angle droit (D-1175) ; la plus récente que ce poste lit. */
export const DIAGRAM_ROUTED_SCHEMA_VERSION = 3;
/** Extension du fichier d'un schéma (format du produit, contenu JSON). */
export const DIAGRAM_FILE_EXTENSION = '.posschema';

/** Bornes, couleurs et motif des identifiants : définis dans `model-rules.ts` (communs au tableau blanc), réexportés ici sous les mêmes noms. */
export { DIAGRAM_COLORS, DIAGRAM_ID_PATTERN, DIAGRAM_LIMITS, type DiagramColor } from './model-rules';

/** Export PNG (dessiné dans la fenêtre, contrôlé par le service) : taille du fichier et côté de l'image au plus. */
export const DIAGRAM_PNG_LIMITS = { maxBytes: 16 * 1024 * 1024, maxSide: 16_384 } as const;
/** Formats d'export produits par le service depuis la version rangée. */
export const DIAGRAM_EXPORT_FORMATS = ['svg', 'vsdx', 'pdf'] as const;
export type DiagramExportFormat = (typeof DIAGRAM_EXPORT_FORMATS)[number];

export const DIAGRAM_KINDS = ['mindmap', 'procedure', 'orgchart'] as const;
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];
/** Sortes qui se lisent par un arbre (`parent`) ; la procédure se lit par ses liens. */
export const isTreeKind = (kind: DiagramKind): boolean => kind !== 'procedure';
const BASE_SHAPES = ['topic', 'start', 'step', 'decision', 'end'] as const;
/** Formes ajoutées à la procédure (D-722) : celles des logigrammes courants. */
export const EXTRA_SHAPES = ['document', 'data', 'database', 'subprocess', 'manual', 'delay', 'reference', 'note'] as const;
/** Formes : `topic` pour la carte d'idées, `person` pour l'organigramme, les autres pour la procédure. */
export const DIAGRAM_SHAPES = [...BASE_SHAPES, ...EXTRA_SHAPES, 'person'] as const;
export type DiagramShape = (typeof DIAGRAM_SHAPES)[number];
export const PROCEDURE_SHAPES = ['start', 'step', 'decision', 'end', ...EXTRA_SHAPES] as const;
/** Données d'une tâche reliée que le dessin peut afficher (D-723). Le schéma range ce choix, jamais les valeurs : elles suivent la tâche. */
export const DIAGRAM_SHOWN_DATA = ['state', 'assignee', 'due', 'progress'] as const;
export type DiagramShownData = (typeof DIAGRAM_SHOWN_DATA)[number];
/** Libellé sur une ligne : texte jugé par la règle commune (`labelProblem` de `model-rules.ts`, comptée en signes). */
const labelText = (what: string) =>
  z.string({ error: `${what} : texte attendu.` }).superRefine((text, ctx) => {
    const problem = labelProblem(what, text);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

const nodeSchema = z.strictObject(
  {
    id: id('Nœud'),
    label: labelText('Nœud'),
    shape: z.enum(DIAGRAM_SHAPES, { error: 'Nœud : forme inconnue.' }).optional(),
    color: z.enum(DIAGRAM_COLORS, { error: 'Nœud : couleur inconnue (liste fermée).' }).optional(),
    x: coord('Nœud'),
    y: coord('Nœud'),
    w: size('Nœud').optional(),
    h: size('Nœud').optional(),
    /** Organigramme : fonction de la personne, sous son nom. */
    detail: labelText('Nœud (fonction)').optional(),
    /** Carte d'idées, organigramme : nœud parent (arbre). */
    parent: id('Nœud (parent)').optional(),
    /** Procédure : couloir (acteur). */
    lane: id('Nœud (couloir)').optional(),
    /** Tâche existante désignée par la branche. Seul l'identifiant est rangé, jamais le titre de la tâche. */
    itemId: z.string({ error: 'Nœud : identifiant de tâche attendu.' }).regex(ITEM_ID_PATTERN, 'Nœud : identifiant de tâche invalide.').optional(),
  },
  strict('Nœud'),
);

const edgeSchema = z.strictObject(
  {
    from: id('Lien (départ)'),
    to: id('Lien (arrivée)'),
    label: labelText('Lien').optional(),
    /** Tracé à angle droit (D-1175) ; absent : trait droit. */
    route: z.literal('elbow', { error: 'Lien : tracé inconnu.' }).optional(),
  },
  strict('Lien'),
);

const laneSchema = z.strictObject({ id: id('Couloir'), label: labelText('Couloir') }, strict('Couloir'));

const shapeSchema = z.strictObject(
  {
    schemaVersion: z.literal([DIAGRAM_SCHEMA_VERSION, DIAGRAM_RICH_SCHEMA_VERSION, DIAGRAM_ROUTED_SCHEMA_VERSION], { error: `Version de format inconnue : ce schéma a été écrit par une autre version de l’application (version ${DIAGRAM_SCHEMA_VERSION} à ${DIAGRAM_ROUTED_SCHEMA_VERSION} attendue).` }),
    kind: z.enum(DIAGRAM_KINDS, { error: 'Sorte de schéma inconnue (carte d’idées, procédure, organigramme ou tableau blanc attendu).' }),
    nodes: z.array(nodeSchema, { error: 'Schéma : liste de nœuds attendue.' }).max(DIAGRAM_LIMITS.nodes, `Schéma : plus de ${DIAGRAM_LIMITS.nodes} nœuds.`),
    edges: z.array(edgeSchema, { error: 'Schéma : liste de liens attendue.' }).max(DIAGRAM_LIMITS.edges, `Schéma : plus de ${DIAGRAM_LIMITS.edges} liens.`),
    lanes: z.array(laneSchema, { error: 'Schéma : liste de couloirs attendue.' }).max(DIAGRAM_LIMITS.lanes, `Schéma : plus de ${DIAGRAM_LIMITS.lanes} couloirs.`).optional(),
    show: z.array(z.enum(DIAGRAM_SHOWN_DATA, { error: 'Schéma : donnée affichée inconnue.' }), { error: 'Schéma : liste de données affichées attendue.' }).min(1, 'Schéma : liste de données affichées vide.').max(DIAGRAM_SHOWN_DATA.length, 'Schéma : donnée affichée en double.').optional(),
  },
  strict('Schéma'),
);

type Shape = z.infer<typeof shapeSchema>;

const isExtraShape = (shape: DiagramShape | undefined) => shape !== undefined && (EXTRA_SHAPES as readonly string[]).includes(shape);
/** Version à écrire : la plus ancienne qui connaît tout ce que porte le schéma. */
export function diagramVersionOf(m: Pick<Shape, 'kind' | 'nodes' | 'edges' | 'show'>): 1 | 2 | 3 {
  if (m.edges.some((e) => e.route !== undefined)) return DIAGRAM_ROUTED_SCHEMA_VERSION;
  return m.kind === 'orgchart' || m.show !== undefined || m.nodes.some((n) => isExtraShape(n.shape)) ? DIAGRAM_RICH_SCHEMA_VERSION : DIAGRAM_SCHEMA_VERSION;
}

/** Première incohérence de structure, ou `null`. Itératif : un arbre de 2 000 niveaux ne creuse pas la pile. */
function structureProblem(m: Shape): string | null {
  if (m.schemaVersion !== diagramVersionOf(m)) return `Version de format inattendue : ce schéma s’écrit en version ${diagramVersionOf(m)}.`;
  if (m.show && new Set(m.show).size !== m.show.length) return 'Schéma : donnée affichée en double.';
  if (m.show && m.kind === 'orgchart') return 'Un organigramme n’affiche pas de données de tâches.';
  const byId = new Map<string, Shape['nodes'][number]>();
  for (const n of m.nodes) {
    if (byId.has(n.id)) return `Nœud « ${n.id} » en double.`;
    byId.set(n.id, n);
  }
  const lanes = new Set<string>();
  for (const l of m.lanes ?? []) {
    if (lanes.has(l.id)) return `Couloir « ${l.id} » en double.`;
    lanes.add(l.id);
  }
  const pairs = new Set<string>();
  for (const e of m.edges) {
    if (!byId.has(e.from)) return `Lien vers un nœud absent « ${e.from} ».`;
    if (!byId.has(e.to)) return `Lien vers un nœud absent « ${e.to} ».`;
    if (e.from === e.to) return `Un lien relie le nœud « ${e.from} » à lui-même.`;
    const key = `${e.from}\u0000${e.to}`;
    if (pairs.has(key)) return `Lien en double entre « ${e.from} » et « ${e.to} ».`;
    pairs.add(key);
  }
  if (m.kind !== 'orgchart') for (const n of m.nodes) if (n.detail !== undefined) return `Nœud « ${n.id} » : la fonction est réservée à l’organigramme.`;
  if (isTreeKind(m.kind)) {
    const what = m.kind === 'mindmap' ? 'Une carte d’idées' : 'Un organigramme';
    const own = m.kind === 'mindmap' ? 'topic' : 'person';
    if ((m.lanes ?? []).length > 0) return `${what} n’a pas de couloir.`;
    for (const n of m.nodes) {
      if (n.lane !== undefined) return `Nœud « ${n.id} » : ${what.toLowerCase()} n’a pas de couloir.`;
      if (n.shape !== undefined && n.shape !== own) return `Nœud « ${n.id} » : forme réservée à la procédure.`;
      if (m.kind === 'orgchart' && n.itemId !== undefined) return `Nœud « ${n.id} » : une personne d’un organigramme ne désigne pas de tâche.`;
      if (n.parent !== undefined && !byId.has(n.parent)) return `Nœud « ${n.id} » : parent absent « ${n.parent} ».`;
    }
    // Cycle de parents : chaque chaîne est remontée une fois (marque 1 : en cours ; 2 : réglé).
    const mark = new Map<string, 1 | 2>();
    for (const start of m.nodes) {
      const chain: string[] = [];
      let at: string | undefined = start.id;
      while (at !== undefined && mark.get(at) === undefined) {
        mark.set(at, 1);
        chain.push(at);
        at = byId.get(at)!.parent;
      }
      if (at !== undefined && mark.get(at) === 1) return m.kind === 'mindmap' ? `Cycle dans la carte d’idées : le nœud « ${at} » est son propre ancêtre.` : `« ${byId.get(at)!.label.slice(0, 80)} » ne peut pas dépendre d’une personne de sa propre équipe.`;
      for (const c of chain) mark.set(c, 2);
    }
  } else {
    for (const n of m.nodes) {
      if (n.parent !== undefined) return `Nœud « ${n.id} » : une procédure n’a pas de parent (elle se lit par ses liens).`;
      if (n.shape === 'topic') return `Nœud « ${n.id} » : forme réservée à la carte d’idées.`;
      if (n.shape === 'person') return `Nœud « ${n.id} » : forme réservée à l’organigramme.`;
      if (n.lane !== undefined && !lanes.has(n.lane)) return `Nœud « ${n.id} » : couloir absent « ${n.lane} ».`;
    }
  }
  return null;
}

/**
 * Contrôle des nombres **avant** l'analyse des éléments : une liste géante est refusée sans que chaque élément soit lu.
 */
function countProblem(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'Schéma : forme inattendue.';
  const v = value as Record<string, unknown>;
  if (Array.isArray(v['nodes']) && v['nodes'].length > DIAGRAM_LIMITS.nodes) return `Schéma : plus de ${DIAGRAM_LIMITS.nodes} nœuds.`;
  if (Array.isArray(v['edges']) && v['edges'].length > DIAGRAM_LIMITS.edges) return `Schéma : plus de ${DIAGRAM_LIMITS.edges} liens.`;
  if (Array.isArray(v['lanes']) && v['lanes'].length > DIAGRAM_LIMITS.lanes) return `Schéma : plus de ${DIAGRAM_LIMITS.lanes} couloirs.`;
  return null;
}

/** Schéma `zod` d'une carte d'idées, d'une procédure ou d'un organigramme : bornes de nombre d'abord, forme stricte ensuite, structure enfin. */
const narrowModelSchema = z
  .unknown()
  .superRefine((value, ctx) => {
    const problem = countProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem, fatal: true });
  })
  .pipe(shapeSchema)
  .superRefine((value, ctx) => {
    const problem = structureProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

export type DiagramModel = Shape;
export type DiagramNode = DiagramModel['nodes'][number];
export type DiagramEdge = DiagramModel['edges'][number];
export type DiagramLane = NonNullable<DiagramModel['lanes']>[number];
/** Tout schéma rangé : carte d'idées ou procédure (`DiagramModel`, inchangé), ou tableau blanc. Se distingue par `kind`. */
export type AnyDiagramModel = DiagramModel | WhiteboardModel;
export type AnyDiagramKind = DiagramKind | typeof WHITEBOARD_KIND;
export const DIAGRAM_KIND_LABELS: Readonly<Record<AnyDiagramKind, string>> = { mindmap: 'Carte d’idées', procedure: 'Procédure', orgchart: 'Organigramme', whiteboard: 'Tableau blanc' };

/** Vrai si la valeur se présente comme un tableau blanc : `kind` vaut exactement `whiteboard` (toute autre valeur suit la règle des schémas). */
const presentsWhiteboard = (value: unknown): boolean => typeof value === 'object' && value !== null && !Array.isArray(value) && (value as { kind?: unknown }).kind === WHITEBOARD_KIND;

/**
 * Schéma `zod` d'un schéma du produit, **toutes sortes** : aiguillage sur `kind === 'whiteboard'` vers le schéma du tableau
 * blanc, sinon celui de la carte et de la procédure (jamais par défaut dans l'autre sens). Les défauts de la sorte sont
 * reportés tels quels — message, chemin, code — et non fondus dans un message d'union. C'est ce schéma que le contrat
 * `documents.ts` importe (il ne le recopie pas) et que l'impression revalide.
 */
export const diagramModelSchema = z.unknown().transform((value, ctx): AnyDiagramModel => {
  const parsed = presentsWhiteboard(value) ? whiteboardModelSchema.safeParse(value) : narrowModelSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  for (const issue of parsed.error.issues) ctx.addIssue({ ...issue });
  return z.NEVER;
});

/** Format plus récent marqué sur un refus (`details` d'une erreur) ; `null` pour tout autre refus. */
export function newerDiagramFormat(details: unknown): number | null {
  const v = typeof details === 'object' && details !== null ? (details as { newerFormat?: unknown }).newerFormat : undefined;
  return typeof v === 'number' && Number.isInteger(v) && v > DIAGRAM_SCHEMA_VERSION ? v : null;
}

/** Valide une carte d'idées ou une procédure ; rend le modèle (copie neuve, clés connues seulement) ou lève un refus en français. */
function checkNarrow(value: unknown): DiagramModel {
  const newer = newerFormatIn(value, DIAGRAM_ROUTED_SCHEMA_VERSION);
  if (newer !== null) {
    throw new PosError('VALIDATION', `Schéma refusé : écrit par une version plus récente de l’application (format ${newer} ; ce poste lit le format ${DIAGRAM_ROUTED_SCHEMA_VERSION}). Mettez l’application à jour pour le modifier.`, { newerFormat: newer });
  }
  const parsed = narrowModelSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
  throw refusal(issues[0]?.message ?? 'forme inattendue.', issues);
}

/**
 * Valide une valeur quelconque ; rend le modèle (copie neuve, clés connues seulement) ou lève un refus en français.
 * « Plus récent » se juge **par sorte** : un tableau blanc (`kind === 'whiteboard'`) suit sa propre règle (`checkWhiteboard` :
 * sa propre suite de versions) ; une carte, une procédure, un organigramme ou une sorte inconnue, celle des schémas (au-delà de 3).
 */
export function checkDiagram(value: unknown): AnyDiagramModel {
  return presentsWhiteboard(value) ? checkWhiteboard(value) : checkNarrow(value);
}

/**
 * Lit les octets d'un fichier de schéma. La taille est contrôlée **avant** tout décodage et toute analyse ; un texte qui
 * n'est pas de l'UTF-8 ou du JSON est refusé ; le contenu est ensuite validé en entier (`checkDiagram`).
 */
export function parseDiagramBytes(bytes: Uint8Array): AnyDiagramModel {
  if (bytes.byteLength > DIAGRAM_LIMITS.maxBytes) throw tooBig();
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    // Texte non UTF-8, JSON mal formé ou imbriqué au point d'épuiser la pile de l'analyseur : même refus, rien n'est lu.
    throw refusal('le fichier n’est pas un schéma lisible (JSON attendu).');
  }
  return checkDiagram(value);
}

/**
 * Valide puis écrit un schéma en octets (JSON, UTF-8), prêts à être rangés comme version. Les clés sortent dans l'ordre
 * du format, quelle que soit la valeur reçue ; la taille est contrôlée avant de rendre les octets.
 */
export function encodeDiagram(value: unknown): { model: AnyDiagramModel; bytes: Uint8Array } {
  const model = checkDiagram(value);
  const bytes = new TextEncoder().encode(JSON.stringify(model));
  if (bytes.byteLength > DIAGRAM_LIMITS.maxBytes) throw tooBig();
  return { model, bytes };
}

/** Vrai si ce nom de fichier est celui d'un schéma du produit. */
export function isDiagramFileName(name: string): boolean {
  return name.toLowerCase().endsWith(DIAGRAM_FILE_EXTENSION);
}

/** Schéma vide d'une sorte donnée : un nœud de départ, pour que l'écran et le plan aient toujours un point d'entrée. */
export function emptyDiagram(kind: DiagramKind, rootLabel: string): DiagramModel {
  return checkNarrow({
    schemaVersion: diagramVersionOf({ kind, nodes: [], edges: [] }),
    kind,
    nodes: [isTreeKind(kind) ? { id: 'n1', label: rootLabel, x: 0, y: 0 } : { id: 'n1', label: rootLabel, shape: 'start', x: 0, y: 0 }],
    edges: [],
  });
}
