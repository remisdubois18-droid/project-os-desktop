/**
 * Protocole du point de synchronisation (chantier K, mission 3 ; `SYNC_PROTOCOL`). Formes échangées, validées des deux
 * côtés (le point ne fait jamais confiance au poste, ni le poste au point). Aucune donnée n'est exposée hors de ces
 * routes : jamais l'API générique ni `shell.*`.
 *
 * - `GET  /v1/health` : protocole, état, heure ;
 * - `POST /v1/register` : inscription d'un poste → nœud attribué par le point et numéro d'ordre courant ;
 * - `GET  /v1/snapshot` : archive de sauvegarde de l'espace du point et son numéro d'ordre (état initial d'un poste) ;
 * - `POST /v1/ops` : envoi d'opérations → résultat par opération (appliquée, doublon, refusée) ;
 * - `GET  /v1/ops?after=N` : opérations appliquées par le point après le numéro `N` ;
 * - `POST /v1/tokens`, `POST /v1/tokens/revoke` : jeton par compte, émis ou révoqué par un administrateur ;
 * - `POST /v1/tokens/rotate` (CH-97, SEC-B-16) : renouvellement par le titulaire du jeton — le point émet un jeton
 *   neuf à échéance (`expiresAt`, durée `POS_SYNC_TOKEN_TTL_DAYS`, 90 jours par défaut) et refuse l'ancien après une
 *   grâce bornée (`TOKEN_ROTATE_GRACE_MS`, 30 s — requêtes en vol absorbées, jamais infinie) ; échéance et émission
 *   du jeton servi sont aussi annoncées en en-têtes (`x-pos-token-expires` | `never`, `x-pos-token-issued`) des
 *   réponses d'inscription et de tirage ;
 * - contenus (C5 partie protocole, ADR-K8) : `PUT /v1/contents/<sha256>?projectId=` (dépôt par un compte qui écrit
 *   dans le projet, empreinte et taille vérifiées, rangé hors de l'espace du point), `GET /v1/contents/<sha256>` (servi
 *   seulement à un compte qui lit le projet au moment de la demande ; remise tracée), `HEAD` (état sans contenu).
 *   Erreurs : `CONTENT_ERROR_CODES` — `invalid_key`, `project_required`, `unknown_project`, `no_write_access`,
 *   `sha_mismatch`, `too_large`, `unknown_content` (contenu inconnu **ou** d'aucun projet lisible par ce compte : son
 *   existence n'est pas révélée, revue MC11-K-6) ; retrait **410** `share_stopped` / `share_purged` (lot K-14, §9.1
 *   point 6), d'après `sharesTable`, après la décision de lecture (non-lecteur : 404), seulement si aucune ligne `active`
 *   ne désigne le couple (empreinte, projet). Toute erreur de ces routes porte l'en-tête `x-pos-error` (code), `HEAD`
 *   compris (K14-2) ; remises : en-tête `x-pos-deliveries` sur `HEAD` pour le déposant ou un administrateur (la route
 *   `GET /v1/contents/<sha256>/deliveries?projectId=` est décrite mais **non codée** : choix réversible de K, en-tête
 *   seul, revue MC36-KP-5) ; `projectId` exigé pour un contenu partagé (MC36-KP-6) ;
 * - refus d'un jeton : code `forbidden` inchangé, avec `reason` (`token_refused` | `account_disabled` |
 *   `token_expired`, CH-97) dans le corps et l'en-tête `x-pos-reason` (ajouts, lot K-14) ;
 * - `429` (trop d'essais) : inchangé, essai plus tard ;
 * - fichiers par empreinte (C5) : mêmes routes de contenus, clé (empreinte, projet), un seul magasin pour `managedFiles`
 *   et `sharedContent` (§9.1 point 3).
 */
import { z } from 'zod';
import { guestMeetingDocumentSchema } from '../contracts/api/meetings';
import { STATE_CATEGORIES } from '../contracts/method';

const id = z.string().min(1).max(64);

/**
 * `GET /v1/health` : protocole, état, heure, et **identité du point** (`pointId`, tirée au premier démarrage et gardée
 * dans le dossier du point) : un poste reconnaît le même point déménagé à une autre adresse (C7 (d)).
 */
