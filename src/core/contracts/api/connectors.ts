/**
 * CONTRAT DE MODULE « connectors » — responsable : Chantier M — Fournisseurs (UC-39 ; module repris du chantier J, clos,
 * au moment A du 2026-09-28). Les méthodes de ce module sont préfixées par `connectors.`. Seul le responsable du module
 * modifie ce fichier.
 *
 * Principes (local d'abord) :
 * - un connecteur échange par un **fichier** choisi par l'utilisateur (sur le poste), ou par le même fichier placé sur
 *   un **serveur WebDAV** (lot P2 : transport réseau du même moteur, `remote`) ; aucun réseau sans connexion réseau
 *   configurée ni action explicite ; secret (mot de passe d'application, jeton) dans le coffre du poste ;
 * - une connexion appartient à un projet et décrit explicitement le fichier, le type d'objet, les correspondances
 *   (colonne ↔ champ) et le **système maître de chaque champ** (Project OS ou le fichier) ;
 * - synchronisation en deux temps : `connectors.analyse` (aucune écriture : changements de chaque côté depuis la
 *   dernière synchronisation, conflits, erreurs par ligne) puis `connectors.apply`, confirmé par un humain, qui
 *   n'écrit que si l'empreinte de l'analyse montrée est inchangée (fichier, objets, choix) ; sinon refus (CONFLICT) ;
 * - échec sans effet partiel : transaction, fichier écrit en dernier (fichier temporaire puis renommage, version
 *   précédente conservée dans l'espace) ; la cause est rendue ; reprendre = relancer l'analyse ;
 * - aucune suppression automatique : un objet absent du fichier ou une ligne disparue est signalé et ne disparaît
 *   que sur un choix explicite ;
 * - la confirmation de l'application vaut acceptation humaine (règle 5 de `docs/CONTRACTS.md`) : changements et
 *   états visés montrés ligne par ligne, conflits tranchés un à un, décision arrivant dans un état terminé
 *   confirmée à part, provenance `connector` et auteur enregistrés, aucune condition de transition contournée.
 */
import { z } from 'zod';
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, type ImportTargetOption } from './imports';
import { idSchema, noParams, revSchema, type ModuleApi } from './common';
import { connectorsCanauxParams, mailLoginSchema, type ConnectorsCanauxResults, type MailLoginSummary } from './connectors-canaux';
import type { ConnectorCatalogDescriptor } from '../../connectors/catalog';
import { connectorsAgendaParams, type ConnectorsAgendaResults } from './connectors-agenda';
import { connectorsSanteParams, type ConnectorsSanteResults } from './connectors-sante';
import { connectorsLoginParams, type ConnectorsLoginResults, type ToolLoginSummary } from './connectors-login';
import { connectorsGoogleParams, type ConnectorsGoogleResults } from './connectors-google';
import { connectorsRenvoiParams, type ConnectorsRenvoiResults } from './connectors-renvoi';

/** Genres de connecteur : tableur d'échange bidirectionnel (CSV ou classeur XLSX, écart EC-30) et agenda sortant (fichier ICS, RFC 5545). */
export const CONNECTOR_KINDS = ['spreadsheet', 'calendar'] as const;
export type ConnectorKind = (typeof CONNECTOR_KINDS)[number];

/** Système maître d'un champ : Project OS ou le fichier externe. */
export const CONNECTOR_MASTERS = ['project', 'file'] as const;
export type ConnectorMaster = (typeof CONNECTOR_MASTERS)[number];

/** Cible d'une colonne du tableur d'échange : titre, statut, phase ou champ de la méthode. */
export const CONNECTOR_TARGET_PATTERN = /^(title|state|phase|field:[a-z][a-z0-9_]*)$/;

/** Limites d'un fichier d'échange (taille et nombre de lignes de données) : celles de l'import, à la lecture comme à l'écriture. */
export const CONNECTOR_MAX_BYTES = IMPORT_MAX_BYTES;
export const CONNECTOR_MAX_ROWS = IMPORT_MAX_ROWS;

/** Nom de la feuille d'un nouveau classeur d'échange XLSX, sans nom choisi (écart EC-30). */
export const CONNECTOR_DEFAULT_SHEET = 'Feuille1';

const pathParam = z.string().min(1).max(4096);
const labelParam = z.string().trim().min(1).max(200);
/** Nom d'une feuille de classeur : 31 caractères au plus, sans `: \ / ? * [ ]` (règle des tableurs). */
// Nom lu tel quel dans le classeur (une espace initiale fait partie du nom, revue NOUVEAU-D-6), jamais vide.
const sheetParam = z.string().min(1).max(31).refine((s) => s.trim() !== '', 'Nom de feuille vide.').regex(/^[^:\\/?*[\]]+$/, 'Nom de feuille invalide : 31 caractères au plus, sans : \\ / ? * [ ].');

export const spreadsheetConfigSchema = z.strictObject({
  /** Type d'objet synchronisé (un type par connexion). */
  typeKey: z.string().min(1).max(80),
  /**
   * Colonne des identifiants stables : la référence Project OS de chaque objet (ex. « A-12 »), écrite par Project OS.
   * Après la première synchronisation, une ligne est reconnue par cette référence, jamais par son titre.
   */
  idColumn: labelParam,
  /** Correspondances colonne ↔ champ et système maître de chaque champ (une colonne et une cible au plus une fois). */
  fields: z
    .array(
      z.strictObject({
        target: z.string().regex(CONNECTOR_TARGET_PATTERN).max(80),
        column: labelParam,
        master: z.enum(CONNECTOR_MASTERS),
      }),
    )
    .min(1)
    .max(200),
  /**
   * Correspondances de valeurs lues dans le fichier : cible (`state`, `phase`, `field:<clé>`) → libellé lu → clé
   * retenue (`''` = laisser vide). Sans correspondance, seuls le libellé ou la clé exacts sont reconnus.
   */
  valueMappings: z.record(z.string().max(80), z.record(z.string().max(500), z.string().max(80))).optional(),
  /**
   * Classeur XLSX (écart EC-30) : feuille synchronisée (par défaut la première ; nom de la feuille d'un nouveau
   * classeur, par défaut « Feuille1 »). Seules les cellules synchronisées de cette feuille changent.
   */
  sheet: sheetParam.optional(),
  /**
   * Sens d'une **source d'enregistrements entrante** (fiche `connecteurs-familles` §2.3, tranche CF0, additif) :
   * `incoming` = lecture seule, la source est maître de tous ses champs. N'existe que sur une connexion dont le genre
   * réseau est une source (`SOURCE_REMOTE_KINDS`), jamais sur un tableur local, WebDAV ou CalDAV. Règle d'usage
   * (`connectors/usable.ts`) : une valeur que la version ne traite pas est refusée partout, avant toute requête ; en
   * CF0, **toute** valeur est refusée (aucune source n'est encore traitée). `calendar.direction` est un autre champ.
   */
  direction: z.literal('incoming').optional(),
});
export type SpreadsheetConfig = z.infer<typeof spreadsheetConfigSchema>;

export const outgoingCalendarConfigSchema = z.strictObject({
  /** Les configurations historiques sans direction restent sortantes. */
  direction: z.literal('outgoing').optional(),
  /** Nom de l'agenda affiché par les applications d'agenda. */
  calendarName: labelParam,
  /** Événements exportés (Project OS est maître de tout l'agenda). */
  include: z.strictObject({
    /** Échéances des objets de trait `action` (rôle `due`). */
    actions: z.boolean(),
    /** Dates prévues des jalons de sortie de phase (`phases.plan`). */
    milestones: z.boolean(),
    /** Dates des objets de trait `meeting` (rôle `date`, sinon `start`). */
    meetings: z.boolean(),
  }),
});
export type OutgoingCalendarConfig = z.infer<typeof outgoingCalendarConfigSchema>;

export const incomingCalendarConfigSchema = z.strictObject({
  direction: z.literal('incoming'),
  typeKey: z.string().min(1).max(80),
  /** UID imposé comme identité ; correspondances entrantes, sans choix d’écriture du fichier. */
  fields: z.array(spreadsheetConfigSchema.shape.fields.element.omit({ master: true })).min(1).max(200),
  valueMappings: spreadsheetConfigSchema.shape.valueMappings,
});
export type IncomingCalendarConfig = z.infer<typeof incomingCalendarConfigSchema>;
export const calendarConfigSchema = z.union([outgoingCalendarConfigSchema, incomingCalendarConfigSchema]);
export type CalendarConfig = z.infer<typeof calendarConfigSchema>;

/** Décisions possibles sur une ligne (voir `ConnectorSyncRow.allowed`). */
export const CONNECTOR_ROW_DECISIONS = ['create', 'skip', 'add', 'keep', 'restore_row', 'delete_item', 'unlink', 'remove_row', 'link'] as const;
export type ConnectorRowDecision = (typeof CONNECTOR_ROW_DECISIONS)[number];

