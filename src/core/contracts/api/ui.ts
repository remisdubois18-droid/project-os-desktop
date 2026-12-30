/**
 * CONTRAT DE MODULE « ui » (R-50, R-51 ; `docs/ergonomie/ADR-U1.md`) : préférences d'interface (menu, « Mon travail », tableaux de
 * bord, favoris) et saisies mises à l'abri avant le verrouillage. Masquer une rubrique n'est pas une protection. Aucun nom
 * `ui.render` ni `ui.panel` : ce sont des capacités du courtier des extensions.
 */
import { z } from 'zod';
import { type AnalysesView, type DashboardOverlay, type HomeLayout, type LateCount, type ListsLayout, type MenuLayout, type ProjectsMarks, type SavedSearches, UiDocumentSchema, uiScopeSchema } from '../../ui/layout';
import { idSchema, noParams, type ModuleApi } from './common';

/** Bornes d'une saisie mise à l'abri : au-delà, elle est refusée et l'espace ne se verrouille pas (rien n'est coupé en silence). */
export const UNSAVED_LABEL_MAX = 300;
export const UNSAVED_VALUE_MAX = 2_000_000;
export const UNSAVED_FIELDS_MAX = 1000;
/** Taille d'un brouillon gardé pendant l'écriture (signes) ; au-delà il est refusé, et l'écran le dit. */
export const DRAFT_CONTENT_MAX = 30_000_000;
/** Écran d'où vient la saisie, tel que l'interface le nomme (`Route` de `shell/navigation.ts`) : mots courts seulement. */
const unsavedRouteSchema = z.record(z.string().max(32), z.string().max(200)).refine((r) => Object.keys(r).length <= 8, 'Écran inconnu.');

/** Champ d'une saisie mise à l'abri ; `value` nul : mot de passe ou clé, jamais recopié, à retaper. */
export interface UnsavedField {
  label: string;
  value: string | null;
}
export interface UnsavedCopy {
  id: string;
  /** Écran où la saisie était en cours, en clair (« Projet X »). */
  place: string;
  route: Record<string, string> | null;
  /** Fiche où la saisie était en cours ; `null` : page sans fiche, ou saisie gardée avant V-13. */
  about: UnsavedAbout | null;
  fields: UnsavedField[];
  at: string;
  /** Faux : gardée par une version qui ne notait pas l'auteur (avant V-08) ; elle est montrée à tous plutôt que perdue. */
  authorKnown: boolean;
  /** Vrai : gardée pendant l'écriture (D-1400). Trouvée à l'ouverture, c'est que l'application s'est arrêtée au milieu de la saisie. */
  running: boolean;
}

/** Fiche où la personne écrivait (V-13). `method` : brouillon de méthode, `id` = `clé@version` ; les autres : identifiant de l'élément. */
export interface UnsavedAboutRef {
  kind: 'item' | 'meeting' | 'document' | 'method';
  id: string;
}
/** La même fiche, relue au moment de proposer la saisie. */
export interface UnsavedAbout extends UnsavedAboutRef {
  /** `trashed` : supprimée depuis, encore dans la corbeille ; `gone` : introuvable (effacée pour de bon, brouillon archivé). */
  state: 'present' | 'trashed' | 'gone';
  /** Référence d'un élément, version d'un brouillon ; `null` si introuvable. */
  ref: string | null;
  title: string | null;
  projectId: string | null;
}

/** Saisie qui attend ailleurs (V-08) : une autre personne, ou la même sur un autre poste. Son contenu n'est pas rendu ici (`ui.readOtherUnsaved`). */
export interface UnsavedWaiting {
  id: string;
  /** Nom de la personne au moment où elle a écrit. */
  person: string;
  /** Identifiant de la personne : deux personnes peuvent porter le même nom. */
  by: string;
  /** Vrai : la personne de ce poste l'a écrite sur un autre ; elle peut la reprendre ici (`ui.claimUnsaved`). */
  mine: boolean;
  at: string;
}

