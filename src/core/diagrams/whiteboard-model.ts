/**
 * Modèle d'un tableau blanc du produit (chantier TABLEAU-BLANC, étape TB-1) : formes, notes, textes, flèches entre deux
 * éléments et tracés à main levée. **Branché** (étape TB-3) : `index.ts` l'exporte, et les portes de `model.ts`
 * (`checkDiagram`, `diagramModelSchema`, lecture, écriture) y renvoient pour `kind === 'whiteboard'`. Pour que ce renvoi ne
 * fasse pas un cycle de chargement, ce fichier n'importe aucune valeur de `model.ts` : les règles communes viennent de
 * `model-rules.ts`.
 *
 * Format du produit, `schemaVersion: 2` (ou 3 s'il porte une image, voir plus bas), `kind: 'whiteboard'` ; mêmes identifiants, mêmes libellés bornés, mêmes couleurs
 * (liste fermée de jetons) et même `itemId` facultatif que le modèle des schémas, dont les bornes sont réemployées
 * (`DIAGRAM_LIMITS`). Une seule liste nouvelle : `strokes` (tracés), dont les points sont une suite plate de nombres
 * `[x0, y0, x1, y1, …]`.
 *
 * Un fichier de tableau blanc est une **entrée non fiable** (autre poste, copie de travail modifiée hors de l'application) :
 * - la taille en octets est contrôlée **avant** tout décodage et toute analyse JSON (`parseWhiteboardBytes`) ;
 * - le nombre d'éléments, de flèches, de tracés, de points par tracé et de points en tout est contrôlé **avant** l'analyse
 *   de chaque élément : une liste géante est refusée sans qu'un seul point soit lu ;
 * - puis `zod` strict partout (clé inconnue refusée), nombres finis, bornés et arrondis au dixième, identifiants par motif,
 *   couleur, forme et épaisseur dans des listes fermées, texte sans caractère de contrôle (une note admet `\n` seul) ;
 * - enfin la structure : identifiants uniques, flèche entre deux éléments présents et distincts, tâche désignée par une
 *   note seulement.
 * Tout refus est une `PosError('VALIDATION')` en français ; rien n'est corrigé en silence.
 *
 * **Images (étape TB-7).** Champ facultatif `images` : PNG et JPEG bornés, rangés en base64 dans le fichier (aucune adresse,
 * aucun fichier à part). Un tableau blanc **avec au moins une image** s'écrit `schemaVersion: 3` ; sans image il reste en
 * version 2, octet pour octet : un poste d'avant TB-7 lit alors « écrit par une version plus récente », jamais « champ
 * inconnu ». Le noyau ne choisit jamais la version à la place de l'appelant : version 3 sans image et version 2 avec
 * `images` sont refusées. Nombre, poids et total des points des images (lu dans leurs en-têtes) sont jugés **avant**
 * l'analyse des éléments ; chaque image est ensuite revalidée par le contrôle « au rangement » de `whiteboard-image.ts`.
 *
 * **Sections, groupes, verrous et votes (D-592).** Champs facultatifs `sections` (cadres titrés), `group` et `locked` (élément
 * ou image), `votes` (note). Un tableau blanc qui en porte au moins un s'écrit `schemaVersion: 4`, avec ou sans image ; sans eux
 * il garde sa version 2 ou 3, octet pour octet. `whiteboardVersionOf` dit la version due ; toute autre est refusée.
 *
 * **Retour à la ligne (D-1086).** Une forme ou un texte admet plusieurs lignes, comme une note. Un tableau blanc dont une forme ou un texte
 * en porte s'écrit `schemaVersion: 5` ; un poste plus ancien le lit alors comme « écrit par une version plus récente ».
 *
 * Fonctions pures : aucune entrée-sortie, aucun accès au poste.
 */
import { z } from 'zod';
import { PosError } from '../contracts/errors';
import { coord, DIAGRAM_COLORS, DIAGRAM_ID_PATTERN, DIAGRAM_LIMITS, id, ITEM_ID_PATTERN, labelProblem, newerFormatIn, refusal, size, strict, tooBig } from './model-rules';
import { WHITEBOARD_IMAGE_LIMITS, WHITEBOARD_IMAGE_MIMES, whiteboardImageBase64Bytes, whiteboardImageHeader, whiteboardImageRecordProblem } from './whiteboard-image';

