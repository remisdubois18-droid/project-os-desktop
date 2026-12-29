/**
 * Contrat du module `documents` : documents, versions, divergences, reprise de valeurs, dossier des documents. Réexporté par
 * `documents.ts`.
 */
import type { FieldValue, Item, Timestamp } from '../entities';
import type { StateCategory } from '../method';
import type { WorkingCopyPlace } from './documents-open';
import type { SourcePath, BindingIssue } from './documents-sources';

/* ------------------------------------------------------------------ Documents */

export const VERSION_SOURCES = ['generated', 'external', 'imported'] as const;
/** Origine d'une version : générée depuis un modèle, modifiée hors application, importée. */
export type VersionSource = (typeof VERSION_SOURCES)[number];

export interface MissingValue {
  slot: string;
  /** Référence de l'objet (ligne de liste), le cas échéant. */
  rowKey: string | null;
  column: string | null;
  label: string;
  reason: string;
}

export interface GenerationReport {
  templateId: string | null;
  templateVersion: number | null;
  methodVersion: string | null;
  filled: string[];
  missing: MissingValue[];
  /** Problèmes de correspondance rencontrés (champ supprimé, emplacement sans correspondance…). */
  issues: BindingIssue[];
  /** Nombre de lignes par liste. */
  lists: { slot: string; label: string; rows: number }[];
  /**
   * Informations (relance 1 de la mission 3, M3-L-9) : « contient les macros du modèle » quand le modèle a des macros
   * (confirmées à son import, reprises à l'identique par la génération : ADR-L3-1, option (a)). Absent des comptes
   * rendus plus anciens.
   */
  notices?: string[];
  /** Parties sous condition du modèle (D-599, additif), dans l'ordre : condition écrite dans le modèle, partie montrée ou non. */
  parts?: { condition: string; shown: boolean }[];
  /** Emplacements (`nom`, `liste.colonne`) qu'une condition a laissés hors du document : leur absence n'est pas une divergence. */
  hidden?: string[];
  /**
   * Reprise des valeurs d'un autre document (B3, additif) : référence et version du document d'origine, clé et libellé de
   * chaque valeur reprise. Jamais le texte d'une valeur. Absent quand rien n'est repris.
   */
  carryOver?: {
    /** Cas 1 et 2 : référence du document d'origine. Absente pour le cas 3 (aucune référence d'un autre projet). */
    fromRef?: string;
    /** Cas 3 (B4, additif) : `other_project` ; `source` = deux identifiants opaques (document, projet), jamais un nom. */
    kind?: 'other_project';
    fromVersion: number;
    values: { key: string; label: string; kind: 'field' | 'slot' }[];
    source?: { projectId: string; documentId: string };
  };
  /**
   * Génération restreinte (BAO-14 étape 4, UC-25, additif) : pour chaque type restreint par `restrictLists`, son libellé et le
   * **nombre** d'éléments écrits dans les listes de ce type. Jamais un identifiant, un titre ni une référence : les identifiants
   * retenus sont rangés par le serveur sous une clé interne de la version, retirée de toute réponse. Absent sans restriction.
   */
  restricted?: { typeKey: string; label: string; rows: number }[];
}

/** Fichier reçu de l'équipe après ce qui le cite (D-538) : il viendra, ou le partage s'est arrêté avant. */
export type AwaitedState = 'coming' | 'stopped';

export interface DocumentVersion {
  id: string;
  documentId: string;
  version: number;
  source: VersionSource;
  fileName: string;
  relativePath: string;
  absolutePath: string;
  size: number;
  sha256: string;
  templateVersionId: string | null;
  /** Compte rendu de génération (versions générées). */
  report: GenerationReport | null;
  /** État de workflow du document au moment de la création de la version. */
  stateAtCreation: string | null;
  note: string | null;
  createdAt: Timestamp;
  createdBy: string;
  /** Faux si le fichier de la version a disparu ou a été altéré sur le disque. */
  intact: boolean;
  /** D-538 : version reçue de l'équipe avant son fichier. `intact` est faux en attendant. */
  awaited?: AwaitedState;
  /**
   * D-288 (Doc-F, ajout) — fichier d'origine gardé d'une version importée par conversion (`.doc`, `.xls`, `.ppt`… converti par
   * LibreOffice, D-305) : nom et taille. Absent pour toute autre version (et pour une version importée avant Doc-F).
   */
  original?: VersionOriginal;
  /**
   * D-288 (doc-h2, ajout) — version née de la fusion de deux versions enregistrées : leurs numéros (ordre croissant) et celui de
   * leur version commune. Absent pour toute autre version (une fusion depuis un brouillon refusé ne le porte pas : sa note le dit).
   */
  merged?: VersionMerge;
  /** D-881 : version reprise d'une plus ancienne : l'identifiant de celle-ci, dont elle a le contenu. */
  resumedFrom?: string;
}

