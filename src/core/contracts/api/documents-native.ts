/**
 * Contrat du module `documents` : lecture et édition d'un document dans Project OS (blocs, commentaires, diapositives,
 * feuilles, écarts entre versions). Réexporté par `documents.ts`.
 */
import { z } from 'zod';
import type { VersionOriginal } from './documents-versions';
import { liveSourceSchema, type LiveData, type LiveSource } from './documents-live';

export * from './documents-live';

/* ------------------------------------------------------------------ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

/**
 * Bornes de l'édition dans Project OS (choix réversibles). `fileBytes` : un DOCX plus gros n'est pas proposé à l'édition (il reste
 * consultable et modifiable dans l'éditeur du poste) ; `blocks`, `rows`, `columns`, `text` : bornes d'une demande d'enregistrement,
 * contrôlées avant toute lecture du fichier. `lockedText` : texte d'un passage verrouillé donné pour la copie.
 */
export const NATIVE_LIMITS = { fileBytes: 16 * 1024 * 1024, blocks: 2000, rows: 2000, columns: 30, text: 20_000, paragraphs: 5000, cells: 10_000, lockedText: 200_000 } as const;

/**
 * Formats d'export d'une version, écrits sans programme tiers (`documents.exportNative`). D-288 (Doc-C, ajout) : `original`,
 * copie à l'identique d'une version de **tout** format (XLSX, PPTX, DOCX, PDF, ODT…) dans son extension d'origine. D-593 (ajout) :
 * `odt`, `html`, `md`, `txt`, écrits depuis les blocs d'un document Word (`core/documents/open-formats.ts`).
 */
export const NATIVE_EXPORT_FORMATS = ['docx', 'pdf', 'original', 'odt', 'html', 'md', 'txt'] as const;
export type NativeExportFormat = (typeof NATIVE_EXPORT_FORMATS)[number];

/**
 * Passage d'un paragraphe libre : texte et mise en forme simple (gras, italique, souligné ; une seule à la fois). L'écran le
 * réécrit avec les marques de l'éditeur riche (`**gras**`, `*italique*`, `++souligné++`).
 */
export interface NativeSpan {
  /** D-590 (ajout) : `s` (barré) et `link` (lien vers `href`). */
  kind: 'text' | 'strong' | 'em' | 'u' | 's' | 'link';
  text: string;
  /** D-590 (ajout) : autres mises en forme du même passage (gras **et** italique…), dans l'ordre de `NATIVE_FORMATS`. */
  plus?: NativeFormat[];
  /** D-590 (ajout) : adresse d'un lien, jugée sûre par `safeRichLink`. */
  href?: string;
  /** D-608 (ajout) : couleur du texte, six chiffres hexadécimaux en majuscules, sans `#`. */
  color?: string;
  /** D-608 (ajout) : couleur derrière le texte (surligné), même écriture. */
  fill?: string;
  /** D-754 (ajout) : taille du texte, en points (demi-points admis). Absente : celle du paragraphe. */
  size?: number;
}
/** D-754 — tailles de texte admises, en points. */
export const NATIVE_TEXT_SIZE = { min: 6, max: 96 } as const;

/** D-754 — côté de la page où se range une image que le texte contourne. */
export const NATIVE_WRAPS = ['left', 'right'] as const;
export type NativeWrap = (typeof NATIVE_WRAPS)[number];

/** D-754 — traits d'un tableau, hors du quadrillage entier : entre les lignes seulement, ou aucun. */
export const NATIVE_TABLE_LINES = ['rows', 'none'] as const;
/**
 * D-754 — aspect d'un tableau, tel que Project OS sait le montrer et le changer. Une clé absente : aspect ordinaire (quadrillage, en-tête
 * en gras, colonnes égales), ou écrit d'une façon propre au fichier, qui est alors gardée telle quelle.
 */
export interface NativeTableLook {
  /** Fond de la ligne d'en-tête, six chiffres hexadécimaux en majuscules ; son texte passe en blanc sur un fond sombre. */
  fill?: string;
  lines?: (typeof NATIVE_TABLE_LINES)[number];
  /** La première ligne est une ligne comme les autres (colonnes de texte côte à côte). */
  plain?: true;
  /** Part de chaque colonne dans la largeur du tableau, en pour cent. */
  widths?: number[];
  /** Colonnes gardées égales, même quand une liste remplit le tableau (D-1422) ; absent : chacune prend alors la place de son contenu. */
  even?: true;
}