/** Version du format d'un tableau blanc **sans image**. La carte d'idées et la procédure restent en version 1 (`model.ts`). */
export const WHITEBOARD_SCHEMA_VERSION = 2;
/** Version du format d'un tableau blanc **qui porte au moins une image** (TB-7), sans rien de D-592. */
export const WHITEBOARD_IMAGE_SCHEMA_VERSION = 3;
/** Version du format d'un tableau blanc qui porte une section, un groupe, un verrou ou un vote (D-592). */
export const WHITEBOARD_SECTIONS_SCHEMA_VERSION = 4;
/** Version du format d'un tableau blanc dont une forme ou un texte a plusieurs lignes (D-1086) ; la plus récente que ce poste lit. */
export const WHITEBOARD_LINES_SCHEMA_VERSION = 5;
export const WHITEBOARD_KIND = 'whiteboard';

/** Formes propres au tableau blanc (`DIAGRAM_SHAPES` ne change pas) : rectangle, ellipse, losange, note, texte. */
export const WHITEBOARD_SHAPES = ['rect', 'ellipse', 'diamond', 'note', 'text'] as const;
export type WhiteboardShape = (typeof WHITEBOARD_SHAPES)[number];
/** Épaisseur d'un tracé : liste fermée (fin, moyen, épais), jamais un nombre du fichier. */
export const WHITEBOARD_STROKE_WIDTHS = ['thin', 'medium', 'thick'] as const;
export type WhiteboardStrokeWidth = (typeof WHITEBOARD_STROKE_WIDTHS)[number];

/**
 * Bornes propres au tableau blanc (choix réversibles) ; celles des éléments, des flèches, des libellés, des positions, des
 * tailles et du fichier sont celles des schémas (`DIAGRAM_LIMITS`).
 */
export const WHITEBOARD_LIMITS = {
  strokes: 2_000,
  /** Points d'un tracé rangé (après simplification). */
  pointsPerStroke: 5_000,
  /** Points de tous les tracés d'un tableau blanc. */
  totalPoints: 100_000,
  /** Texte d'une note : signes (sauts de ligne compris ; un caractère hors du plan de base compte pour un). */
  noteChars: 2_000,
  noteLines: 30,
  /** Points bruts admis par la simplification (`whiteboard-simplify.ts`) : son pire cas est quadratique. */
  rawPoints: 10_000,
  sections: 200,
  /** Côté d'une section : elle entoure plusieurs éléments. */
  sectionSize: 10_000,
  votes: 999,
} as const;

/** Champs communs à un élément et à une image (D-592) : groupe (même jeton = même groupe) et verrou (jamais `false`). */
const held = (what: string) => ({
  group: id(`${what} (groupe)`).optional(),
  locked: z.literal(true, { error: `${what} : verrou, « vrai » attendu.` }).optional(),
});

/** Caractères de contrôle et séparateurs Unicode, saut de ligne simple excepté : jamais dans une note (`CONTROL` de `model-rules.ts`, moins `\n`). */
const NOTE_CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;

/**
 * Texte d'une note (réponse D-263 : retours à la ligne admis) : premier défaut, ou `null`. Séparateur `\n` seul ; `\r`,
 * séparateurs Unicode, tabulation et tout autre caractère de contrôle refusés ; 30 lignes et 2 000 signes au plus ; aucune
 * ligne vide en tête ni en fin (l'écran les retire avant d'enregistrer ; le noyau ne retire rien). Une note vide est admise.
 */
export const noteTextProblem = (text: string): string | null => linesProblem('Note', text, WHITEBOARD_LIMITS.noteChars);

/** Texte d'une forme ou d'un texte libre : une ligne (`labelProblem`), ou plusieurs sous les règles d'une note (D-1086). */
const shapeTextProblem = (text: string): string | null => (text.includes('\n') ? linesProblem('Élément', text, DIAGRAM_LIMITS.labelChars) : labelProblem('Élément', text));