/** Version faite par quelqu'un qui n'avait pas encore reçu une autre version (D-538) : gardée, mais absente de la version en cours. */
export interface ApartVersionView {
  versionId: string;
  version: number;
  createdBy: string;
  createdAt: Timestamp;
  /** Numéro de la dernière version que les deux ont en commun ; `null` : aucune. */
  common: number | null;
  commonId: string | null;
}

/** D-288 (doc-h2, ajout) — provenance d'une version fusionnée : les deux versions de départ et leur version commune. */
export interface VersionMerge {
  versions: [number, number];
  common: number;
}

/** D-288 (Doc-F, ajout) — fichier d'origine d'une version importée par conversion, gardé tel quel à côté de la version. */
export interface VersionOriginal {
  fileName: string;
  size: number;
}

/** État de la copie de travail (fichier ouvert dans l'éditeur du poste). `unreachable` : dans le dossier du projet, qui ne répond pas, ou tenue par un autre logiciel. `damaged` (D-880) : modifiée, mais elle ne se lit plus, alors que la version d'avant se lisait. */
export type WorkingCopyStatus = 'unchanged' | 'modified' | 'damaged' | 'missing' | 'unreachable';

export interface DocumentSummary {
  item: Item;
  typeLabel: string;
  stateLabel: string | null;
  category: StateCategory | null;
  templateId: string | null;
  templateName: string | null;
  currentVersion: number | null;
  /** Son identifiant : dans une équipe, son numéro peut changer (D-538). */
  currentVersionId?: string;
  archived: boolean;
  /** Montré dans tous les projets (D-1083). */
  common?: true;
  workingCopy: WorkingCopyStatus;
  /**
   * Le document est dans un état « terminé » (validé) mais sa version courante est postérieure à la dernière
   * version validée : nouvelle version à examiner. Signal seulement : aucun statut n'est changé automatiquement.
   */
  awaitingReview: boolean;
  updatedAt: Timestamp;
  /** D-538 : versions faites en même temps que la version en cours, qui ne les reprend pas. Absent s'il n'y en a pas. */
  apart?: ApartVersionView[];
}

export interface DocumentDetail extends DocumentSummary, WorkingCopyPlace {
  archivedAt: Timestamp | null;
  archivedBy: string | null;
  /** Chemin absolu de la copie de travail (à ouvrir avec l'éditeur du poste). */
  workingPath: string | null;
  versions: DocumentVersion[];
  /**
   * Version validée : version en place au passage à un état de catégorie `done` (confirmé, D-Q6), et libellé de cet
   * état dans la méthode (ex. « Validé », « Diffusé »).
   */
  lastValidatedVersion: number | null;
  lastValidatedStateLabel: string | null;
  /**
   * Présent seulement si la copie de travail est modifiée et part d'une version plus ancienne que la dernière (une version
   * est arrivée d'un autre poste depuis) : « Votre copie part de la version N ; la version M est arrivée. »
   */
  workingCopyBase?: { version: number; latestVersion: number };
  /** D-538 : `missing` parce qu'aucune copie de travail n'a encore été faite sur cet ordinateur (document reçu), et non parce qu'elle a été supprimée. */
  workingCopyNeverMade?: true;
}

export type DivergenceKind =
  /** La valeur a été modifiée dans le document depuis la génération ; la donnée n'a pas changé. */
  | 'document_changed'
  /** La donnée de référence a changé depuis la génération ; le document n'a pas changé. */
  | 'data_changed'
  /** Les deux ont changé et diffèrent. */
  | 'both_changed'
  /** L'emplacement a été supprimé du document. */
  | 'removed_from_document'
  /** Ligne de liste : l'objet n'est plus dans la liste, ou un objet nouveau n'y figure pas. */
  | 'row_removed'
  | 'row_added';

export interface Divergence {
  key: string;
  kind: DivergenceKind;
  slot: string;
  rowKey: string | null;
  column: string | null;
  label: string;
  /** Provenance lisible de la donnée de référence (ex. « Champ « Objectif » du projet PRJ »). */
  provenance: string;
  source: SourcePath | null;
  /** Objet de référence concerné (document, objet listé), pour ouvrir sa fiche. */
  itemId: string | null;
  documentValue: string | null;
  referenceValue: string | null;
  generatedValue: string | null;
  /** La valeur du document peut être reportée dans la donnée de référence (par le noyau). */
  applicable: boolean;
  /** Raison lorsque `applicable` est faux. */
  notApplicableReason: string | null;
}

/* ------------------------------------------------------------------ Reprise des valeurs d'un document (B3) */

export type ReuseState = 'will' | 'same' | 'missing' | 'differs' | 'cannot';

/** Une ligne du plan de reprise : une valeur reprise, ou une raison de ne pas la reprendre. */
export interface ReuseLine {
  /** `field` : champ du document ; `slot` : valeur saisie dans le fichier ; `list` : liste (jamais reprise). */
  kind: 'field' | 'slot' | 'list';
  key: string;
  label: string;
  state: ReuseState;
  reason: string;
  /** Valeur reprise (champ : normalisée ; emplacement : texte du fichier) ; `null` si la ligne n'est pas reprenable. */
  value: FieldValue;
  /** Texte montré pour `value` (libellé d'option, date lisible…). */
  shown: string | null;
  /** Emplacement : valeur actuelle de la donnée du projet (jamais modifiée par la reprise). */
  dataValue: string | null;
  carriable: boolean;
  defaultChecked: boolean;
}