/** Choix sur un conflit : garder la valeur de Project OS, prendre celle du fichier, ou ignorer (rien n'est écrit). */
export const CONNECTOR_RESOLUTIONS = ['project', 'file', 'ignore'] as const;
export type ConnectorResolution = (typeof CONNECTOR_RESOLUTIONS)[number];

/** Transports : fichier local (défaut) ou fichier sur un serveur WebDAV (lot P2). */
export const CONNECTOR_TRANSPORTS = ['file', 'webdav'] as const;
export type ConnectorTransport = (typeof CONNECTOR_TRANSPORTS)[number];

/**
 * Authentification WebDAV : aucune, mot de passe d'application (Basic), jeton (Bearer) ; le secret est dans le coffre.
 * `key-token` (CONN-JT2) : clé d'API et jeton, deux secrets d'une source REST gardés ensemble au coffre et envoyés dans un
 * en-tête ; la clé d'API se nomme `apiKey` dans `connectors.setSecret` (règle de nommage des secrets, `capture.ts`).
 *
 * CF-FINALISATION E7-0 (correction 10 de la relecture de la conception de T7) : deux noms **génériques** (aucun nom
 * d'outil), les mêmes que l'énumération du descripteur (`DESCRIPTOR_AUTHS` de `descriptor.ts` = cette liste sans `none`) :
 * - `session-key` : clé d'accès personnelle échangée contre un jeton de session à chaque lecture (bloc `session` du
 *   descripteur) ; le jeton de session n'est jamais rangé ;
 * - `oauth2` : connexion par la page de l'outil dans le navigateur, octroi par code d'autorisation seul (bloc `oauth`,
 *   D-285).
 * Réservés à une source REST dont la voie les offre ; refusés par la règle d'usage tant que le moteur ne les traite pas
 * (E7-1, E7-2). Ajoutés en fin de liste : les genres existants et leur ordre sont inchangés.
 */
export const WEBDAV_AUTHS = ['none', 'basic', 'bearer', 'key-token', 'session-key', 'oauth2'] as const;
export type WebdavAuth = (typeof WEBDAV_AUTHS)[number];

/**
 * Protocole d'une connexion réseau : fichier d'échange sur WebDAV, collection d'agenda CalDAV (mission 4), ou **source
 * d'enregistrements entrante** (tranche CF0 de la fiche `connecteurs-familles`, additif) : API REST décrite par un
 * descripteur (`rest`), carnet CardDAV (`carddav`), dépôt de code (`git`), annuaire LDAP (`ldap`), flux RSS ou Atom
 * (`feed`). Une source est rangée comme un tableur d'échange (`kind = 'spreadsheet'`, `transport = 'webdav'`, genre dans
 * `remote.kind`). **Contrat seulement** : la règle d'usage (`connectors/usable.ts`) refuse partout, avant toute requête,
 * un genre que la version ne traite pas ; en CF0, tout sauf `webdav` et `caldav`.
 */
export const REMOTE_KINDS = ['webdav', 'caldav', 'rest', 'carddav', 'git', 'ldap', 'feed'] as const;
export type RemoteKind = (typeof REMOTE_KINDS)[number];
/** Genres réseau qui sont des sources d'enregistrements entrantes (schéma B de la fiche `connecteurs-familles` §2.2). */
export const SOURCE_REMOTE_KINDS = ['rest', 'carddav', 'git', 'ldap', 'feed'] as const satisfies readonly RemoteKind[];
export type SourceRemoteKind = (typeof SOURCE_REMOTE_KINDS)[number];

/** Clé d'un descripteur ou d'une valeur de source (identifiant court, sans espace). */
const sourceKey = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
/** Valeurs d'une source (paramètres ou filtres du descripteur), par clé : 20 au plus, jamais un secret. */
const sourceValues = z.record(sourceKey, z.string().max(500)).refine((r) => Object.keys(r).length <= 20, '20 valeurs au plus.');

export const remoteConfigSchema = z.strictObject({
  kind: z.enum(REMOTE_KINDS),
  /** WebDAV : adresse complète du fichier d'échange (.csv, .xlsx, .ics). CalDAV : collection d'agenda (terminée par « / »). */
  url: z.string().trim().min(1).max(2000),
  auth: z.enum(WEBDAV_AUTHS),
  /** Identifiant (Basic) ; jamais le mot de passe, gardé dans le coffre du poste. */
  username: z.string().trim().max(200).optional(),
  /** Accord explicite pour une liaison http (non chiffrée) hors du poste. */
  allowInsecure: z.boolean().optional(),
  /** Délai maximal d'un échange avec le serveur, corps compris, en secondes (défaut : 30). */
  timeoutSeconds: z.number().int().min(1).max(600).optional(),
  /**
   * Source REST décrite (fiche `connecteurs-familles` §2.4, forme complète écrite en CF0) : descripteur choisi, sa
   * version au moment du réglage, valeurs de ses paramètres et de ses filtres. Présent si et seulement si
   * `kind = 'rest'` (règle d'usage). Jamais un secret (le jeton reste dans le coffre du poste). Les valeurs sont
   * contrôlées contre le descripteur à chaque usage à partir de CF1a.
   */
  source: z
    .strictObject({
      descriptor: sourceKey,
      version: z.number().int().min(1),
      params: sourceValues,
      filters: sourceValues.optional(),
      /**
       * Voie choisie (CF-FINALISATION E7-0, écart E10) : clé d'une des voies (`variants`) d'un descripteur à deux voies ;
       * absente pour un descripteur plat. Jamais un secret. Contrôlée par la règle d'usage (`descriptorForSource`).
       */
      variant: sourceKey.optional(),
    })
    .optional(),
});
export type RemoteConfig = z.infer<typeof remoteConfigSchema>;

/**
 * Politique d'écriture d'une connexion (RC-01, RC-04 ; règle 5 de `docs/CONTRACTS.md`) : `confirm` (défaut) — chaque
 * synchronisation est analysée puis confirmée par un humain ; `policy` — application **par politique** sans
 * confirmation de chaque synchronisation, dans le périmètre accordé (sens, créations), toujours par les services du
 * noyau ; les **opérations sensibles** restent confirmées (suppression ou retrait, écrasement d'une valeur modifiée des
 * deux côtés, décision arrivant dans un état terminé, première synchronisation — premier envoi hors du poste —,
 * périmètre de la connexion modifié depuis la politique).
 */
export const connectorPolicySchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('confirm') }),
  z.strictObject({
    mode: z.literal('policy'),
    /** Report dans le projet des valeurs dont le fichier est maître. */
    toProject: z.boolean(),
    /** Réécriture du fichier pour les valeurs dont Project OS est maître. */
    toFile: z.boolean(),
    /** Création d'objets pour les lignes nouvelles du fichier. */
    createItems: z.boolean(),
  }),
]);
export type ConnectorPolicyInput = z.infer<typeof connectorPolicySchema>;

export const syncChoicesSchema = z.strictObject({
  /** Conflit (`ConnectorFieldChange.conflictId`) → choix. Un conflit sans choix bloque sa ligne seulement. */
  conflicts: z.record(z.string().max(200), z.enum(CONNECTOR_RESOLUTIONS)).optional(),
  /** Ligne (`ConnectorSyncRow.id`) → décision parmi celles permises. Absent : décision proposée. */
  rows: z.record(z.string().max(200), z.enum(CONNECTOR_ROW_DECISIONS)).optional(),
});
export type SyncChoices = z.infer<typeof syncChoicesSchema>;

/** Serveur de messagerie : jamais de mot de passe ici (coffre du poste). */
export const MAIL_SECURITIES = ['tls', 'starttls', 'none'] as const;
const mailServerSchema = z.strictObject({
  host: z.string().trim().min(1).max(255),
  port: z.number().int().min(1).max(65535),
  security: z.enum(MAIL_SECURITIES),
  username: z.string().trim().max(320),
  /** Accord explicite pour une liaison en clair vers un autre poste. */
  allowInsecure: z.boolean().optional(),
});
const mailSendInput = {
  id: idSchema,
  to: z.array(z.string().trim().min(3).max(320)).min(1).max(50),
  subject: z.string().trim().min(1).max(500),
  body: z.string().min(1).max(200_000),
};
/** Formats du compte rendu publié qui se joint à un courriel : ceux de l'export simple de `meetings.exportMinutes`, sans modèle (PDF : D-1405). */
export const M365_MINUTES_FORMATS = ['docx', 'pdf', 'html'] as const;
export type MinutesPieceFormat = (typeof M365_MINUTES_FORMATS)[number];
/**
 * Taille maximale de la pièce jointe à un courriel Microsoft 365 (octets) : au-delà, refus net, aucun envoi en morceaux.
 * 2 Mo : la pièce est encodée deux fois (base64 dans le message, puis le message entier pour `me/sendMail`), la requête
 * pèse environ 1,8 fois la pièce, soit moins de 4 Mo. Borne prudente, à confirmer sur un compte réel.
 */