function linesProblem(what: string, text: string, max: number): string | null {
  const tooLong = `${what} : texte de plus de ${max} signes.`;
  // Un texte géant est refusé à sa longueur (deux unités au plus par signe), sans être parcouru.
  if (text.length > 2 * max) return tooLong;
  if (text.includes('\r')) return `${what} : retour chariot refusé (seul le saut de ligne simple sépare les lignes).`;
  if (/[\u2028\u2029]/.test(text)) return `${what} : séparateur de ligne Unicode refusé (seul le saut de ligne simple sépare les lignes).`;
  if (text.includes('\t')) return `${what} : tabulation refusée.`;
  if (NOTE_CONTROL.test(text)) return `${what} : caractère de contrôle refusé.`;
  if (Array.from(text).length > max) return tooLong;
  const lines = text.split('\n');
  if (lines.length > WHITEBOARD_LIMITS.noteLines) return `${what} : plus de ${WHITEBOARD_LIMITS.noteLines} lignes.`;
  if (lines.length > 1 && (lines[0] === '' || lines[lines.length - 1] === '')) return `${what} : ligne vide en tête ou en fin.`;
  return null;
}

const nodeSchema = z
  .strictObject(
    {
      id: id('Élément'),
      /** Note : `noteTextProblem`. Forme, texte : `shapeTextProblem`. Les deux admettent plusieurs lignes. */
      label: z.string({ error: 'Élément : texte attendu.' }),
      shape: z.enum(WHITEBOARD_SHAPES, { error: 'Élément : forme inconnue (rectangle, ellipse, losange, note ou texte attendu).' }),
      color: z.enum(DIAGRAM_COLORS, { error: 'Élément : couleur inconnue (liste fermée).' }).optional(),
      x: coord('Élément'),
      y: coord('Élément'),
      w: size('Élément').optional(),
      h: size('Élément').optional(),
      /** Tâche existante désignée par une note. Seul l'identifiant est rangé, jamais le titre de la tâche. */
      itemId: z.string({ error: 'Élément : identifiant de tâche attendu.' }).regex(ITEM_ID_PATTERN, 'Élément : identifiant de tâche invalide.').optional(),
      ...held('Élément'),
      /** Votes reçus par une note ; absent : aucun. */
      votes: z
        .number({ error: 'Élément : nombre de votes attendu.' })
        .refine((v) => Number.isInteger(v) && v >= 1 && v <= WHITEBOARD_LIMITS.votes, `Élément : nombre de votes entier attendu, de 1 à ${WHITEBOARD_LIMITS.votes}.`)
        .optional(),
    },
    strict('Élément'),
  )
  .superRefine((node, ctx) => {
    const problem = node.shape === 'note' ? noteTextProblem(node.label) : shapeTextProblem(node.label);
    if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['label'] });
  });

const edgeSchema = z.strictObject(
  {
    from: id('Flèche (départ)'),
    to: id('Flèche (arrivée)'),
    label: z
      .string({ error: 'Flèche : texte attendu.' })
      .superRefine((text, ctx) => {
        const problem = labelProblem('Flèche', text);
        if (problem) ctx.addIssue({ code: 'custom', message: problem });
      })
      .optional(),
  },
  strict('Flèche'),
);

/** Nom d'un tracé dans un message : son identifiant s'il a la forme attendue, sinon rien (jamais une valeur libre du fichier). */
const strokeName = (strokeId: unknown) => (typeof strokeId === 'string' && DIAGRAM_ID_PATTERN.test(strokeId) ? `Tracé « ${strokeId} »` : 'Tracé');

/** Vrai si la coordonnée est arrondie au dixième (ce que rend `roundCoord` de `whiteboard-simplify.ts`). */
const isRounded = (v: number) => Math.round(v * 10) / 10 === v;

