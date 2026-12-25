/**
 * CONTRAT DU FICHIER DU PROJET `.posprojet` — responsable : chantier F1A (UC-42 partiel, UC-03 partiel, UC-37) ; un seul
 * responsable du contrat jusqu'à son intégration, T2 et T3 y demandent leurs changements (voir `docs/formats/POSPROJET.md`).
 *
 * Un fichier du projet est du texte UTF-8 en deux parties, l'en-tête d'abord : `<en-tête JSON sur une ligne>\n<corps JSON sur
 * une ligne>`. L'en-tête se lit seul (les 64 premiers Kio) ; le corps est couvert par la longueur et le code de contrôle
 * (SHA-256) que l'en-tête annonce. Ce fichier est un **format**, pas un code : les fonctions pures sont dans
 * `src/core/domain/project-file.ts`, la fabrication et l'application dans le module `projectfile`.
 *
 * Évolution : un champ ajouté plus tard est facultatif et nommé ici par la tranche qui l'ajoute ; un lecteur refuse un
 * `formatVersion` supérieur au sien ; tout changement non additif incrémente `formatVersion`.
 */
import { z } from 'zod';
import { MOTIVE_LENGTH } from './project-relay';
import { SIGNATURE_PHRASES, SIGNATURE_REASONS } from './project-signature';

export const PROJECT_FILE_FORMAT = 'project-os/project-file';
/** Version 2 (F1B) : l'en-tête porte le membre `signature`. Un lecteur v2 lit aussi la v1, qu'il juge `unsigned`. Version 3 (D-619) : plus de 64 tables ; un lecteur v3 lit aussi les v1 et v2. */
export const PROJECT_FILE_FORMAT_VERSION = 3;
export const PROJECT_FILE_EXTENSION = '.posprojet';

/**
 * Bornes de départ (hypothèse à confirmer par la mesure de l'étape 2) : constantes uniques du contrat, jamais lues d'une
 * variable d'environnement. Un projet au-delà est refusé à la fabrication, jamais tronqué.
 */
export const PROJECT_FILE_LIMITS = {
  fileBytes: 64 * 1024 * 1024,
  headerBytes: 64 * 1024,
  /** Emplacement `relay` de l'en-tête, réservé à T3 et jamais interprété par T1. */
  relayBytes: 4 * 1024,
  /** 128 depuis version-2 (D-551) : 64 étaient atteintes. Un fichier d'une version plus récente peut en décrire davantage : il doit rester lisible jusqu'au contrôle de sa version. */
  tables: 128,
  columnsPerTable: 64,
  rowsTotal: 250_000,
  rowsPerTable: 150_000,
  /** Longueur d'une chaîne, en unités UTF-16. */
  stringChars: 2 * 1024 * 1024,
  migrationIds: 2000,
  inventoryEntries: 50_000,
} as const;
/** Bornes d'un contenu : celles d'un fichier d'échange, ou celles d'une copie déposée dans le dossier du projet (`project-copy.ts`). */
export type ProjectFileLimits = { readonly [K in keyof typeof PROJECT_FILE_LIMITS]: number };

/** Familles de refus, liste fermée : `details.reason` des erreurs et des obstacles. */
export const PROJECT_FILE_REASONS = [
  'not_project_file',
  'unreadable_source',
  'too_big',
  'truncated',
  'altered',
  'too_new',
  'schema_differs',
  'hostile',
  'already_present',
  'code_taken',
  'method_conflict',
  'method_unavailable',
  'documents_folder_required',
  /** Familles propres au dépôt dans le dossier partagé (F2). */
  'folder_not_set',
  'folder_unreachable',
  /** Familles propres au relais d'un projet (F3). */
  'clock_ahead',
  'motive_required',
  'motive_invalid',
  'recipient_invalid',
  'offer_changed',
  'update_unknown',
  'changed_here',
  'already_current',
  'history_older',
  'history_diverged',
  'relay_busy',
  'holding',
  'not_lent',
  'not_given',
  'date_invalid',
  'in_trash',
  'erased_here',
  'already_taken',
  /** Familles propres à la copie rendue (F3D). */
  'handed_back_update',
  'handed_back_give',
  'handed_back_redo',
  /** Projet partagé avec l'équipe : il ne se passe pas aussi par un fichier. */
  'team_shared',
  'team_received',
  /** Familles propres à la signature du fichier (F1B). */
  ...SIGNATURE_REASONS,
] as const;
export type ProjectFileReason = (typeof PROJECT_FILE_REASONS)[number];

