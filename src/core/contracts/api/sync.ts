/**
 * CONTRAT DE MODULE « sync » — responsable : Chantier K — Collaboration (UC-42 : point de synchronisation de l'équipe).
 * Les méthodes de ce module sont préfixées par `sync.`. Seul le responsable du module modifie ce fichier.
 * Décisions R-02, R-03, R-22 (hébergement au choix de l'équipe, aucun fournisseur imposé) ; aucun identifiant ni jeton
 * dans l'espace, la sauvegarde ou l'export ; rien n'est activé pour un espace individuel (`docs/conception/COLLABORATION.md`).
 *
 * Mission 2 (squelette) : l'adresse du point et son profil d'hébergement sont rangés dans l'espace ; le jeton, dans le
 * coffre du poste, lié à l'adresse (`bindSecret`) ; un essai de connexion vérifie le protocole.
 *
 * Mission 3 (C3, première partie) : inscription du poste (nœud attribué par le point, gardé dans le coffre, D3-1),
 * journal d'opérations capturées (contrat P3-1), envoi et réception d'opérations rejouées sous le compte auteur ;
 * jeton par compte émis ou révoqué par le premier administrateur (jeton d'amorçage du point). État : « testé sur
 * serveur simulé » seulement là où un test l'exerce (`src/core/providers/status.ts`).
 */
import { z } from 'zod';
import type { ProviderStatus } from '../../providers/status';
import { SHARED_CONTENT_MAX_BYTES } from '../../sync/protocol';
import type { HistoryEvent } from '../entities';
import { FIELD_VALUES_MAX_KEYS, jsonDocumentSchema, noParams, type ModuleApi } from './common';

/** Profils d'hébergement décrits par leurs faits (R-22, `COLLABORATION.md` §3.1) ; aucun n'est imposé ni recommandé. */
export const SYNC_HOSTING_PROFILES = ['poste', 'serveur-local', 'cloud'] as const;
export type SyncHostingProfile = (typeof SYNC_HOSTING_PROFILES)[number];

export interface SyncHostingProfileFacts {
  key: SyncHostingProfile;
  label: string;
  /** Où sont les données. */
  location: string;
  /** Qui exploite et sécurise. */
  operator: string;
  security: string;
  retention: string;
  /** État du profil (repris de `TECH.etats-integration`) : jamais présenté comme fonctionnel sans test. */
  status: ProviderStatus;
}

/**
 * Fichiers joints du dernier cycle de synchronisation de ce poste (FIN-A, F1 ; C5) : compteurs de `ContentCycle`, gardés
 * dans `sync_state` (propres au poste), jamais répliqués. Champ additif de `SyncStatus.files`.
 */
export interface SyncFilesSummary {
  /** Fin du dernier cycle (ISO UTC). */
  at: string;
  /** Fichiers déposés au point, reçus du point, posés dans l'espace. */
  deposited: number;
  received: number;
  materialized: number;
  /** Fichiers en attente (point injoignable, contenu non confirmé), introuvables (absents des deux côtés), refusés (compte sans droit d'écriture), d'un autre contenu que la version reçue (jamais écrasés). */
  pending: number;
  missing: number;
  denied: number;
  altered: number;
  /** Modèles de document refusés au dépôt (compte sans droit d'écriture dans l'espace) ; comptés à part de `denied` (ajout AUD-7, additif). */
  deniedTemplates?: number;
  /**
   * Versions (reçues ou nées sur ce poste ; documents, modèles) que ce poste n'a pas posées à leur place à ce cycle (un dossier de
   * leur chemin est un lien ou n'est plus à sa place, ou la pose a échoué : dossier, copie, contenu posé différent et retiré ; un
   * fichier ou un lien trouvé au chemin après l'échec est compté comme au chemin ordinaire, dans `altered`, dans `unverified` ou
   * nulle part) : la modification est gardée, jamais un refus ; nouvelle tentative à chaque cycle (D233-RECEPTION-SIGNAL, additif).
   * Absent quand rien n'est compté (lu comme 0).
   */
  notPlaced?: number;
  /**
   * Parmi `notPlaced` (qui garde le total), les versions non posées parce qu'un dossier de leur chemin est un disque monté sans
   * lettre de lecteur que ce poste n'a pas autorisé (D233-DISQUE-SANS-LETTRE, étape 2, additif) : la modification est gardée ;
   * la personne retire le point de montage ou autorise ce dossier sur ce poste (rubrique « Disques montés dans un dossier »).
   * Jamais plus grand que `notPlaced`. Absent quand rien n'est compté (lu comme 0).
   */
  notPlacedUnlettered?: number;
  /**
   * Versions (reçues ou nées sur ce poste) que ce poste n'a pas pu vérifier à leur place à ce cycle (fichier occupé ou illisible,
   * présent, posé ou trouvé au chemin après l'échec de la pose) : rien n'est écrasé. Absent quand rien n'est compté (lu comme 0).
   */
  unverified?: number;
}

