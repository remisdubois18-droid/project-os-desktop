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
 * - refus d'un jeton : code `forbidden` inchangé, avec `reason` (`token_refused` | `account_disabled`) dans le corps et
 *   l'en-tête `x-pos-reason` (ajouts, lot K-14) ;
 * - `429` (trop d'essais) : inchangé, essai plus tard ;
 * - fichiers par empreinte (C5) : mêmes routes de contenus, clé (empreinte, projet), un seul magasin pour `managedFiles`
 *   et `sharedContent` (§9.1 point 3).
 */
import { z } from 'zod';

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
 * Taille maximale d'un contenu partagé (ADR-K8 révision 4, ADK9-8) : une seule constante, employée par la vérification
 * du module avant l'envoi et par le point (route `/v1/contents`, bornée à part des 64 Kio des autres routes).
 */
export const SHARED_CONTENT_MAX_BYTES = 4 * 1024 * 1024;

/** Codes d'erreur des routes de contenus (champ `error` et en-tête `x-pos-error`, lot K-14 §9.3). */
export const CONTENT_ERROR_CODES = [
  'invalid_key',
  'project_required',
  'unknown_project',
  'no_write_access',
  'sha_mismatch',
  'too_large',
  'unknown_content',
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
export const FORBIDDEN_REASONS = ['token_refused', 'account_disabled'] as const;
export type ForbiddenReason = (typeof FORBIDDEN_REASONS)[number];
export const POS_REASON_HEADER = 'x-pos-reason';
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