/** D-590 — mises en forme d'un passage, dans l'ordre où elles s'écrivent. */
export const NATIVE_FORMATS = ['strong', 'em', 'u', 's'] as const;
export type NativeFormat = (typeof NATIVE_FORMATS)[number];

/**
 * D-590 — rôle d'un paragraphe : élément de liste à puces ou numérotée, case à cocher (`todo`, `done` : cochée), citation, encadré,
 * code. Absent : paragraphe ordinaire.
 */
export const NATIVE_ROLES = ['bullet', 'number', 'todo', 'done', 'quote', 'callout', 'code'] as const;
export type NativeRole = (typeof NATIVE_ROLES)[number];

/** D-590 — niveau d'un intertitre. Absent : intertitre des modèles de la bibliothèque (se montre comme un niveau 1). */
export type NativeLevel = 1 | 2 | 3;
/** D-608 — alignement d'un titre, d'un paragraphe ou d'une image. Absent : à gauche, ou celui que donnent les réglages du fichier. */
export const NATIVE_ALIGNS = ['center', 'right', 'justify'] as const;
export type NativeAlign = (typeof NATIVE_ALIGNS)[number];
/** D-590 — retrait le plus profond d'un élément de liste (0 : premier niveau). */
export const NATIVE_DEPTH_MAX = 8;

/**
 * Valeur reliée à une donnée du projet (contrôle de contenu `pos:` posé par la génération) : `key` est la clé de l'écart
 * (`documents.divergences`, même règle `valueKey`) ; `text` le texte actuel dans le document.
 */
export interface NativeLink {
  key: string;
  text: string;
  /** Vrai : la valeur est encore le marqueur visible d'une valeur absente (à saisir par une personne). */
  missing: boolean;
  /** D-715 (ajout) — début de la valeur dans le texte du bloc ou de la cellule, donné seulement si le même texte y figure avant elle. */
  at?: number;
  /** D-1493 (ajout) : passages de la valeur, si elle est mise en forme (gras, italique, souligné). Se montrent et s'impriment ; ils ne se changent pas ici. */
  spans?: NativeSpan[];
}

/**
 * Bloc d'une version lue par `documents.readNative` (sous-ensemble DOCX écrit par la bibliothèque générique : titre, intertitre,
 * champ « libellé : valeur », paragraphe, tableau). `links` : valeurs reliées du bloc, dans l'ordre. Un contenu hors de ce
 * sous-ensemble (image, style, révision, commentaire, champ calculé, cellule fusionnée…) est un bloc `locked` : montré, gardé tel
 * quel à l'enregistrement, jamais modifié par Project OS ; `reason` dit pourquoi.
 *
 * D-590 (ajouts) : `level` (intertitre), `role` et `depth` (paragraphe de liste, case, citation, encadré, code), `list` (numérotation
 * Word à laquelle appartient un élément numéroté), `divider` (trait de séparation, ou saut de page si `page`). `styled` : le bloc
 * porte une mise en forme de Word (style, police, taille…) que Project OS garde telle quelle sans la montrer ni l'imprimer.
 *
 * D-608 (ajouts) : `align` ; `image`, une image seule dans son paragraphe. `picture` : son repère dans `NativeDocument.pictures` ;
 * `alt` : ce qu'elle montre, lu à qui ne la voit pas ; `width` et `height` : taille imprimée, en millimètres.
 */
export type NativeBlock =
  | { kind: 'title' | 'heading'; text: string; links: NativeLink[]; level?: NativeLevel; align?: NativeAlign; styled?: true }
  | { kind: 'field'; label: string; text: string; links: NativeLink[] }
  | { kind: 'text'; text: string; links: NativeLink[]; spans: NativeSpan[]; role?: NativeRole; depth?: number; list?: string; align?: NativeAlign; styled?: true }
  | { kind: 'table'; columns: string[]; rows: { cells: string[]; links: NativeLink[][] }[]; look?: NativeTableLook; styled?: true }
  | { kind: 'divider'; page?: true }
  | { kind: 'image'; picture: string; alt: string; width: number; height: number; align?: NativeAlign; /** D-754 : le texte passe à côté. */ wrap?: NativeWrap; styled?: true }
  /**
   * D-717, D-718 — liste ou graphique du projet. `data` : ce que porte le fichier, à sa date. `source` : ce qui le tient à jour, `null` si
   * le fichier l'a perdu. `elsewhere` : il vient d'un autre projet ; il garde ses données tant que personne ne le règle ici.
   */
  | { kind: 'live'; source: LiveSource | null; data: LiveData; elsewhere?: true }
  /**
   * `tied` : repères partagés avec un autre passage verrouillé (sommaire, signet) ; deux passages du même repère gardent leur ordre.
   * `full` : texte entier, présent s'il diffère de `preview` (une ligne par paragraphe ou par ligne de tableau, une tabulation entre deux
   * cellules). Il ne sert qu'à la copie : jamais comparé, jamais renvoyé à l'enregistrement.
   */
  | { kind: 'locked'; reason: string; preview: string; tied?: string[]; full?: string };

