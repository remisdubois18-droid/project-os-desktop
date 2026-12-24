/**
 * CONTRAT DE MODULE « projectfile » — responsable : chantier F1A (fichier du projet ; UC-42 partiel, UC-03 partiel, UC-37).
 * Les méthodes de ce module sont préfixées par `projectfile.`. Seul le responsable du module modifie ce fichier ; le format
 * du fichier est dans `../project-file.ts` et `docs/formats/POSPROJET.md`.
 *
 * - `projectfile.build` : fabrique le fichier d'un projet (en clair, jamais d'écrasement) ; ne modifie rien dans l'espace ;
 * - ni les documents, ni les pièces, ni les enregistrements ne voyagent : ils sont inventoriés et signalés ;
 * - `projectfile.list` et `projectfile.deposit` (F2) : lire les en-têtes du dossier partagé et y déposer le fichier d'un projet ;
 * - un espace d'équipe ne fabrique ni n'applique : il partage ses projets par les droits et le point de synchronisation.
 */
import type { WorkcalProjectCalendar } from './workcal';
import { z } from 'zod';
import type { FileLocation, FilePresence, HistoryRelation, ListEntryStatus, ListFolderState, MigrationCompat, ProjectFileReason } from '../project-file';
import type { ProjectFileSignature } from '../project-signature';
import type { RelayClosedReason, RelayKind, RelayRole, RelayState } from '../project-relay';
import { idSchema, type ModuleApi } from './common';

const filePath = z.string().min(1).max(4096);

export interface ProjectFileBuilt {
  /** Chemin absolu du fichier écrit. */
  path: string;
  /** Taille du fichier entier, en octets. */
  size: number;
  /** Code de contrôle (SHA-256) du corps ; celui que `projectfile.apply` exigera. */
  bodySha256: string;
  /** Nombre de lignes reprises, par table. */
  counts: Record<string, number>;
  /** Tête d'historique du projet (dernier événement repris), `null` si le projet n'a aucun événement. */
  head: { eventId: string; at: string } | null;
  events: number;
  /** Avertissements en français (fichiers qui ne sont que sur ce poste…). Jamais un refus. */
  warnings: string[];
  /** Ce qui n'est pas repris, en nombres : liens vers d'autres projets, messagerie, brouillons à texte parlé… */
  notCarried: Record<string, number>;
  /** Nom de fichier proposé (`AAAAMMJJ-<nom>-<8 signes>.posprojet`). */
  suggestedName: string;
}

/** État d'un fichier désigné par le projet, chez le receveur : relevé par existence et taille, jamais par le contenu. */
export type ProjectFileState = 'found' | 'size-differs' | 'missing' | 'unreachable';

export interface ProjectFileInspectedFile {
  table: string;
  name: string;
  itemRef: string | null;
  /** Où le fichier était à l'origine : dans l'espace de l'auteur, ou dans le Dossier des documents partagé. */
  location: FileLocation;
  presentAtOrigin: FilePresence;
  /** État chez le receveur. */
  state: ProjectFileState;
}

export interface ProjectFileAuthor {
  id: string;
  name: string;
  events: number;
}

/** Obstacle : le fichier est valide, mais ne peut pas s'appliquer ici tel quel. */
export interface ProjectFileBlocker {
  reason: ProjectFileReason;
  message: string;
}

/** L'offre d'un fichier, lue par `parseRelayOffer` (jamais exécutée) : textes nettoyés pour l'affichage. */
export interface ProjectFileOfferView {
  kind: 'give' | 'return' | 'copy';
  relayId: string;
  fromName: string;
  toName: string | null;
  until: string | null;
  inReplyTo: string | null;
  takeover: boolean;
}

/** Ce que le relais ajoute à l'aperçu d'un fichier (F3). */
export interface ProjectFileRelayInspection {
  /** `null` : fichier ordinaire (offre absente, illisible ou incohérente). */
  offer: ProjectFileOfferView | null;
  /** Vrai si l'offre est un don adressé à ce poste. */
  addressedToMe: boolean;
  /** Le motif est obligatoire : reprise sans l'accord de la personne qui le tenait. */
  motiveRequired: boolean;
  /** Ce poste a déjà repris ce don. */
  alreadyTaken: boolean;
  /** `update` : le projet est déjà présent ; `projectfile.take` le met à jour si les gardes passent. */
  mode: 'create' | 'update';
  /** Mise à jour possible : décomptes par table et synthèse « pendant votre absence » ; `null` en création ou si une garde refuse. */
  update: { counts: Record<string, { inserted: number; modified: number; retired: number }>; absence: ProjectFileAbsence } | null;
}