export interface SyncStatus {
  /** Vrai seulement pour un espace d'équipe (module `access`) ; rien n'est activé pour un espace individuel. */
  available: boolean;
  reason: string | null;
  point: {
    url: string;
    profile: SyncHostingProfile;
    /** Destination lisible (ce poste ou hors du poste). */
    destination: string;
    updatedAt: string;
    updatedBy: string;
    /** Empreinte SHA-256 épinglée du certificat du point (O-3, ajout) ; `null` : validation habituelle du certificat. */
    certificateSha256?: string | null;
  } | null;
  /** Jeton sur ce poste : absent, présent pour cette adresse, ou saisi pour une autre adresse (jamais envoyé). */
  token: 'absent' | 'ok' | 'other-address' | 'unavailable' | 'unreadable';
  /**
   * Échéance du jeton annoncée par le point (CH-97, SEC-B-16) : instant ISO UTC, `null` quand elle n'est pas
   * connue ici (point ancien, tirage pas encore fait) — `tokenNeverExpires` distingue le jeton sans échéance.
   * Champ additif : absent chez un appelant ancien.
   */
  tokenExpiresAt?: string | null;
  /**
   * Jeton sans échéance servi par un point à jour (grand-père : émis avant CH-97, valable jusqu'à révocation ou
   * rotation) : le poste le renouvelle seul une fois au prochain échange, lui donnant une échéance. Champ additif.
   */
  tokenNeverExpires?: boolean;
  /** Inscription de ce poste (mission 3). */
  node: SyncNode;
  /**
   * Décalage de l'horloge de ce poste sur celle du point (poste − point, en millisecondes), mesuré au dernier envoi ;
   * `null` si inconnu. Au-delà de 5 min en avance, le point garde les opérations « à envoyer » (revue LK3-2).
   */
  clockOffsetMs: number | null;
  /**
   * Identité du point connue sur ce poste (gardée à l'inscription, à la jonction ou au déménagement ; C7 (d), lot K-14
   * §9.3) : sans elle, un déménagement ne peut être vérifié qu'en lisant l'identité à l'adresse actuelle.
   */
  pointIdKnown: boolean;
  /** État de la fonction : « conçu » tant qu'aucune opération n'est échangée ; « testé sur serveur simulé » (tests). */
  status: ProviderStatus;
  statusLabel: string;
  /**
   * Portée servie à cette copie différente de la portée que le compte lit au point (R-48, lot L2-b) : le signal
   * `scopeChanged` est consigné (`sync_state.scope_changed`, entrée d'historique `sync.scope_changed`) et le
   * réalignement de la copie est déclenché (`src/backend/modules/sync/realign.ts`, lot L2-c) ; absent chez un
   * poste ancien, lu comme `false`.
   */
  needsRealign?: boolean;
  /** Fichiers joints du dernier cycle (FIN-A, F1) ; `null` : aucun cycle enregistré pour cet espace auprès de ce point ; absent chez un poste ancien. */
  files?: SyncFilesSummary | null;
}

export interface SyncTestResult {
  ok: boolean;
  message: string;
  protocol: string | null;
  /** Écart entre l'heure du point et celle du poste, en millisecondes (horodatage logique, ADR-K3). */
  clockOffsetMs: number | null;
}

/** État d'une opération locale (`sync.operationState`, MC36-M-2). */
export interface SyncOperationState {
  id: string;
  /** `refused` : refusée par le point (définitif) ; `applied` : acceptée ; autres : pas encore décidée au point. */
  state: 'open' | 'pending' | 'applied' | 'refused' | 'local' | 'interrupted' | 'unknown';
  /** Dernier refus du point (code et message), ou `null`. */
  refusal: { code: string; message: string } | null;
}

/**
 * Lecture groupée `sync.operationStates` (revues MC43-M-1 (3) et MC44-K-3, choix réversibles de la coordination, R-42) :
 * état par identifiant créé demandé, même règle que `sync.operationState { createdId }` (opération locale la plus récente
 * qui l'a créé ; sinon `unknown` avec `id` égal à l'identifiant). Objet sans prototype (revue MC44-K-2).
 */
export interface SyncOperationStates {
  byCreatedId: Record<string, SyncOperationState>;
}

/** Borne de la lecture groupée `sync.operationStates` (identifiants par appel). */
export const OPERATION_STATE_BATCH_MAX = 1000;