/** Premier défaut des points d'un tracé, ou `null`. Une seule passe, sans récursion (une valeur imbriquée n'est pas visitée). */
function pointsProblem(points: readonly unknown[], name: string): string | null {
  for (let k = 0; k < points.length; k++) {
    const v = points[k];
    const at = `${name} : point ${Math.floor(k / 2) + 1}`;
    if (typeof v !== 'number' || !Number.isFinite(v)) return `${at} : nombre fini attendu.`;
    if (Math.abs(v) > DIAGRAM_LIMITS.coord) return `${at} : position hors des bornes (entre -${DIAGRAM_LIMITS.coord} et ${DIAGRAM_LIMITS.coord}).`;
    if (!isRounded(v)) return `${at} : position non arrondie au dixième.`;
  }
  if (points.length % 2 !== 0) return `${name} : nombre impair de coordonnées (un point est une abscisse et une ordonnée).`;
  if (points.length < 4) return `${name} : deux points au moins.`;
  return null;
}

const strokeSchema = z
  .strictObject(
    {
      id: id('Tracé'),
      color: z.enum(DIAGRAM_COLORS, { error: 'Tracé : couleur inconnue (liste fermée).' }),
      width: z.enum(WHITEBOARD_STROKE_WIDTHS, { error: 'Tracé : épaisseur inconnue (fin, moyen ou épais attendu).' }),
      /** Suite plate `[x0, y0, x1, y1, …]` ; chaque nombre est contrôlé par `pointsProblem` (une passe, un seul refus). */
      points: z.array(z.unknown(), { error: 'Tracé : liste de points attendue.' }),
      /** Pointe de flèche au bout du tracé (flèche libre). */
      arrow: z.boolean({ error: 'Tracé : pointe de flèche, vrai ou faux attendu.' }).optional(),
    },
    strict('Tracé'),
  )
  .superRefine((stroke, ctx) => {
    const problem = pointsProblem(stroke.points, strokeName(stroke.id));
    if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['points'] });
  })
  .transform((stroke) => stroke as Omit<typeof stroke, 'points'> & { points: number[] });

/**
 * Refus du total des points des images (borne `WHITEBOARD_IMAGE_LIMITS.totalPixels`, 32 × 1 024 × 1 024). La phrase dit la
 * borne en mots et par un exemple, jamais par son nombre brut.
 */
const IMAGES_TOTAL_POINTS = 'Tableau blanc : les images dépassent environ 33 millions de points en tout (deux images de 4 096 × 4 096).';

/** Nom d'une image dans un message : son identifiant s'il a la forme attendue, sinon rien (jamais une valeur libre du fichier). */
const imageName = (imageId: unknown) => (typeof imageId === 'string' && DIAGRAM_ID_PATTERN.test(imageId) ? `Image « ${imageId} »` : 'Image');

/** Largeur ou hauteur en points de l'image elle-même : entier de l'en-tête, dans les bornes. Au-delà du côté admis, la phrase nomme la borne. */
const pixels = () =>
  z
    .number({ error: 'Image : dimensions de l’en-tête attendues (nombres entiers).' })
    .refine((v) => Number.isInteger(v) && v >= 1, { error: 'Image : dimensions de l’en-tête attendues (nombres entiers).', abort: true })
    .refine((v) => v <= WHITEBOARD_IMAGE_LIMITS.maxSide, 'Image : 4 096 points de côté au plus.');

const imageSchema = z
  .strictObject(
    {
      id: id('Image'),
      mime: z.enum(WHITEBOARD_IMAGE_MIMES, { error: 'Image : type inconnu (PNG ou JPEG attendu).' }),
      /** Octets de l'image en base64 canonique ; revalidés par `whiteboardImageRecordProblem` (jamais par une expression de `zod`). */
      data: z.string({ error: 'Image : contenu attendu (base64).' }),
      /** Dimensions de l'image elle-même, égales à celles de son en-tête. */
      width: pixels(),
      height: pixels(),
      x: coord('Image'),
      y: coord('Image'),
      /** Taille dessinée (points du dessin), dans les bornes des tailles des éléments. */
      w: size('Image'),
      h: size('Image'),
      /** Description lue par le lecteur d'écran (borne des libellés). */
      label: z
        .string({ error: 'Image : description attendue (texte).' })
        .superRefine((text, ctx) => {
          const problem = labelProblem('Image', text);
          if (problem) ctx.addIssue({ code: 'custom', message: problem });
        })
        .optional(),
      ...held('Image'),
    },
    strict('Image'),
  )
  .superRefine((image, ctx) => {
    const problem = whiteboardImageRecordProblem(image);
    if (problem) ctx.addIssue({ code: 'custom', message: `${imageName(image.id)} : ${problem}`, path: ['data'] });
  });

