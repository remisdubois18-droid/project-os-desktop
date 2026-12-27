/**
 * CONTRAT DE MODULE « boards » — responsable : chantier D1B (colonnes du tableau Kanban, UC-16, UC-37, UC-42).
 * Les méthodes de ce module sont préfixées par `board.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un tableau = (projet, clé de la vue Kanban). **K-LIBRE : les colonnes sont libres sur tous les projets** ; la méthode ne les
 *   fixe plus (D-64 (3)) et le tableau ne change jamais l'étape d'une carte (D-66). Un projet à étapes naît avec une colonne
 *   de départ par étape (crochet de création, identifiants calculés) ou les reçoit par la migration `boards.0004_free_columns` ;
 *   depuis l'étape 3 de K-LIBRE, `BoardState.mode` est toujours `free` et `display` toujours vide ; `board.setDisplay` et
 *   `board.resetDisplay` restent au contrat pour le rejeu d'un poste ancien (stockés sans effet, aucune ligne au Journal) et sont
 *   refusés à l'origine ; un nom de colonne ne contient ni saut de ligne ni caractère de contrôle ;
 * - trois tables répliquées de portée projet : `board_columns` (colonnes), `board_placements` (colonne d'une carte, étape
 *   ou non), `board_display` (ancien réglage d'affichage des étapes, conservé, sans effet à terme). `Item` et `items.*` ne
 *   changent pas ; la méthode n'est jamais modifiée (aucune version, aucun brouillon) ;
 * - toutes les écritures posent une **valeur absolue** (rang, colonne, nom, masquage) : le rejeu est identique sur tous les
 *   postes. Le service valide la forme d'un rang, il ne le calcule jamais ;
 * - `board.removeColumn` reçoit la colonne d'arrivée **et** la liste des cartes à ranger : rien n'est calculé d'après l'état du
 *   poste qui rejoue ;
 * - T4a (« Archiver » une carte, restaurable, D-64 (1)) : table répliquée `board_archived_cards` (portée projet, clé = la carte).
 *   `board.archiveCards` / `board.restoreCards` reçoivent une liste de 1 à 500 cartes ; une liste dont **une seule** carte est d'un
 *   autre projet ou de forme hostile est refusée **en entier** (à l'origine comme au rejeu, sans l'indulgence de `removeColumn`).
 *   Archiver ne touche ni `Item`, ni `items.*`, ni rang, ni rangement, ni étape (D-66) ; `board.getArchive` ne rend jamais un titre.
 * - T4b (« Archiver » une colonne, D-87) : table répliquée `board_archived_columns` (portée projet, clé = la colonne, tableau = la vue).
 *   `board.archiveColumn` / `board.restoreColumn` ; une colonne archivée garde son nom, sa place, sa limite et ses rangements, et
 *   emporte ses cartes. `board.removeColumn` **reste au contrat pour le rejeu d'un poste ancien** et est **refusé à l'origine**
 *   (précédent de `board.setDisplay`) : plus aucune suppression définitive. `board.archiveColumnCards` (toutes les cartes affichées
 *   d'une colonne, liste comparée à l'état réel à l'origine) et `board.moveAllCards` (rangs absolus décidés par l'écran) : une ligne de
 *   Journal par carte. Une liste dont une seule carte ou colonne est d'un autre projet est refusée **en entier**, à l'origine et au rejeu.
 * - T4b (colonne des cartes nouvelles) : table répliquée `board_intake` (une ligne par tableau) ; `board.setIntakeColumn` reçoit la colonne
 *   choisie, l'ancienne colonne d'accueil et la liste des cartes sans rangement (rangées dans l'ancienne : rien ne bouge à l'écran).
 * - T5a (choisir plusieurs cartes) : `board.moveCards` déplace une liste de 1 à 500 cartes, **chacune avec sa colonne d'arrivée et son rang
 *   absolus** (c'est ce qui rend « Annuler » possible en une opération : l'écran renvoie les anciens couples). Tout ou rien : une carte
 *   d'un autre projet, de forme hostile ou interdite refuse la liste entière, à l'origine comme au rejeu. Aucune étape ne change (D-66).
 *   Elle rend `{ changedIds }` (les identifiants **envoyés** qui ont réellement changé), jamais un état du projet : un compte à lecture
 *   partielle peut écrire sans lire.
 * - T5b (modèles de carte) : trois tables répliquées de portée projet, `board_card_templates`, `board_card_template_labels` (étiquettes gardées
 *   par leur **nom**) et `board_card_template_entries` (cases) ; elles voyagent dans le fichier du projet. `board.saveTemplate` (identifiants
 *   du modèle et de ses cases créés par `newEntityId()`, imposés au rejeu), `board.archiveTemplate` / `board.restoreTemplate` (idempotentes ;
 *   un modèle ne se supprime pas et ne se modifie pas), `board.getTemplates` (lecture entière du projet exigée ; lecture défensive).
 *   Aucune de ces méthodes ne change une carte, une étape ou un nombre du projet (D-66). L'enregistrement rend `{ id }`, l'archivage et la
 *   restauration `{ changed }` : jamais un état du projet (un compte à écriture limitée n'apprend rien des autres modèles).
 * - l3-6 (D-293 Q28, ajout seul) : le chef de projet choisit, pour son projet, si déplacer une carte change son statut. Table répliquée
 *   `board_status_choice` (portée projet, une ligne par projet ; absence = pas encore répondu : le statut suit la colonne, D-321). `board.setStatusChoice`
 *   pose une valeur absolue ; `BoardState.statusChoice` (le choix du projet) et `BoardState.statusColumns` (colonnes de départ existantes
 *   de la vue, archivées comprises) ne sont rendus que pour un tableau à statuts communs. Le dépôt lui-même passe par `items.transition`
 *   (mêmes droits et conditions que la fiche) : le tableau ne calcule rien au rejeu ; l'affichage dérive de `core/domain/board-status.ts`.
 * - D-551, D-552 (ajout seul) : présentation du tableau, enregistrée dans le projet et sans effet sur les cartes. Trois tables répliquées de
 *   portée projet : `board_column_looks` (couleur, consigne, minimum d'une colonne), `board_card_covers` (couverture d'une carte : une couleur
 *   ou une image parmi ses pièces jointes) et `board_views` (affichages gardés sous un nom). Toutes les écritures posent des valeurs absolues.
 * - D-553 (ajout seul) : `board.getFlow` relit au Journal les changements de statut des cartes du tableau ; aucune écriture, aucune table.
 * - D-734 (ajout seul) : `board.getImages` rend l'image de chaque élément du projet, pour la galerie ; aucune écriture, aucune table.
 */