/** Synthèse « pendant votre absence » : par jour et par personne, décomptes par catégorie, aucun texte saisi. */
export interface ProjectFileAbsence {
  total: number;
  days: { day: string; people: { name: string; counts: Record<'created' | 'modified' | 'decision' | 'meeting' | 'comment' | 'other', number> }[] }[];
  traces: { kind: 'received' | 'refreshed' | 'taken_over'; day: string; personName: string; motive: string | null; fromFolder?: boolean }[];
  inconsistentDates: boolean;
}

export interface ProjectFileInspection {
  path: string;
  /** Signature du fichier (F1B) : toujours `mine` ou `recognized` ici, un autre état est refusé avant que le corps soit lu. */
  signature: ProjectFileSignature;
  size: number;
  /** Code de contrôle du corps : à redonner tel quel à `projectfile.apply` (`expected.bodySha256`). */
  bodySha256: string;
  createdAt: string;
  createdBy: { id: string; name: string };
  origin: { workspaceId: string; workspaceName: string };
  appVersion: string;
  project: { id: string; name: string; code: string; status: string; methodKey: string; methodVersion: string };
  counts: Record<string, number>;
  events: number;
  head: { eventId: string; at: string } | null;
  notCarried: Record<string, number>;
  authors: ProjectFileAuthor[];
  /** Phrases neutres sur des auteurs de même nom ou de même identifiant que le receveur. */
  homonyms: string[];
  /** `name` : nom français de la méthode, lu dans la définition jointe (texte du fichier, nettoyé pour l'affichage). */
  method: { key: string; version: string; status: 'present' | 'to-add'; name: string };
  files: ProjectFileInspectedFile[];
  documentsFolderSet: boolean;
  deletedItems: number;
  /** Relation entre l'historique du projet ici et celui du fichier ; `absent` : le projet n'existe pas ici. */
  relation: 'absent' | HistoryRelation;
  warnings: string[];
  blockers: ProjectFileBlocker[];
  /** Vrai si aucun obstacle : `projectfile.apply` peut être appelée. */
  canApply: boolean;
  relay: ProjectFileRelayInspection;
}

/** Résultat de l'application : ce qui a été repris, d'où, par qui ; base de la suite (relais, synthèse « pendant votre absence »). */
export interface ProjectFileApplied {
  projectId: string;
  name: string;
  bodySha256: string;
  counts: Record<string, number>;
  events: number;
  /** Tête d'historique reçue (dernier événement du projet dans le fichier). */
  head: { eventId: string; at: string } | null;
  origin: { workspaceId: string; workspaceName: string };
  createdBy: { id: string; name: string };
  /** Auteurs des actions du fichier : leur nom d'origine est conservé. */
  authors: ProjectFileAuthor[];
  /** Vrai si la version de méthode du projet a été ajoutée à cet espace (version publiée d'origine « importée »). */
  methodAdded: boolean;
  /** Liens vers un modèle de document absent ici, vidés. */
  clearedTemplateLinks: number;
  /** Fichiers désignés par le projet, par état chez le receveur. */
  files: Record<ProjectFileState, number>;
  notCarried: Record<string, number>;
  warnings: string[];
}

/** Résumé d'une entrée de la liste : tout vient de l'en-tête, **non couvert par le code de contrôle** (indication, recoupée à l'aperçu). Textes nettoyés pour l'affichage. */
export interface ProjectFileListSummary {
  projectId: string;
  name: string;
  code: string;
  status: string;
  /** Date de l'enregistrement du fichier. */
  createdAt: string;
  createdBy: { id: string; name: string };
  workspaceName: string;
  events: number;
  /** Décomptes par table de ce qui est repris (éléments, décisions, réunions, documents… : l'écran choisit). */
  counts: Record<string, number>;
  /** Code de contrôle annoncé par l'en-tête ; l'aperçu (`inspect`) le relit. */
  bodySha256: string;
  /** Offre de l'en-tête (non couverte par le code de contrôle : indication, recoupée à l'aperçu) ; `null` : fichier ordinaire. */
  relay: (ProjectFileOfferView & { addressedToMe: boolean; alreadyTaken: boolean; motiveRequired: boolean }) | null;
}