/** Phrase de conduite à tenir de chaque famille. Aucune ne recopie une valeur du fichier. */
export const PROJECT_FILE_PHRASES: Record<ProjectFileReason, string> = {
  not_project_file: 'Ce fichier n’est pas un fichier du projet Project OS. Rien n’a été modifié.',
  unreadable_source: 'Ce fichier ne peut pas être lu : il manque, c’est un dossier ou un lien, ou il a changé pendant la lecture. Rien n’a été modifié.',
  too_big: 'Ce fichier dépasse la taille qu’un fichier du projet peut avoir. Rien n’a été modifié.',
  truncated: 'Ce fichier du projet est incomplet, il a peut-être été copié en partie : recopiez-le entièrement. Rien n’a été modifié.',
  altered: 'Ce fichier du projet a été modifié ou abîmé depuis sa création : son code de contrôle ne correspond plus. Demandez-en un nouveau. Rien n’a été modifié.',
  too_new: 'Ce fichier a été créé par une version plus récente de Project OS : mettez le logiciel à jour, puis réessayez. Rien n’a été modifié.',
  schema_differs: 'Ce fichier et votre logiciel ne sont pas à la même version : mettez à jour le logiciel du côté qui est en retard, puis recommencez. Rien n’a été modifié.',
  hostile: 'Ce fichier du projet contient des données qui ne sont pas valides ou pas sûres : il n’a pas été utilisé. Rien n’a été modifié.',
  already_present: 'Ce projet existe déjà dans cet Espace de travail : il n’est pas remplacé. Rien n’a été modifié.',
  code_taken: 'Le code de ce projet est déjà utilisé par un autre projet de cet Espace de travail. Rien n’a été modifié.',
  method_conflict: 'La méthode de ce projet existe déjà ici avec un contenu différent. Rien n’a été modifié.',
  method_unavailable: 'La méthode de ce projet n’est pas disponible dans votre logiciel : mettez-le à jour, puis réessayez. Rien n’a été modifié.',
  documents_folder_required: 'Ce projet contient des documents : réglez d’abord le Dossier des documents de ce poste, puis réessayez. Rien n’a été modifié.',
  folder_not_set: 'Choisissez d’abord le dossier partagé.',
  folder_unreachable: 'Le dossier partagé est injoignable : vérifiez qu’il est accessible et que vous pouvez y écrire, puis réessayez. Rien n’a été écrit.',
  clock_ahead: 'Les dates de ce fichier sont dans le futur par rapport à l’horloge de ce poste : vérifiez la date et l’heure des deux postes, puis réessayez. Rien n’a été modifié.',
  motive_required: 'Ce fichier ne vous est pas adressé : indiquez le motif de la reprise, puis réessayez. Rien n’a été modifié.',
  motive_invalid: `Le motif doit faire de ${MOTIVE_LENGTH}, sans caractère de contrôle ni code technique. Rien n’a été modifié.`,
  recipient_invalid: 'Le nom de la personne à qui donner le projet ne doit pas ressembler à un code technique. Rien n’a été écrit.',
  offer_changed: 'Ce fichier a changé depuis que vous l’avez regardé : regardez-le de nouveau avant de le reprendre. Rien n’a été modifié.',
  update_unknown: 'Ce projet n’a pas été donné ni rendu depuis ce poste : il n’est pas remplacé par ce fichier. Rien n’a été modifié.',
  changed_here: 'Le projet a changé sur ce poste depuis qu’il a été donné : il n’est pas remplacé par ce fichier. Rien n’a été modifié.',
  already_current: 'Ce projet est déjà à jour avec ce fichier : il n’y a rien à reprendre. Rien n’a été modifié.',
  history_older: 'L’historique de ce fichier est plus ancien que celui de ce poste : il n’est pas repris. Rien n’a été modifié.',
  history_diverged: 'Ce poste et ce fichier ont chacun des modifications que l’autre n’a pas : le projet n’est pas remplacé. Rien n’a été modifié.',
  relay_busy: 'Ce projet a déjà un don ou un prêt en cours sur ce poste : rendez-le ou reprenez la main d’abord. Rien n’a été écrit.',
  holding: 'Ce projet vous a été prêté : rendez-le d’abord à la personne qui vous l’a prêté. Rien n’a été écrit.',
  not_lent: 'Ce projet ne vous a pas été prêté : il n’y a rien à rendre. Rien n’a été écrit.',
  not_given: 'Ce projet n’a pas de don en cours sur ce poste. Rien n’a été écrit.',
  date_invalid: 'La date de fin doit être un jour réel du calendrier, pas avant aujourd’hui et dans les trois ans. Rien n’a été écrit.',
  in_trash: 'Ce projet est dans la corbeille de ce poste : restaurez-le d’abord. Rien n’a été écrit.',
  erased_here: 'Ce projet a été supprimé pour de bon de cet Espace de travail : il ne peut pas y revenir. Ouvrez-le depuis un autre Espace de travail. Rien n’a été modifié.',
  already_taken: 'Ce don a déjà été repris sur ce poste : il n’est pas repris une seconde fois. Rien n’a été modifié.',
  handed_back_update: 'Ce projet a été rendu depuis ce poste : seul un nouveau prêt ou don de ce projet peut être repris ici. Rien n’a été modifié.',
  handed_back_give: 'Ce projet a été rendu depuis ce poste : le donner ou le prêter revient à la personne qui le tient maintenant. Rien n’a été écrit.',
  handed_back_redo: 'Ce projet a changé depuis son rendu : le fichier de retour n’est pas refait. Rien n’a été écrit.',
  team_shared: 'Ce projet est partagé avec votre équipe : ouvrez-le à la personne depuis « Équipe », ou arrêtez d’abord le partage. Rien n’a été écrit.',
  team_received: 'Ce projet se partage avec votre équipe : il ne se reçoit pas par un fichier. Rien n’a été modifié.',
  ...SIGNATURE_PHRASES,
};