/**
 * Plan de reprise (lecture, aucune écriture). `previous` : version précédente du même document ; `project` : autre
 * document du même projet ; `other_project` : document d'un autre projet de la même méthode (champs seulement).
 */
export interface ReusePlan {
  mode: 'previous' | 'project' | 'other_project';
  fromDocumentId: string;
  /** Référence du document d'origine (jamais son titre dans la trace). */
  fromRef: string;
  fromVersionId: string | null;
  fromVersion: number | null;
  fields: ReuseLine[];
  slots: ReuseLine[];
  /** Phrases d'ensemble (valeurs du fichier non disponibles, modification non enregistrée…). */
  notes: string[];
}

/** Un document d'un autre projet que l'on peut reprendre (B4). */
export interface ReuseSourceDocument {
  id: string;
  ref: string;
  title: string;
  updatedAt: string;
}

/** Un autre projet de la même méthode, avec ses documents. */
export interface ReuseSourceProject {
  id: string;
  name: string;
  documents: ReuseSourceDocument[];
  /** Documents non montrés (borne). */
  more: number;
}

/**
 * Sources de reprise d'un autre projet (B4). `more` : projets non montrés (borne) ;
 * `partial` : le nombre de documents examinés a atteint sa borne, la liste est incomplète.
 */
export interface ReuseSources {
  projects: ReuseSourceProject[];
  more: number;
  partial: boolean;
}

/** Réglage « Dossier des documents » de ce poste (P4B) : jamais synchronisé ni sauvegardé avec l'espace. */
export interface DocumentsFolderState {
  /** Dossier contrôlé (réglé sur ce poste, ou candidat) ; `null` : les documents sont dans l'espace. */
  folder: string | null;
  /** `none` : documents dans l'espace ; `reachable` ; `unreachable` : dossier absent, non inscriptible ou trop lent. */
  status: 'none' | 'reachable' | 'unreachable';
  /** Raison en français quand le dossier est injoignable, sinon `null`. */
  message: string | null;
  /** Documents (versions de documents et de modèles) rangés dans le dossier réglé : non inclus dans les sauvegardes. */
  notInBackups: number;
}

export interface DocumentsFolderChange extends DocumentsFolderState {
  /** Fichiers copiés (empreinte vérifiée) vers le nouveau dossier. */
  copied: number;
  /** Fichiers déjà présents à l'identique (rien n'est écrasé). */
  alreadyThere: number;
  /** Documents enregistrés dont le fichier manque encore dans le nouveau dossier. */
  missing: number;
  /** Éléments refusés (lien, second nom, illisible…), au plus 50 décrits ; absent sans refus (D234-CHANGEMENT-DOSSIER). */
  refused?: DocumentsFolderRefusal[];
  /** Nombre total d'éléments refusés (y compris ceux au-delà des 50 décrits) ; absent sans refus. */
  refusedCount?: number;
}

/**
 * Élément refusé lors d'un changement du dossier des documents (D234-CHANGEMENT-DOSSIER) : rien n'a été lu ni écrit à travers
 * lui. `label` et `advice` sont écrits pour une personne, sans identifiant ni chemin sous le dossier. Le même objet est porté
 * par `details.refused` d'un refus `CONFLICT` de `documents.setFolder` (avec `refusedCount`, `copied`, `alreadyThere`).
 */
export interface DocumentsFolderRefusal {
  /** `old` : dans le dossier quitté ; `new` : dans le nouveau dossier. */
  side: 'old' | 'new';
  /** Libellé sans identifiant (par exemple « Dossier du document « Titre » », suivi au besoin de « , une version »). */
  label: string;
  /** `notRegular` couvre aussi un élément qui n'est pas un dossier là où un dossier est attendu. */
  cause: 'link' | 'elsewhere' | 'unletteredMount' | 'otherName' | 'notRegular' | 'changed' | 'unreadable';
  /** Ce qui est arrivé et quoi faire, en français. */
  advice: string;
  /** Vrai si l'élément contient un fichier enregistré absent du nouveau dossier (ou d'un autre contenu) : il retient le réglage. */
  holdsRecorded: boolean;
}

export interface DivergenceReport {
  documentId: string;
  versionId: string;
  version: number;
  /** Version générée servant de base de comparaison. */
  baseVersion: number | null;
  divergences: Divergence[];
  /** Pourquoi la comparaison n'est pas possible (version importée, fichier illisible…). */
  unavailable: string | null;
}

export interface SearchHit {
  document: DocumentSummary;
  /** Où le texte a été trouvé. */
  matchedIn: ('title' | 'ref' | 'state' | 'text')[];
  excerpt: string | null;
}