/** D-608 — image d'une page : type jugé par ses octets, contenu en base64. */
export interface NativePicture {
  mime: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
  data: string;
}
export type NativePictures = Record<string, NativePicture>;

/** Résultat de `documents.readNative`. */
export interface NativeDocument {
  documentId: string;
  versionId: string;
  version: number;
  /** Dernière version du document : à rendre comme `baseVersion` et `baseVersionId` à l'enregistrement. */
  latestVersion: number;
  latestVersionId: string;
  fileName: string;
  title: string;
  /** Vrai si la version peut être modifiée dans Project OS ; sinon `refusal` dit pourquoi, et `blocks` est vide. */
  editable: boolean;
  refusal: string | null;
  blocks: NativeBlock[];
  /** D-608 (ajout) — images citées par les blocs `image`, par repère. Absent s'il n'y en a pas. */
  pictures?: NativePictures;
  /** D-288 (Doc-G, ajout) — présentation PowerPoint (`.pptx`) modifiable : diapositives dans l'ordre (`blocks` est vide). */
  slides?: NativeSlide[];
  /** D-288 (Doc-G, ajout) — classeur Excel (`.xlsx`) modifiable : feuilles dans l'ordre des onglets (`blocks` est vide). */
  sheets?: NativeSheet[];
  /** D-288 (Doc-G, ajout) — pertes dites avant toute saisie (présentation, classeur). Absent pour un document Word. */
  losses?: string[];
  /**
   * D-288 (Doc-I, ajout) — document Word : commentaires de relecture du fichier (`word/comments.xml`), dans l'ordre du document.
   * Absent si le fichier n'en porte aucun. Lecture seule : Project OS ne les modifie, ne les retire ni ne les ajoute.
   */
  comments?: NativeComment[];
  /**
   * D-288 (Doc-I, ajout) — document Word : révisions suivies du corps, non acceptées, dans l'ordre du document. Absent si le corps
   * n'en porte aucune. Un bloc qui porte une révision est verrouillé (motif « révisions ») : Project OS ne l'accepte ni ne la rejette.
   */
  revisions?: NativeRevision[];
  /** D-288 (Doc-I, ajout) — au-delà de `NATIVE_REVIEW_LIMITS.items`, nombre de commentaires et de révisions non listés. Absent sinon. */
  reviewOmitted?: { comments: number; revisions: number };
  /** D-288 (Doc-I, ajout) — document Word : en-tête par défaut de la dernière section, en texte. Absent s'il n'y en a pas. */
  header?: NativeRunningText;
  /** D-288 (Doc-I, ajout) — document Word : pied de page par défaut de la dernière section, en texte. Absent s'il n'y en a pas. */
  footer?: NativeRunningText;
}

/**
 * D-288 (Doc-I, ajout) — bornes de la lecture des annotations : éléments listés par sorte, caractères d'un texte, d'un passage et
 * (relance 1) d'un auteur, d'une date ou d'un identifiant (au-delà : « … »).
 */
export const NATIVE_REVIEW_LIMITS = { items: 2000, text: 2000, passage: 300, name: 200 } as const;

/**
 * D-288 (Doc-F, ajout) — relevé de préservation : état d'une partie d'un paquet Office (DOCX, XLSX, PPTX) entre une version et la
 * précédente. Comparaison des octets décompressés de chaque partie ; aucun contenu n'est rendu.
 */
export type PackagePartStatus = 'identical' | 'modified' | 'added' | 'removed';