/** Nœud de ce poste et état d'inscription (A3L-3 ; lu par les autres modules par `ctx.app.call('sync.node')`). */
export interface SyncNode {
  /**
   * `individual` : espace individuel ; `unavailable` : coffre du poste indisponible ; `not-registered` : poste non
   * inscrit ; `unreadable` : coffre illisible après l'inscription (poste traité comme non inscrit, ADR-K6 point 2) ;
   * `registered` : inscrit.
   */
  state: 'individual' | 'unavailable' | 'not-registered' | 'unreadable' | 'registered';
  /** Identifiant de nœud, seulement pour `registered` (lu dans le coffre, jamais déduit de l'espace, A3L-2). */
  node: string | null;
  since: string | null;
  /**
   * Titulaire **confirmé** du jeton de ce poste (identifiant de compte ; lot K-14, K14V-2) : `null` hors inscription, et
   * `null` aussi après un nouveau jeton ou un jeton effacé, tant que le point ne l'a pas confirmé (à l'inscription ;
   * revues MC31-K14C-1, MC32-K-2), et `null` pour un nœud inscrit avant cette version (secret du nœud sans titulaire),
   * jusqu'à la confirmation suivante (MC33-K-2). Gardé avec le nœud dans le coffre du poste (MC32-K-1). Lu par M pour le compte
   * attendu d'un élément de file (titulaire inconnu : compte choisi, `CONTRACTS.md` §9.1 point 5) ; K n'exécute un
   * élément que si compte choisi = titulaire confirmé = compte attendu ; sinon gardé et présenté, jamais exécuté sous un
   * autre compte. Champ ajouté : absent chez un appelant ancien, lu comme `null`.
   */
  tokenAccountId?: string | null;
  /**
   * Nœud inscrit avant que le titulaire soit gardé avec lui (secret `{ node, since }`, MC33-K-2) : la synchronisation
   * interroge le point et écrit le titulaire avec le nœud s'il est le compte de l'inscription (`token_account`, revue
   * MC37-KF-1) ; sinon, seule une réinscription le confirme (revue MC38-K36-3). Ajout facultatif.
   */
  legacyNode?: boolean;
}

/** États d'une opération du journal de ce poste (voir `src/core/sync/journal.ts`). */
export const SYNC_JOURNAL_STATES = ['open', 'pending', 'applied', 'refused', 'local', 'interrupted'] as const;

export interface SyncJournalEntry {
  id: string;
  method: string;
  state: (typeof SYNC_JOURNAL_STATES)[number];
  stateLabel: string;
  reason: string | null;
  reasonLabel: string | null;
  accountName: string;
  at: string;
  transactions: number;
  /** Refus du point ou erreur de l'appel (code et message), sinon `null`. */
  error: { code: string; message: string } | null;
  pointSeq: number | null;
  /** Heure d'origine d'une opération dont l'heure a été ramenée après correction de l'horloge (LK4-7), sinon `null`. */
  originAt: string | null;
  /** Vrai si l'opération peut être renvoyée explicitement (`sync.syncNow({ resend })`). */
  resendable: boolean;
}

/** Opération reçue du point qui n'a pas pu être appliquée sur ce poste (présentée, jamais ignorée). */
export interface SyncReceivedFailure {
  id: string;
  method: string;
  accountName: string;
  /**
   * Identifiant du compte auteur de l'opération, porté par la réception (`sync.0015`, CH-99) — c'est lui qui
   * distingue deux comptes homonymes au filtre du journal ; `null` sur une ligne écrite avant la colonne et
   * dont l'auteur n'était pas déductible (filtre par nom conservé pour ces seules lignes).
   */
  accountId: string | null;
  pointSeq: number;
  error: { code: string; message: string };
}

/**
 * Écart de référence lisible (revue M3-K-1) : un objet créé en parallèle hors ligne a reçu ici une autre référence que
 * celle attribuée par le point. Présenté, jamais corrigé en silence (numérotation définitive par le point : C4, ADR-K4).
 */
export interface SyncReferenceDivergence {
  opId: string;
  entityId: string;
  localRef: string | null;
  pointRef: string;
  detectedAt: string;
}

export interface SyncJournal {
  counts: Record<(typeof SYNC_JOURNAL_STATES)[number], number>;
  entries: SyncJournalEntry[];
  received: { applied: number; failed: SyncReceivedFailure[] };
  divergences: SyncReferenceDivergence[];
  lastSeq: number | null;
  /**
   * Contenus partagés (lot K-14, revue MC37-KD-2) : dépôts de ce poste non faits (refusés, avec leur motif, ou à refaire)
   * et éléments de file gardés (dernier essai, dernier refus). Ajout facultatif.
   */
  contents?: {
    deposits: { shareId: string; state: 'refused' | 'retry'; error: string | null; triedAt: string }[];
    outbox: { elementId: string; method: string; outcome: 'done' | 'kept'; error: string | null; triedAt: string; refusal: string | null }[];
  };
  /**
   * Dernier réalignement de la copie sur la portée du compte (R-48, lot L2, événement `sync.realigned`) :
   * projets retirés/ajoutés, écritures gardées hors de portée. `null` si la copie n'a jamais été réalignée.
   * Ajout facultatif.
   */
  realigned?: { at: string; removed: number; added: number; outOfScope: number } | null;
}