export const healthResponseSchema = z.strictObject({
  protocol: z.string(),
  state: z.string(),
  time: z.string(),
  pointId: z.string().max(64).optional(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

/**
 * `GET /v1/identity` **sans jeton** (C7 (d), ADR-K10) : protocole et identité du point seulement, aucune donnée de
 * l'espace ; un poste vérifie la nouvelle adresse d'un point déménagé **avant** d'y envoyer son jeton.
 */
export const identityResponseSchema = z.strictObject({ protocol: z.string(), pointId: z.string().max(64) });

/** `POST /v1/leave` (C7 (e)) : le nœud du poste qui quitte l'équipe est détaché de son compte. */
export const leaveRequestSchema = z.strictObject({ node: id });

/** Routes de contenus (C5 partie protocole, ADR-K8). */
export const CONTENT_ROUTE_PREFIX = '/v1/contents/';
export const contentKeySchema = z.string().regex(/^[0-9a-f]{64}$/);
/**
 * Contenu d'**espace** (DOC-2, zone K) : un fichier de portée espace (version de modèle de document) n'a pas de projet. Il se
 * demande par `?scope=space` à la place de `?projectId=` — clé = empreinte seule, lisible par tout compte de l'espace, déposée
 * par un compte qui écrit. Additif : un point qui ne connaît pas ce paramètre le laisse de côté et répond `400 project_required`
 * au dépôt, `404 unknown_content` à la lecture (refus propre côté poste, jamais un arrêt) ; `scope` combiné à `projectId`, ou
 * de toute autre valeur, est refusé `400 invalid_scope`.
 */
export const CONTENT_SCOPE_PARAM = 'scope';
export const CONTENT_SCOPE_SPACE = 'space';
/**
 * Taille maximale d'un contenu partagé (ADR-K8 révision 4, ADK9-8) : une seule constante, employée par la vérification
 * du module avant l'envoi et par le point (route `/v1/contents`, bornée à part des 64 Kio des autres routes).
 */
export const SHARED_CONTENT_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Taille maximale d'un contenu transporté par `/v1/contents`, tout usage (L4.7) : les contenus partagés restent
 * bornés à `SHARED_CONTENT_MAX_BYTES` par leur module ; les **fichiers gérés** (`managedFiles`, pièces jointes de
 * réunion jusqu'à 100 Mio — `MAX_ATTACHMENT_BYTES`) passent par la même route sous cette borne plus large. Borne de
 * transport seulement : chaque producteur impose la sienne, en-deçà.
 */
export const CONTENT_MAX_BYTES = 128 * 1024 * 1024;

/** Codes d'erreur des routes de contenus (champ `error` et en-tête `x-pos-error`, lot K-14 §9.3). */
export const CONTENT_ERROR_CODES = [
  'invalid_key',
  'project_required',
  'unknown_project',
  'no_write_access',
  'sha_mismatch',
  'too_large',
  'unknown_content',
  'invalid_scope',
  'share_stopped',
  'share_purged',
] as const;
export type ContentErrorCode = (typeof CONTENT_ERROR_CODES)[number];

/**
 * Retrait d'un contenu partagé (statut 410, §9.1 point 6) d'après l'état de la ligne de `sharesTable` : `stopped` et
 * `consent_withdrawn` → `share_stopped` ; `purged` et `retired` → `share_purged` (`active` : servi, jamais 410).
 */
export const CONTENT_GONE_STATUS = 410;
export const CONTENT_GONE_CODES = { stopped: 'share_stopped', consent_withdrawn: 'share_stopped', purged: 'share_purged', retired: 'share_purged' } as const;

/** En-tête du code d'erreur sur toute erreur des routes de contenus, `HEAD` compris (K14-2). */
export const POS_ERROR_HEADER = 'x-pos-error';
/** Motifs du refus `forbidden` d'un jeton (champ `reason` et en-tête `x-pos-reason`), sans changer le code. */
export const FORBIDDEN_REASONS = ['token_refused', 'account_disabled', 'token_expired'] as const;
export type ForbiddenReason = (typeof FORBIDDEN_REASONS)[number];
export const POS_REASON_HEADER = 'x-pos-reason';
/**
 * Échéance du jeton de compte servi, annoncée par le point en en-tête de `POST /v1/register` et `GET /v1/ops`
 * (CH-97, SEC-B-16) : date ISO UTC, ou `never` pour un jeton émis avant les échéances (grand-père — remplacé à la
 * prochaine rotation ; `never` reste le déclencheur de cette rotation, mais le point le refuse après sa date limite
 * commune `grandfatherUntil`, décision 1B du 2026-10-15). En-tête additif : un point ancien ne le pose pas (échéance
 * alors inconnue du poste, aucun renouvellement tenté) ; un poste ancien l'ignore.
 */
export const POS_TOKEN_EXPIRES_HEADER = 'x-pos-token-expires';
/** Instant d'émission du jeton servi (même en-tête, même règle que `POS_TOKEN_EXPIRES_HEADER`). */
export const POS_TOKEN_ISSUED_HEADER = 'x-pos-token-issued';
/**
 * Tolérance d'horloge bornée sur l'échéance d'un jeton (CH-97) : le point refuse un jeton quand son échéance est
 * passée **de plus de deux minutes** à son horloge — l'écart admis poste ↔ point est donc borné à ±2 min, jamais
 * au-delà. Côté poste, la même borne entre dans la fenêtre de renouvellement (le jeton est renouvelé quand il
 * reste moins d'un quart de sa durée de vie, ou moins de cette marge).
 */
export const TOKEN_CLOCK_TOLERANCE_MS = 2 * 60_000;
/** Grâce de rotation bornée (CH-97) : l'ancien jeton reste accepté ce délai après la rotation, jamais plus. */
export const TOKEN_ROTATE_GRACE_MS = 30_000;
/** Nombre de remises d'un contenu (en-tête de `HEAD`, pour le déposant ou un administrateur). */
export const POS_DELIVERIES_HEADER = 'x-pos-deliveries';
/** Suffixe de la route des remises : `GET /v1/contents/<sha256>/deliveries?projectId=` (**non codée** au point, MC36-KP-5). */
export const CONTENT_DELIVERIES_SUFFIX = '/deliveries';
export const contentDeliveriesResponseSchema = z.strictObject({ sha256: contentKeySchema, projectId: z.string().min(1).max(64), deliveries: z.number().int().min(0) });

/**
 * Corps d'erreur du point (toutes routes) : code, message, motif d'un refus de jeton. Le motif est un ajout (§9.2) : un
 * motif inconnu est accepté et lu comme un refus `forbidden` ordinaire (revue MC31-K14C-5) ; seuls `FORBIDDEN_REASONS`
 * sont interprétés.
 */
export const pointErrorBodySchema = z.object({ error: z.string().max(40), message: z.string().max(4000), reason: z.string().max(40).optional() });

export const syncOperationSchema = z.strictObject({
  id,
  method: z.string().min(1).max(120),
  params: z.unknown(),
  createdIds: z.array(id).max(10_000),
  baseRevs: z.record(z.string(), z.number().int()),
  accountId: id,
  accountName: z.string().min(1).max(200),
  hlc: z.string().min(1).max(200),
  at: z.string().min(1).max(40),
  node: id,
  /** Changements faits par l'auteur (clé, avant, après), lus dans son historique : détection des conflits (C4, ADR-K9). */
  changes: z.array(z.strictObject({ key: z.string().min(1).max(200), before: z.unknown(), after: z.unknown() })).max(2000).optional(),
  /**
   * Dernier numéro d'ordre du point connu du poste quand l'auteur a écrit (base causale, C4) : une opération d'un autre
   * nœud sur le même objet, appliquée après ce numéro, est concurrente ; sinon la révision locale est ignorée.
   */
  baseSeq: z.number().int().min(0).optional(),
});

/** Nombre maximal d'opérations par envoi (le poste envoie par lots de ce nombre au plus ; revue LK3-5, L20). */
export const MAX_PUSH_OPS = 200;
/** Taille visée d'une réponse de `GET /v1/ops` (au moins une opération, quelle que soit sa taille ; revue LK3-1). */
export const PULL_TARGET_BYTES = 8 * 1024 * 1024;

export const pushRequestSchema = z.strictObject({ node: id, ops: z.array(syncOperationSchema).max(MAX_PUSH_OPS) });

/**
 * Conflit constaté par le point (C4, ADR-K9) : sorte, objet, champs (base lue par l'auteur, sa valeur, celle du point).
 * Joint à un refus ; le poste l'enregistre et le présente jusqu'à son arbitrage.
 */
export const conflictDetailSchema = z.strictObject({
  kind: z.enum(['same-field', 'deleted-modified', 'transition-invalid', 'reference', 'project-code', 'document-version', 'right-removed', 'proposal-decision']),
  entityKind: z.string().max(40),
  entityId: z.string().max(64),
  projectId: z.string().max(64).nullable(),
  fields: z.array(z.strictObject({ key: z.string().max(200), base: z.unknown(), mine: z.unknown(), theirs: z.unknown() })).max(2000),
});
export type ConflictDetail = z.infer<typeof conflictDetailSchema>;

/**
 * Conflit d'une réponse du point, toléré (revues MC15-K-7, MC16-K-7) : un conflit d'une sorte inconnue de ce poste (sorte
 * ajoutée par une version plus récente du point) est ignoré, jamais une erreur d'analyse qui interromprait la synchronisation ; le refus
 * reste présenté au journal avec son message. Choix réversible, à revoir : `project-os-sync/1` inchangé, ajouts tolérés.
 */
const KNOWN_CONFLICT_KINDS: readonly string[] = conflictDetailSchema.shape.kind.options;
const tolerantConflict = z.preprocess(
  // Seule une sorte **inconnue** est écartée (MC16-K-7) ; un conflit d'une sorte connue mais mal formé reste une erreur
  // d'analyse, dite (jamais perdu sans trace). Hypothèse écrite : postes et point de même version (`project-os-sync/1`) ;
  // la tolérance ne protège que les postes qui la portent.
  (v) => (v && typeof v === 'object' && typeof (v as { kind?: unknown }).kind === 'string' && !KNOWN_CONFLICT_KINDS.includes((v as { kind: string }).kind) ? undefined : v),
  conflictDetailSchema.optional(),
);

/** Références lisibles attribuées par le point aux objets créés par l'opération (identifiant → référence ; M3-K-1). */
const refsSchema = z.record(z.string(), z.string()).optional();

export type PushOutcome =
  | { id: string; status: 'applied'; seq: number; refs?: Record<string, string> | undefined }
  /** Déjà reçue (même identifiant) : jamais rejouée une seconde fois (revue P31-10) ; son résultat d'origine est rendu. */
  | {
      id: string;
      status: 'duplicate';
      seq: number | null;
      original: 'applied' | 'refused';
      refs?: Record<string, string> | undefined;
      /** Refus d'origine rendu à l'identique (conflit compris) à une reprise (revue MC10-K-3). */
      code?: string | undefined;
      message?: string | undefined;
      conflict?: ConflictDetail | undefined;
    }
  | { id: string; status: 'refused'; code: string; message: string; conflict?: ConflictDetail | undefined }
  /**
   * Non traitée pour l'instant, **sans trace au point** (revue LK3-2) : heure de l'opération en avance sur l'heure du
   * point. Le poste la garde « à envoyer » et présente le décalage de son horloge.
   */
  | { id: string; status: 'retry'; code: string; message: string };

export interface PushResponse {
  results: PushOutcome[];
  /** Heure du point à la réponse (décalage d'horloge du poste présenté à l'écran, revue LK3-2). */
  pointTime: string;
}

export const pushResponseSchema = z.strictObject({
  results: z.array(
    z.union([
      z.strictObject({ id, status: z.literal('applied'), seq: z.number().int(), refs: refsSchema }),
      z.strictObject({
        id,
        status: z.literal('duplicate'),
        seq: z.number().int().nullable(),
        original: z.enum(['applied', 'refused']),
        refs: refsSchema,
        code: z.string().max(40).optional(),
        message: z.string().max(4000).optional(),
        conflict: tolerantConflict,
      }),
      z.strictObject({ id, status: z.literal('refused'), code: z.string().max(40), message: z.string().max(4000), conflict: tolerantConflict }),
      z.strictObject({ id, status: z.literal('retry'), code: z.string().max(40), message: z.string().max(4000) }),
    ]),
  ),
  pointTime: z.string().max(40),
});

export const pullResponseSchema = z.strictObject({
  ops: z.array(syncOperationSchema.extend({ seq: z.number().int(), refs: refsSchema })).max(1000),
  last: z.number().int(),
});

/**
 * Compte du jeton employé, rendu par le point dans un **en-tête** de la réponse de `GET /v1/ops` (revue MC32-K-3 ;
 * MC36-KS-1 : jamais dans le corps strict, qu'un poste 0.8.0 refuserait) : le poste confirme le titulaire de son jeton
 * sans nouveau nœud, seulement si ce compte est celui de l'inscription de son nœud. Un poste qui ne le lit pas l'ignore.
 */
export const POS_ACCOUNT_HEADER = 'x-pos-account';
export type PullResponse = z.infer<typeof pullResponseSchema>;

/**
 * État initial servi **réduit** à la portée du compte du jeton (R-48, ADR-K11 §B.1 ; lot L1) : en-tête de la réponse
 * de `GET /v1/snapshot` demandée avec `?reduced=1`. En-tête, jamais un corps strict (leçon MC36-KS-1 ; le corps est de
 * toute façon l'archive binaire) ; un point ancien ignore le paramètre, sert l'état complet et ne pose pas l'en-tête,
 * ce qu'un poste nouveau lit « état complet ». La portée servie n'est pas transportée : elle se déduit de la copie
 * reçue — la table `projects` d'une copie réduite contient exactement les projets lus par le compte (portée `project`
 * sur sa clé) ; le compte est celui confirmé par l'inscription.
 */
export const POS_REDUCED_HEADER = 'x-pos-reduced';

/**
 * Inscription : nœud attribué, numéro d'ordre courant, compte du jeton, **dernier événement de contenu** de l'espace du
 * point (écritures nommées dans un refus) et **empreintes des tables répliquées** du point (concordance vérifiée par le
 * poste d'origine sur les écritures répliquées, revues M3-K-6 et LK3-3).
 */
export const registerResponseSchema = z.strictObject({
  node: id,
  seq: z.number().int(),
  accountId: id,
  accountName: z.string(),
  lastEventId: z.string().max(64).nullable(),
  replicated: z.record(z.string().max(120), z.string().max(128)),
  /** Identité du point (C7 (d)) : gardée par le poste pour reconnaître le point déménagé. */
  pointId: z.string().max(64).optional(),
});
export type RegisterResponse = z.infer<typeof registerResponseSchema>;

/**
 * Inscription : compte attendu par le poste (compte choisi sur le poste), facultatif. Le point refuse **avant**
 * d'attribuer un nœud si le jeton appartient à un autre compte (revue LK4-8 : aucun nœud orphelin).
 */
export const registerRequestSchema = z.strictObject({ expectedAccountId: id.optional() });

export const tokenRequestSchema = z.strictObject({ accountId: id });
export const tokenResponseSchema = z.strictObject({ accountId: id, accountName: z.string(), token: z.string().min(24).max(200) });
/**
 * Réponse de `POST /v1/tokens/rotate` (CH-97) : jeton neuf du même compte, ses instants d'émission et d'échéance
 * (ISO UTC). Forme stricte propre à cette route — le poste qui la demande la porte déjà ; l'émission
 * administrative (`tokenResponseSchema`) reste inchangée pour les postes anciens.
 */
export const rotateTokenResponseSchema = z.strictObject({
  accountId: id,
  accountName: z.string(),
  token: z.string().min(24).max(200),
  issuedAt: z.string().min(1).max(40),
  expiresAt: z.string().min(1).max(40),
});
export type RotateTokenResponse = z.infer<typeof rotateTokenResponseSchema>;

/* ------------------------------------------------------------------ Protocole 2 (R-48, ADR-K11 v4 §A, §B ; lot L2) */

/*
 * Formes **branchées** au lot L2-a : le point annonce `SYNC_PROTOCOL_V2` à `GET /v1/health` et `/v1/identity` ; le
 * poste l'exige pour `sync.test`, `sync.register` (dont `sync.join`, santé relue avant l'archive) et `syncNow` — un
 * point qui parle encore « project-os-sync/1 » est refusé, l'espace déjà configuré s'ouvre et reste utilisable
 * (arbitrage 2 du lot). Le protocole 2 se distingue par son nom à `GET /v1/health` : un poste du protocole 1 refuse
 * un point du protocole 2 au lieu de lire des formes qu'il ne connaît pas (leçon MC36-KS-1 : jamais un champ nouveau
 * dans un corps strict lu par une version ancienne).
 *
 * Compatibilité des demandes : le point répond les formes du protocole 2 au tirage seulement quand le poste annonce
 * « /2 » (`POS_PROTOCOL_HEADER` ci-dessous) ; une demande sans l'en-tête reçoit la forme 1 inchangée (un poste de la
 * version 0.8.0 lit toujours `/v1/ops`). C'est le **protocole annoncé** qui choisit la forme, jamais la forme lue
 * (règle symétrique de la leçon KS-1 : aucune forme nouvelle servie à un poste qui ne l'a pas annoncée).
 */
export const SYNC_PROTOCOL_V2 = 'project-os-sync/2';

/**
 * En-tête de demande par lequel le poste annonce son protocole (`x-pos-protocol: project-os-sync/2`) : le point
 * répond les formes du protocole 2 au tirage ; toute autre valeur (ou l'absence) reçoit la forme 1.
 */
export const POS_PROTOCOL_HEADER = 'x-pos-protocol';

/**
 * En-tête de demande portant le nœud du poste (`x-pos-node`, tirage et état initial v2) : la portée **servie à ce
 * nœud** est gardée au point (`sync_state.served_scope:<nœud>`, relevée à l'inscription puis au fil du tirage) et
 * comparée à la portée courante du compte — la différence est rendue en `scopeChanged` (§B.1). Nœud absent ou non
 * attribué à ce compte : tirage à la portée courante seulement, sans signal (comportement du lot L1).
 */
export const POS_NODE_HEADER = 'x-pos-node';

/**
 * En-tête de demande portant les capacités du poste au tirage (`x-pos-caps`, liste à virgules ; lot L5-2, gel
 * L5-0 §D2 [P] — choix de l'implémenteur consigné : la demande de tirage est un `GET` sans corps, le champ
 * facultatif prend donc la forme d'un en-tête). Le point ne sert un document de copie de genre couvert que si le
 * poste l'annonce ici — aujourd'hui `link-end` (`SYNC_CAP_LINK_END`). Champ additif : un poste qui ne l'annonce
 * pas reste sur la voie « invisible jusqu'au réalignement » (limite T1 assumée) ; le poste post-L5-2 l'annonce
 * toujours. Un point ancien ignore l'en-tête et ne sert jamais de document `link-end` — le poste les applique
 * néanmoins s'ils arrivent (compatibilité descendante).
 */
export const POS_CAPS_HEADER = 'x-pos-caps';

/** Capacité « extrémités de remplacement des liens » (lot L5-2) : annoncée par `POS_CAPS_HEADER` au tirage. */
export const SYNC_CAP_LINK_END = 'link-end';

/**
 * Capacité « copies partielles v2 » (arbitrage REP-20261009-2230, point 1) : annoncée par `POS_CAPS_HEADER` au
 * tirage — les documents `item` servis à ce nœud portent alors le champ facultatif `state` (clé de l'état ; le
 * libellé est calculé au poste par la méthode de la copie). Sans la capacité : documents inchangés (forme du lot
 * L5-3). Un point ancien ignore l'en-tête et ne sert jamais le champ — `state` reste `null` au poste.
 */
export const SYNC_CAP_PARTIAL_V2 = 'partial-v2';

/**
 * Capacité « accusé des copies » (revue du 2026-10-14, zone 2 M1) : annoncée par `POS_CAPS_HEADER` au tirage. Le
 * point rend alors `copiesBatch` avec des copies servies et ne note leur remise (réunions, extrémités, copies
 * partielles, retraits) qu'à l'accusé de ce lot, porté par `POS_COPIES_ACK_HEADER` au tirage suivant. Sans accusé
 * (sonde qui ignore le corps, réponse perdue, poste interrompu avant application) le lot est oublié et tout est
 * réémis — documents et retraits — jamais tenu pour remis. Sans la capacité : remise notée au service (ancienne voie).
 */
export const SYNC_CAP_COPIES_ACK = 'copies-ack';

/** En-tête de demande au tirage : dernier `copiesBatch` reçu **et appliqué** par le poste (≤ 64 caractères). */
export const POS_COPIES_ACK_HEADER = 'x-pos-copies-ack';

/**
 * Capacité « signal de réalignement » (MC88-U-9, décision 9A du propriétaire, 2026-10-15) : annoncée par
 * `POS_CAPS_HEADER` au tirage. Une opération qui écrit des lignes d'un projet lu par le compte **et** une ligne
 * « origine seule » n'est remise à personne (MC87-A-3) : le point consigne l'écart et rend `realignRequired` ; le poste
 * note le besoin et se réaligne en fin de synchronisation (les lignes du projet lui arrivent par l'état réduit). Sans la
 * capacité : rien n'est rendu (forme stricte d'un poste ancien), la copie diverge jusqu'à un réalignement.
 */
export const SYNC_CAP_REALIGN_SIGNAL = 'realign-signal';

/**
 * Portée d'une ligne écrite par une opération (A.2) : relevée au point pendant le rejeu, d'après la portée déclarée de
 * la table (`TableScope`). La portée d'une opération est la liste de ces portées, **jamais élargie par ses
 * événements** ; une liste vide = « origine seule » (A.5) : gardée au point, remise à aucun autre poste.
 */
export const rowScopeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('workspace') }),
  z.strictObject({ kind: z.literal('project'), projectId: id }),
  z.strictObject({ kind: z.literal('account'), accountId: id }),
]);
export type RowScope = z.infer<typeof rowScopeSchema>;