/** D-288 (Doc-F, ajout) — familles de parties d'un paquet Office, dans l'ordre du relevé. */
export const PACKAGE_CATEGORIES = ['text', 'styles', 'headersFooters', 'comments', 'media', 'properties', 'structure'] as const;
export type PackageCategory = (typeof PACKAGE_CATEGORIES)[number];

/**
 * D-288 (Doc-F, ajout) — une famille du relevé : `status` (`absent` : aucune partie de cette famille dans les deux versions),
 * nombre de parties par état, et les parties **non identiques** (nom de partie et état ; au plus `PACKAGE_DIFF_LIMITS.names`,
 * `omitted` dit le reste). Aucun texte, aucune donnée du document.
 */
export interface PackageCategoryChange {
  category: PackageCategory;
  status: PackagePartStatus | 'absent';
  counts: Record<PackagePartStatus, number>;
  parts: Array<{ name: string; status: Exclude<PackagePartStatus, 'identical'> }>;
  omitted: number;
}

/**
 * D-288 (Doc-F, ajout) — réponse de `documents.versionChanges`. `previousVersion` : numéro de la version comparée (`null` pour la
 * première version). `available` faux : relevé impossible, `reason` le dit (première version, autre format, fichier trop gros ou
 * hostile, version altérée) ; `categories` est alors vide. `original` : fichier d'origine gardé de cette version, s'il y en a un.
 */
export interface VersionChanges {
  documentId: string;
  versionId: string;
  version: number;
  previousVersion: number | null;
  format: 'docx' | 'xlsx' | 'pptx' | null;
  available: boolean;
  reason: string | null;
  categories: PackageCategoryChange[];
  original: VersionOriginal | null;
}

/**
 * D-288 (Doc-F, ajout) — bornes du relevé (paquet hostile : refus nommé, jamais de gel) : taille de chaque fichier (celle de
 * l'éditeur natif, Doc-I), total décompressé de chaque paquet, nombre de parties, noms de parties listés par famille, longueur d'un
 * nom de partie montré, durée de lecture des deux paquets (millisecondes).
 */
export const PACKAGE_DIFF_LIMITS = { fileBytes: NATIVE_LIMITS.fileBytes, expandedBytes: 64 * 1024 * 1024, parts: 5000, names: 100, name: 200, millis: 4000 } as const;

/** D-288 (Doc-I, ajout) — commentaire de relecture d'un document Word, lu par `documents.readNative`. */
export interface NativeComment {
  /** Identifiant du commentaire dans le fichier (`w:id`). */
  id: string;
  /** Auteur tel qu'écrit dans le fichier (vide s'il manque). */
  author: string;
  /** Date telle qu'écrite dans le fichier (ISO 8601), ou `null`. */
  date: string | null;
  /** Texte du commentaire, un paragraphe par ligne (borné). */
  text: string;
  /** Passage visé dans le corps (borné) ; vide pour un commentaire posé sur un point. */
  passage: string;
  /** Rang dans `blocks` du bloc où commence le passage, ou `null` (commentaire hors du corps). */
  block: number | null;
}

/** D-288 (Doc-I, ajout) — révision suivie d'un document Word, lue par `documents.readNative`. */
export interface NativeRevision {
  /** Insertion, suppression, déplacement (origine, destination), mise en forme modifiée. */
  kind: 'insertion' | 'deletion' | 'moveFrom' | 'moveTo' | 'format';
  author: string;
  date: string | null;
  /** Texte inséré, supprimé, déplacé ou remis en forme (borné) ; vide pour une marque de paragraphe ou de ligne sans texte. */
  text: string;
  /** Rang dans `blocks` du bloc qui porte la révision (verrouillé), ou `null` (propriétés de section). */
  block: number | null;
}

/** D-288 (Doc-I, ajout) — morceau d'une ligne d'en-tête ou de pied : texte, numéro de la page, nombre de pages. */
export type NativeRunningPiece = { kind: 'text'; text: string } | { kind: 'page' } | { kind: 'pages' };

/** D-288 (Doc-I, ajout) — en-tête ou pied de page d'un document Word, en texte : une ligne par paragraphe non vide (bornées). */
export interface NativeRunningText {
  /** Partie du paquet (`word/header1.xml`). */
  part: string;
  lines: NativeRunningPiece[][];
  /**
   * Relance 1 (ajout) : la partie porte une révision non acceptée ; le PDF natif est alors refusé (jamais un état accepté imprimé).
   * Relance 3 : la partie est alors rendue même si `lines` est vide (révision suivie sans texte lisible : texte supprimé, marque de
   * paragraphe insérée, mise en forme modifiée sur un paragraphe vide, image insérée…).
   */
  revised?: true;
}