import { z } from 'zod';
import { BOARD_CREATE_MAX, BOARD_LABEL_CONTROL, BOARD_LABEL_CONTROL_MESSAGE, BOARD_LABEL_MAX, BOARD_REMOVE_MAX_CARDS } from '../../domain/board';
import { BOARD_LIMIT_MAX, BOARD_LIMIT_MIN, LIMIT_PROBLEM } from '../../domain/board-limits';
import type { BoardDoneRecord } from '../../domain/board-done';
import { ARCHIVE_MAX_CARDS } from '../../domain/board-archive';
import { TEMPLATE_ENTRIES_MAX, TEMPLATE_ENTRY_MAX, TEMPLATE_LABEL_NAME_MAX, TEMPLATE_LABELS_MAX, TEMPLATE_TITLE_MAX } from '../../domain/board-templates';
import { fieldValuesSchema, idSchema, replayIdSchema, type ModuleApi } from './common';
import { SORT_CRITERIA } from '../../domain/board-sort';
import { COLUMN_NOTE_MAX, MIN_PROBLEM, VIEW_NAME_MAX, type ColumnLook } from '../../domain/board-look';
import { CARD_DETAILS, EXTRA_FIELDS_MAX, type BoardDisplay } from '../../domain/board-display';
import { LABEL_COLORS, type LabelColorKey } from '../../domain/labels';
import type { ProjectBoard } from '../entities';
import { PROJECT_BOARD_NAME_MAX } from '../../domain/project-boards';
import type { FlowCard } from '../../domain/board-flow';