const sectionSide = z
  .number({ error: 'Section : nombre attendu.' })
  .refine((v) => Number.isFinite(v) && v >= DIAGRAM_LIMITS.minSize && v <= WHITEBOARD_LIMITS.sectionSize, `Section : taille hors des bornes (entre ${DIAGRAM_LIMITS.minSize} et ${WHITEBOARD_LIMITS.sectionSize}).`);

const sectionSchema = z.strictObject(
  {
    id: id('Section'),
    label: z.string({ error: 'Section : titre attendu.' }).superRefine((text, ctx) => {
      const problem = labelProblem('Section', text);
      if (problem) ctx.addIssue({ code: 'custom', message: problem });
    }),
    color: z.enum(DIAGRAM_COLORS, { error: 'Section : couleur inconnue (liste fermée).' }).optional(),
    x: coord('Section'),
    y: coord('Section'),
    w: sectionSide,
    h: sectionSide,
    locked: held('Section').locked,
  },
  strict('Section'),
);

const shapeSchema = z.strictObject(
  {
    schemaVersion: z.union([z.literal(WHITEBOARD_SCHEMA_VERSION), z.literal(WHITEBOARD_IMAGE_SCHEMA_VERSION), z.literal(WHITEBOARD_SECTIONS_SCHEMA_VERSION), z.literal(WHITEBOARD_LINES_SCHEMA_VERSION)], { error: `Version de format inconnue : un tableau blanc s’écrit en version ${WHITEBOARD_SCHEMA_VERSION}.` }),
    kind: z.literal(WHITEBOARD_KIND, { error: 'Sorte de schéma inconnue (tableau blanc attendu).' }),
    nodes: z.array(nodeSchema, { error: 'Tableau blanc : liste d’éléments attendue.' }).max(DIAGRAM_LIMITS.nodes, `Tableau blanc : plus de ${DIAGRAM_LIMITS.nodes} éléments.`),
    edges: z.array(edgeSchema, { error: 'Tableau blanc : liste de flèches attendue.' }).max(DIAGRAM_LIMITS.edges, `Tableau blanc : plus de ${DIAGRAM_LIMITS.edges} flèches.`),
    strokes: z.array(strokeSchema, { error: 'Tableau blanc : liste de tracés attendue.' }).max(WHITEBOARD_LIMITS.strokes, `Tableau blanc : plus de ${WHITEBOARD_LIMITS.strokes} tracés.`),
    /** Images (TB-7) : absent d'un tableau blanc sans image ; jamais vide. */
    images: z.array(imageSchema, { error: 'Tableau blanc : liste d’images attendue.' }).max(WHITEBOARD_IMAGE_LIMITS.images, `Tableau blanc : plus de ${WHITEBOARD_IMAGE_LIMITS.images} images.`).optional(),
    /** Sections (D-592), sous tout le reste ; absent d'un tableau blanc sans section, jamais vide. */
    sections: z.array(sectionSchema, { error: 'Tableau blanc : liste de sections attendue.' }).min(1, 'Tableau blanc : liste de sections vide.').max(WHITEBOARD_LIMITS.sections, `Tableau blanc : plus de ${WHITEBOARD_LIMITS.sections} sections.`).optional(),
  },
  strict('Tableau blanc'),
);

type Shape = z.infer<typeof shapeSchema>;