/** Sortes de conflits présentées (C4, tableau de `COLLABORATION.md` §6). */
/**
 * Sortes de conflits. `proposal-decision` (revue MC14-K-2, QA-07) : décision d'une proposition prise au point (acceptée
 * ou rejetée) contraire à celle de ce poste, ou que ce poste n'a pas pu appliquer ; la décision du point est enregistrée
 * ici, l'écart est présenté (« prendre acte »).
 */
export const SYNC_CONFLICT_KINDS = ['same-field', 'deleted-modified', 'transition-invalid', 'reference', 'project-code', 'document-version', 'right-removed', 'proposal-decision'] as const;
export type SyncConflictKind = (typeof SYNC_CONFLICT_KINDS)[number];

/**
 * Conflit de synchronisation (C4) : écriture de ce poste que le point n'a pas pu appliquer telle quelle, ou écart constaté
 * à la réception. Présenté jusqu'à son arbitrage par une personne ; les deux valeurs restent dans l'historique.
 */
export interface SyncConflict {
  id: string;
  /** Opération de ce poste en cause (journal du poste). */
  opId: string;
  kind: SyncConflictKind;
  /** Libellé présenté de la sorte. */
  kindLabel: string;
  /** Cause dite par le point (ou constatée à la réception). */
  message: string;
  entityKind: string;
  entityId: string;
  projectId: string | null;
  /** Champs en conflit : valeur de base (lue par l'auteur), la sienne, celle du point. */
  fields: { key: string; base: unknown; mine: unknown; theirs: unknown }[];
  detectedAt: string;
  state: 'open' | 'resolved';
  /**
   * `realigned` (tranche T1c de `sync-documents`, D-SD-9 A) : conflit reporté par un réalignement de la copie ; la valeur du
   * point y est rétablie et la valeur de ce poste est gardée dans le dossier de récupération (`recoveryItemId`). Ajout.
   */
  resolution: 'mine' | 'theirs' | 'manual' | 'acknowledge' | 'realigned' | null;
  /** Entrée du dossier de récupération qui garde la valeur de ce poste (`resolution = 'realigned'`), sinon absent. Ajout facultatif. */
  recoveryItemId?: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  /**
   * Choix d'arbitrage offerts. `theirs` n'est offert que s'il réaligne vraiment ce poste sur le point ; `acknowledge`
   * (« prendre acte ») est toujours offert, sans droit d'écriture : la valeur de ce poste y reste, **non synchronisée**,
   * et c'est dit (revues MC10-K-4, MC12-K-3).
   */
  choices: ('mine' | 'theirs' | 'manual' | 'acknowledge')[];
}

/**
 * Dossier de récupération (tranche T1c de `sync-documents`, décision D-SD-9 A du propriétaire) : « le travail jamais
 * accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de récupération propre au
 * poste, présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son choix. » Sortes d'entrée :
 * `contents` (contenu du magasin d'une écriture non acceptée), `operation` (écriture de ce poste ni acceptée ni
 * réappliquée après un réalignement, avec ou sans fichier), `refused-value` (valeur saisie remplacée par celle du point) ;
 * `station-row`, `working-copy` et `document` sont réservées aux tranches T1d, T2 et T3c.
 */
export const SYNC_RECOVERY_KINDS = ['contents', 'operation', 'refused-value', 'station-row', 'working-copy', 'document'] as const;
export type SyncRecoveryKind = (typeof SYNC_RECOVERY_KINDS)[number];

/**
 * Suite d'une écriture renvoyable gardée au dossier (jamais un retrait) : `retained` acceptée ensuite au renvoi,
 * `retained-elsewhere` déjà retenue par l'équipe (envoyée depuis un autre dossier), `refused` refusée au renvoi,
 * `replay-failed` acceptée mais son effet n'a pas pu être appliqué ici au tirage.
 */
export const SYNC_RECOVERY_OUTCOMES = ['retained', 'retained-elsewhere', 'refused', 'replay-failed'] as const;
export type SyncRecoveryOutcome = (typeof SYNC_RECOVERY_OUTCOMES)[number];

/**
 * Entrée du dossier de récupération, présentée à son seul compte auteur sur ce poste. Le nom du projet et le titre de
 * l'objet tels qu'ils sont en place ne sont jamais stockés : lus à l'affichage, seulement si le compte les lit encore
 * (`null` sinon : « projet dont l'accès a été retiré », « objet de ce projet »).
 */