export type { BoardDoneRecord };

/** Une carte archivée, sans titre (l'écran joint avec `items.list`) ; `columnId` : colonne de son rangement dans le tableau annoncé, ou `null`. */
export interface BoardArchivedCardRecord {
  itemId: string;
  archivedAt: string;
  archivedBy: string;
  columnId: string | null;
}

/** Une colonne archivée (T4b), sans nom (l'écran joint avec `board.get`) ; `cardIds` : les cartes qui y sont rangées (non supprimées, non archivées une à une), calculées à la lecture. */
export interface BoardArchivedColumnRecord {
  columnId: string;
  archivedAt: string;
  archivedBy: string;
  cardIds: string[];
}

/** Cartes et colonnes archivées d'un projet (T4a, T4b), non supprimées, dans l'ordre de l'archivage. */
export interface BoardArchiveState {
  projectId: string;
  viewKey: string | null;
  cards: BoardArchivedCardRecord[];
  /** Colonnes archivées du tableau annoncé (sans `viewKey` : de tous les tableaux du projet). */
  columns: BoardArchivedColumnRecord[];
  /** Colonne choisie pour recevoir les cartes nouvelles (T4b, tableau annoncé) ; `null` : aucun réglage (la première colonne non archivée). Sans `viewKey` : toujours `null`. */
  intakeColumnId: string | null;
}

/** Cartes cochées « Terminé » d'un projet (D3) : un repère du tableau, rangé dans `board_done`, que rien du projet ne lit. */
export interface BoardDoneState {
  projectId: string;
  done: BoardDoneRecord[];
}

/** Depuis K-LIBRE (étape 3) toujours `free` : les colonnes sont libres sur tous les projets. `fixed` n'est plus rendu, il reste dans le type pour les postes anciens. */
export type BoardApiMode = 'fixed' | 'free';

/** Colonne libre d'un tableau libre. */
export interface BoardColumnRecord {
  id: string;
  label: string;
  rank: string;
}

/** Colonne d'une carte d'un tableau libre (absence de ligne : première colonne). */
export interface BoardPlacementRecord {
  itemId: string;
  columnId: string;
}

/** Réglage d'affichage d'une étape de la méthode, pour ce projet. `null` : valeur de la méthode. */
export interface BoardDisplayRecord {
  stateKey: string;
  label: string | null;
  hidden: boolean;
  rank: string | null;
  mergedInto: string | null;
}

/** Limite de cartes d'une colonne (D2a) : `columnKey` est la clé de l'étape de la méthode ou l'identifiant de la colonne libre. */
export interface BoardLimitRecord {
  columnKey: string;
  limit: number;
}

/** État à jour d'un tableau : seules les données de son mode sont rendues (les réglages de l'autre mode restent stockés, ignorés). */
export interface BoardState {
  projectId: string;
  viewKey: string;
  mode: BoardApiMode;
  columns: BoardColumnRecord[];
  placements: BoardPlacementRecord[];
  display: BoardDisplayRecord[];
  /** Limites de cartes des colonnes de ce tableau (D2a), dans l'ordre des clés ; toujours rendu par `board.get`, vide sans limite. */
  limits?: BoardLimitRecord[];
  /** l3-6 : choix du chef de projet pour ce projet ; `null` : pas encore répondu. Absent : tableau sans statuts communs. */
  statusChoice?: BoardStatusChoice | null;
  /** l3-6 : colonnes de départ existantes de la vue (archivées comprises), même en « Non ». Absent : tableau sans statuts communs. */
  statusColumns?: BoardStatusColumnRecord[];
}

/** l3-6 (D-293 Q28) : choix « déplacer une carte change son statut », valeur du projet. */
export interface BoardStatusChoice {
  followsStatus: boolean;
  setAt: string;
  setBy: string;
}

/** l3-6 : une colonne de départ existante du tableau et le statut qu'elle porte. */
export interface BoardStatusColumnRecord {
  columnId: string;
  stateKey: string;
}