/** Opération tirée au protocole 2 : celle du protocole 1, plus sa portée (MC65-K-9 : le poste ne la déduit jamais du nom de la méthode). */
export const pulledOperationV2Schema = syncOperationSchema.extend({
  seq: z.number().int(),
  refs: refsSchema,
  scopes: z.array(rowScopeSchema).max(1000),
});
export type PulledOpV2 = z.infer<typeof pulledOperationV2Schema>;

/** Portée servie à un nœud : espace, projets entiers, compte ; les copies (réunion, partie) n'en font pas partie (B). */
export const servedScopeSchema = z.strictObject({ accountId: id, projects: z.array(id).max(10_000) });
export type ServedScope = z.infer<typeof servedScopeSchema>;

/**
 * Signal de changement de portée (A.6, B.1) : la portée calculée pour le compte diffère de celle servie au nœud. Le point
 * ne remet plus que les opérations dont la portée tient dans l'**intersection** des deux, jusqu'au réalignement par un
 * état initial réduit (`GET /v1/snapshot?reduced=1`, au numéro qui suit les opérations acceptées).
 */
export const scopeChangedSchema = z.strictObject({ served: servedScopeSchema, current: servedScopeSchema });
export type ScopeChanged = z.infer<typeof scopeChangedSchema>;