/* ------------------------------------------------------------------ Dossier partagé (F2) -------------------- */

/** Dossier réservé aux fichiers du projet, à la racine du Dossier des documents : créé au premier dépôt (F2, proposé). */
export const PROJECT_FILES_DIR = 'projets-partages';
/** Entrées de dossier examinées au plus par la liste ; au-delà, le parcours s'arrête et le dit (jamais « injoignable »). */
export const LIST_MAX_ENTRIES = 5000;
/** Fichiers dont l'en-tête est lu au plus (les plus récents) ; les autres sont comptés. */
export const LIST_MAX_FILES = 200;
/** Délai total de la liste ; un dossier qui ne répond pas dans ce délai est dit injoignable, jamais vide. */
export const LIST_TIMEOUT_MS = 8000;

/** État d'une entrée de la liste, jugé sur l'en-tête et la taille seulement. */
export const LIST_ENTRY_STATUSES = ['ok', 'incomplete', 'too-big', 'not-project-file', 'too-new', 'unreadable'] as const;
export type ListEntryStatus = (typeof LIST_ENTRY_STATUSES)[number];

/** Compatibilité des versions de structure, d'après les seules listes de migrations. */
export const MIGRATION_SIDES = ['file-newer', 'here-newer', 'both'] as const;
export type MigrationSide = (typeof MIGRATION_SIDES)[number];
export type MigrationCompat = 'same' | MigrationSide;

/** État du dossier partagé dans la liste. */
export const LIST_FOLDER_STATES = ['none', 'unreachable', 'ready'] as const;
export type ListFolderState = (typeof LIST_FOLDER_STATES)[number];

/** Relation entre l'historique local d'un projet et celui du fichier (base de T3). */
export const HISTORY_RELATIONS = ['identical', 'file-newer', 'local-newer', 'diverged'] as const;
export type HistoryRelation = (typeof HISTORY_RELATIONS)[number];

/** Où se trouve un fichier désigné par une ligne du projet, à l'origine. */
export const FILE_LOCATIONS = ['workspace', 'shared'] as const;
export type FileLocation = (typeof FILE_LOCATIONS)[number];
/** État d'un fichier relevé sans lire son contenu : existence et taille seulement. */
export const FILE_PRESENCES = ['found', 'size-differs', 'missing', 'unreachable'] as const;
export type FilePresence = (typeof FILE_PRESENCES)[number];