export interface ProjectFileListEntry {
  /** Chemin dérivé du dossier réservé : jamais construit par l'écran. */
  path: string;
  fileName: string;
  size: number;
  modifiedAt: string;
  status: ListEntryStatus;
  /** Signature d'après l'en-tête seul (F1B) ; `null` si l'en-tête n'est pas lisible. Un fichier de signataire inconnu reste visible pour être reconnu. */
  signature: ProjectFileSignature | null;
  /** Compatibilité des versions d'après l'en-tête seul ; `null` si l'en-tête n'est pas lisible. */
  compat: MigrationCompat | null;
  /** Un projet de même identifiant existe déjà dans cet espace. */
  alreadyHere: boolean;
  summary: ProjectFileListSummary | null;
}

export interface ProjectFileList {
  folder: { state: ListFolderState; path: string | null; message: string | null };
  entries: ProjectFileListEntry[];
  /** Entrées examinées mais ignorées : liens, dossiers, tubes, noms non portables, temporaires. */
  ignored: number;
  /** Fichiers lisibles au-delà de ceux dont l'en-tête a été lu. */
  truncatedList: number;
  /** Le dossier réservé contient trop d'entrées : le parcours s'est arrêté (jamais « injoignable »). */
  tooManyEntries: boolean;
}

/** Résultat du dépôt d'un projet dans le dossier partagé. */
export interface ProjectFileDeposited {
  /** Nom du fichier écrit ; si `unchanged`, celui du fichier déjà présent. */
  fileName: string;
  /** Chemin complet du dossier réservé (dérivé, jamais saisi). */
  folderPath: string;
  size: number;
  bodySha256: string;
  counts: Record<string, number>;
  events: number;
  head: { eventId: string; at: string } | null;
  /** Avertissements en français : documents et pièces qui ne voyagent pas, trace du dépôt non écrite. */
  warnings: string[];
  notCarried: Record<string, number>;
  /** Vrai : le projet était déjà enregistré tel quel, rien n'a été écrit. */
  unchanged: boolean;
  /** Don ou retour pendant une coupure : le fichier sera déposé au retour du dossier partagé. */
  filePending?: true;
}

/** Un relais de ce poste (F3) : ce poste a donné, ou tient, ce projet. Les noms viennent d'un fichier : nettoyés pour l'affichage. */
export interface ProjectRelayView {
  id: string;
  projectId: string;
  projectName: string;
  role: RelayRole;
  kind: RelayKind;
  state: RelayState;
  closedReason: RelayClosedReason | null;
  counterpartName: string | null;
  /** Date de fin propre à ce poste (AAAA-MM-JJ), `null` pour un don définitif. */
  until: string | null;
  openedAt: string;
  closedAt: string | null;
  /**
   * Échéance d'après le jour de ce poste : affichée, jamais appliquée. `text` est vide sans date. CAL-j (D-136 Q4 (a)) : le **serveur** compte et écrit toute la phrase ;
   * `counted` dit l'unité de `days` (`workdays` : jours de travail, `calendar` : jours du calendrier ; absent : jours du calendrier, ancien serveur). L'écran affiche `text`.
   */
  due: { state: 'none' | 'later' | 'upcoming' | 'today' | 'overdue'; days: number; counted?: 'workdays' | 'calendar'; text: string };
  /**
   * CAL-i (D-177) : pour la ligne la plus récente d'un projet tenu par un prêt, état de la copie des jours de travail portée — `'carried'` (lisible),
   * `'unreadable'` (illisible : « jours non lus »). Absent sinon, et chez celui qui a donné. Sans date ni nom.
   */
  workdays?: 'carried' | 'unreadable';
  /** Faux : la ligne est ouverte mais le fichier n'a pas été écrit (arrêt brutal) ; la conduite est « Reprendre la main ». */
  fileWritten: boolean;
  /** Fichier pas encore écrit, gardé sur ce poste : déposé dès que le dossier partagé répond, sans geste de la personne. */
  filePending?: true;
}

/** Ce qui voyagerait dans un don : lecture seule, rien n'est écrit (F3). */
export interface ProjectFileGivePreview {
  projectId: string;
  projectName: string;
  size: number;
  counts: Record<string, number>;
  events: number;
  head: { eventId: string; at: string } | null;
  /** Avertissements en français : documents seulement sur ce poste, pièces qui restent. Montrés avant le clic. */
  warnings: string[];
  notCarried: Record<string, number>;
  /** Vrai : ce poste tient ce projet par un don définitif ou une reprise ; donner ferme sa ligne (`handed_on`). */
  closesHolding: boolean;
  /**
   * CAL-i : la copie des jours de travail qu'un **prêt** écrirait (calculée par la même fonction que l'écrivain), **avec ses dates** (D-136 (5) : « Voir
   * ce qui voyage »). Rien n'est écrit. Absent d'un ancien serveur.
   */
  workdays?: WorkcalProjectCalendar;
}