/** Objet d'une copie partielle (Q-10 (ii), Q-11) : ce que `items.get` accorde au compte, en lecture seule. */
export const partialItemDocumentSchema = z.strictObject({
  id,
  projectId: id,
  ref: z.string().max(64),
  typeKey: z.string().max(120),
  title: z.string().max(500),
  fields: z.record(z.string(), z.unknown()),
  rev: z.number().int().min(1),
  updatedAt: z.string().max(40),
  /** Forme v2 (`SYNC_CAP_PARTIAL_V2`) : clé de l'état de l'objet ; absent des documents servis aux postes sans la capacité. */
  state: z.string().max(120).nullable().optional(),
});
export type PartialItemDocument = z.infer<typeof partialItemDocumentSchema>;

/** En-tête d'un projet en copie partielle : nom et part de méthode nécessaire à l'affichage des objets copiés (§C). */
export const partialProjectDocumentSchema = z.strictObject({
  projectId: id,
  name: z.string().max(500),
  methodPart: z.unknown(),
});
export type PartialProjectDocument = z.infer<typeof partialProjectDocumentSchema>;

/**
 * Réponse de `GET /v1/history` (REP-20261009-2230 §2) : événements `HistoryEvent` du point filtrés pour le compte
 * du jeton, jamais persistés au poste. Champs relus sans exiger la forme entière du contrat `HistoryEvent` (le
 * point reste l'autorité ; un champ en plus ne casse rien).
 */