const viewKey = z.string().min(1).max(100);
/** Carte d'une opération d'archive : la forme d'un identifiant créé par l'application (une opération forgée est refusée en entier). */
const cardId = replayIdSchema;
const stateKey = z.string().min(1).max(100);
/** Forme d'un rang (celle de `rank.ts`) : 1 à 128 chiffres ou lettres non accentuées. */
const rank = z.string().regex(/^[0-9A-Za-z]{1,128}$/, 'La place doit compter de 1 à 128 chiffres ou lettres non accentuées.');
/** Plafond d'une liste de cartes déplacées d'un coup (même plafond que l'archive). */
const MOVE_CARDS_MAX = ARCHIVE_MAX_CARDS;
const label = z
  .string()
  .trim()
  .min(1, 'Le nom de la colonne est obligatoire.')
  .max(BOARD_LABEL_MAX, `Le nom d’une colonne tient en ${BOARD_LABEL_MAX} signes au plus.`)
  .refine((v) => !BOARD_LABEL_CONTROL.test(v), BOARD_LABEL_CONTROL_MESSAGE);
/** Nom d'affichage d'une étape : vide ou blanc = nom de la méthode. */
const displayLabel = z.string().trim().max(BOARD_LABEL_MAX, `Le nom d’une colonne tient en ${BOARD_LABEL_MAX} signes au plus.`).nullable();

const paletteColor = z.enum(LABEL_COLORS.map((c) => c.key) as [LabelColorKey, ...LabelColorKey[]]);
const shortKey = z.string().min(1).max(120);
/** Contenu d'un affichage gardé : l'affichage du tableau et, s'il a été gardé avec, le filtre. */
const boardViewConfigSchema = z.strictObject({
  display: z.strictObject({
    lanes: shortKey.nullable(),
    columns: shortKey.nullable(),
    hideEmpty: z.boolean(),
    hidden: z.array(z.enum(CARD_DETAILS)).max(CARD_DETAILS.length),
    fields: z.array(shortKey).max(EXTRA_FIELDS_MAX),
    compact: z.boolean(),
    sum: shortKey.nullable(),
  }) satisfies z.ZodType<BoardDisplay>,
  filter: z
    .strictObject({
      text: z.string().max(200),
      labelIds: z.array(z.string().max(200)).max(200),
      noLabel: z.boolean(),
      people: z.array(z.string().max(200)).max(200),
      noPerson: z.boolean(),
      due: z.array(z.string().max(20)).max(10),
      done: z.enum(['all', 'hide', 'only']),
      mine: z.boolean(),
    })
    .nullable(),
});