/**
 * D-288 (Doc-G, ajout) — paragraphe d'une diapositive ou de ses notes de l'orateur, lu par `documents.readNative`. Règle « sans
 * perte ou verrouillé » : un paragraphe modifiable est réécrit en un seul passage avec sa mise en forme commune ; un paragraphe
 * verrouillé (`locked` : motif) est montré et gardé tel quel.
 */
export interface NativeSlideParagraph {
  /** Partie du paquet (`ppt/slides/slide2.xml`, `ppt/notesSlides/notesSlide1.xml`) : à rendre à l'enregistrement. */
  part: string;
  /** Rang du paragraphe dans la partie (ordre du document, à partir de 0) : à rendre à l'enregistrement. */
  paragraph: number;
  text: string;
  /** Paragraphe du cadre « titre » de la diapositive. */
  title: boolean;
  /** Cellule d'un tableau : rang du tableau dans la diapositive, ligne, colonne (à partir de 0). */
  cell: { table: number; row: number; col: number } | null;
  locked: string | null;
}

/** D-288 (Doc-G, ajout) — diapositive d'une présentation lue par `documents.readNative`. */
export interface NativeSlide {
  /** Rang de présentation (1, 2…), diapositives masquées comprises. */
  number: number;
  part: string;
  hidden: boolean;
  paragraphs: NativeSlideParagraph[];
  /** Notes de l'orateur (cadre « corps »), trouvées par la relation de la diapositive. */
  notes: NativeSlideParagraph[];
  /**
   * D-288 (b3-editeur, ajout) — motif pour lequel la diapositive ne se duplique pas dans Project OS (média lié, contrôle,
   * graphique, partie inconnue…) ; `null` : elle se duplique. Elle se déplace et se retire dans tous les cas.
   */
  copyLock?: string | null;
}

/** D-288 (Doc-G, ajout) — cellule d'une feuille : texte affiché à la française, nature, motif de verrouillage. */
export interface NativeSheetCell {
  /** Référence (`B3`). */
  ref: string;
  text: string;
  kind: 'text' | 'number' | 'date' | 'empty';
  locked: string | null;
}

/** D-288 (Doc-G, ajout) — feuille d'un classeur lue par `documents.readNative` ; `locked` : feuille non modifiable ici (sans cellule). */
export interface NativeSheet {
  name: string;
  locked: string | null;
  /** Nombre de colonnes de la grille (de A à la dernière colonne lue). */
  columns: number;
  rows: { line: number; cells: NativeSheetCell[] }[];
}

/** Texte d'un bloc édité dans Project OS : jamais rogné (les espaces saisis sont gardés), borné. */
const nativeText = z.string().max(NATIVE_LIMITS.text, `Un bloc dépasse ${NATIVE_LIMITS.text.toLocaleString('fr-FR')} caractères.`);
/** Rang d'un bloc (ou d'une ligne de tableau) dans la version de départ lue par `documents.readNative`. */
const nativeFrom = z.number().int().min(0).max(NATIVE_LIMITS.blocks * 2);
/**
 * Bloc envoyé à `documents.saveNativeVersion`. `keep` : bloc de la version de départ gardé tel quel (obligatoire pour un bloc
 * `locked`). `from` : bloc de départ modifié (ses valeurs reliées gardent leur lien quand le texte fixe autour d'elles est
 * inchangé) ; absent : bloc nouveau. `marks` (paragraphe) : le texte porte les marques de l'éditeur riche.
 *
 * D-590 (ajouts). `spans` : passages du paragraphe (prioritaires sur `text`, qui reste le texte brut). `like` : rang d'un bloc de la
 * version de départ dont le bloc nouveau prend la mise en forme (jamais ses valeurs reliées) ; un même rang peut servir plusieurs
 * fois. `columnsFrom` : rang de départ de chaque colonne d'un tableau repris (`null` : colonne nouvelle), obligatoire quand le
 * nombre ou l'ordre des colonnes change. Un bloc repris peut changer de place et de genre.
 */