/**
 * Ce qui s'écrit : un document (`subjectId` : son élément), un brouillon de méthode du Studio (« clé@version »), un modèle (sa version), un modèle
 * de message ou de schéma ; un commentaire (son élément) ; un formulaire (ou `newFormSubject`), un sondage, une analyse, un modèle de projet ou un
 * modèle de travail, chacun par son identifiant (D-1401).
 */
export const DRAFT_KINDS = ['document', 'method', 'template', 'message', 'diagram', 'comment', 'form', 'survey', 'analysis', 'project-template', 'work-template'] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

const NEW_FORM = 'nouveau:';
/** Formulaire pas encore enregistré d'un projet, ou des demandes (`null`). */
export const newFormSubject = (projectId: string | null): string => `${NEW_FORM}${projectId ?? ''}`;
/** Projet d'un formulaire pas encore enregistré ; `undefined` : ce sujet n'en est pas un. */
export const newFormProject = (subjectId: string): string | null | undefined => (subjectId.startsWith(NEW_FORM) ? subjectId.slice(NEW_FORM.length) || null : undefined);

/** Brouillon qui attend sa reprise ; son contenu se lit par `ui.readDraft`. */
export interface WaitingDraft {
  id: string;
  kind: DraftKind;
  subjectId: string;
  /** `null` : méthode, modèle, ou formulaire de demande. */
  projectId: string | null;
  /** Référence du document, version de la méthode ou du modèle, ou sorte de l'objet (« Message », « Sondage ») ; vide : le titre dit tout. */
  ref: string;
  title: string;
  /** Dernière version du document, ou révision de la méthode, connue pendant l'écriture. */
  baseVersion: number;
  /** Vrai : l'écran d'écriture était ouvert (arrêt brutal, fenêtre fermée) ; faux : quitté sans enregistrer. */
  interrupted: boolean;
  at: string;
  /** Commentaire commencé sur un élément supprimé depuis : il ne se reprend plus, son texte se lit et se copie. */
  gone?: true;
}

const draftSubject = { kind: z.enum(DRAFT_KINDS), subjectId: z.string().min(1).max(200) };