export const remoteHistoryEventSchema = z.looseObject({
  seq: z.number(),
  id: z.string(),
  at: z.string(),
  actorId: z.string().nullable(),
  actorName: z.string().nullable(),
  projectId: z.string().nullable(),
  entityKind: z.string(),
  entityId: z.string(),
  action: z.string(),
  changes: z.array(z.unknown()),
  data: z.unknown(),
  correlationId: z.string().nullable(),
});
export const remoteHistoryResponseSchema = z.strictObject({
  events: z.array(remoteHistoryEventSchema).max(500),
  fetchedAt: z.string().max(40),
  // Curseur de suite (CH-56) : dernier seq **brut** balayé quand la page est pleine et que d'autres événements
  // peuvent suivre ; absent sinon. Le reprendre à `before` du poste — jamais le seq d'un événement rendu
  // (des événements masqués peuvent le suivre : re-partir du dernier autorisé doublerait la page).
  nextBefore: z.number().int().positive().optional(),
});

/**
 * Charge D8 de l'extrémité de remplacement d'un lien (lot L5, gel L5-0 §D8 — mêmes champs que `LinkEnd` des
 * contrats ; jamais de nom ni de statut de projet, de type d'objet ni de dates).
 */
export const linkEndChargeSchema = z.strictObject({
  itemId: id,
  projectId: id,
  ref: z.string().max(64),
  title: z.string().max(500),
  stateLabel: z.string().max(200).nullable(),
  category: z.enum(STATE_CATEGORIES).nullable(),
  deleted: z.boolean(),
  computedAt: z.string().max(40),
});
export type LinkEndCharge = z.infer<typeof linkEndChargeSchema>;