export const boardParams = {
  'board.get': z.strictObject({ projectId: idSchema, viewKey }),
  'board.createColumn': z.strictObject({ projectId: idSchema, viewKey, label, rank }),
  'board.createColumns': z.strictObject({
    projectId: idSchema,
    viewKey,
    columns: z.array(z.strictObject({ label, rank })).min(1, 'Aucune colonne à ajouter.').max(BOARD_CREATE_MAX, `On ne crée pas plus de ${BOARD_CREATE_MAX} colonnes à la fois.`),
  }),
  /** Les colonnes liées aux statuts de la méthode qui manquent à ce tableau (studio-1) ; rien ne manque : rien n'est écrit. */
  'board.addStatusColumns': z.strictObject({ projectId: idSchema, viewKey }),
  'board.updateColumn': z
    .strictObject({ projectId: idSchema, id: idSchema, label: label.optional(), rank: rank.optional() })
    .refine((p) => p.label !== undefined || p.rank !== undefined, 'Rien à changer : donnez un nom ou une place.'),
  'board.removeColumn': z.strictObject({
    projectId: idSchema,
    viewKey,
    id: idSchema,
    /** Où vont les cartes de la colonne retirée ; absent : la colonne doit être vide. */
    destinationId: idSchema.optional(),
    /** Les cartes de la colonne, telles que l'écran les a affichées (comparées à l'état réel à l'origine). */
    cardIds: z.array(idSchema).max(BOARD_REMOVE_MAX_CARDS, `La colonne contient plus de ${BOARD_REMOVE_MAX_CARDS} cartes : déplacez-en d’abord une partie.`),
  }),
  'board.placeCard': z.strictObject({ itemId: idSchema, viewKey, columnId: idSchema, rank: rank.optional() }),
  'board.setDisplay': z
    .strictObject({
      projectId: idSchema,
      viewKey,
      stateKey,
      label: displayLabel.optional(),
      hidden: z.boolean().optional(),
      rank: rank.nullable().optional(),
      mergedInto: stateKey.nullable().optional(),
    })
    .refine((p) => p.label !== undefined || p.hidden !== undefined || p.rank !== undefined || p.mergedInto !== undefined, 'Rien à changer.'),
  'board.resetDisplay': z.strictObject({ projectId: idSchema, viewKey }),
  /** Régler (1 à 999) ou retirer (`null`) la limite de cartes d'une colonne ; elle signale, elle ne bloque jamais. */
  'board.setLimit': z.strictObject({
    projectId: idSchema,
    viewKey,
    columnKey: z.string().max(100),
    limit: z.number({ error: LIMIT_PROBLEM }).int(LIMIT_PROBLEM).min(BOARD_LIMIT_MIN, LIMIT_PROBLEM).max(BOARD_LIMIT_MAX, LIMIT_PROBLEM).nullable(),
  }),
  /** Cocher (`true`) ou décocher (`false`) la case « Terminé » d'une carte sans étapes : valeur absolue, jamais une bascule. */
  'board.setDone': z.strictObject({ itemId: idSchema, done: z.boolean() }),
  'board.getDone': z.strictObject({ projectId: idSchema }),
  /** Cartes archivées d'un projet. Avec `viewKey` : celles dont le type est dans ce tableau (panneau) ; sans : toutes (les autres vues). */
  'board.getArchive': z.strictObject({ projectId: idSchema, viewKey: viewKey.optional() }),
  /** Archiver une liste de cartes (1 à 500) du tableau annoncé : tout ou rien. */
  'board.archiveCards': z.strictObject({ projectId: idSchema, viewKey, itemIds: z.array(cardId).min(1, 'Aucune carte à archiver.').max(ARCHIVE_MAX_CARDS, `On n’archive pas plus de ${ARCHIVE_MAX_CARDS} cartes à la fois : procédez en deux fois.`) }),
  /**
   * Restaurer une liste de cartes. Pour chaque carte, `columnId` est la colonne d'arrivée **absolue** décidée par l'écran (P5) ou
   * `null` : ne rien changer au rangement.
   */
  'board.restoreCards': z.strictObject({
    projectId: idSchema,
    viewKey,
    cards: z.array(z.strictObject({ itemId: cardId, columnId: cardId.nullable() })).min(1, 'Aucune carte à restaurer.').max(ARCHIVE_MAX_CARDS, `On ne restaure pas plus de ${ARCHIVE_MAX_CARDS} cartes à la fois : procédez en deux fois.`),
  }),
  /** T4b : archiver (avec ses cartes) ou restaurer une colonne du tableau. */
  'board.archiveColumn': z.strictObject({ projectId: idSchema, viewKey, id: cardId }),
  'board.restoreColumn': z.strictObject({ projectId: idSchema, viewKey, id: cardId }),
  /** T4b : archiver toutes les cartes affichées d'une colonne ; `itemIds` est comparée à l'état réel à l'origine. */
  'board.archiveColumnCards': z.strictObject({
    projectId: idSchema,
    viewKey,
    columnId: cardId,
    itemIds: z.array(cardId).min(1, 'Aucune carte à archiver.').max(ARCHIVE_MAX_CARDS, `On n’archive pas plus de ${ARCHIVE_MAX_CARDS} cartes à la fois : procédez en deux fois.`),
  }),
  /**
   * T4b : choisir la colonne qui reçoit les cartes nouvelles. `previousId` est la colonne qui les recevait (valeur absolue) et `cardIds`
   * les cartes alors **sans rangement**, rangées par la même opération dans `previousId` : aucune carte ne change de place à l'écran ;
   * la liste est comparée à l'état réel à l'origine et plafonnée à 500.
   */
  'board.setIntakeColumn': z.strictObject({
    projectId: idSchema,
    viewKey,
    columnId: cardId,
    previousId: cardId.nullable(),
    cardIds: z.array(cardId).max(ARCHIVE_MAX_CARDS, `Plus de ${ARCHIVE_MAX_CARDS} cartes n’ont pas de colonne : rangez-en d’abord une partie dans une colonne, puis recommencez.`),
  }),
  /** T4b : déplacer toutes les cartes affichées d'une colonne vers une autre, chacune à sa place absolue ; `cards` est comparée à l'état réel à l'origine. */
  'board.moveAllCards': z.strictObject({
    projectId: idSchema,
    viewKey,
    fromId: cardId,
    toId: cardId,
    cards: z.array(z.strictObject({ itemId: cardId, rank })).min(1, 'Aucune carte à déplacer.').max(ARCHIVE_MAX_CARDS, `On ne déplace pas plus de ${ARCHIVE_MAX_CARDS} cartes à la fois : procédez en deux fois.`),
  }),
  /** T5a : déplacer des cartes choisies, chacune à sa colonne et à son rang absolus (tout ou rien). */
  'board.moveCards': z.strictObject({
    projectId: idSchema,
    viewKey,
    cards: z.array(z.strictObject({ itemId: cardId, columnId: cardId, rank })).min(1, 'Aucune carte à déplacer.').max(MOVE_CARDS_MAX, `On ne déplace pas plus de ${MOVE_CARDS_MAX} cartes à la fois : procédez en deux fois.`),
  }),
  /**
   * T6b : trier une colonne. L'écran calcule l'ordre (`board-sort.ts`) et envoie les rangs **absolus** de 1 à 500 cartes de la colonne ; le
   * service ne trie jamais. `restore` : « Annuler » (l'ordre d'avant, mêmes rangs absolus). Tout ou rien : une carte qui n'est pas dans la
   * colonne, d'un autre projet ou interdite refuse la liste entière, à l'origine comme au rejeu.
   */
  'board.sortColumn': z.strictObject({
    projectId: idSchema,
    viewKey,
    columnId: cardId,
    criterion: z.enum([...SORT_CRITERIA, 'restore']),
    cards: z.array(z.strictObject({ itemId: cardId, rank })).min(1, 'Aucune carte à trier.').max(MOVE_CARDS_MAX, `On ne trie pas plus de ${MOVE_CARDS_MAX} cartes à la fois : archivez ou déplacez-en d’abord une partie.`),
  }),
  /**
   * T6c : copier une colonne (**la colonne seule** : nom, rang, limite de cartes). L'identifiant de la colonne neuve est créé à l'origine par
   * `newEntityId()` (imposé au rejeu) ; le nom et le rang sont des valeurs absolues décidées par l'écran. Les cartes d'une copie « avec ses
   * cartes » sont copiées ensuite, une à une, par le moteur de copie d'une carte (T5), jamais par cette méthode.
   */
  'board.copyColumn': z.strictObject({ projectId: idSchema, viewKey, sourceId: cardId, label, rank }),
  /** T5b : lire les modèles de carte du projet (lecture entière du projet exigée). */
  'board.getTemplates': z.strictObject({ projectId: idSchema }),
  /** T5b : enregistrer un modèle de carte (recette d'une carte : titre, champs saisis, noms d'étiquettes, textes de cases). Texte déjà propre exigé. */
  'board.saveTemplate': z.strictObject({
    projectId: idSchema,
    typeKey: z.string().min(1).max(100),
    title: z.string().min(1).max(TEMPLATE_TITLE_MAX),
    fields: fieldValuesSchema,
    labelNames: z.array(z.string().min(1).max(TEMPLATE_LABEL_NAME_MAX)).max(TEMPLATE_LABELS_MAX),
    entries: z.array(z.string().min(1).max(TEMPLATE_ENTRY_MAX)).max(TEMPLATE_ENTRIES_MAX),
  }),
  /** T5b : archiver ou restaurer un modèle de carte (idempotent ; jamais supprimé). `typeKey` : le type du modèle (celui que l'écran a lu) — le droit se décide sur ce type ; il doit être celui du modèle, sinon l'opération est refusée. */
  'board.archiveTemplate': z.strictObject({ projectId: idSchema, id: replayIdSchema, typeKey: z.string().min(1).max(100) }),
  'board.restoreTemplate': z.strictObject({ projectId: idSchema, id: replayIdSchema, typeKey: z.string().min(1).max(100) }),
  /** l3-6 (D-293 Q28) : le chef de projet choisit si déplacer une carte change son statut (valeur absolue, par projet). */
  'board.setStatusChoice': z.strictObject({ projectId: idSchema, followsStatus: z.boolean() }),
  /** D-551, D-552 : présentation du tableau (colonnes, couvertures, affichages gardés). */
  'board.getLook': z.strictObject({ projectId: idSchema, viewKey }),
  /** Couleur, consigne et minimum d'une colonne, posés ensemble ; tout vide : la colonne revient à sa présentation de départ. */
  'board.setColumnLook': z.strictObject({
    projectId: idSchema,
    viewKey,
    columnId: idSchema,
    color: paletteColor.nullable(),
    note: z.string().trim().max(COLUMN_NOTE_MAX, `La consigne compte ${COLUMN_NOTE_MAX} caractères au plus.`),
    minCards: z.number({ error: MIN_PROBLEM }).int(MIN_PROBLEM).min(BOARD_LIMIT_MIN, MIN_PROBLEM).max(BOARD_LIMIT_MAX, MIN_PROBLEM).nullable(),
  }),
  /** Couverture d'une carte : une couleur, ou une de ses pièces jointes ; `null` : aucune. */
  'board.setCover': z.strictObject({
    itemId: idSchema,
    cover: z.union([z.strictObject({ color: paletteColor }), z.strictObject({ fileId: idSchema })]).nullable(),
  }),
  /** Garder un affichage : sans `id`, il est créé ; avec `id`, son nom et son contenu sont remplacés. */
  'board.saveView': z.strictObject({ projectId: idSchema, viewKey, id: idSchema.optional(), name: z.string().max(VIEW_NAME_MAX * 2), config: boardViewConfigSchema }),
  'board.removeView': z.strictObject({ projectId: idSchema, viewKey, id: idSchema }),
  /** Affichage appliqué à l'ouverture du tableau ; `null` : l'affichage de départ. */
  'board.setDefaultView': z.strictObject({ projectId: idSchema, viewKey, id: idSchema.nullable() }),
  /** D-553 : statuts passés des cartes du tableau, relus au Journal. */
  'board.getFlow': z.strictObject({ projectId: idSchema, viewKey }),
  'board.getImages': z.strictObject({ projectId: idSchema }),
  /** D-606 : ajouter un tableau au projet ; `labelId` : seulement les cartes de cette étiquette ; `statusColumns` : une colonne par statut. */
  'board.addBoard': z.strictObject({
    projectId: idSchema,
    name: z.string().max(PROJECT_BOARD_NAME_MAX * 2),
    typeKeys: z.array(z.string().min(1).max(100)).min(1).max(50),
    labelId: idSchema.nullable(),
    statusColumns: z.boolean(),
  }),
  'board.updateBoard': z.strictObject({ projectId: idSchema, id: idSchema, name: z.string().max(PROJECT_BOARD_NAME_MAX * 2), labelId: idSchema.nullable() }),
  /** Retirer du menu, ou y remettre, un tableau ajouté : rien n'est supprimé. */
  'board.retireBoard': z.strictObject({ projectId: idSchema, id: idSchema }),
  'board.restoreBoard': z.strictObject({ projectId: idSchema, id: idSchema }),
};