/** Résultat d'un don : le dépôt de F2 plus ce que le relais ajoute. */
export interface ProjectFileGiven extends ProjectFileDeposited {
  relayId: string;
  kind: 'lend' | 'transfer';
  until: string | null;
  to: string | null;
}

/** Résultat d'une reprise : ce qu'`apply` rend, plus la ligne de relais ouverte sur ce poste. */
export interface ProjectFileTaken extends ProjectFileApplied {
  relayId: string;
  kind: 'lend' | 'transfer' | 'takeover';
  until: string | null;
  fromName: string | null;
  /** Vrai : reprise sans l'accord de la personne qui le tenait (motif écrit dans l'historique, qui voyage avec le projet). */
  withoutConsent: boolean;
  /** `updated` : le projet était déjà présent et a été mis à jour ; `counts` dit alors ce qui a changé, par table. */
  mode: 'created' | 'updated';
  update: { counts: Record<string, { inserted: number; modified: number; retired: number }>; absence: ProjectFileAbsence } | null;
}

/** Résultat d'un retour : le dépôt de F2 plus ce que le relais ajoute. `alreadyHandedBack` vaut toujours `false` : un second « Rendre » d'un projet déjà rendu (fichier écrit) est refusé `not_lent` ; seul un retour dont le fichier n'a pas été écrit se refait (F3D, C7). */
export interface ProjectFileHandedBack extends ProjectFileDeposited {
  relayId: string;
  returnedTo: string | null;
  alreadyHandedBack: boolean;
}

/** Fin ou changement d'un relais de ce poste (reprise de la main, prolongation) : actes locaux, jamais un fichier supprimé. */
export interface ProjectRelayChanged {
  relayId: string;
  projectId: string;
  /** Nom du fichier donné, qui **reste** dans le dossier partagé (l'application ne supprime jamais) ; `null` s'il n'avait pas été écrit. */
  fileName: string | null;
  until: string | null;
  /** Avertissements en français : la trace n'a pas pu être écrite. Jamais un refus. */
  warnings: string[];
}

/** Le sceau de ce poste vu de l'extérieur (F1B) : jamais la clé privée. `state` : `none` = aucun geste de partage encore fait ; `locked` = coffre verrouillé ; `unavailable` = coffre inutilisable. */
export interface ProjectSignerSelf {
  state: 'ready' | 'none' | 'locked' | 'unavailable';
  /** Identité de ce poste (64 hexadécimaux) et son identifiant court à comparer à l'œil ; `null` hors `ready`. */
  fingerprint: string | null;
  short: string | null;
  /** Nom du profil de ce poste, tel qu'il sera écrit dans les fichiers. */
  name: string | null;
}

/** Une personne reconnue par ce poste. `label` est le nom confirmé ici, jamais celui d'un fichier. */
export interface ProjectSignerView {
  id: string;
  fingerprint: string;
  short: string;
  label: string;
  recognizedAt: string;
  retiredAt: string | null;
}

export interface ProjectSignerRecognized {
  signer: ProjectSignerView;
  /** Vrai : la personne était déjà reconnue, rien n'a été écrit. */
  alreadyRecognized: boolean;
  /** Vrai : le fichier est de ce poste ; il est déjà reconnu, rien n'a été écrit. */
  mine: boolean;
}