/** Version du format due par le contenu : 5 dès une forme ou un texte de plusieurs lignes ; sinon 4 dès une section, un groupe, un verrou ou un vote ; sinon 3 avec une image ; sinon 2. */
export function whiteboardVersionOf(m: Pick<Shape, 'nodes' | 'images' | 'sections'>): Shape['schemaVersion'] {
  if (m.nodes.some((n) => n.shape !== 'note' && n.label.includes('\n'))) return WHITEBOARD_LINES_SCHEMA_VERSION;
  const held = (x: { group?: string | undefined; locked?: true | undefined }) => x.group !== undefined || x.locked !== undefined;
  if ((m.sections?.length ?? 0) > 0 || m.nodes.some((n) => held(n) || n.votes !== undefined) || (m.images ?? []).some(held)) return WHITEBOARD_SECTIONS_SCHEMA_VERSION;
  return (m.images?.length ?? 0) > 0 ? WHITEBOARD_IMAGE_SCHEMA_VERSION : WHITEBOARD_SCHEMA_VERSION;
}

/** Première incohérence de structure, ou `null`. */
function structureProblem(m: Shape): string | null {
  const nodes = new Set<string>();
  for (const n of m.nodes) {
    if (nodes.has(n.id)) return `Élément « ${n.id} » en double.`;
    nodes.add(n.id);
    if (n.itemId !== undefined && n.shape !== 'note') return `Élément « ${n.id} » : seule une note peut désigner une tâche.`;
    if (n.votes !== undefined && n.shape !== 'note') return `Élément « ${n.id} » : seule une note reçoit des votes.`;
  }
  const strokes = new Set<string>();
  for (const s of m.strokes) {
    if (strokes.has(s.id)) return `Tracé « ${s.id} » en double.`;
    if (nodes.has(s.id)) return `Tracé « ${s.id} » : identifiant déjà porté par un élément.`;
    strokes.add(s.id);
  }
  const images = new Set<string>();
  for (const i of m.images ?? []) {
    if (images.has(i.id)) return `Image « ${i.id} » en double.`;
    if (nodes.has(i.id)) return `Image « ${i.id} » : identifiant déjà porté par un élément.`;
    if (strokes.has(i.id)) return `Image « ${i.id} » : identifiant déjà porté par un tracé.`;
    images.add(i.id);
  }
  const sections = new Set<string>();
  for (const s of m.sections ?? []) {
    if (sections.has(s.id)) return `Section « ${s.id} » en double.`;
    if (nodes.has(s.id) || strokes.has(s.id) || images.has(s.id)) return `Section « ${s.id} » : identifiant déjà porté.`;
    sections.add(s.id);
  }
  const due = whiteboardVersionOf(m);
  if (m.schemaVersion !== due) return `Version de format : ce tableau blanc s’écrit en version ${due}.`;
  const pairs = new Set<string>();
  for (const e of m.edges) {
    if (!nodes.has(e.from)) return `Flèche vers un élément absent « ${e.from} ».`;
    if (!nodes.has(e.to)) return `Flèche vers un élément absent « ${e.to} ».`;
    if (e.from === e.to) return `Une flèche relie l’élément « ${e.from} » à lui-même.`;
    const key = `${e.from}\u0000${e.to}`;
    if (pairs.has(key)) return `Flèche en double entre « ${e.from} » et « ${e.to} ».`;
    pairs.add(key);
  }
  return null;
}

/**
 * Images, **avant** l'analyse des éléments (TB-7) : accord de la version et du champ `images` (le noyau ne choisit pas la
 * version à la place de l'appelant), nombre d'images, poids de chacune et de toutes (lu sur la longueur du base64, sans le
 * décoder), puis total des points lu dans les **en-têtes** seuls (`whiteboardImageHeader`) : un tableau blanc dont les
 * images décodées ne tiendraient pas en mémoire est refusé sans qu'une seule image soit parcourue. Une image dont l'en-tête
 * ne se lit pas refuse le tableau blanc : aucune image n'échappe à la somme.
 */