/* ------------------------------------------------------------------ Schémas ---------------------------------- */

/** Nom de table ou de colonne : jamais autre chose que ces signes (aucune citation, aucun point-virgule). */
export const PROJECT_FILE_NAME_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
const dbName = z.string().regex(PROJECT_FILE_NAME_PATTERN);
const short = z.string().min(1).max(64);
const text = (max: number) => z.string().max(max);
/** Plafonds des schémas, au-dessus de toutes les bornes d'usage : la borne exacte (`ProjectFileLimits`) est contrôlée à la lecture. */
const SCHEMA_MAX = { rows: 1_000_000, bytes: 512 * 1024 * 1024 } as const;
const count = z.number().int().min(0).max(SCHEMA_MAX.rows);

const projectIdentity = z.strictObject({
  id: short,
  name: text(1000),
  code: text(200),
  status: text(40),
  methodKey: text(200),
  methodVersion: text(64),
});
const historyHead = z.strictObject({
  events: count,
  head: z.strictObject({ eventId: short, at: text(40) }).nullable(),
});
const counts = z.record(dbName, count).refine((c) => Object.keys(c).length <= PROJECT_FILE_LIMITS.tables, 'Trop de tables.');
const migrationIds = z.array(text(200)).max(PROJECT_FILE_LIMITS.migrationIds);

export const projectFileHeaderSchema = z.strictObject({
  format: z.literal(PROJECT_FILE_FORMAT),
  formatVersion: z.number().int().min(1).max(1_000_000),
  createdAt: text(40),
  createdBy: z.strictObject({ id: short, name: text(1000) }),
  appVersion: text(64),
  origin: z.strictObject({ workspaceId: short, workspaceName: text(1000) }),
  project: projectIdentity,
  schema: z.strictObject({ migrations: migrationIds }),
  history: historyHead,
  counts,
  body: z.strictObject({ bytes: z.number().int().min(0).max(SCHEMA_MAX.bytes), sha256: z.string().regex(/^[0-9a-f]{64}$/) }),
  /** Réservé à T3 ; jamais interprété ici. */
  relay: z.record(z.string().max(200), z.unknown()).optional(),
  /** Signature de l'en-tête (F1B) : jugée à part (`parseSignatureMember`), jamais par ce schéma : un membre mal formé donne `invalid`, pas `not_project_file`. */
  signature: z.unknown().optional(),
});
export type ProjectFileHeader = z.infer<typeof projectFileHeaderSchema>;

const inventoryEntry = z.strictObject({
  table: dbName,
  rowId: text(200),
  itemRef: text(200).nullable(),
  name: text(1000),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  sha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  location: z.enum(FILE_LOCATIONS),
  presentAtOrigin: z.enum(FILE_PRESENCES),
});
export type ProjectFileInventoryEntry = z.infer<typeof inventoryEntry>;

/** Un tableau de lignes : les valeurs sont jugées une à une par `parseProjectFileBody` (texte, nombre ou rien). */
const tableSchema = z.strictObject({
  name: dbName,
  columns: z.array(dbName).max(PROJECT_FILE_LIMITS.columnsPerTable),
  rows: z.array(z.array(z.unknown())),
});

export const projectFileBodySchema = z.strictObject({
  /** Copie des champs de l'en-tête, recoupée à la vérification. */
  meta: z.strictObject({ project: projectIdentity, migrations: migrationIds, history: historyHead, counts }),
  /** Définition de la version de méthode du projet (forme jugée par `validateMethodDefinition`). */
  method: z.record(z.string().max(200), z.unknown()),
  tables: z.array(tableSchema).max(PROJECT_FILE_LIMITS.tables),
  files: z.array(inventoryEntry).max(PROJECT_FILE_LIMITS.inventoryEntries),
  /** Décomptes de ce qui n'est pas repris : des nombres seulement. */
  notCarried: z.record(z.string().regex(/^[a-z][a-z0-9_.:-]{0,79}$/), count).refine((c) => Object.keys(c).length <= 200, 'Trop de décomptes.'),
});
export type ProjectFileBody = Omit<z.infer<typeof projectFileBodySchema>, 'tables'> & {
  tables: { name: string; columns: string[]; rows: (string | number | null)[][] }[];
};
export type ProjectFileValue = string | number | null;