export const projectfileParams = {
  /**
   * Fabrique le fichier du projet à `filePath` (hors du dossier de l'espace, extension `.posprojet`, jamais d'écrasement).
   * `plain: true` est obligatoire : le fichier est en clair, toute personne qui peut le lire lit tout le projet.
   */
  'projectfile.build': z.strictObject({ projectId: idSchema, filePath, plain: z.boolean().optional() }),
  /**
   * Examine un fichier du projet sans rien écrire : validité (structure, intégrité, sécurité : erreurs), puis ce qui
   * s'appliquerait ici (aperçu et obstacles). Le fichier est une entrée hostile.
   */
  'projectfile.inspect': z.strictObject({ filePath }),
  /**
   * Applique un fichier du projet dans cet espace : le projet est reconstitué avec ses identifiants, ses lignes, son
   * historique et les auteurs d'origine, en une seule transaction ; rien n'est jamais écrasé (un projet déjà présent est
   * refusé). `expected.bodySha256` est celui d'`inspect` : il n'empêche que la substitution du fichier entre l'aperçu et
   * l'application, pas l'application d'un faux fichier jamais inspecté.
   */
  /** Lit les en-têtes des fichiers du dossier réservé du dossier partagé : aucune écriture, aucun programme appelé. Refusée en espace d'équipe. */
  'projectfile.list': z.strictObject({}),
  /**
   * Dépose le fichier du projet dans le dossier réservé du dossier partagé (nom lisible, jamais d'écrasement). `plain: true`
   * est obligatoire, comme pour `build` : l'écran montre avant le clic que le fichier est en clair.
   */
  'projectfile.deposit': z.strictObject({ projectId: idSchema, plain: z.boolean().optional() }),
  /** Relais de ce poste (F3) : lecture seule, ouverts d'abord, avec l'échéance. Refusée en espace d'équipe. */
  'projectfile.relays': z.strictObject({}),
  /**
   * Reprend un fichier du projet absent de cet espace (F3) : un seul geste, avec motif quand le fichier n'est pas adressé à
   * ce poste. `expected` redonne ce que l'aperçu a montré (code de contrôle, offre, exigence de motif) : l'en-tête n'est pas
   * couvert par le code de contrôle, un en-tête modifié entre l'aperçu et la reprise est refusé (`offer_changed`).
   */
  'projectfile.take': z.strictObject({
    filePath,
    expected: z.strictObject({ bodySha256: z.string().regex(/^[0-9a-f]{64}$/), offerId: z.string().max(64).nullable(), motiveRequired: z.boolean(), signerFingerprint: z.string().regex(/^[0-9a-f]{64}$/) }),
    motive: z.string().max(5_000).optional(),
  }),
  /** Aperçu d'un don (F3) : mêmes contrôles que le don, rien n'est écrit. */
  'projectfile.givePreview': z.strictObject({ projectId: idSchema }),
  /**
   * Donne le projet : écrit dans le dossier partagé un fichier du projet qui porte une offre, et ouvre un relais sur ce poste.
   * `plain: true` obligatoire. `until` : jour de fin du prêt ; `null` ou absent : don définitif. `to` : nom de la personne,
   * facultatif. Jamais d'écrasement ; un seul relais ouvert par projet.
   */
  'projectfile.give': z.strictObject({ projectId: idSchema, plain: z.boolean().optional(), to: z.string().max(20_000).nullable().optional(), until: z.string().max(40).nullable().optional() }),
  /** Rend un projet prêté (F3) : écrit un fichier de retour dans le dossier partagé et ferme le prêt. `plain: true` obligatoire.
   * `redo: true` : refait le retour du dernier prêt déjà rendu, dans un nouveau fichier. */
  'projectfile.handBack': z.strictObject({ projectId: idSchema, plain: z.boolean().optional(), redo: z.literal(true).optional() }),
  /** Reprend la main sur un projet donné (F3) : ferme le relais de ce poste, motif obligatoire ; le fichier donné reste dans le dossier. */
  'projectfile.reclaim': z.strictObject({ projectId: idSchema, motive: z.string().max(5_000) }),
  /** Prolonge un prêt (F3) : change **la date de ce poste** seulement ; l'autre poste garde celle qu'il a lue. */
  'projectfile.extend': z.strictObject({ projectId: idSchema, until: z.string().max(40) }),
  /**
   * Confirme, pour la personne, la modification refusée d'un projet qu'elle a donné (F3B, D-87 (2)). `token` est celui du refus
   * (`details.token`, en mémoire du service) : l'accord ne vaut que pour **le rejeu de cet appel**, une seule fois, 60 secondes
   * au plus. Refusée hors d'un appel de premier niveau et en espace d'équipe ; tracée (échec de la trace : aucun accord).
   */
  'projectfile.confirmLentWrite': z.strictObject({ projectId: idSchema, token: z.string().min(1).max(64) }),
  /**
   * Fin de prêt (F3B partie B, D-87 (3)) : les messages que le dossier partagé permet de dire (« rendu », « repris »), calculés
   * depuis les en-têtes au lancement ; lecture seule, refusée en espace d'équipe ; aucun message si aucun prêt n'est ouvert (le
   * dossier n'est alors pas lu), si le dossier ne répond pas ou si le message est fermé.
   */
  'projectfile.endNotices': z.strictObject({}),
  /** Ferme un message d'un clic : valide la forme de l'identifiant et l'écrit aux réglages du poste, sans relire le dossier. */
  'projectfile.dismissEndNotice': z.strictObject({ id: z.string().min(1).max(120) }),
  /** Lecture pure du sceau de ce poste (F1B) : ne crée jamais de clé, ne déclenche jamais de déverrouillage. */
  'projectfile.signer': z.strictObject({}),
  /** Geste « Mon identifiant » (F1B) : crée le sceau de ce poste s'il n'existe pas encore (un geste de partage), une seule fois. */
  'projectfile.createSigner': z.strictObject({}),
  /** Les personnes reconnues par ce poste (F1B), retirées comprises. */
  'projectfile.signers': z.strictObject({}),
  /**
   * « C'est bien cette personne » (F1B, D-88) : relit l'en-tête du fichier (jamais son corps), vérifie sa signature et reconnaît
   * son signataire sous le nom confirmé. Aucun code à recopier.
   */
  'projectfile.recognize': z.strictObject({ filePath, name: z.string().max(20_000) }),
  /** « Ne plus reconnaître » (F1B) : les fichiers de cet ordinateur sont ensuite refusés, quelle que soit leur date. */
  'projectfile.retire': z.strictObject({ fingerprint: z.string().max(200) }),
  /**
   * Remise à jour automatique (F1B, D-88 (2)) : les anciens fichiers du dossier partagé que CE poste a lui-même fabriqués
   * (reconnus à son profil, à son espace et à l'enregistrement qu'il en a gardé) sont refaits et signés, sans geste. Le fichier
   * d'une autre personne n'est jamais signé ici. Refusée en espace d'équipe ; ne crée de sceau que s'il y a un fichier à refaire.
   */
  'projectfile.refreshOwn': z.strictObject({}),
  'projectfile.apply': z.strictObject({ filePath, expected: z.strictObject({ bodySha256: z.string().regex(/^[0-9a-f]{64}$/), signerFingerprint: z.string().regex(/^[0-9a-f]{64}$/) }) }),
};