/** Ligne `links` complète servie dans un document `link-end` (lot L5-2, gel §D2 : `id` du document = `link_id`). */
export const linkRowDocumentSchema = z.strictObject({
  id,
  projectId: id,
  fromId: id,
  toId: id,
  kind: z.string().min(1).max(64),
  createdAt: z.string().max(40),
  createdBy: z.string().max(200),
});

/** Document `link-end` (lot L5-2, gel §D2) : la ligne `links` complète et la charge D8 de son extrémité. */
export const linkEndDocumentSchema = z.strictObject({ link: linkRowDocumentSchema, end: linkEndChargeSchema });
export type LinkEndDocument = z.infer<typeof linkEndDocumentSchema>;

/**
 * Document de copie remis par le point (A.1) : remplace **entièrement** la copie précédente de même genre et même
 * identifiant ; `withdraw` la retire (invitation retirée, objet sorti d'une règle, accès perdu). Copies gardées en
 * lecture seule dans des tables de K propres au poste, jamais dans `items`, `projects` ni `meeting_*`. L'extrémité de
 * remplacement d'un lien (Q-13, lot L5-2) vient en `link-end` — genre servi seulement aux nœuds annonçant la
 * capacité `SYNC_CAP_LINK_END` (`POS_CAPS_HEADER`), posé directement dans `links` + `link_ends` au poste (§D3,
 * jamais dans `sync_copy_documents` — la contrainte de la migration `sync.0014` n'admet pas ce genre), et retiré
 * des deux tables par `withdraw`.
 */