export const uiParams = {
  /** Préférences, toutes portées ; rien d'enregistré : liste vide (le modèle par défaut s'applique). */
  'ui.getPreferences': noParams,
  /** Remplace le document d'une portée ; couple portée/format contrôlé (ADR-U1 §3.4). */
  'ui.setPreferences': z.strictObject({ scope: uiScopeSchema, data: UiDocumentSchema }),
  /** Efface une portée (retour au modèle). */
  'ui.resetPreferences': z.strictObject({ scope: uiScopeSchema }),
  /**
   * Saisies pas encore enregistrées, mises à l'abri dans la base chiffrée juste avant le verrouillage de l'espace (FDP-04, D-465),
   * puis proposées à la réouverture. Propres au poste : jamais dans le Journal, la réplication, le fichier du projet ni les exports.
   * `running` : gardée pendant l'écriture, pour un arrêt brutal (D-1400) ; `id` : la même copie, refaite.
   */
  'ui.keepUnsaved': z.strictObject({
    id: idSchema.optional(),
    running: z.boolean().optional(),
    place: z.string().trim().min(1).max(UNSAVED_LABEL_MAX),
    route: unsavedRouteSchema.nullable(),
    projectId: idSchema.nullable(),
    about: z.strictObject({ kind: z.enum(['item', 'meeting', 'document', 'method']), id: z.string().min(1).max(200) }).nullable().optional(),
    fields: z.array(z.strictObject({ label: z.string().max(UNSAVED_LABEL_MAX), value: z.string().max(UNSAVED_VALUE_MAX).nullable() })).min(1).max(UNSAVED_FIELDS_MAX),
  }),
  /** Saisies mises à l'abri par la personne de ce poste, sur ce poste, et pas encore écartées ; la plus récente en premier (V-08). */
  'ui.unsaved': noParams,
  /** Saisies d'une autre personne ou d'un autre poste : qui et quand, jamais le contenu (V-08). */
  'ui.unsavedWaiting': noParams,
  /** Reprend sur ce poste une saisie que la même personne a laissée sur un autre ; `FORBIDDEN` pour celle de quelqu'un d'autre. */
  'ui.claimUnsaved': z.strictObject({ id: idSchema }),
  /**
   * Lit la saisie d'une autre personne (ou d'un autre poste), après confirmation à l'écran (choix du propriétaire, 22/12/2026). Rien n'est
   * changé : elle attend toujours son auteur. Il faut avoir l'espace ouvert, donc son verrou.
   */
  'ui.readOtherUnsaved': z.strictObject({ id: idSchema, confirmed: z.literal(true) }),
  /**
   * Écarte une saisie mise à l'abri (reprise, ou plus utile). Sans effet si elle n'existe plus. Celle d'une autre personne : `FORBIDDEN`,
   * sauf `confirmedOther` (confirmée à l'écran) ; la suppression est alors inscrite au Journal, sans le texte.
   */
  'ui.discardUnsaved': z.strictObject({ id: idSchema, confirmedOther: z.literal(true).optional() }),
  /**
   * Garde le brouillon d'un document (page, présentation, classeur, tableau blanc, schéma), d'une méthode ou d'un autre objet (`DraftKind`) pendant l'écriture,
   * dans la base chiffrée de ce poste ; mêmes exclusions que `ui.keepUnsaved`. `id` absent : nouvelle copie. `content` : propre à l'éditeur, rendu tel quel. Projet clos : `FORBIDDEN`.
   */
  'ui.keepDraft': z.strictObject({ id: idSchema.optional(), ...draftSubject, baseVersion: z.number().int().min(0), content: z.string().min(1).max(DRAFT_CONTENT_MAX), open: z.boolean() }),
  /** Brouillons de la personne pour un document ou une méthode ; sans `of` : ceux qu'un arrêt a coupés, dans tout l'Espace de travail. */
  'ui.waitingDrafts': z.strictObject({ of: z.strictObject(draftSubject).optional() }),
  /** Contenu d'un brouillon ; `NOT_FOUND` s'il n'existe plus ou s'il est à une autre personne. */
  'ui.readDraft': z.strictObject({ id: idSchema }),
  'ui.discardDraft': z.strictObject({ id: idSchema }),
} as const;

export type UiPreferenceEntry =
  | { scope: 'menu'; data: MenuLayout; rev: number; updatedAt: string }
  | { scope: 'home'; data: HomeLayout; rev: number; updatedAt: string }
  | { scope: 'projects'; data: ProjectsMarks; rev: number; updatedAt: string }
  | { scope: 'analyses'; data: AnalysesView; rev: number; updatedAt: string }
  | { scope: `lists:${string}`; data: ListsLayout; rev: number; updatedAt: string }
  | { scope: 'searches'; data: SavedSearches; rev: number; updatedAt: string }
  | { scope: 'late'; data: LateCount; rev: number; updatedAt: string }
  | { scope: `project-dashboard:${string}`; data: DashboardOverlay; rev: number; updatedAt: string }
  | { scope: `dashboard:${string}`; data: DashboardOverlay; rev: number; updatedAt: string };

export interface UiResults {
  'ui.getPreferences': {
    entries: UiPreferenceEntry[];
  };
  'ui.setPreferences': { scope: string; rev: number; updatedAt: string };
  'ui.resetPreferences': { scope: string };
  'ui.keepUnsaved': { id: string };
  'ui.unsaved': UnsavedCopy[];
  'ui.unsavedWaiting': UnsavedWaiting[];
  'ui.claimUnsaved': null;
  'ui.readOtherUnsaved': UnsavedCopy;
  'ui.discardUnsaved': null;
  'ui.keepDraft': { id: string; at: string };
  'ui.waitingDrafts': WaitingDraft[];
  'ui.readDraft': { id: string; kind: DraftKind; subjectId: string; baseVersion: number; content: string };
  'ui.discardDraft': null;
}

export type UiApi = ModuleApi<typeof uiParams, UiResults>;