export type BoardViewConfig = z.infer<typeof boardViewConfigSchema>;

export interface BoardSavedView {
  id: string;
  name: string;
  config: BoardViewConfig;
  isDefault: boolean;
}

export type BoardCover = { itemId: string } & ({ color: LabelColorKey } | { fileId: string; fileName: string });

export interface BoardLookState {
  projectId: string;
  viewKey: string;
  columns: ({ columnId: string } & ColumnLook)[];
  covers: BoardCover[];
  views: BoardSavedView[];
}

/** Image de chaque élément qui en a une : élément → pièce jointe (D-734). `shown` : toutes les pièces jointes qui se montrent en image. */
export interface BoardImages {
  projectId: string;
  images: Record<string, string>;
  shown: string[];
}

export interface BoardFlowState {
  projectId: string;
  viewKey: string;
  cards: FlowCard[];
}

/** Un modèle de carte tel que l'écran le lit (T5b) : texte nettoyé et borné ; `usable: false` : illisible (champs forgés ou hors bornes), seul le titre est montré. */
export interface BoardTemplateRecord {
  id: string;
  typeKey: string;
  title: string;
  usable: boolean;
  /** Champs que le type accepte encore ; ceux que la méthode a changés depuis sont dans `leftFields`. */
  fields: Record<string, string | number | boolean | string[] | null>;
  /** Champs gardés par le modèle et que la carte ne reprendra pas (studio-4) : leur nom ; `partly` : une partie des choix est reprise. Absent : tout est repris. */
  leftFields?: { label: string; partly?: true }[];
  labelNames: string[];
  entries: string[];
  createdAt: string;
  createdBy: string;
  archivedAt: string | null;
  archivedBy: string | null;
}