export const copyDocumentSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('meeting'), id, seq: z.number().int(), document: guestMeetingDocumentSchema }),
  z.strictObject({ kind: z.literal('item'), id, seq: z.number().int(), document: partialItemDocumentSchema }),
  z.strictObject({ kind: z.literal('project'), id, seq: z.number().int(), document: partialProjectDocumentSchema }),
  z.strictObject({ kind: z.literal('link-end'), id, seq: z.number().int(), document: linkEndDocumentSchema }),
  z.strictObject({ kind: z.literal('withdraw'), copyKind: z.enum(['meeting', 'item', 'project', 'link-end']), id, seq: z.number().int() }),
]);
export type CopyDocument = z.infer<typeof copyDocumentSchema>;

/**
 * `GET /v1/ops?after=N` au protocole 2 : opérations dans la portée du nœud, documents de copie, et signal de changement
 * de portée. Un numéro sauté (opération hors portée) est admis au tirage.
 */
export const pullResponseV2Schema = z.strictObject({
  ops: z.array(pulledOperationV2Schema).max(1000),
  copies: z.array(copyDocumentSchema).max(1000),
  last: z.number().int(),
  scopeChanged: scopeChangedSchema.optional(),
  /** Lot des copies de cette réponse, à accuser au tirage suivant (`SYNC_CAP_COPIES_ACK`) ; absent sans copie. */
  copiesBatch: z.string().min(1).max(64).optional(),
  /** Réalignement demandé (`SYNC_CAP_REALIGN_SIGNAL`) : numéros des opérations mixtes retenues pour ce compte (≤ 100). */
  realignRequired: z.strictObject({ seqs: z.array(z.number().int().nonnegative()).min(1).max(100) }).optional(),
});
export type PullResponseV2 = z.infer<typeof pullResponseV2Schema>;