export interface SyncRecoveryItem {
  id: string;
  kind: SyncRecoveryKind;
  kindLabel: string;
  /** Libellé de la méthode (catalogue d'accès) ou nom du fichier. */
  label: string;
  /** Méthode de l'écriture d'origine, si l'entrée en vient. */
  method: string | null;
  /** Motif (raison du journal, ou `refused-value`). */
  reason: string | null;
  reasonLabel: string | null;
  /** Date de l'écriture d'origine (sinon celle de l'entrée). */
  at: string;
  createdAt: string;
  size: number | null;
  sha256: string | null;
  /** Vrai si l'entrée garde un fichier ou un dossier sous `files/recovery/`. */
  hasFile: boolean;
  entityKind: string | null;
  entityId: string | null;
  originProjectId: string | null;
  projectName: string | null;
  objectTitle: string | null;
  outcome: SyncRecoveryOutcome | null;
  outcomeAt: string | null;
  /** Clé de regroupement à l'écran : sorte, méthode, projet et jour. */
  groupKey: string;
}

export interface SyncRecoveryList {
  items: SyncRecoveryItem[];
  /** Place prise sur ce poste par les entrées du compte choisi (octets). */
  totalBytes: number;
}

export interface SyncRecoveryOpened {
  item: SyncRecoveryItem;
  /** Contenu stocké de l'entrée (JSON lisible) : jamais une donnée du point. */
  payload: Record<string, unknown> | null;
  /** Lecture en texte de l'entrée. */
  text: string;
  /** Fichier ou dossier gardé, à ouvrir en lecture seule ; `null` sans fichier. */
  absolutePath: string | null;
}

export interface SyncRunResult {
  ok: boolean;
  message: string;
  sent: number;
  refused: number;
  received: number;
  receivedFailed: number;
  /** Opérations gardées « à envoyer » par une réponse transitoire du point (horloge du poste en avance, LK3-2). */
  waiting: number;
  lastSeq: number | null;
  /**
   * Changement de portée détecté pendant cette synchronisation (R-48, lot L2-b) — signal `scopeChanged` du point ou
   * comparaison locale `served_scope` : la copie doit être réalignée (L2-c). `false`/absent : rien à signaler.
   */
  needsRealign?: boolean;
  /**
   * Réalignement de la copie exécuté pendant cette synchronisation (R-48, lot L2-c) : `true` = la copie a été
   * remplacée par l'état réduit du point, données propres au poste reportées ; `false` = réalignement tenté et
   * refusé ou interrompu (la copie précédente est conservée) ; absent = aucun réalignement tenté ce cycle.
   */
  realigned?: boolean;
  /**
   * Éléments du travail de ce poste non retenu par l'équipe versés au dossier de récupération par le réalignement de ce
   * cycle (T1c, D-SD-9 A) ; absent sans réalignement effectué. Ajout facultatif.
   */
  recovered?: number;
}