/** Modèles de carte d'un projet (actifs et archivés), dans l'ordre de leur création. */
export interface BoardTemplatesState {
  projectId: string;
  templates: BoardTemplateRecord[];
}

/** Résultat d'une action groupée (T5a) : les identifiants envoyés par l'appelant qui ont réellement changé, ni nom ni état de projet. */
export interface ChangedIds {
  changedIds: string[];
}

export interface BoardResults {
  'board.get': BoardState;
  'board.createColumn': BoardState;
  'board.createColumns': BoardState;
  'board.addStatusColumns': BoardState;
  'board.updateColumn': BoardState;
  'board.removeColumn': BoardState;
  'board.placeCard': BoardState;
  'board.setDisplay': BoardState;
  'board.resetDisplay': BoardState;
  'board.setLimit': BoardState;
  'board.setDone': BoardDoneState;
  'board.getDone': BoardDoneState;
  'board.getArchive': BoardArchiveState;
  'board.archiveCards': BoardArchiveState;
  'board.restoreCards': BoardArchiveState;
  'board.archiveColumn': BoardArchiveState;
  'board.restoreColumn': BoardArchiveState;
  'board.archiveColumnCards': BoardArchiveState;
  'board.moveAllCards': BoardArchiveState;
  'board.setIntakeColumn': BoardArchiveState;
  'board.moveCards': ChangedIds;
  'board.sortColumn': ChangedIds;
  'board.copyColumn': { id: string };
  'board.getTemplates': BoardTemplatesState;
  'board.saveTemplate': { id: string };
  'board.archiveTemplate': { changed: boolean };
  'board.restoreTemplate': { changed: boolean };
  'board.setStatusChoice': { projectId: string; statusChoice: BoardStatusChoice };
  'board.getLook': BoardLookState;
  'board.setColumnLook': BoardLookState;
  'board.setCover': { itemId: string; cover: BoardCover | null };
  'board.saveView': BoardSavedView;
  'board.removeView': null;
  'board.setDefaultView': null;
  'board.getFlow': BoardFlowState;
  'board.getImages': BoardImages;
  'board.addBoard': ProjectBoard;
  'board.updateBoard': ProjectBoard;
  'board.retireBoard': ProjectBoard;
  'board.restoreBoard': ProjectBoard;
}

export type BoardApi = ModuleApi<typeof boardParams, BoardResults>;