function imagesProblem(v: Record<string, unknown>): string | null {
  const images: unknown = v['images'];
  const version: unknown = v['schemaVersion'];
  const some = Array.isArray(images) && images.length > 0;
  if (version === WHITEBOARD_IMAGE_SCHEMA_VERSION && (images === undefined || (Array.isArray(images) && !some))) return `Version de format : un tableau blanc sans image s’écrit en version ${WHITEBOARD_SCHEMA_VERSION}.`;
  if (images === undefined || !Array.isArray(images)) return null;
  if (!some) return 'Tableau blanc : liste d’images vide (un tableau blanc sans image ne porte pas le champ « images »).';
  if (version !== WHITEBOARD_IMAGE_SCHEMA_VERSION && version !== WHITEBOARD_SECTIONS_SCHEMA_VERSION && version !== WHITEBOARD_LINES_SCHEMA_VERSION) return `Version de format : un tableau blanc qui porte des images s’écrit en version ${WHITEBOARD_IMAGE_SCHEMA_VERSION}.`;
  if (images.length > WHITEBOARD_IMAGE_LIMITS.images) return `Tableau blanc : plus de ${WHITEBOARD_IMAGE_LIMITS.images} images.`;
  let bytes = 0;
  for (const image of images as unknown[]) {
    if (typeof image !== 'object' || image === null || Array.isArray(image)) continue;
    const i = image as { id?: unknown; data?: unknown };
    if (typeof i.data !== 'string') continue;
    const weight = whiteboardImageBase64Bytes(i.data);
    if (weight > WHITEBOARD_IMAGE_LIMITS.maxBytes) return `${imageName(i.id)} : l’image dépasse ${WHITEBOARD_IMAGE_LIMITS.maxBytes / 1024 / 1024} Mio.`;
    bytes += weight;
    if (bytes > WHITEBOARD_IMAGE_LIMITS.totalBytes) return `Tableau blanc : les images pèsent plus de ${WHITEBOARD_IMAGE_LIMITS.totalBytes / 1024 / 1024} Mio en tout.`;
  }
  let points = 0;
  for (const image of images as unknown[]) {
    if (typeof image !== 'object' || image === null || Array.isArray(image)) continue;
    const i = image as { id?: unknown; mime?: unknown; data?: unknown; width?: unknown; height?: unknown };
    // Une `data` qui n'est pas un texte : jugée par la forme (elle ne porte aucun point).
    if (typeof i.data !== 'string') continue;
    const header = whiteboardImageHeader(i.data);
    // En-tête illisible : le tableau blanc est refusé, l'image n'est jamais sautée de la somme (TB-7, relance 1, B1). Cette
    // image, et elle seule, est lue pour dire la raison précise ; le refus est rendu aussitôt.
    if (header === null) return `${imageName(i.id)} : ${whiteboardImageRecordProblem({ mime: i.mime, data: i.data, width: i.width, height: i.height }) ?? 'en-tête illisible.'}`;
    // Côté hors bornes : l'analyse de l'image le refuse (dimensions lues dans le même en-tête) ; elle ne compte pas ici.
    if (header.width > WHITEBOARD_IMAGE_LIMITS.maxSide || header.height > WHITEBOARD_IMAGE_LIMITS.maxSide) continue;
    points += header.width * header.height;
    if (points > WHITEBOARD_IMAGE_LIMITS.totalPixels) return IMAGES_TOTAL_POINTS;
  }
  return null;
}

/**
 * Contrôle des nombres **avant** l'analyse des éléments : une liste géante est refusée sans que chaque élément soit lu, et
 * le nombre de points (par tracé, puis en tout) est lu sur la longueur des listes, sans lire un seul point.
 */
function countProblem(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'Tableau blanc : forme inattendue.';
  const v = value as Record<string, unknown>;
  if (Array.isArray(v['nodes']) && v['nodes'].length > DIAGRAM_LIMITS.nodes) return `Tableau blanc : plus de ${DIAGRAM_LIMITS.nodes} éléments.`;
  if (Array.isArray(v['edges']) && v['edges'].length > DIAGRAM_LIMITS.edges) return `Tableau blanc : plus de ${DIAGRAM_LIMITS.edges} flèches.`;
  if (Array.isArray(v['sections']) && v['sections'].length > WHITEBOARD_LIMITS.sections) return `Tableau blanc : plus de ${WHITEBOARD_LIMITS.sections} sections.`;
  const images = imagesProblem(v);
  if (images) return images;
  const strokes: unknown = v['strokes'];
  if (!Array.isArray(strokes)) return null;
  if (strokes.length > WHITEBOARD_LIMITS.strokes) return `Tableau blanc : plus de ${WHITEBOARD_LIMITS.strokes} tracés.`;
  let numbers = 0;
  for (const stroke of strokes as unknown[]) {
    if (typeof stroke !== 'object' || stroke === null || Array.isArray(stroke)) continue;
    const s = stroke as { id?: unknown; points?: unknown };
    const points = s.points;
    if (!Array.isArray(points)) continue;
    if (points.length > 2 * WHITEBOARD_LIMITS.pointsPerStroke) return `${strokeName(s.id)} : plus de ${WHITEBOARD_LIMITS.pointsPerStroke} points.`;
    numbers += points.length;
    if (numbers > 2 * WHITEBOARD_LIMITS.totalPoints) return `Tableau blanc : plus de ${WHITEBOARD_LIMITS.totalPoints} points en tout.`;
  }
  return null;
}