export const M365_ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;
/**
 * BAO-9, étape 2 : compte rendu publié joint à un message de la messagerie du projet (SMTP). Champs facultatifs, mêmes
 * formes que pour Microsoft 365 : `minutes` joint une version **publiée** du compte rendu de la réunion `meetingId`
 * (obligatoire dans ce cas), au format choisi ; le fichier est celui de `meetings.exportMinutes`. Même valeur à l'aperçu
 * et à l'envoi. **Pas de `projectId`** : le projet est celui du compte de messagerie ; une réunion d'un autre projet est
 * refusée avant toute lecture. Sans `minutes`, `meetingId` est seulement contrôlé (réunion du projet du compte).
 */
const mailMinutesInput = {
  meetingId: idSchema.optional(),
  minutes: z.strictObject({ version: z.number().int().min(1), minutesId: idSchema.optional(), format: z.enum(M365_MINUTES_FORMATS) }).optional(),
  /**
   * US-021 (D-353) : le message porte une **invitation** iCalendar (`text/calendar; method=REQUEST`) ; `to` sont les
   * invités, `subject` le titre de la réunion, `body` son texte. Heures civiles `AAAA-MM-JJTHH:MM` dans `timeZone`. Jamais
   * avec `minutes`. Même valeur à l'aperçu et à l'envoi.
   */
  invitation: z
    .strictObject({
      start: z.string().min(16).max(16),
      end: z.string().min(16).max(16),
      timeZone: z.string().min(1).max(64),
      location: z.string().max(500).optional(),
    })
    .optional(),
  /** D-588 : annule l'invitation de la réunion `meetingId` pour les personnes de `to` (`METHOD:CANCEL`). Jamais avec `invitation` ni `minutes`. */
  cancelInvitation: z.literal(true).optional(),
};
/** Envois Microsoft 365 (CONN-M365) : mêmes bornes que la messagerie, rattachés à un projet (trace) et, s'il y a lieu, à une réunion. */
const m365MailInput = {
  ...mailSendInput,
  projectId: idSchema,
  meetingId: idSchema.optional(),
  /**
   * CONN-M365-2 : joint au courriel une version **publiée** du compte rendu de la réunion `meetingId` (obligatoire dans
   * ce cas), au format choisi. Le fichier est celui de `meetings.exportMinutes`. Même valeur à l'aperçu et à l'envoi.
   */
  minutes: z.strictObject({ version: z.number().int().min(1), minutesId: idSchema.optional(), format: z.enum(M365_MINUTES_FORMATS) }).optional(),
};
const m365InviteInput = {
  id: idSchema,
  projectId: idSchema,
  meetingId: idSchema.optional(),
  subject: z.string().trim().min(1).max(500),
  body: z.string().max(200_000),
  /** Heure civile `AAAA-MM-JJTHH:MM` dans `timeZone` (nom IANA du fuseau, par exemple `Europe/Paris`). */
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  timeZone: z.string().min(1).max(64),
  location: z.string().trim().max(500).optional(),
  attendees: z.array(z.string().trim().min(3).max(320)).min(1).max(50),
  /** D-358 (US-039) : réunion Teams créée avec l'événement ; le lien pour rejoindre part dans l'invitation de chaque invité. */
  teams: z.boolean().optional(),
};
/** Identifiants opaques de Graph (bibliothèque, élément, plan, tâche) : bornés, sans caractère de contrôle. */
const graphIdParam = z
  .string()
  .min(1)
  .max(500)
  .regex(/^[^\u0000-\u001F]+$/)
  .refine((v) => v !== '.' && v !== '..', 'Identifiant Microsoft 365 invalide.');
/** D-358 : dépôt d'une version d'un document du projet dans un dossier OneDrive ou SharePoint. */
const m365DepositInput = {
  id: idSchema,
  projectId: idSchema,
  documentId: idSchema,
  /** Version déposée ; par défaut la version courante. */
  versionId: idSchema.optional(),
  driveId: graphIdParam,
  /** Dossier de destination (`root` : racine de la bibliothèque). */
  folderId: graphIdParam,
  /** Nom donné au fichier dans Microsoft 365 ; par défaut le titre du document suivi de l'extension de la version. */
  remoteName: z.string().min(1).max(255).optional(),
};
const m365PlannerInput = {
  id: idSchema,
  projectId: idSchema,
  planId: graphIdParam,
  /** Type d'élément des actions créées ; par défaut le premier type « action » de la méthode du projet. */
  typeKey: z.string().min(1).max(80).optional(),
  /** Proposer aussi les tâches terminées dans Planner (écartées par défaut). */
  includeDone: z.boolean().optional(),
};

