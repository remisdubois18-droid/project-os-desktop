/**
 * CONTRAT DE MODULE « search » — responsable : chantier T10-RECHERCHE-GLOBALE (recherche globale dans les projets, les cartes,
 * les réunions, puis les commentaires ; fonction de l'axe D, sans UC du catalogue). Seul le responsable du module modifie ce
 * fichier.
 *
 * Principes :
 * - **lecture seule** : aucune table, aucune migration, aucune écriture, aucune méthode rejouée, aucun identifiant créé ;
 * - **lecture directe, aidée d'un index en mémoire** (audit du 2026-12-11, FUN-09) : un index plein texte propre à la connexion
 *   (base temporaire en mémoire, jamais dans l'espace : `backend/modules/search/text-index.ts`) désigne les lignes candidates ; le
 *   module relit chacune et applique la même règle de mots. Sans index (mots de deux lettres seulement, index indisponible), il lit
 *   les tables d'un projet à la fois et plie en mémoire, comme avant. Résultat identique dans les deux cas ;
 * - `search.run` rend, côté module, un résultat **brut non coupé** (`SearchRawResult`) qui **ne sort jamais tel quel** : le
 *   gestionnaire le transforme en `SearchResult` (`shapeSearch`) — score, extrait et ordre, **puis** coupe. `search.run` n'est
 *   appelé que par le dispatcher de l'API (jamais depuis un autre module) ;
 * - rien de ce qui est tapé n'est gardé par ce module ; une recherche que la personne enregistre est une préférence d'interface
 *   (`ui.setPreferences`, portée `searches`, D-600).
 */
import { z } from 'zod';
import type { SearchField, SearchSort } from '../../domain/search-rank';
import { SEARCH_DUES, SEARCH_PEOPLE_MAX, SEARCH_PERSON_MAX, SEARCH_STATUSES, SEARCH_TYPE_MAX, type SearchFacts } from '../../domain/search-filters';
import { UUID_PATTERN } from '../../domain/ids';
import type { ProjectStatus } from '../entities';
import type { ModuleApi } from './common';

/**
 * Familles cherchées. `document` (mandat D-288, tranche X-S, S32-a ; ajout en fin, aucune autre famille changée) : une ligne par
 * **version** d'un document dont le texte porte au moins un mot. Pour cette famille, `id` est la version, `itemId` le document,
 * `title` le titre du document et `typeLabel` « Version n · état des visas de cette version » (décompte, jamais « validé »).
 * Famille **jamais proposée dans un espace d'équipe** (choix de la session, à confirmer : aucune ligne, sans fuite).
 * `file` (audit FUN-09, D-322, ajout en fin) : une ligne par **pièce jointe** d'une carte ou d'une réunion, trouvée par son nom ou
 * par son texte (lu en tâche de fond, gardé en mémoire seulement). `id` est la pièce, `itemId` sa carte ou sa réunion (`parent`
 * le dit), `title` le nom du fichier, `ref` la référence de la carte ou de la réunion, `typeLabel` « sur la carte « … » » ou « sur
 * la réunion « … » ».
 * `supplier`, `thing`, `runsheet` (D-830, ajout en fin) : fournisseur de l'annuaire, salle ou matériel partagé, déroulé d'un projet. Les deux
 * premiers sont à l'Espace de travail : `projectId` est `null`. `typeLabel` dit les coordonnées, le lieu, ou l'état et le début prévu.
 * `spoken` (D-1074, ajout en fin) : ce qui s'est dit en réunion, une ligne par enregistrement dont le texte porte tous les mots. `id` est
 * la version du texte, `itemId` la réunion, `spoken` le premier passage qui convient, `typeLabel` qui l'a dit et à quel moment.
 * `booking`, `form`, `reminder`, `model` (D-1380, ajout en fin) : réservation trouvée par son motif (`day` : son premier jour ; une seule ligne si elle
 * se répète), formulaire à remplir, rappel posé par la personne (`itemId` : son élément, s'il en a un), modèle de projet. `projectId` est `null` hors d'un projet.
 * `survey` (D-1499, ajout en fin) : sondage d'un projet, trouvé par son titre, son introduction ou ses questions ; jamais par une réponse.
 */
export const SEARCH_KINDS = ['project', 'card', 'meeting', 'comment', 'case', 'document', 'file', 'supplier', 'thing', 'runsheet', 'spoken', 'booking', 'form', 'reminder', 'model', 'survey'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];
export type SearchState = 'archived' | 'trash' | null;
/** Projet qui n'est plus actif : écrit sur chaque ligne qui en vient ; absent pour un projet actif. */
export type SearchProjectState = Exclude<ProjectStatus, 'active'>;

/** Marge de transport : la règle de la requête (200 signes, 10 mots) est celle de `search-text.ts`. */
const QUERY_TRANSPORT_MAX = 2000;
/** Projet cherché : la forme d'un identifiant créé par l'application, jamais un chemin ni un texte libre (garde d'usage, leçon 2). */
const projectId = z.string().regex(UUID_PATTERN, 'Projet non reconnu : rien n’a été cherché.');

/** Critères d'une recherche (D-600), repris tels quels par une recherche enregistrée. */
export const searchCriteriaSchema = z.strictObject({
  type: z.string().max(SEARCH_TYPE_MAX).optional(),
  status: z.enum(SEARCH_STATUSES).optional(),
  people: z.array(z.string().trim().min(1).max(SEARCH_PERSON_MAX)).max(SEARCH_PEOPLE_MAX).optional(),
  due: z.enum(SEARCH_DUES).optional(),
  without: z.string().max(200).optional(),
});