/** Schéma `zod` d'un tableau blanc : bornes de nombre d'abord, forme stricte ensuite, structure enfin. */
export const whiteboardModelSchema = z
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

export type WhiteboardModel = Shape;
export type WhiteboardNode = WhiteboardModel['nodes'][number];
export type WhiteboardEdge = WhiteboardModel['edges'][number];
export type WhiteboardSection = NonNullable<WhiteboardModel['sections']>[number];
export type WhiteboardStroke = WhiteboardModel['strokes'][number];
export type WhiteboardImage = NonNullable<WhiteboardModel['images']>[number];

/** Valide une valeur quelconque ; rend le modèle (copie neuve, clés connues seulement) ou lève un refus en français. */
export function checkWhiteboard(value: unknown): WhiteboardModel {
  // Format plus récent que celui de ce poste : même règle que les schémas, jugée ici au-delà de la version la plus récente
  // du tableau blanc (5 depuis D-1086 : formes et textes de plusieurs lignes).
  const newer = newerFormatIn(value, WHITEBOARD_LINES_SCHEMA_VERSION);
  if (newer !== null) {
    throw new PosError('VALIDATION', `Schéma refusé : écrit par une version plus récente de l’application (format ${newer} ; ce poste lit le format ${WHITEBOARD_LINES_SCHEMA_VERSION}). Mettez l’application à jour pour le modifier.`, { newerFormat: newer });
  }
  const parsed = whiteboardModelSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
  throw refusal(issues[0]?.message ?? 'forme inattendue.', issues);
}

/**
 * Lit les octets d'un fichier de tableau blanc. La taille est contrôlée **avant** tout décodage et toute analyse ; un texte
 * qui n'est pas de l'UTF-8 ou du JSON est refusé ; le contenu est ensuite validé en entier (`checkWhiteboard`).
 */
export function parseWhiteboardBytes(bytes: Uint8Array): WhiteboardModel {
  if (bytes.byteLength > DIAGRAM_LIMITS.maxBytes) throw tooBig();
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    // Texte non UTF-8, JSON mal formé ou imbriqué au point d'épuiser la pile de l'analyseur : même refus, rien n'est lu.
    throw refusal('le fichier n’est pas un schéma lisible (JSON attendu).');
  }
  return checkWhiteboard(value);
}

/**
 * Valide puis écrit un tableau blanc en octets (JSON, UTF-8). Les clés sortent dans l'ordre du format, quelle que soit la
 * valeur reçue ; la taille est contrôlée avant de rendre les octets.
 */
export function encodeWhiteboard(value: unknown): { model: WhiteboardModel; bytes: Uint8Array } {
  const model = checkWhiteboard(value);
  const bytes = new TextEncoder().encode(JSON.stringify(model));
  if (bytes.byteLength > DIAGRAM_LIMITS.maxBytes) throw tooBig();
  return { model, bytes };
}

/** Tableau blanc vide : aucun élément, aucune flèche, aucun tracé. */
export function emptyWhiteboard(): WhiteboardModel {
  return checkWhiteboard({ schemaVersion: WHITEBOARD_SCHEMA_VERSION, kind: WHITEBOARD_KIND, nodes: [], edges: [], strokes: [] });
}