export const connectorsParams = {
  // D-586 : agenda dans les deux sens (`connectors-agenda.ts`).
  ...connectorsAgendaParams,
  // Google et documents hors du poste (D-587).
  ...connectorsGoogleParams,
  ...connectorsLoginParams,
  // Santé des connexions et avis de changement (D-1020, D-1023).
  ...connectorsSanteParams,
  // Renvoi vers l'outil (D-589).
  ...connectorsRenvoiParams,
  /** Connexions de l'espace, ou d'un projet ; retirées comprises sur demande. */
  'connectors.list': z
    .strictObject({
      projectId: idSchema.optional(),
      includeArchived: z.boolean().optional(),
      /**
       * Ajout (mandat D-288 x-c-titre, D-310 Q9) : seulement les sources entrantes actives qui suivent cet élément (lien
       * posé), chacune avec `following` (outil et numéro de l'élément dans l'outil). Pour la fiche d'un élément.
       */
      followingItemId: idSchema.optional(),
    })
    .optional(),
  /** Détail d'une connexion : configuration, état (dernière synchronisation, erreurs, conflits en attente). */
  'connectors.get': z.strictObject({ id: idSchema }),
  /**
   * Préparation d'un tableur d'échange, sans écriture : champs du type (cibles), et, si le fichier existe, ses
   * colonnes et les correspondances proposées (modifiables).
   */
  'connectors.inspect': z.strictObject({ projectId: idSchema, typeKey: z.string().min(1).max(80), filePath: pathParam.optional(), sheet: sheetParam.optional(), sourceKind: z.enum(['spreadsheet', 'calendar']).optional() }),
  'connectors.create': z.strictObject({
    projectId: idSchema,
    kind: z.enum(CONNECTOR_KINDS),
    label: labelParam,
    /** Fichier local ; absent pour une connexion réseau (`remote`). */
    filePath: pathParam.optional(),
    remote: remoteConfigSchema.optional(),
    spreadsheet: spreadsheetConfigSchema.optional(),
    calendar: calendarConfigSchema.optional(),
  }),
  /** Modification de la connexion (révision optimiste). Le dernier état synchronisé des champs conservés est gardé. */
  'connectors.update': z.strictObject({
    id: idSchema,
    rev: revSchema,
    label: labelParam.optional(),
    filePath: pathParam.optional(),
    remote: remoteConfigSchema.optional(),
    spreadsheet: spreadsheetConfigSchema.optional(),
    calendar: calendarConfigSchema.optional(),
  }),
  /** Retrait d'une connexion (motif obligatoire) : plus de synchronisation ; objets, fichier et historique conservés. */
  'connectors.archive': z.strictObject({ id: idSchema, rev: revSchema, reason: z.string().trim().min(1).max(2000) }),
  /** Analyse d'une synchronisation, sans aucune écriture, avec les choix déjà faits (conflits, décisions). */
  'connectors.analyse': z.strictObject({ id: idSchema, choices: syncChoicesSchema.optional() }),
  /** Application confirmée : même analyse, même empreinte, sinon refus ; tout ou rien. */
  'connectors.apply': z.strictObject({
    id: idSchema,
    fingerprint: z.string().min(1).max(128),
    choices: syncChoicesSchema.optional(),
    /** Confirmation distincte : obligatoire si l'analyse compte des décisions arrivant dans un état terminé. */
    confirmDecisionsTaken: z.boolean().optional(),
  }),
  /** Catalogue des connecteurs d'outils : standards, capacités déclarées, état (seul un état testé est choisi). */
  'connectors.catalog': noParams,
  /**
   * Secret d'une connexion réseau (mot de passe d'application, jeton) dans le coffre du poste ; refus sans
   * chiffrement. Plancher de 4 caractères (SEC-C-3) : `scrubSecrets` ne masque jamais un secret plus court — il
   * reviendrait en clair dans un message du serveur ; refus avant toute écriture.
   */
  'connectors.setSecret': z.strictObject({
    id: idSchema,
    secret: z.string().min(4, 'Le secret fait moins de 4 caractères : il ne pourrait pas être masqué dans les messages du serveur.').max(4000),
    /** Clé d'API d'une connexion « clé et jeton » (`key-token`, CONN-JT2) : exigée pour elle, refusée pour les autres ; `secret` porte alors le jeton. */
    apiKey: z.string().min(4, 'La clé d’API fait moins de 4 caractères : elle ne pourrait pas être masquée dans les messages du serveur.').max(4000).optional(),
    /**
     * Jeton d'application d'une connexion « clé d'accès personnelle » (`session-key`, D-347) : facultatif, seulement pour
     * elle ; `secret` porte alors la clé d'accès de la personne.
     */
    appToken: z.string().min(4, 'Le jeton d’application fait moins de 4 caractères : il ne pourrait pas être masqué dans les messages du serveur.').max(4000).optional(),
  }),
  'connectors.clearSecret': z.strictObject({ id: idSchema }),
  /** Test d'une connexion réseau (appel explicite) : accès au serveur, présence du fichier, droits. Aucune écriture. */
  'connectors.testRemote': z.strictObject({ id: idSchema }),
  /** Politique d'écriture de la connexion (révision optimiste) ; `confirm` rétablit la confirmation de chaque synchronisation. */
  'connectors.setPolicy': z.strictObject({ id: idSchema, rev: revSchema, policy: connectorPolicySchema }),
  /**
   * Réinitialiser la comparaison d'une source entrante (CF-FINALISATION T1 = CF-Tb, fiche `connecteurs-familles` §2.20
   * point 5 ; révision optimiste ; administration) : sortie d'une clé de comparaison absente, indéchiffrable sur ce poste ou
   * d'un autre identifiant que les liens. L'entrée illisible est effacée du coffre, chaque base des liens est marquée
   * `rekeyed` (liens gardés, aucun objet touché) ; aucune clé n'est tirée (l'analyse suivante le fait) ; un champ dont les
   * deux valeurs diffèrent devient un conflit à arbitrer. Refus : clé présente et lisible (`details.linkKeyPresent`), rien à
   * réinitialiser (`details.nothingToReset`), coffre verrouillé ou hors service, connexion qui n'est pas une source.
   */
  'connectors.rekeyLinks': z.strictObject({ id: idSchema, rev: revSchema }),
  /**
   * Application **par politique** : analyse, puis application sans confirmation si rien n'est sensible ni hors du
   * périmètre accordé ; sinon rien n'est écrit et les raisons sont rendues (à confirmer par l'analyse habituelle).
   */
  'connectors.run': z.strictObject({ id: idSchema }),
  /** Synchronisations d'une connexion (réussies et échouées), de la plus récente à la plus ancienne. */
  'connectors.syncs': z.strictObject({ connectionId: idSchema }),
  /** Détail d'une synchronisation : lignes, changements, conflits et choix, erreurs. */
  'connectors.getSync': z.strictObject({ id: idSchema }),

  /* Messagerie IMAP/SMTP (mission 4 (b)) : lecture seule, messages → propositions à valider, envoi confirmé. */
  'connectors.mailAccounts': z.strictObject({ projectId: idSchema.optional() }).optional(),
  'connectors.mailCreate': z.strictObject({
    projectId: idSchema,
    label: z.string().trim().min(1).max(200),
    /**
     * Boîte lue (IMAP). Mandat D-288, tranche envois (L2bis-A7) : **absente = messagerie d'envoi seul** (relais SMTP de
     * l'organisation, sans boîte) ; `smtp` est alors exigé par le service.
     */
    imap: mailServerSchema.extend({ mailbox: z.string().trim().min(1).max(200) }).optional(),
    smtp: mailServerSchema.extend({ from: z.string().trim().min(3).max(320) }).optional(),
    /** D-588 : connexion par compte Google ou Microsoft, à la place d'un mot de passe. */
    login: mailLoginSchema.optional(),
  }),
  'connectors.mailArchive': z.strictObject({ id: idSchema, rev: revSchema }),
  /**
   * Mot de passe (d'application) du compte, commun à IMAP et SMTP, dans le coffre du poste ; refus sans chiffrement.
   * Plancher de 4 caractères (SEC-C-3) tenu par le service (`MAIL_SECRET_MIN`, MC17-M-2), qui rend le motif dédié
   * « Mot de passe trop court : 4 caractères au moins … » ; le contrat garde `min(1)` pour laisser remonter ce
   * refus précis plutôt que « Paramètres invalides. ».
   */
  'connectors.mailSetSecret': z.strictObject({ id: idSchema, secret: z.string().min(1).max(4000) }),
  /** Test explicite : liaison, identification, boîte ouverte en lecture seule, présentation SMTP. Rien n'est lu ni envoyé. */
  'connectors.mailTest': z.strictObject({ id: idSchema }),
  /** Courriel de test (D-1022) : un message fixe, envoyé à la seule adresse d'expédition du compte, tracé comme un autre. */
  'connectors.mailTestSend': z.strictObject({ id: idSchema }),
  /** Derniers messages de la boîte (lecture seule : rien n'est marqué lu, déplacé ni supprimé). */
  'connectors.mailMessages': z.strictObject({ id: idSchema, limit: z.number().int().min(1).max(200).optional() }),
  /**
   * Message → proposition d'objet (à valider par un humain, D-08) ; un message n'est proposé qu'une fois. `withText` : son texte est relu
   * et proposé comme description (D-1398).
   */
  'connectors.mailPropose': z.strictObject({ id: idSchema, key: z.string().min(1).max(200), targetTypeKey: z.string().min(1), title: z.string().trim().min(1).max(500).optional(), withText: z.boolean().optional() }),
  /** Aperçu exact de l'envoi (rien n'est envoyé) ; l'empreinte est à rendre à `connectors.mailSend`. */
  'connectors.mailPreviewSend': z.strictObject({ ...mailSendInput, ...mailMinutesInput }),
  /** Envoi confirmé : accord explicite et empreinte de l'aperçu ; trace sans le texte (empreinte et taille). */
  'connectors.mailSend': z.strictObject({ ...mailSendInput, ...mailMinutesInput, fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  'connectors.mailSends': z.strictObject({ id: idSchema }),

  /*
   * Microsoft 365 par Microsoft Graph (chantier CONN-M365 ; UC-39, UC-29, UC-32 ; additif). Compte **du poste** : sa
   * configuration (identifiant d'application et annuaire saisis par l'organisation, jamais fournis par le produit) est
   * dans l'espace, sans aucun jeton ; les jetons OAuth sont dans le coffre du poste, liés à l'application et aux
   * origines pour lesquelles ils ont été obtenus. Aucun appel à Graph sans compte connecté ; rien n'est envoyé sans
   * aperçu exact et accord explicite (`consent: true` et empreinte de l'aperçu).
   */
  'connectors.m365Accounts': z.strictObject({ includeArchived: z.boolean().optional() }).optional(),
  'connectors.m365Create': z.strictObject({
    label: labelParam,
    /** Identifiant d'application (client) inscrit par le service informatique de l'organisation. */
    clientId: z.string().trim().min(1).max(100),
    /** Annuaire (locataire) : identifiant ou nom de domaine. */
    tenant: z.string().trim().min(1).max(253),
    /** D-358 : `files` (OneDrive et SharePoint) et `planner` (lecture des tâches) ; D-586 : `agenda` (deux sens). Facultatifs, « non » par défaut. */
    uses: z.strictObject({ invitation: z.boolean(), mail: z.boolean(), files: z.boolean().optional(), planner: z.boolean().optional(), agenda: z.boolean().optional() }),
    /** Origine du point de connexion et de Graph : celles de Microsoft par défaut (nuage national : les siennes). */
    authority: z.string().trim().min(1).max(500).optional(),
    graph: z.string().trim().min(1).max(500).optional(),
  }),
  /** Retrait du compte (révision optimiste) : jetons effacés du coffre du poste, traces conservées. */
  'connectors.m365Archive': z.strictObject({ id: idSchema, rev: revSchema }),
  /**
   * Ouvre une connexion : rend l'adresse d'autorisation **avant** toute ouverture du navigateur (montrée à la personne,
   * ou à copier), puis attend le retour sur la boucle locale (5 minutes). Aucun jeton n'est rendu, jamais.
   */
  'connectors.m365Connect': z.strictObject({ id: idSchema }),
  /** Déconnexion : connexion en attente annulée, jetons effacés du coffre du poste. */
  'connectors.m365Disconnect': z.strictObject({ id: idSchema }),
  /** Test explicite : jeton (renouvelé s'il le faut) et lecture du profil. Rien n'est écrit ni envoyé. */
  'connectors.m365Test': z.strictObject({ id: idSchema }),
  /**
   * Relevé de l'agenda d'une période (bornes incluses, 366 jours au plus), écrit dans le fichier `.ics` choisi par la
   * personne (hors de l'espace), puis proposé par **l'agenda entrant existant** : la connexion d'agenda entrant de ce
   * fichier est créée si elle n'existe pas, et son analyse est rendue. Rien n'entre dans le projet avant
   * `connectors.apply` (accord).
   *
   * Relance 1 (I1, I2) : la confidentialité de chaque événement est lue ; les événements privés, personnels ou
   * confidentiels sont **écartés par défaut** (ni écrits, ni rendus ; leur nombre seul est dit), sauf `includeSensitive`.
   * Un événement créé par une invitation envoyée depuis une réunion du projet n'est pas reproposé. L'analyse rendue
   * porte des choix où **aucune** ligne nouvelle n'est retenue (`choices`) : la personne retient ligne à ligne, refait
   * l'analyse (`connectors.analyse`) et confirme avec ses choix.
   */
  'connectors.m365Agenda': z.strictObject({
    id: idSchema,
    projectId: idSchema,
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    filePath: pathParam,
    /** Type d'objet des réunions proposées ; par défaut le premier type « réunion » de la méthode du projet. */
    typeKey: z.string().min(1).max(80).optional(),
    /** Lire aussi les événements privés, personnels ou confidentiels (écartés par défaut) ; jamais retenus d'office. */
    includeSensitive: z.boolean().optional(),
  }),
  /** Aperçu exact de l'invitation (rien n'est envoyé) ; l'empreinte est à rendre à `connectors.m365InviteSend`. */
  'connectors.m365InvitePreview': z.strictObject(m365InviteInput),
  /** Invitation envoyée par Outlook aux invités : accord explicite et empreinte de l'aperçu ; un accord ne sert qu'une fois. */
  'connectors.m365InviteSend': z.strictObject({ ...m365InviteInput, fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  /** Aperçu exact du courriel (message tel qu'il sera remis à Graph ; rien n'est envoyé). */
  'connectors.m365MailPreview': z.strictObject(m365MailInput),
  /** Courriel envoyé depuis le compte de la personne : accord explicite et empreinte de l'aperçu. */
  'connectors.m365MailSend': z.strictObject({ ...m365MailInput, fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  /** Traces des envois (invitations et courriels) d'un projet, sans le texte. */
  'connectors.m365Sends': z.strictObject({ projectId: idSchema }),

  /*
   * D-358 (US-039) : documents OneDrive et SharePoint (usage `files`) et tâches Planner (usage `planner`), au nom de la
   * personne connectée et avec ses seuls droits. Lecture sans écriture ; un dépôt ne part qu'après aperçu exact et accord
   * (`consent: true`, empreinte) et ne remplace jamais un fichier ; une reprise de tâches n'entre dans le projet qu'après
   * accord, tout ou rien.
   */
  /** Bibliothèques proposées : le OneDrive de la personne, et celles des sites SharePoint trouvés par `siteSearch`. */
  'connectors.m365Places': z.strictObject({ id: idSchema, siteSearch: z.string().trim().min(2).max(100).optional() }),
  /** Éléments d'un dossier (dossiers d'abord) ; `folderId` absent ou `root` : racine de la bibliothèque. */
  'connectors.m365Folder': z.strictObject({ id: idSchema, driveId: graphIdParam, folderId: graphIdParam.optional() }),
  /** Aperçu exact du dépôt (rien n'est envoyé) ; l'empreinte est à rendre à `connectors.m365DepositSend`. */
  'connectors.m365DepositPreview': z.strictObject(m365DepositInput),
  /** Dépôt confirmé : accord explicite et empreinte de l'aperçu ; un fichier du même nom n'est jamais remplacé. */
  'connectors.m365DepositSend': z.strictObject({ ...m365DepositInput, fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  /**
   * Reprise d'un fichier sur ce poste : écrit à `targetPath` (chemin complet, hors du dossier de l'espace) ; un fichier
   * existant n'est remplacé qu'avec `overwrite`. Rien n'est écrit dans Microsoft 365.
   */
  'connectors.m365Fetch': z.strictObject({ id: idSchema, driveId: graphIdParam, itemId: graphIdParam, targetPath: pathParam, overwrite: z.boolean().optional() }),
  /** Plans Planner de la personne (lecture seule). */
  'connectors.m365Plans': z.strictObject({ id: idSchema }),
  /** Tâches d'un plan proposées comme actions du projet ; rien n'est écrit. L'empreinte est à rendre à `m365PlannerImport`. */
  'connectors.m365PlannerPreview': z.strictObject(m365PlannerInput),
  /** Reprise confirmée des tâches retenues : actions créées tout ou rien ; une tâche déjà reprise dans ce projet est refusée. */
  'connectors.m365PlannerImport': z.strictObject({ ...m365PlannerInput, taskIds: z.array(graphIdParam).min(1).max(500), fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  /* Canaux de discussion (D-588). */
  ...connectorsCanauxParams,
} as const;

/* ------------------------------------------------------------------ Résultats */

export interface ConnectorSyncCounts {
  /** Lignes qui modifient Project OS (mise à jour ou création). */
  toProject: number;
  /** Lignes qui modifient le fichier (valeur réécrite, ligne ajoutée ou retirée). */
  toFile: number;
  unchanged: number;
  /** Conflits (tous) et conflits encore sans choix. */
  conflicts: number;
  unresolved: number;
  errors: number;
  /** Lignes signalées : objet absent du fichier, objet supprimé dans Project OS, ligne ignorée. */
  signals: number;
}

/** Ce qu'une synchronisation a fait du fichier : laissé intact, réécrit ou créé (même en cas d'échec, NOUVEAU-J3-1). */
export type ConnectorFileOutcome = 'intact' | 'rewritten' | 'created';

/**
 * Genre de la cause d'un échec de synchronisation (S35-c, mandat D-288 x-c-connecteurs) : connexion à l'outil, droits ou
 * identifiants, format ou contenu, limite (taille, quota, espace), modification concurrente, ou cause non reconnue. Classé
 * par une fonction pure (`src/core/connectors/failure-cause.ts`) sur le texte de l'erreur, jamais deviné.
 */
export const SYNC_FAILURE_KINDS = ['connection', 'rights', 'format', 'limit', 'concurrent', 'unknown'] as const;
export type SyncFailureKind = (typeof SYNC_FAILURE_KINDS)[number];

/** Cause classée d'un échec : `transient` vrai = réessayer plus tard suffit ; faux = une action est nécessaire ; `null` = inconnu. */
export interface SyncFailureCause {
  kind: SyncFailureKind;
  transient: boolean | null;
}

export interface ConnectorLastSync {
  id: string;
  at: string;
  by: string;
  outcome: 'applied' | 'failed';
  fileOutcome: ConnectorFileOutcome;
  error: string | null;
  counts: ConnectorSyncCounts;
  /** Cause classée d'un échec (S35-c) ; absente d'une synchronisation appliquée. */
  cause?: SyncFailureCause;
}

/** Politique d'écriture en vigueur, avec son auteur ; `current` : le périmètre de la connexion n'a pas changé depuis. */
export type ConnectorPolicy =
  | { mode: 'confirm' }
  | (Extract<ConnectorPolicyInput, { mode: 'policy' }> & { configuredBy: string; configuredAt: string; current: boolean });

export interface ConnectorSummary {
  id: string;
  projectId: string;
  projectName: string;
  kind: ConnectorKind;
  label: string;
  /** Transport : fichier local ou serveur WebDAV. */
  transport: ConnectorTransport;
  /** Chemin du fichier local, ou adresse du fichier sur le serveur. */
  filePath: string;
  fileName: string;
  /** Connexion réseau (sans aucun secret), `null` pour un fichier local. */
  remote: RemoteConfig | null;
  /** Présence d'un secret dans le coffre du poste (jamais sa valeur). */
  hasSecret: boolean;
  /** Un secret existe sur ce poste mais pour une autre adresse ou un autre identifiant : jamais envoyé, à ressaisir. */
  secretToReEnter: boolean;
  /** D-585 : connexion par la page de l'outil ; `null` ou absent pour toute autre authentification. */
  login?: ToolLoginSummary | null;
  policy: ConnectorPolicy;
  /** Type d'objet synchronisé (tableur) ; `null` pour un agenda. */
  typeKey: string | null;
  typeLabel: string | null;
  spreadsheet: SpreadsheetConfig | null;
  calendar: CalendarConfig | null;
  rev: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  archivedAt: string | null;
  archivedBy: string | null;
  archiveReason: string | null;
  /** Dernière synchronisation (réussie ou échouée) et dernière réussite. */
  lastSync: ConnectorLastSync | null;
  lastAppliedAt: string | null;
  /** Objets reliés à une ligne du fichier (ou événements exportés). */
  linked: number;
  /** Conflits laissés « ignorés » à la dernière synchronisation réussie : ils réapparaîtront à la prochaine analyse. */
  pendingConflicts: number;
  /** Ajout (x-c-titre) : rendu seulement par `connectors.list` avec `followingItemId` : outil et numéro de l'élément. */
  following?: { tool: string; key: string };
}

/** Changement d'une valeur entre le dernier état synchronisé, Project OS et le fichier. */
export interface ConnectorFieldChange {
  target: string;
  label: string;
  master: ConnectorMaster;
  /**
   * Valeurs affichées : dernier état synchronisé (`null` = aucun), Project OS, fichier, résultat. Source entrante (D-CF-12 ;
   * tranche CF-Ta, additif) : `base` vaut toujours `null` à l'analyse, même après une synchronisation, et signifie alors
   * « non conservé » (la base des liens n'est gardée qu'en empreinte, jamais montrée).
   */
  base: string | null;
  project: string;
  file: string;
  result: string;
  /**
   * `to_project` : Project OS reçoit la valeur ; `to_file` : le fichier est réécrit ; `conflict` : les deux côtés ont
   * changé différemment ; `none` : aucun écart ; `error` : la valeur du fichier est illisible.
   */
  direction: 'to_project' | 'to_file' | 'conflict' | 'none' | 'error';
  /** Identifiant du conflit, à trancher dans `SyncChoices.conflicts`. */
  conflictId: string | null;
  resolution: ConnectorResolution | null;
  /** Explication (ex. « modification du fichier remplacée : Project OS est maître »). */
  note: string | null;
}

export type ConnectorRowKind =
  | 'linked'
  | 'matched'
  | 'new_in_file'
  | 'new_in_project'
  | 'missing_in_file'
  | 'deleted_in_project'
  | 'event';

export type ConnectorRowStatus = 'update' | 'create' | 'remove' | 'unchanged' | 'conflict' | 'error' | 'signal' | 'skip';

export interface ConnectorSyncRow {
  /** Identifiant stable dans l'analyse : `item:<id>`, `line:<n>` (ligne nouvelle du fichier) ou `event:<uid>`. */
  id: string;
  kind: ConnectorRowKind;
  /** Ligne du fichier (1 = première ligne physique), `null` si l'objet n'y figure pas. */
  line: number | null;
  itemId: string | null;
  ref: string | null;
  title: string;
  /** Identifiant de l'élément dans l'outil, pour une source lue afin de le retrouver (`LOOKUP_DESCRIPTORS`) ; absent sinon. */
  remoteId?: string;
  status: ConnectorRowStatus;
  changes: ConnectorFieldChange[];
  /** Statut visé dans Project OS et étapes du workflow parcourues. */
  state: { from: string; to: string; steps: string[] } | null;
  /** Décision retenue et décisions permises (lignes nouvelles, disparues ou supprimées). */
  decision: ConnectorRowDecision | null;
  allowed: ConnectorRowDecision[];
  errors: string[];
  warnings: string[];
  /** Décision (type de trait `decision`) qui arrive dans un état terminé : confirmation distincte demandée. */
  decisionTaken: boolean;
}

/** Valeur lue dans une colonne de statut, de phase ou d'option, et sa correspondance (éditeur, C-J-7). */
export interface ConnectorValueChoice {
  /** Cible (`state`, `phase`, `field:<clé>`), clé de `SpreadsheetConfig.valueMappings`. */
  target: string;
  targetLabel: string;
  /** Libellé lu dans le fichier (espaces de bord retirés). */
  raw: string;
  /** Nombre de cellules (ou de valeurs d'options multiples) concernées. */
  count: number;
  /** Correspondance automatique (libellé ou clé identiques), sinon `null`. */
  automatic: string | null;
  /** Correspondance choisie par l'humain (`''` = laisser vide), sinon `null`. */
  mappedTo: string | null;
  /** Vrai si la valeur est reconnue (automatiquement ou par un choix) ; sinon les lignes concernées sont en erreur. */
  resolved: boolean;
  candidates: { key: string; label: string }[];
}

/**
 * Lecture d'une source d'enregistrements entrante (fiche `connecteurs-familles` §2.3 et §2.5 ; forme ajoutée en CF0,
 * rendue à partir de CF1a seulement, qui peut la compléter de champs facultatifs). Aucune valeur inventée.
 */
export interface ConnectorSourceReading {
  kind: SourceRemoteKind;
  /** Descripteur lu (source REST), `null` pour un genre standard. */
  descriptor: { id: string; version: number } | null;
  /** Pages lues et enregistrements retenus. */
  pages: number;
  records: number;
  /** Quota restant annoncé par l'outil ; `null` : inconnu (jamais déduit). */
  quotaRemaining: number | null;
}

export interface ConnectorAnalysis {
  connection: ConnectorSummary;
  /** Source d'enregistrements entrante lue (absent pour un fichier d'échange ou un agenda) ; jamais rendu avant CF1a. */
  source?: ConnectorSourceReading;
  /** Première synchronisation : export des objets, ou rapprochement avec un fichier existant (référence puis titre). */
  first: boolean;
  file: {
    path: string;
    fileName: string;
    exists: boolean;
    format: 'csv' | 'xlsx' | 'ics';
    /** Classeur XLSX : feuille synchronisée ; `null` pour un CSV ou un agenda. */
    sheet: string | null;
    size: number | null;
    sha256: string | null;
    headers: string[];
    dataRows: number;
    /** Le fichier a changé depuis la dernière écriture par Project OS (agenda : il sera remplacé). */
    changedOutside: boolean;
  };
  rows: ConnectorSyncRow[];
  /** Tableur : valeurs lues et correspondances (statuts, phases, options) ; vide pour un agenda. */
  valueChoices: ConnectorValueChoice[];
  counts: ConnectorSyncCounts;
  decisionsTaken: number;
  /** Problèmes qui empêchent toute application (projet clôturé, colonne absente…). */
  problems: string[];
  warnings: string[];
  /** Rien à écrire d'aucun côté. */
  nothingToDo: boolean;
  /** Empreinte de l'analyse montrée (fichier, objets, connexion, choix) : à renvoyer à `connectors.apply`. */
  fingerprint: string;
}

export interface ConnectorSync {
  id: string;
  connectionId: string;
  projectId: string;
  at: string;
  by: string;
  outcome: 'applied' | 'failed';
  /** Application confirmée par un humain, ou par la politique de la connexion (RC-04). */
  mode: 'confirmed' | 'policy';
  /** Politique appliquée (auteur et date de sa configuration), `null` pour une application confirmée. */
  policy: { configuredBy: string; configuredAt: string } | null;
  fileOutcome: ConnectorFileOutcome;
  /** Cause lisible d'un échec ; le projet n'est jamais modifié par un échec, le fichier selon `fileOutcome`. */
  error: string | null;
  /** Cause classée d'un échec (S35-c) ; absente d'une synchronisation appliquée. */
  cause?: SyncFailureCause;
  fileName: string;
  /** Empreintes du fichier lu et du fichier écrit (`null` : absent ou inchangé). */
  fileBefore: string | null;
  fileAfter: string | null;
  /** Copie de la version précédente du fichier, dans le dossier de l'espace (chemin relatif). */
  previousCopy: string | null;
  counts: ConnectorSyncCounts;
  /** Confirmation distincte des décisions arrivant dans un état terminé. */
  decisionConfirmation: { count: number; confirmedBy: string; confirmedAt: string } | null;
}

export interface ConnectorSyncDetail extends ConnectorSync {
  /** Lignes telles qu'analysées et appliquées (changements, conflits et choix, erreurs). */
  rows: ConnectorSyncRow[];
  warnings: string[];
  /**
   * Source entrante (D-CF-12 ; tranche CF-Ta de la fiche `connecteurs-familles`, additif) : aucune valeur reçue n'est
   * gardée dans la trace, réussie ou échouée — titres remplacés par l'identifiant distant (ou vides), `state` (dernier
   * état du flux de travail) `null`, avertissements des lignes retirés, erreurs remplacées par leur nombre ; dans chaque
   * changement, `base` `null`, `project`, `file`, `result` vides (« non conservé ») et la note d'un changement `error`
   * remplacée ; restent le champ, le sens et l'issue. Absent : trace ordinaire (tableur, agenda).
   */
  valuesWithheld?: true;
}

export interface ConnectorInspection {
  type: { key: string; label: string };
  /** Cibles possibles (titre, statut, phase, champs saisissables). */
  targets: ImportTargetOption[];
  /** `sheets` : feuilles d'un classeur XLSX existant (vide sinon) ; `sheet` : feuille lue. */
  file: { path: string; exists: boolean; format: 'csv' | 'xlsx' | 'ics'; headers: string[]; dataRows: number; sheets: string[]; sheet: string | null } | null;
  /** Correspondances proposées (modifiables) : colonne du fichier existant ou libellé du champ. */
  suggestion: SpreadsheetConfig;
  problems: string[];
}

export interface ConnectorCatalogEntry extends ConnectorCatalogDescriptor {
  statusLabel: string;
  /** Une connexion de ce connecteur peut être créée (état testé). */
  activatable: boolean;
}

export interface ConnectorRemoteTest {
  ok: boolean;
  at: string;
  steps: { label: string; ok: boolean; detail: string }[];
  error: string | null;
}

export interface ConnectorPolicyRun {
  /** Vrai si la synchronisation a été appliquée par la politique. */
  applied: boolean;
  /** Raisons de ne rien appliquer : opérations sensibles, hors du périmètre, problème bloquant, rien à faire. */
  reasons: string[];
  analysis: ConnectorAnalysis;
  sync: ConnectorSyncDetail | null;
}

/**
 * Résultat de `connectors.rekeyLinks` (CF-Tb) : révision de la connexion après, nombre de liens remis à comparer. Jamais un
 * `ConnectorSummary` : aucune dernière synchronisation, donc aucune cause d'échec à neutraliser ; l'écran relit la connexion.
 */
export interface ConnectorComparisonReset {
  id: string;
  rev: number;
  reset: number;
}

export interface ConnectorsResults extends ConnectorsAgendaResults, ConnectorsGoogleResults, ConnectorsLoginResults, ConnectorsCanauxResults, ConnectorsRenvoiResults, ConnectorsSanteResults {
  'connectors.catalog': ConnectorCatalogEntry[];
  'connectors.setSecret': ConnectorSummary;
  'connectors.clearSecret': ConnectorSummary;
  'connectors.testRemote': ConnectorRemoteTest;
  'connectors.setPolicy': ConnectorSummary;
  'connectors.rekeyLinks': ConnectorComparisonReset;
  'connectors.run': ConnectorPolicyRun;
  'connectors.list': ConnectorSummary[];
  'connectors.get': ConnectorSummary;
  'connectors.inspect': ConnectorInspection;
  'connectors.create': ConnectorSummary;
  'connectors.update': ConnectorSummary;
  'connectors.archive': ConnectorSummary;
  'connectors.analyse': ConnectorAnalysis;
  'connectors.apply': ConnectorSyncDetail;
  'connectors.syncs': ConnectorSync[];
  'connectors.getSync': ConnectorSyncDetail;
  'connectors.mailAccounts': MailAccount[];
  'connectors.mailCreate': MailAccount;
  'connectors.mailArchive': MailAccount;
  'connectors.mailSetSecret': MailAccount;
  'connectors.mailTest': ConnectorRemoteTest;
  'connectors.mailTestSend': MailSendTrace;
  'connectors.mailMessages': MailListing;
  'connectors.mailPropose': MailProposalResult;
  'connectors.mailPreviewSend': MailSendPreview;
  'connectors.mailSend': MailSendTrace;
  'connectors.mailSends': MailSendTrace[];
  'connectors.m365Accounts': M365Account[];
  'connectors.m365Create': M365Account;
  'connectors.m365Archive': M365Account;
  'connectors.m365Connect': M365Account;
  'connectors.m365Disconnect': M365Account;
  'connectors.m365Test': ConnectorRemoteTest;
  'connectors.m365Agenda': M365AgendaReading;
  'connectors.m365InvitePreview': M365InvitePreview;
  'connectors.m365InviteSend': M365SendTrace;
  'connectors.m365MailPreview': M365MailPreview;
  'connectors.m365MailSend': M365SendTrace;
  'connectors.m365Sends': M365SendTrace[];
  'connectors.m365Places': M365Places;
  'connectors.m365Folder': M365Folder;
  'connectors.m365DepositPreview': M365DepositPreview;
  'connectors.m365DepositSend': M365Deposit;
  'connectors.m365Fetch': M365Fetched;
  'connectors.m365Plans': M365PlannerPlan[];
  'connectors.m365PlannerPreview': M365PlannerPreview;
  'connectors.m365PlannerImport': M365PlannerImport;
}

export interface MailServerSummary {
  host: string;
  port: number;
  security: (typeof MAIL_SECURITIES)[number];
  username: string;
  allowInsecure: boolean;
}

export interface MailAccount {
  id: string;
  projectId: string;
  label: string;
  /** Boîte lue ; `null` : messagerie d'envoi seul (mandat D-288, tranche envois, L2bis-A7). */
  imap: (MailServerSummary & { mailbox: string }) | null;
  smtp: (MailServerSummary & { from: string }) | null;
  /** Mot de passe au coffre, ou compte connecté (`login`). */
  hasSecret: boolean;
  /** D-588 : connexion par compte Google ou Microsoft ; `null` ou absent : mot de passe. */
  login?: MailLoginSummary | null;
  rev: number;
  createdAt: string;
  createdBy: string;
  archivedAt: string | null;
}

export interface MailMessageSummary {
  /** Clé stable du message (`<uidvalidity>/<uid>`, suivie d'une marque du dossier quand il a été changé). */
  key: string;
  from: string;
  subject: string;
  date: string | null;
  size: number;
  /** Début du texte (au plus 600 caractères), jamais conservé par Project OS, sauf les 300 premiers dans l'extrait d'une proposition créée à la demande (MC11-M-8). */
  snippet: string;
  /** Proposition déjà créée à partir de ce message. */
  proposalId: string | null;
}

export interface MailListing {
  mailbox: string;
  messages: MailMessageSummary[];
}

export interface MailProposalResult {
  proposalId: string;
  key: string;
}

export interface MailSendPreview {
  destination: string;
  from: string;
  to: string[];
  subject: string;
  /** Message exact tel qu'il serait remis au serveur (en-têtes et texte encodé). */
  message: string;
  size: number;
  fingerprint: string;
  /**
   * BAO-9, étape 2 : compte rendu publié joint (`minutes`), sinon `null`. Avec une pièce, `message` est le message
   * `multipart/mixed` exact, pièce encodée comprise, et `fingerprint` couvre aussi la dernière version publiée.
   * Facultatif dans la forme (rendu par la messagerie depuis l'étape 2 ; `M365MailPreview` l'exige).
   */
  attachment?: M365MailAttachment | null;
}

export interface MailSendTrace {
  id: string;
  accountId: string;
  at: string;
  by: string;
  recipients: string[];
  subject: string;
  bodySha256: string;
  size: number;
  outcome: 'sent' | 'failed';
  error: string | null;
  /**
   * Message avec pièce jointe (CF-COURRIEL-SUITES, BAO-9-D11) : nom, taille et empreinte du fichier joint — jamais son
   * contenu ; `null` sans pièce et pour les envois d'avant `connectors.0010`. Facultatif dans la forme ;
   * `M365SendTrace` l'exige.
   */
  attachment?: { fileName: string; size: number; sha256: string } | null;
  /**
   * Mandat D-288, tranche envois (L2bis-E7) : réunion de l'envoi (`meetingId` de l'aperçu et de l'envoi), réussi ou en
   * échec ; `null` sans réunion et pour les envois d'avant `connectors.0011`. Facultatif dans la forme ; `M365SendTrace`
   * l'exige.
   */
  meetingId?: string | null;
  /**
   * US-021 (D-353) : `invitation` pour un message qui porte une invitation iCalendar, `mail` sinon (et pour les envois
   * d'avant `connectors.0012`). Facultatif dans la forme.
   */
  kind?: 'mail' | 'invitation';
  /** D-588 : vrai si l'envoi annule une invitation. */
  cancel?: boolean;
}

/* ------------------------------------------------------------------ Microsoft 365 (CONN-M365) */

/**
 * État de la connexion d'un compte Microsoft 365 sur ce poste : `disconnected` (aucun jeton) ; `pending` (connexion
 * ouverte, en attente du retour du navigateur) ; `connected` ; `reconnect` (jeton refusé, autre application ou autre
 * origine, ou coffre en échec après un renouvellement : jamais d'envoi, reconnexion nécessaire) ; `locked` (coffre
 * applicatif verrouillé : à déverrouiller).
 */
export const M365_STATES = ['disconnected', 'pending', 'connected', 'reconnect', 'locked'] as const;
export type M365State = (typeof M365_STATES)[number];

/** Ce qui s'arrête ou se reconnecte quand on retire un compte de ce poste : à nommer avant le retrait. */
export interface AccountUse {
  /** `agenda` : relié par ce compte. `mail`, `account` : même accès chez Google, qui l'annule pour toute l'application. */
  kind: 'agenda' | 'mail' | 'account';
  label: string;
  /** Projet de la liaison, même supprimé : elle reviendrait avec lui. `null` pour un compte. */
  project: { name: string; trashed: boolean } | null;
}

export interface M365Account {
  id: string;
  label: string;
  clientId: string;
  tenant: string;
  authority: string;
  graph: string;
  /** Usages cochés à la création ; `files` et `planner` depuis D-358, `agenda` depuis D-586. */
  uses: { invitation: boolean; mail: boolean; files: boolean; planner: boolean; agenda: boolean };
  /** Permissions déléguées demandées à la connexion (au plus juste, selon les usages). */
  scopes: string[];
  state: M365State;
  /**
   * Vrai si le compte a été relié sous le profil de ce poste. Sinon (espace repris d'un autre poste), il ne sert pas : il peut
   * seulement être déconnecté ou retiré.
   */
  mine: boolean;
  /** Compte connecté (adresse et nom lus dans le profil) ; `null` avant la première connexion. */
  username: string | null;
  displayName: string | null;
  /** Liaisons qui se servent de ce compte. */
  usedBy: AccountUse[];
  /**
   * Connexion ouverte : adresse d'autorisation à ouvrir dans le navigateur (jamais un jeton), adresse de retour locale,
   * échéance, et si le navigateur du système a été ouvert par le produit (`false` : adresse à ouvrir ou à copier).
   */
  pending: { authorizationUrl: string; redirectUri: string; expiresAt: string; opened: boolean } | null;
  /** Cause lisible du dernier échec de connexion (sans aucun secret), `null` sinon. */
  lastError: string | null;
  rev: number;
  createdAt: string;
  createdBy: string;
  archivedAt: string | null;
}

export interface M365AgendaReading {
  filePath: string;
  from: string;
  to: string;
  /** Fuseau demandé à Graph pour les heures du relevé. */
  timeZone: string;
  /** Événements lus et écrits dans le relevé ; `skipped` : événements illisibles, ignorés (causes dans `problems`). */
  events: number;
  skipped: number;
  /**
   * Événements privés, personnels ou confidentiels écartés (confidentialité autre que « normale » dans Outlook) : ni
   * écrits dans le relevé ni rendus ici ; `0` si `includeSensitive` a été demandé.
   */
  withheld: number;
  /** Événements déjà créés par une invitation envoyée depuis une réunion de ce projet : non reproposés (pas de doublon). */
  alreadyInProject: number;
  problems: string[];
  /** Événements du relevé, dans l'ordre du fichier, avec leur date et leur heure (fuseau `timeZone`). */
  entries: M365AgendaEntry[];
  /** Connexion d'agenda entrant du fichier (créée au premier relevé), et son analyse — à confirmer par `connectors.apply`. */
  connectionId: string;
  created: boolean;
  /**
   * Choix de l'analyse rendue : chaque événement nouveau y est « ne pas ajouter » (`skip`). Pour en retenir un, passer
   * sa ligne (`M365AgendaEntry.rowId`) à `create`, refaire `connectors.analyse` avec ces choix, puis `connectors.apply`
   * avec les mêmes choix et l'empreinte de cette analyse.
   */
  choices: SyncChoices;
  analysis: ConnectorAnalysis;
}

export interface M365AgendaEntry {
  /** Ligne de l'analyse (`ConnectorSyncRow.id`) de cet événement ; `null` si elle n'a pas pu être rapprochée. */
  rowId: string | null;
  subject: string;
  /** Heure civile `AAAA-MM-JJTHH:MM:SS` dans le fuseau du relevé. */
  start: string;
  end: string;
  allDay: boolean;
  cancelled: boolean;
  /** Confidentialité dans Outlook ; autre que `normal` seulement si `includeSensitive` a été demandé. */
  sensitivity: 'normal' | 'personal' | 'private' | 'confidential';
}

export interface M365InvitePreview {
  destination: string;
  from: string;
  attendees: string[];
  subject: string;
  start: string;
  end: string;
  timeZone: string;
  /** D-358 : réunion Teams demandée (lien pour rejoindre créé par Microsoft à l'envoi). */
  teams: boolean;
  /** Corps exact de la requête remise à Graph (création de l'événement ; Outlook envoie les invitations). */
  request: string;
  size: number;
  fingerprint: string;
}

/** Pièce jointe d'un courriel Microsoft 365 (CONN-M365-2) : le compte rendu publié d'une réunion, tel qu'exporté. */
export interface M365MailAttachment {
  /** Nom du fichier joint (`CR-<référence>-v<n>.<ext>`). */
  fileName: string;
  format: (typeof M365_MINUTES_FORMATS)[number];
  /** Version publiée jointe. */
  version: number;
  /** Dernière version publiée à l'instant de l'aperçu : si elle dépasse `version`, une version plus récente existe. */
  latestVersion: number;
  /** Taille du fichier joint, en octets (avant encodage). */
  size: number;
  /** Empreinte SHA-256 du fichier joint. */
  sha256: string;
}

/**
 * Aperçu d'un courriel Microsoft 365 (CONN-M365-2) : celui de la messagerie, plus la pièce jointe s'il y en a une.
 * `message` reste le message exact remis à Graph, pièce encodée comprise ; `fingerprint` couvre ce message entier et la
 * dernière version publiée du compte rendu (un compte rendu republié depuis l'aperçu rend l'accord sans valeur).
 */
export interface M365MailPreview extends MailSendPreview {
  attachment: M365MailAttachment | null;
}

/** Trace d'un envoi par Microsoft 365 : celle de la messagerie, avec le genre et le projet ; jamais le texte. */
export interface M365SendTrace extends MailSendTrace {
  kind: 'mail' | 'invitation';
  projectId: string;
  meetingId: string | null;
  /**
   * Invitation aboutie : identifiants de l'événement créé dans Outlook (`id` et `iCalUId` rendus par Graph), pour ne
   * pas reproposer cet événement au relevé d'agenda ; `null` pour un courriel, un échec, ou une réponse sans identifiant.
   */
  eventId: string | null;
  eventICalUId: string | null;
  /** Courriel avec pièce jointe (CONN-M365-2) : nom, taille et empreinte du fichier joint — jamais son contenu ; `null` sinon. */
  attachment: { fileName: string; size: number; sha256: string } | null;
  /** D-358 : invitation Teams aboutie, lien pour rejoindre rendu par Microsoft (https) ; `null` sinon. */
  joinUrl: string | null;
}

/* ------------------------------------------------------------------ Microsoft 365 : documents et Planner (D-358) */

export interface M365Place {
  driveId: string;
  /** « OneDrive » ou « <site> — <bibliothèque> ». */
  label: string;
  kind: 'onedrive' | 'sharepoint';
  webUrl: string | null;
}

export interface M365Places {
  places: M365Place[];
  /** Sites trouvés au-delà de la borne, ou bibliothèques illisibles : dit, jamais deviné. */
  problems: string[];
}

export interface M365FolderEntry {
  id: string;
  name: string;
  folder: boolean;
  size: number | null;
  modifiedAt: string | null;
  webUrl: string | null;
}

export interface M365Folder {
  driveId: string;
  folderId: string;
  /** Nom du dossier lu (`null` pour la racine) et adresse de son dossier parent (`null` à la racine). */
  name: string | null;
  parentId: string | null;
  webUrl: string | null;
  entries: M365FolderEntry[];
  /** Éléments illisibles écartés, ou dossier trop grand (lecture arrêtée à la borne). */
  problems: string[];
}

export interface M365DepositPreview {
  destination: string;
  from: string;
  /** Bibliothèque et dossier de destination, tels que lus dans Microsoft 365. */
  driveId: string;
  folderId: string;
  folderName: string;
  folderWebUrl: string | null;
  documentId: string;
  versionId: string;
  /** Numéro de la version déposée et dernière version du document à l'instant de l'aperçu. */
  version: number;
  latestVersion: number;
  fileName: string;
  size: number;
  sha256: string;
  /** Un fichier du même nom existe déjà dans ce dossier : le dépôt sera refusé (jamais de remplacement). */
  nameTaken: boolean;
  fingerprint: string;
}

export interface M365Deposit {
  fileName: string;
  size: number;
  sha256: string;
  /** Adresse du fichier déposé (https), `null` si Microsoft n'en rend pas. */
  webUrl: string | null;
  itemId: string | null;
  at: string;
  /** `false` : le dépôt a abouti mais sa trace n'a pas pu être écrite dans l'historique du projet. */
  traced: boolean;
}

export interface M365Fetched {
  filePath: string;
  fileName: string;
  size: number;
  sha256: string;
  replaced: boolean;
}

export interface M365PlannerPlan {
  id: string;
  title: string;
}

export interface M365PlannerTaskProposal {
  taskId: string;
  title: string;
  bucket: string | null;
  /** Échéance et début (jour civil du poste), `null` s'ils manquent. */
  due: string | null;
  start: string | null;
  progress: 'non commencée' | 'en cours' | 'terminée';
  /** Déjà reprise dans ce projet : référence de l'action (`inTrash` si elle est à la corbeille) ; jamais reproposée. */
  already: { itemId: string; ref: string; inTrash: boolean } | null;
}

export interface M365PlannerPreview {
  planId: string;
  planTitle: string;
  typeKey: string;
  typeLabel: string;
  /** Champs de l'action remplis : échéance, début, description — selon ceux que porte le type. */
  filled: string[];
  tasks: M365PlannerTaskProposal[];
  /** Tâches terminées écartées (sauf `includeDone`), tâches illisibles écartées. */
  doneWithheld: number;
  problems: string[];
  fingerprint: string;
}

export interface M365PlannerImport {
  created: { taskId: string; itemId: string; ref: string; title: string }[];
}

export type ConnectorsApi = ModuleApi<typeof connectorsParams, ConnectorsResults>;