export const searchParams = {
  'search.run': z.strictObject({
    query: z.string().max(QUERY_TRANSPORT_MAX),
    kinds: z.array(z.enum(SEARCH_KINDS)).max(SEARCH_KINDS.length).optional(),
    projectId: projectId.optional(),
    /** Avec un statut ou une échéance, seuls les projets actifs sont lus, sauf cette case ou `projectId`. */
    includeArchived: z.boolean().default(false),
    includeTrash: z.boolean().default(false),
    /** Critères (D-600) : ne gardent que des éléments et des réunions ; avec au moins un critère, `query` peut être vide. */
    criteria: searchCriteriaSchema.optional(),
    sort: z.enum(['relevance', 'recent', 'project', 'title', 'due']).default('relevance'),
    offset: z.number().int().min(0).max(1_000_000).default(0),
    limit: z.number().int().min(1).max(100).default(50),
  }),
};

/** Mots trouvés dans un champ, avec l'extrait de ce champ (120 signes au plus). */
export interface SearchRawField {
  field: SearchField;
  hits: { word: number; kind: 'word' | 'prefix' | 'part' }[];
  snippet: string;
}

/** Passage d'un enregistrement à ouvrir (`first` : son rang, depuis 0). */
export interface SpokenPlace {
  recordingId: string;
  first: number;
  startMs: number;
  endMs: number;
}

/** Ligne brute du module : **jamais rendue à l'écran** (voir l'en-tête). */
export interface SearchRawRow {
  kind: SearchKind;
  /** Identifiant de la ligne : projet, carte, réunion, commentaire, case ou version d'un document. */
  id: string;
  /** `null` : à l'Espace de travail (fournisseur, salle ou matériel). */
  projectId: string | null;
  /** Carte, réunion, carte du commentaire ou de la case, ou document de la version ; `null` pour un projet. */
  itemId: string | null;
  projectName: string;
  /** Code du projet, absent s'il n'en a pas (RCD-19) ; jamais posé sur une ligne « projet ». */
  projectCode?: string;
  /** Nom du projet, titre de la carte ou de la réunion ; pour un commentaire ou une case, titre de sa carte. */
  title: string;
  ref: string;
  /** Libellé du type de l'objet (« Action », « Risque »…) ; vide pour un projet ; « Version n · … » pour une version d'un document. */
  typeLabel: string;
  state: SearchState;
  projectState?: SearchProjectState;
  /** Vrai si le projet de la ligne est à la corbeille (A5). */
  projectDeleted: boolean;
  updatedAt: string;
  fields: SearchRawField[];
  /** Pièce jointe (`file`) seulement : élément qui la porte. */
  parent?: 'card' | 'meeting';
  /** Ce qui s'est dit (`spoken`) seulement. */
  spoken?: SpokenPlace;
  /** Réservation (`booking`) seulement : son premier jour, où ouvrir le calendrier. */
  day?: string;
  /** Élément ou réunion seulement : statut, responsable, échéance (D-600). */
  facts?: SearchFacts;
}

export interface SearchRawResult {
  rows: SearchRawRow[];
  /** Types des éléments qui répondent à tout sauf au critère de type, pour proposer ce critère. */
  types: string[];
  /** Nombre de mots de la requête (les `word` des champs en sont des indices). */
  wordCount: number;
  /** Plafond de lignes brutes atteint. */
  capped: boolean;
}

/** Ligne rendue à l'écran, après le filtre de droits. */
export interface SearchHit {
  kind: SearchKind;
  id: string;
  /** `null` : à l'Espace de travail (fournisseur, salle ou matériel). */
  projectId: string | null;
  itemId: string | null;
  /** Nom du projet ; `null` sans projet. */
  projectName: string | null;
  /** Code du projet, écrit devant la référence (RCD-19) ; absent s'il n'en a pas. */
  projectCode?: string;
  title: string;
  ref: string;
  typeLabel: string;
  state: SearchState;
  projectState?: SearchProjectState;
  /** Extrait d'un champ lisible (120 signes au plus) ; vide si le mot est dans le titre ou le nom. */
  snippet: string;
  snippetField: SearchField | null;
  /** Pièce jointe (`file`) seulement : élément qui la porte (ouverture de la carte ou de la réunion). */
  parent?: 'card' | 'meeting';
  /** Ce qui s'est dit (`spoken`) seulement. */
  spoken?: SpokenPlace;
  /** Réservation (`booking`) seulement : son premier jour, où ouvrir le calendrier. */
  day?: string;
  /** Élément ou réunion seulement (D-600). */
  facts?: SearchFacts;
}

export interface SearchResult {
  hits: SearchHit[];
  /** Nombre de lignes que le compte voit (jamais d'autres). */
  total: number;
  more: boolean;
  /** Plafond de lignes atteint : la recherche est incomplète, la personne doit l'affiner. */
  capped: boolean;
  /** Types présents parmi les éléments trouvés, avant le critère de type (D-600). */
  types?: string[];
}

export interface SearchResults {
  'search.run': SearchResult;
}

export type SearchApi = ModuleApi<typeof searchParams, SearchResults>;
export type { SearchSort };