export const syncParams = {
  'sync.status': noParams,
  'sync.profiles': noParams,
  /**
   * Adresse et profil du point (espace d'équipe seulement). HTTPS toujours exigé hors de la boucle locale (décision de
   * la coordination, revue M2-K-2) : le jeton ne part jamais en clair.
   */
  'sync.configure': z.strictObject({
    url: z.string().trim().min(1).max(500),
    profile: z.enum(SYNC_HOSTING_PROFILES),
    /**
     * Empreinte SHA-256 du certificat du point, pour un certificat autosigné ou d'une autorité interne (C6 (d), sans
     * achat, R-39). Saisie normalisée par `normalizeCertificateSha256` (`src/core/sync/fingerprint.ts`, revue MC35-K-E5 :
     * 64 hexadécimaux, avec ou sans deux-points ni espaces, sortie d'OpenSSL admise ; sinon `VALIDATION` avec
     * `CERTIFICATE_SHA256_INVALID_MESSAGE`). Épinglage (O-3, UC42.epinglage-point) : le poste n'accepte le certificat du
     * point que si l'empreinte SHA-256 du certificat **feuille** présenté égale celle-ci (comparaison à temps constant ;
     * ni autorité, ni nom d'hôte, ni dates de validité contrôlés — revue MC35-K-E4 : un certificat expiré de bonne
     * empreinte est accepté ; au renouvellement, l'empreinte change et se saisit de nouveau sur chaque poste), avant tout
     * envoi du jeton ; gardée avec l'adresse. Absente : celle déjà épinglée pour la même origine est conservée ; aucune
     * pour une autre origine (validation habituelle). `null` : épinglage retiré, adresse, jeton et nœud gardés (revue
     * MC35-K-E8).
     */
    certificateSha256: z.string().max(4000).nullable().optional(),
  }),
  /** Oublie l'adresse du point (le jeton de ce poste est aussi effacé). */
  'sync.forget': noParams,
  /** Jeton du point, conservé dans le coffre de ce poste seulement, lié à l'adresse configurée. */
  'sync.setToken': z.strictObject({ token: z.string().min(24).max(4096) }),
  'sync.clearToken': noParams,
  /** Essai de connexion au point (protocole et heure seulement ; aucune donnée métier). */
  'sync.test': noParams,
  /** Nœud de ce poste et état d'inscription (toujours permise, non captée ; K-11 (c)). */
  'sync.node': noParams,
  /**
   * Remises d'un contenu partagé déposé par ce poste (lot K-14, §9.3) : `present` (le point détient le couple
   * (empreinte, projet)) et `deliveries` (nombre de remises, `null` si le point ne le dit pas à ce compte : réservé au
   * déposant ou à un administrateur). Lecture au point, jamais captée.
   */
  'sync.contentDeliveries': z.strictObject({ sha256: z.string().regex(/^[0-9a-f]{64}$/), projectId: z.string().min(1).max(64) }),
  /**
   * Inscrit ce poste au point avec le jeton du compte enregistré sur ce poste : le point attribue le nœud, gardé dans le
   * coffre du poste. Réservée au poste d'origine (point vide) ou à un espace obtenu par `sync.join`. Réinscription d'un
   * poste déjà inscrit (nœud lisible) : `confirm: true` exigé, et seulement sous le compte du jeton (revue LK3-9).
   */
  'sync.register': z.union([noParams, z.strictObject({ confirm: z.boolean().optional() })]),
  /**
   * Rejoint un espace d'équipe : télécharge l'état du point (archive de sauvegarde), le restaure dans `directory`,
   * l'ouvre, enregistre l'adresse et le jeton de compte, puis inscrit le poste (ADR-K6 point 1).
   */
  'sync.join': z.strictObject({
    url: z.string().trim().min(1).max(500),
    profile: z.enum(SYNC_HOSTING_PROFILES),
    token: z.string().min(24).max(4096),
    directory: z.string().min(1).max(1024),
    /**
     * Empreinte du certificat du point (voir `sync.configure` ; forme normalisée par `normalizeCertificateSha256`). `null`
     * admis par le schéma pour un message exact (revue MC36-KE-4) : rien à retirer à la jonction, refus `VALIDATION`.
     */
    certificateSha256: z.string().max(4000).nullable().optional(),
    /**
     * Poste neuf (P4C, D-33) : « Dossier des documents » partagé de l'entreprise pour ce poste, quand l'état reçu range les
     * documents de l'espace dans un dossier partagé (sans lui, la jonction est refusée avec le message « Dossier des documents »).
     * Contrôlé avant tout téléchargement, réglé pour l'espace rejoint. Chemin local du poste : jamais répliqué.
     */
    documentsFolderPath: z.string().min(1).max(1024).optional(),
  }),
  /**
   * Point déménagé (C7 (d), ADR-K10) : nouvelle adresse du **même** point (identité vérifiée sans jeton avant tout
   * envoi) ; jeton et nœud reliés de nouveau, sans réinscription. Identité différente : refus (rejoindre de nouveau).
   * Limite (revue MC11-K-5) : l'identité du point est publique (`/v1/identity`, sans jeton) ; **sans empreinte
   * épinglée**, elle protège d'une erreur d'adresse, pas d'un serveur hostile qui la recopierait (la garde reste
   * l'administrateur qui saisit l'adresse, puis TLS) ; **avec une empreinte**, l'identité est lue sur la connexion
   * épinglée : un serveur qui la recopierait sans la clé du certificat est refusé (revue MC35-K-E3).
   */
  'sync.movePoint': z.strictObject({
    url: z.string().trim().min(1).max(500),
    profile: z.enum(SYNC_HOSTING_PROFILES).optional(),
    /**
     * Empreinte du certificat à la nouvelle adresse (O-3, ajout ; forme normalisée comme pour `sync.configure`) ;
     * absente : celle déjà épinglée, s'il y en a une ; `null` : aucune (épinglage retiré, revue MC35-K-E8).
     */
    certificateSha256: z.string().max(4000).nullable().optional(),
  }),
  /**
   * Sortie de ce poste de l'équipe (C7 (e), ADR-K10) : nœud détaché au point, nœud, jeton et adresse effacés ici ;
   * opérations non envoyées gardées et présentées ; retour au mode individuel possible ensuite.
   */
  'sync.leave': z.strictObject({ confirm: z.literal(true) }),
  /** Conflits de synchronisation de ce poste (C4), ouverts par défaut, les plus récents d'abord. */
  'sync.conflicts': z.union([noParams, z.strictObject({ state: z.enum(['open', 'resolved']).optional(), limit: z.number().int().min(1).max(500).optional() })]),
  /**
   * Arbitrage d'un conflit (C4) : `mine` (garder sa valeur : nouvelle écriture sur l'état actuel), `theirs` (garder la
   * valeur du point : ce poste est réaligné, pour toutes les clés du conflit, par écritures locales non envoyées ; une
   * valeur changée ici depuis le constat est gardée), `manual` (valeurs saisies dans `values`, par clé de champ),
   * `acknowledge` (prendre acte, sans réalignement possible). Tracé.
   */
  'sync.resolveConflict': z.strictObject({
    id: z.string().min(1).max(64),
    choice: z.enum(['mine', 'theirs', 'manual', 'acknowledge']),
    /**
     * SEC-D-7 : chaque valeur est un document JSON borné à `SHARED_CONTENT_MAX_BYTES` — au-delà, l'écriture
     * d'arbitrage ne serait de toute façon pas partageable ; le nombre de clés suit celui des champs d'une entité.
     */
    values: z
      .record(z.string().max(200), jsonDocumentSchema(SHARED_CONTENT_MAX_BYTES))
      .refine((v) => Object.keys(v).length <= FIELD_VALUES_MAX_KEYS, `Trop de valeurs arbitrées (${FIELD_VALUES_MAX_KEYS} au plus).`)
      .optional(),
  }),
  /**
   * Envoie les opérations en attente, puis reçoit et rejoue celles du point (sous leur compte auteur). `resend` : renvoi
   * **explicite** d'opérations gardées locales parce qu'écrites sous un ancien nœud ou quand le poste n'était pas
   * inscrit (revue M3-K-7) ; jamais automatique.
   */
  'sync.syncNow': z.strictObject({ resend: z.array(z.string().min(1).max(64)).max(500).optional() }).optional(),
  /** Journal des opérations de ce poste (en attente, refusées, locales, interrompues) et opérations reçues en échec. */
  'sync.journal': z.strictObject({ limit: z.number().int().min(1).max(1000).optional() }).optional(),
  /**
   * État d'une opération **locale** de ce poste par son identifiant (`session.callInfo().operationId` à l'origine),
   * avec le **dernier refus** tenu par K hors de la file (revue MC36-M-2, `docs/CONTRACTS.md` §9.4 point 5 (c)) : un module
   * cesse de tenir pour « en vigueur » une ligne dont l'opération locale a été refusée au point. `unknown` : identifiant
   * absent du journal de ce poste (opération reçue du point, ou jamais captée ici). Lecture seule, jamais captée.
   * `{ createdId }` (revue MC38-M-2, choix R-42) : l'opération locale **qui a créé** l'entité donnée (identifiant imposé
   * par `createdIds`), la plus récente s'il y en a plusieurs ; `id` rendu est celui de l'opération (`unknown` : `id`
   * égal à `createdId`, aucune opération locale ne l'a créée).
   * Lecture d'une liste : `sync.operationStates` (méthode distincte, revue MC44-K-3).
   */
  'sync.operationState': z.union([
    z.strictObject({ id: z.string().min(1).max(64) }),
    z.strictObject({ createdId: z.string().min(1).max(64) }),
  ]),
  /**
   * Lecture groupée (revues MC43-M-1 (3), MC44-K-3, choix R-42) : `sync.operationState { createdId }` pour une liste (1 à
   * `OPERATION_STATE_BATCH_MAX` identifiants, doublons admis), en **un seul parcours** du journal de ce poste ; réponse
   * par identifiant dans `byCreatedId`. Lecture seule, jamais captée ; mêmes règles de lecture.
   */
  'sync.operationStates': z.strictObject({ createdIds: z.array(z.string().min(1).max(64)).min(1).max(OPERATION_STATE_BATCH_MAX) }),
  /**
   * Émet un jeton pour un compte (premier administrateur : jeton d'amorçage du point, jamais conservé) ; le jeton est
   * rendu une seule fois, à remettre au titulaire du compte.
   */
  'sync.issueAccountToken': z.strictObject({ accountId: z.string().min(1).max(64), bootstrapToken: z.string().min(24).max(4096) }),
  /** Révoque le jeton d'un compte (premier administrateur). */
  'sync.revokeAccountToken': z.strictObject({ accountId: z.string().min(1).max(64), bootstrapToken: z.string().min(24).max(4096) }),
  /**
   * Historique du point pour un projet de la copie (`GET /v1/history`, REP-20261009-2230 §2 ; « Récupérer auprès du
   * point » des vues partielles) : filtré événement par événement au point pour le compte du jeton, rendu, jamais
   * persisté. `{ source: 'unavailable' }` pour un point ancien ou injoignable — jamais une erreur en clair.
   */
  'sync.remoteHistory': z.strictObject({
    projectId: z.string().min(1).max(64),
    entityId: z.string().min(1).max(64).optional(),
    limit: z.number().int().min(1).max(500).optional(),
    // Page suivante (CH-56) : curseur opaque rendu par `nextBefore` de la page précédente (dernier seq brut
    // balayé au point, pas celui d'un événement rendu — des événements masqués peuvent le suivre).
    before: z.number().int().min(1).optional(),
  }),
  /**
   * Contenu géré désigné par son empreinte (`GET /v1/contents/<sha>`, REP-20261009-2230 §3) : présent au magasin,
   * rien n'est demandé ; sinon téléchargé en flux, taille et empreinte vérifiées, rangé dans le magasin de
   * l'espace. `NOT_FOUND` pour 404/410 du point ; erreur lisible sans point configuré.
   */
  'sync.fetchContent': z.strictObject({ sha256: z.string().regex(/^[0-9a-f]{64}$/), size: z.number().int().min(0).max(128 * 1024 * 1024) }),
  /**
   * Pièce jointe d'une **copie de réunion** détenue (`GET /v1/contents/<sha>`, REP-20261009-2230 §4) : seule une
   * pièce **listée** par la copie est demandée — une pièce non listée est refusée `NOT_FOUND` sans aucune demande.
   * Le fichier est rangé dans le cache de la copie (`files/.copies/`, propre au poste) ; une copie retirée ou
   * remplacée sans la pièce purge son cache. Hors ligne : un fichier déjà en cache s'ouvre ; une nouvelle demande
   * répond une erreur lisible.
   */
  'sync.fetchCopyAttachment': z.strictObject({ copyKind: z.literal('meeting'), copyId: z.string().min(1).max(64), attachmentId: z.string().min(1).max(64) }),
  /**
   * Dossier de récupération (T1c, D-SD-9 A) : entrées du **compte choisi** seulement, sur ce poste ; une entrée d'un autre
   * compte n'existe pas pour lui (`NOT_FOUND`). Méthodes du poste (`sync.*`), jamais captées ; toujours permises
   * (`core/access/catalog.ts`), même après un retrait de droits.
   */
  'sync.recoveryList': noParams,
  'sync.recoveryOpen': z.strictObject({ id: z.string().min(1).max(64) }),
  /**
   * Exporte des entrées vers un dossier choisi : fichier pour un contenu, JSON lisible pour une écriture ou une valeur.
   * `destination` : chemin complet d'un dossier existant, forme des chemins de fichier des autres exports (1024 caractères
   * au plus) ; règle commune des exports (R-41, V7-08) : jamais dans le dossier de l'espace ouvert (`VALIDATION`), aucun
   * fichier remplacé, aucun lien suivi.
   */
  'sync.recoveryExport': z.strictObject({ ids: z.array(z.string().min(1).max(64)).min(1).max(1000), destination: z.string().min(1).max(1024) }),
  /** Efface des entrées (ou toutes celles du compte), avec confirmation, irréversible : seule action qui retire. */
  'sync.recoveryErase': z.union([
    z.strictObject({ ids: z.array(z.string().min(1).max(64)).min(1).max(1000), confirm: z.literal(true) }),
    z.strictObject({ all: z.literal(true), confirm: z.literal(true) }),
  ]),
} as const;