const nativeColor = z.string().regex(/^[0-9A-F]{6}$/, 'Une couleur s’écrit en six chiffres.').optional();
const nativeAlign = z.enum(NATIVE_ALIGNS).optional();
const pictureId = z.string().regex(/^[\w-]{1,80}$/);
/** Taille imprimée d'une image, en millimètres. */
const pictureSide = z.number().min(1, 'Une image mesure au moins 1 mm.').max(1000, 'Une image mesure au plus 1 mètre.');
/**
 * D-608 — images ajoutées à une page : PNG ou JPEG préparés par l'écran (`components/rich-editor/page/picture.ts`), jugés de nouveau par
 * leurs octets à l'écriture (`inspectWhiteboardImage`). `id` : repère cité par les blocs `image` nouveaux.
 */
export const nativePicturesSchema = z
  .array(z.strictObject({ id: pictureId, data: z.string().max(1_400_000, 'Une image dépasse 1 Mio.') }))
  .max(200, 'Au plus 200 images par enregistrement.');
export type NativePictureInput = z.infer<typeof nativePicturesSchema>[number];
const nativeSpanSchema = z
  .strictObject({ kind: z.enum(['text', ...NATIVE_FORMATS, 'link']), text: nativeText, plus: z.array(z.enum(NATIVE_FORMATS)).max(NATIVE_FORMATS.length).optional(), href: z.string().max(2048).optional(), color: nativeColor, fill: nativeColor, size: z.number().min(NATIVE_TEXT_SIZE.min, `Un texte mesure au moins ${NATIVE_TEXT_SIZE.min} points.`).max(NATIVE_TEXT_SIZE.max, `Un texte mesure au plus ${NATIVE_TEXT_SIZE.max} points.`).multipleOf(0.5).optional() })
  .refine((s) => (s.kind === 'link') === (s.href !== undefined), 'Un lien porte une adresse, et lui seul.');
const nativeTableLook = z.strictObject({
  fill: nativeColor,
  lines: z.enum(NATIVE_TABLE_LINES).optional(),
  plain: z.literal(true).optional(),
  widths: z.array(z.number().min(1).max(100)).max(NATIVE_LIMITS.columns).optional(),
  even: z.literal(true).optional(),
});
export const nativeEditBlockSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('keep'), from: nativeFrom }),
  z.strictObject({ kind: z.enum(['title', 'heading']), text: nativeText, level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(), align: nativeAlign, from: nativeFrom.optional(), like: nativeFrom.optional() }),
  z.strictObject({ kind: z.literal('field'), label: nativeText, text: nativeText, from: nativeFrom.optional() }),
  z.strictObject({
    kind: z.literal('text'),
    text: nativeText,
    marks: z.boolean().optional(),
    spans: z.array(nativeSpanSchema).max(NATIVE_LIMITS.paragraphs).optional(),
    role: z.enum(NATIVE_ROLES).optional(),
    depth: z.number().int().min(0).max(NATIVE_DEPTH_MAX).optional(),
    align: nativeAlign,
    from: nativeFrom.optional(),
    like: nativeFrom.optional(),
  }),
  z.strictObject({ kind: z.literal('divider'), page: z.literal(true).optional() }),
  z.strictObject({ kind: z.literal('image'), picture: pictureId, alt: z.string().max(1000, 'La description d’une image compte au plus 1 000 caractères.'), width: pictureSide, height: pictureSide, align: nativeAlign, wrap: z.enum(NATIVE_WRAPS).optional(), from: nativeFrom.optional() }),
  /** D-717, D-718 — les données ne viennent jamais de l'écran : le service les lit au moment d'enregistrer. */
  z.strictObject({ kind: z.literal('live'), source: liveSourceSchema, from: nativeFrom.optional() }),
  z.strictObject({
    kind: z.literal('table'),
    from: nativeFrom.optional(),
    columns: z.array(nativeText).min(1).max(NATIVE_LIMITS.columns),
    columnsFrom: z.array(z.number().int().min(0).max(NATIVE_LIMITS.columns).nullable()).max(NATIVE_LIMITS.columns).optional(),
    look: nativeTableLook.optional(),
    rows: z.array(z.strictObject({ cells: z.array(nativeText).max(NATIVE_LIMITS.columns), from: nativeFrom.optional() })).max(NATIVE_LIMITS.rows, `Un tableau compte au plus ${NATIVE_LIMITS.rows} lignes.`),
  }),
]);
export type NativeEditBlock = z.infer<typeof nativeEditBlockSchema>;