/** Un message de fin de prêt : ce qu'un fichier du dossier partagé dit, jamais un fait. */
export interface ProjectEndNotice {
  id: string;
  kind: 'returned' | 'taken_over';
  projectId: string;
  projectName: string;
  fromName: string;
  text: string;
}
/** Résultat de la remise à jour automatique : nombre de fichiers refaits et signés, et de fichiers de ce poste laissés tels quels (verrou du coffre, doute). */
export interface ProjectFileRefreshed {
  refreshed: number;
  left: number;
}

export interface ProjectEndNotices {
  notices: ProjectEndNotice[];
  /**
   * F3C (D-129) : présent quand le dossier partagé contient un fichier signé par une personne que ce poste ne reconnaît pas encore
   * (état `unknown` seul) et que le message n'a pas été fermé. **Neutre** : un seul indicateur, jamais un nom, un titre, une empreinte
   * ni un nombre. `id` est opaque (il ne sert qu'à fermer le message aux réglages du poste) et change quand une autre personne inconnue apparaît.
   */
  unknownFile?: { id: string };
}

/** Réponse de `projectfile.confirmLentWrite` (F3B). */
export interface ProjectLentConfirmed {
  projectId: string;
  validForSeconds: number;
}

export interface ProjectFileResults {
  'projectfile.build': ProjectFileBuilt;
  'projectfile.inspect': ProjectFileInspection;
  'projectfile.apply': ProjectFileApplied;
  'projectfile.list': ProjectFileList;
  'projectfile.deposit': ProjectFileDeposited;
  'projectfile.relays': ProjectRelayView[];
  'projectfile.givePreview': ProjectFileGivePreview;
  'projectfile.give': ProjectFileGiven;
  'projectfile.take': ProjectFileTaken;
  'projectfile.handBack': ProjectFileHandedBack;
  'projectfile.reclaim': ProjectRelayChanged;
  'projectfile.extend': ProjectRelayChanged;
  'projectfile.confirmLentWrite': ProjectLentConfirmed;
  'projectfile.endNotices': ProjectEndNotices;
  'projectfile.dismissEndNotice': { id: string };
  'projectfile.signer': ProjectSignerSelf;
  'projectfile.createSigner': ProjectSignerSelf;
  'projectfile.signers': ProjectSignerView[];
  'projectfile.recognize': ProjectSignerRecognized;
  'projectfile.retire': { signer: ProjectSignerView; alreadyRetired: boolean };
  'projectfile.refreshOwn': ProjectFileRefreshed;
}

export type ProjectFileApi = ModuleApi<typeof projectfileParams, ProjectFileResults>;