/**
 * Réponse de `sync.remoteHistory` (REP-20261009-2230 §2) : `point` — événements filtrés par le point pour le
 * compte du jeton, rendus, jamais persistés au poste ; `unavailable` — point ancien (pas de route), injoignable
 * ou sans jeton utilisable : la raison est lisible, la vue garde l'historique local.
 */
export type RemoteHistoryResult =
  | { source: 'point'; fetchedAt: string; events: HistoryEvent[]; nextBefore?: number | undefined }
  | { source: 'unavailable'; reason: string };

export interface SyncResults {
  'sync.status': SyncStatus;
  'sync.profiles': SyncHostingProfileFacts[];
  'sync.configure': SyncStatus;
  'sync.forget': SyncStatus;
  'sync.setToken': SyncStatus;
  'sync.clearToken': SyncStatus;
  'sync.test': SyncTestResult;
  'sync.node': SyncNode;
  'sync.contentDeliveries': { deliveries: number | null; present: boolean };
  'sync.register': SyncStatus;
  'sync.join': { directory: string; workspaceId: string; seq: number; node: string };
  'sync.syncNow': SyncRunResult;
  'sync.journal': SyncJournal;
  'sync.operationState': SyncOperationState;
  'sync.operationStates': SyncOperationStates;
  'sync.issueAccountToken': { accountId: string; accountName: string; token: string };
  'sync.revokeAccountToken': { accountId: string; revoked: boolean };
  'sync.remoteHistory': RemoteHistoryResult;
  'sync.fetchContent': { state: 'present' | 'fetched' };
  'sync.fetchCopyAttachment': { absolutePath: string };
  'sync.movePoint': SyncStatus;
  'sync.leave': { status: SyncStatus; message: string };
  'sync.conflicts': SyncConflict[];
  'sync.resolveConflict': SyncConflict;
  'sync.recoveryList': SyncRecoveryList;
  'sync.recoveryOpen': SyncRecoveryOpened;
  'sync.recoveryExport': { files: string[] };
  'sync.recoveryErase': { erased: number };
}

export type SyncApi = ModuleApi<typeof syncParams, SyncResults>;
