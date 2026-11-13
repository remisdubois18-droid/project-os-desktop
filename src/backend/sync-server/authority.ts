/**
 * Autorité du point de synchronisation (chantier K, mission 3 ; C3, ADR-K6 point 1, réponse K-11 (a)) : le point
 * embarque **le même backend** (même noyau, mêmes services, mêmes migrations) et rejoue chaque opération reçue par le
 * **même dispatcher**, sous son compte auteur (contrôles d'accès, workflow, validation), par le port de rejeu du module
 * `sync` (`syncCapturePort`). Il attribue les nœuds, fournit l'état initial (archive de sauvegarde), distribue les
 * opérations appliquées dans l'ordre de leur numéro.
 *
 * Jetons par compte : émis ou révoqués par le premier administrateur (jeton d'amorçage) ; gardés **hors de l'espace**,
 * dans le dossier du point, par leur empreinte seulement (jamais dans l'espace, la sauvegarde ni l'export).
 * CH-97 (SEC-B-16, décision « mono-poste par compte ») : un jeton émis porte `expiresAt` (durée bornée, 90 jours par
 * défaut, `POS_SYNC_TOKEN_TTL_DAYS`) ; le titulaire le renouvelle par `POST /v1/tokens/rotate` (l'ancien vit encore
 * `TOKEN_ROTATE_GRACE_MS`, jamais plus) ; les jetons émis avant cette version, sans échéance, restent valables
 * (grand-père) jusqu'à leur rotation — celle-ci leur donne une échéance.
 *
 * Limites (C3) : créations concurrentes et modifications croisées d'un même objet refusées par le rejeu (conflit de
 * révision, collision de référence), conservées et présentées au poste émetteur (C4, ADR-0013) ; seul le jeton
 * d'amorçage émet des jetons ; opérations d'un compte envoyées seulement avec le jeton de ce compte.
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { removeWorkDirectory, writePrivateFileDurable } from '../util/files';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { BackendApp } from '../app/backend-app';
import { PosError } from '../../core/contracts/errors';
import { newId, UUID_PATTERN } from '../../core/domain/ids';
import { plural } from '../../core/domain/text';
import { analyzeDelete, analyzeEntityWrite, boundedEntityId, CONTEXT_KEY_PREFIX, isContextKey, pinnedContext, unrecordedWritesOf, type UnrecordedWrite, CONTENT_GONE_STATUS, CONTENT_MAX_BYTES, CONTENT_SCOPE_SPACE, POS_DELIVERIES_HEADER, TOKEN_CLOCK_TOLERANCE_MS, TOKEN_ROTATE_GRACE_MS, analyzeTransition, analyzeUpdate, CONFLICT_KIND_LABELS, contentKeySchema, leaveRequestSchema, parseHlc, PULL_TARGET_BYTES, sameValue, registerRequestSchema, SYNC_CAP_COPIES_ACK, SYNC_CAP_LINK_END, SYNC_CAP_PARTIAL_V2, type ConflictDetail, type CopyDocument, type FieldChange, type ItemSnapshot, type LinkEndDocument, type PartialItemDocument, type PartialProjectDocument, type UpdateAnalysis, pushRequestSchema, tokenRequestSchema, type PullResponse, type PullResponseV2, type PushOutcome, type PushResponse, type RegisterResponse, type RotateTokenResponse, type RowScope, type SyncOperation, SYNC_CAP_REALIGN_SIGNAL } from '../../core/sync';
import { API_PARAM_SCHEMAS } from '../../core/contracts/api';
import type { ProjectReach } from '../../core/contracts/api/access';
import type { GuestMeetingDocument } from '../../core/contracts/api/meetings';
import type { HistoryEvent } from '../../core/contracts/entities';
import { setAuthorityJournal, syncCapturePort } from '../modules/sync';
import { accessService } from '../modules/access';
import { linkEndFingerprint, linkEndOf } from '../modules/sync/link-ends';
import { replicatedFingerprints } from '../modules/sync/concordance';
import { stateLabelOf } from '../modules/sync/service';
import { rowScopesOf, rowVerdict, scopedTables, type ScopeView, type ViaCache } from '../modules/sync/scopes';
import { ContentStore } from './contents';
import { contentReferenced, goneCode, managedRowsOf, markKey, publishKeys, shareKeyOfStopOrPurge, sharedProjectsOf, sweepCandidates, type ContentKey } from './shared-contents';
import { isStationHistory, removeStationData, restoreWithoutStationData, stationDataOf } from '../modules/sync/station';
import { reduceToScope } from '../modules/sync/reduced';
import { createArchive } from '../modules/backup/archive';
import { quoteIdent, SqliteDb } from '../db/sqlite';
import { workspacePaths } from '../workspace/layout';
import type { BackendModule, CaptureTransaction, TableScope, WriteForm } from '../modules/types';
import type { Db } from '../db/sqlite';
import { markPointSpace } from '../workspace/integrity';

export interface AuthorityAccount {
  accountId: string;
  /** Nom lu dans l'espace du point (`access_accounts`), jamais celui envoyé par le poste (revue M3-K-4). */
  accountName: string;
  /** Faux pour un compte désactivé : toutes les routes de compte le refusent (revue M3-K-3). */
  active: boolean;
  /**
   * Émission et échéance (ISO UTC) du jeton présenté (CH-97) : annoncées en en-têtes des réponses d'inscription et
   * de tirage (`x-pos-token-issued`, `x-pos-token-expires` — `expiresAt` absent ou `never` : jeton sans échéance,
   * grand-père). Champ additif : absent chez une autorité qui ne le porte pas.
   */
  tokenIssuedAt?: string;
  tokenExpiresAt?: string | null;
}

/** Avance maximale admise de l'heure d'une opération sur l'heure du point (horloges des postes). */
const MAX_FUTURE_MS = 5 * 60_000;

/** Main rendue à la boucle d'événements : entrées-sorties prêtes (fermeture d'une connexion, requête reçue) traitées. */
const yieldToEventLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

interface TokenEntry {
  hash: string;
  accountId: string;
  accountName: string;
  issuedAt: string;
  /**
   * Instant à partir duquel le jeton est **refusé** (ISO UTC) : passé — jeton révoqué ; futur — révocation
   * programmée, employée seulement par la grâce de rotation (CH-97) : le jeton sortant vit jusqu'à cet instant,
   * jamais au-delà. Valeur illisible : refus (fermeture prudente). `null` : aucune révocation posée.
   */
  revokedAt: string | null;
  /**
   * Échéance du jeton (ISO UTC, CH-97), posée à l'émission à `issuedAt + POS_SYNC_TOKEN_TTL_DAYS` : le point le
   * refuse passé `expiresAt + TOKEN_CLOCK_TOLERANCE_MS` à son horloge. **Absente sur les jetons émis avant cette
   * version** (grand-père, analyse SEC92-B16 §6.1 : compatibilité — ils restent valables jusqu'à révocation,
   * remplacement ou rotation) ; seuls les jetons émis ou renouvelés depuis portent une échéance.
   */
  expiresAt?: string;
  /**
   * Rotation en deux temps (revue du 2026-10-14, zones 1 M-2/M-4 et 2 M2) : empreinte du jeton que celui-ci remplace.
   * Le prédécesseur reste valable tant que ce successeur n'a pas servi ; à sa première présentation, `confirmedAt`
   * est posé et le prédécesseur reçoit sa révocation bornée par la grâce. Une réponse de rotation perdue, ou un
   * coffre du poste qui n'a pas pu enregistrer le jeton neuf, ne coupe donc jamais l'accès.
   */
  successorOf?: string;
  /** Première présentation de ce successeur au point (ISO UTC). Absent : successeur pas encore employé. */
  confirmedAt?: string;
}

interface TokenFile {
  /** Version du format : `2` dès une écriture par cette version (champ additif — un point ancien l'ignore). */
  v?: number;
  /**
   * Date limite (ISO UTC) des jetons émis sans échéance avant CH-97 (« grand-père ») — décision 1B du propriétaire,
   * 2026-10-15 : posée une fois, au premier démarrage du point qui en trouve encore, à ce démarrage + 90 jours
   * (`GRANDFATHER_GRACE_MS`). Les postes qui synchronisent les ont déjà remplacés (rotation immédiate d'un jeton
   * « never ») ; seuls les jetons de postes perdus ou arrêtés, et ceux des postes trop anciens pour renouveler, la
   * rencontrent. Champ additif : un point ancien l'ignore.
   */
  grandfatherUntil?: string;
  tokens: TokenEntry[];
  nodes: { node: string; accountId: string; registeredAt: string }[];
}

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

/**
 * Nœuds (postes) qu'un compte peut inscrire auprès du point (SEC-F-2) : un poste par appareil du titulaire, plus
 * une marge pour le remplacement, la réinstallation et les essais. Sans borne, chaque `register` grossissait le
 * fichier des jetons et le suivi des nœuds indéfiniment — épuisement de ressource local, sans limite ni refus.
 */
export const MAX_NODES_PER_ACCOUNT = 16;

/**
 * Longueur maximale d'un identifiant (`id` du protocole : 64 caractères) : seules les valeurs de paramètres qui
 * peuvent être des identifiants sont recherchées dans les tables à portée.
 */
const ID_MAX_LENGTH = 64;

/** Identifiants SQL simples (tables et colonnes interpolées dans les requêtes de portée du tirage). */
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * État initial fabriqué par l'autorité (SEC-F-3) : un **fichier temporaire** du dossier du point (`.etat-*.zip`),
 * jamais un tampon en mémoire — le serveur le sert par flux (`content-length` = `size`) puis le retire. Sous la
 * même contrainte que les temporaires des contenus : même volume que la destination d'une sauvegarde.
 */
export interface SnapshotFile {
  /** Chemin du fichier temporaire de l'archive (retiré par le serveur après envoi ou refus). */
  file: string;
  size: number;
  seq: number;
  reduced?: boolean;
}

/** Interface vue par le serveur HTTP (`server.ts`). */
export interface SyncAuthority {
  accountOfToken(token: string): AuthorityAccount | null;
  register(account: AuthorityAccount, body?: unknown): Promise<RegisterResponse>;
  /**
   * État initial servi au compte du jeton ; `reduced` : réduit à sa portée (R-48, lot L1). `reduced` du résultat dit
   * que l'état rendu a effectivement été réduit (posé en en-tête `x-pos-reduced` par le serveur ; jamais dans le corps
   * binaire, leçon MC36-KS-1). `node` (protocole 2) : nœud lié au compte — la portée servie lui est enregistrée
   * directement (`served_scope:<nœud>`, base du réalignement L2-c).
   */
  snapshot(account: AuthorityAccount, opts?: { reduced?: boolean; node?: string }): Promise<SnapshotFile>;
  /**
   * Rejeu d'un lot d'opérations du poste, une à une dans l'ordre reçu. `gone` (facultatif) : levé par le serveur quand le
   * poste a fermé la connexion avant la réponse (son délai dépassé) — le lot s'arrête alors entre deux opérations.
   */
  push(account: AuthorityAccount, body: unknown, gone?: AbortSignal): Promise<PushResponse>;
  /**
   * Opérations appliquées après `after`, filtrées à la portée du compte du jeton (R-48, lot L1) : seules les
   * opérations qui entrent dans sa vue sont servies ; les numéros des autres sont sautés (admis au tirage).
   * `v2` + `node` (protocole 2, lot L2) : nœud lié au compte → tirage à l'intersection « portée servie à ce nœud » ∩
   * « portée courante » et signal `scopeChanged` ; réponse `PullResponseV2`. Sans l'annonce « /2 » : forme 1 inchangée.
   * `caps` (lot L5-2) : capacités annoncées par le poste (`x-pos-caps`) — les documents `link-end` ne sont servis
   * qu'aux nœuds portant `SYNC_CAP_LINK_END`.
   */
  pull(account: AuthorityAccount, after: number, opts?: { v2?: boolean; node?: string; caps?: readonly string[]; ack?: string }): Promise<PullResponse | PullResponseV2>;
  /**
   * Historique du point filtré pour le compte du jeton (`GET /v1/history`, REP-20261009-2230 §2) : mêmes décisions
   * événement par événement que `filterResult('history.list')`, jamais persisté au poste. `limit` borné à 500 ;
   * `before` reprend la suite (CH-56) et `nextBefore` est rendu quand d'autres événements peuvent suivre.
   */
  history(account: AuthorityAccount, params: { projectId?: string; entityId?: string; limit?: number; before?: number }): Promise<{ events: HistoryEvent[]; fetchedAt: string; nextBefore?: number }>;
  issueToken(body: unknown): Promise<{ accountId: string; accountName: string; token: string }>;
  /** Identité du point (C7 (d)), rendue par `/v1/health` et `/v1/identity`. */
  readonly pointId: string;
  /** Sortie d'un poste (C7 (e)) : nœud détaché de son compte. */
  leave(account: AuthorityAccount, body: unknown): Promise<{ node: string; left: boolean }>;
  /** Contenus (C5, ADR-K8) : dépôt, lecture ou état, décidés pour le compte du jeton au moment de la demande. */
  content(account: AuthorityAccount, method: 'PUT' | 'GET' | 'HEAD', sha256: string, projectId: string | null, body: ContentBody, scope?: string | null): Promise<ContentReply>;
  /**
   * Chemin d'un fichier temporaire du dossier des contenus du point (lot transport-flux, REP-20261009-2100) : le
   * serveur y écrit le corps d'un `PUT` en flux — même volume que le magasin, rangement par renommage atomique.
   */
  contentTempFile(): string;
  /**
   * Refus de dépôt connu **avant** de lire le corps (CORR-AUDIT-47, point 6) : le droit d'écriture ne dépend que du compte du jeton
   * et du projet (ou de la portée « espace ») de la requête. `null` : le dépôt peut suivre ; le contrôle sous verrou de `content`
   * reste (défense en profondeur). Optionnel : une autorité qui ne le porte pas contrôle seulement à la fin.
   */
  contentDepositRefusal?(account: AuthorityAccount, projectId: string | null, scope: string | null): Promise<ContentReply | null>;
  revokeToken(body: unknown): Promise<{ accountId: string; revoked: boolean }>;
  /**
   * Renouvellement du jeton présenté par son titulaire (`POST /v1/tokens/rotate`, CH-97 — décision « mono-poste par
   * compte » : un jeton par compte suffit) : nouveau jeton à échéance émis ; l'ancien est refusé après une grâce
   * bornée (`TOKEN_ROTATE_GRACE_MS`, requêtes en vol absorbées — jamais infinie, une révocation reste immédiate).
   * Optionnel : le serveur répond `404` quand l'autorité ne le porte pas — un poste à jour n'en tient pas rigueur.
   */
  rotateToken?(account: AuthorityAccount, token: string): Promise<RotateTokenResponse>;
  /**
   * Motif du refus d'un jeton par `accountOfToken` (en-tête `x-pos-reason`, CH-97) : `expired` — empreinte d'un jeton
   * connu arrivé à échéance ; `revoked` — connu et refusé pour révocation (programmée échue comprise) ; `unknown` —
   * empreinte inconnue ; `ok` — encore valable (course : refusé entre-temps, le motif n'est pas demandé). Optionnel.
   */
  tokenDeniedReason?(token: string): 'ok' | 'expired' | 'revoked' | 'unknown';
  /** Arrêt du point : ressources propres fermées (magasin des contenus, revue MC11-K-11). */
  close?(): void;
}

/**
 * Balayage des contenus orphelins en durée réelle (arbitrage REP-20261009-2100-BALAYAGE-DUREE, lot L8) : le
 * délai de grâce entre la première observation d'un orphelin et son retrait, en millisecondes. Par défaut
 * sept jours ; réglable par `POS_SYNC_SWEEP_GRACE_HOURS` (heures entières, 1 à 8760).
 */
export const SWEEP_GRACE_DEFAULT_MS = 168 * 3_600_000;

/**
 * Délai de grâce lu dans l'environnement du processus du point : `POS_SYNC_SWEEP_GRACE_HOURS`, entier de 1 à
 * 8760 heures ; absent ou invalide : 168 h — une valeur invalide est signalée sans empêcher le démarrage.
 */
export function readSweepGraceMs(env: NodeJS.ProcessEnv = process.env, warn: (message: string) => void = (m) => process.stderr.write(`${m}\n`)): number {
  const raw = env.POS_SYNC_SWEEP_GRACE_HOURS;
  if (raw === undefined || raw.trim() === '') return SWEEP_GRACE_DEFAULT_MS;
  const hours = Number(raw);
  if (!Number.isInteger(hours) || hours < 1 || hours > 8760) {
    warn(`Réglage POS_SYNC_SWEEP_GRACE_HOURS invalide (« ${raw} » : entier entre 1 et 8760 attendu) — délai de grâce du balayage fixé à 168 heures.`);
    return SWEEP_GRACE_DEFAULT_MS;
  }
  return hours * 3_600_000;
}

/**
 * Durée de vie d'un jeton de compte émis ou renouvelé (CH-97, SEC-B-16) : **90 jours** par défaut — assez longue
 * pour n'exiger aucune action de la personne (le poste renouvelle seul au dernier quart), assez courte pour
 * borner l'usage d'un jeton volé. Réglable par `POS_SYNC_TOKEN_TTL_DAYS` (jours entiers, 1 à 3650).
 */
export const TOKEN_TTL_DEFAULT_MS = 90 * 24 * 3_600_000;

/** Délai accordé aux jetons sans échéance à compter de la pose de leur date limite (décision 1B du 2026-10-15). */
export const GRANDFATHER_GRACE_MS = 90 * 24 * 3_600_000;

/**
 * Durée de vie des jetons lue dans l'environnement du processus du point : `POS_SYNC_TOKEN_TTL_DAYS`, entier de
 * 1 à 3650 jours ; absent ou invalide : 90 jours — une valeur invalide est signalée sans empêcher le démarrage.
 */
export function readTokenTtlMs(env: NodeJS.ProcessEnv = process.env, warn: (message: string) => void = (m) => process.stderr.write(`${m}\n`)): number {
  const raw = env.POS_SYNC_TOKEN_TTL_DAYS;
  if (raw === undefined || raw.trim() === '') return TOKEN_TTL_DEFAULT_MS;
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    warn(`Réglage POS_SYNC_TOKEN_TTL_DAYS invalide (« ${raw} » : entier entre 1 et 3650 attendu) — durée de vie des jetons fixée à 90 jours.`);
    return TOKEN_TTL_DEFAULT_MS;
  }
  return days * 24 * 3_600_000;
}

/** Version courante du fichier des jetons (CH-97) : posée à chaque écriture — `expiresAt` peut y figurer. */
const TOKEN_FILE_VERSION = 2;

/** Une marque d'orphelin observée plus de cinq minutes dans le futur (horloge reculée) repart à maintenant. */
const SWEEP_CLOCK_TOLERANCE_MS = 5 * 60_000;
/** Gestes d'écriture d'un modèle de document : qui en a un (en tout ou en partie) peut déposer un contenu d'espace (DOC-2). */
const SPACE_CONTENT_WRITE_METHODS: readonly string[] = ['documents.importTemplate', 'documents.addFromLibrary', 'documents.copyTemplate', 'documents.importTemplateVersion'];

export class PointAuthority implements SyncAuthority {
  private chain: Promise<unknown> = Promise.resolve();
  readonly pointId: string;
  private readonly contents: ContentStore;
  private readonly tokensPath: string;
  /** Horloge du point : balayage des contenus et décisions d'échéance/révocation des jetons (injectable, essais). */
  private readonly now: () => number;
  private readonly sweepGraceMs: number;
  /** Durée de vie d'un jeton émis ou renouvelé (CH-97) ; grâce du jeton sortant à la rotation. */
  private readonly tokenTtlMs: number;
  private readonly rotateGraceMs: number;

  /**
   * @param app backend du point, espace d'équipe ouvert, compte d'administration choisi (sauvegardes de l'état initial)
   * @param dataDir dossier du point (hors de l'espace) : jetons par empreinte, nœuds attribués
   */
  constructor(
    private readonly app: BackendApp,
    private readonly dataDir: string,
    /** Taille visée d'une réponse de `GET /v1/ops` (réglable pour les essais). */
    private readonly pullTargetBytes: number = PULL_TARGET_BYTES,
    /**
     * Horloge et délais injectables pour les essais (défauts : horloge réelle, réglages lus) : `now` — horloge du
     * balayage et des jetons ; `graceMs` — grâce du balayage des contenus ; `tokenTtlMs` — durée de vie d'un jeton
     * (CH-97) ; `rotateGraceMs` — grâce du jeton sortant à la rotation.
     */
    opts: { now?: () => number; graceMs?: number; tokenTtlMs?: number; rotateGraceMs?: number } = {},
  ) {
    this.now = opts.now ?? (() => Date.now());
    this.sweepGraceMs = opts.graceMs ?? readSweepGraceMs();
    this.tokenTtlMs = opts.tokenTtlMs ?? readTokenTtlMs();
    this.rotateGraceMs = opts.rotateGraceMs ?? TOKEN_ROTATE_GRACE_MS;
    this.tokensPath = join(dataDir, 'jetons-des-comptes.json');
    // Identité du point, tirée au premier démarrage, gardée dans son dossier (hors de l'espace) : un déménagement du
    // dossier entier la garde (C7 (d)).
    this.contents = new ContentStore(dataDir);
    const idPath = join(dataDir, 'identite-du-point.json');
    if (existsSync(idPath)) this.pointId = (JSON.parse(readFileSync(idPath, 'utf8')) as { pointId: string }).pointId;
    else {
      this.pointId = randomUUID();
      writeFileSync(idPath, JSON.stringify({ pointId: this.pointId }), { mode: 0o600 });
    }
    // Temporaires d'état initial abandonnés (point arrêté entre fabrication et envoi, SEC-F-3) : retirés à
    // l'ouverture, au mieux — ils ne retournent jamais dans l'état servi et ne s'accumulent pas. Retraits comptés et
    // refus nommés sur la sortie d'erreur (relecture croisée du 2026-10-16 : copies des données de l'équipe, jamais
    // retirées en silence).
    try {
      let removed = 0;
      for (const name of readdirSync(dataDir)) {
        if (!name.startsWith('.etat-') || !name.endsWith('.zip')) continue;
        try {
          unlinkSync(join(dataDir, name));
          removed += 1;
        } catch (e) {
          const code = (e as NodeJS.ErrnoException | null)?.code ?? 'inconnu';
          // Fichier parti entre-temps : rien à dire.
          if (code !== 'ENOENT') console.error(`[point] Temporaire d’état initial abandonné non retiré au démarrage (${code}) : ${join(dataDir, name)} — il contient une copie des données de l’équipe ; supprimez-le.`);
        }
      }
      if (removed) console.error(`[point] ${plural(removed, 'temporaire d’état initial abandonné retiré', 'temporaires d’état initial abandonnés retirés')} au démarrage (copies des données de l’équipe jamais servies).`);
    } catch {
      /* dossier du point illisible : l'autorité ouverte lèvera plus loin */
    }
    setAuthorityJournal(app, (tx) => this.journalInReplay(tx));
    // Balayage limité au démarrage (§9.1 point 3) : contenus d'un partage arrêté ou purgé que plus rien ne désigne
    // (point arrêté entre le rejeu et le retrait, ou magasin repris d'une sauvegarde plus ancienne). Simple nettoyage :
    // une erreur est consignée sans arrêter le point (revue MC36-KP-2) ; le `410` garantit déjà que rien n'est servi,
    // nouvel essai au passage horaire (`main.ts`) ou au démarrage suivant.
    try {
      this.sweepContents();
    } catch (e) {
      console.error(`[point] Balayage des contenus impossible (${e instanceof Error ? e.message : String(e)}) : rien d’un partage arrêté n’est servi ; nouvel essai au prochain démarrage.`);
    }
    // Migration déclarée et idempotente du fichier des jetons (CH-97) : `v: 2` est posé quand le fichier existe ;
    // les jetons sans échéance (grand-père) valent jusqu'à la date limite commune `grandfatherUntil`, posée une fois à
    // 90 jours (décision 1B du 2026-10-15), plus la tolérance d'horloge. Au mieux : un
    // fichier illisible n'empêche pas le démarrage — l'échec sera rendu aux requêtes, comme avant cette version.
    try {
      this.migrateTokenFile();
    } catch {
      /* fichier absent ou illisible : la première écriture le posera */
    }
  }

  /** Une opération à la fois (rejeu, état initial, émission de jeton) : ordre total du point. */
  private exclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  private readTokens(): TokenFile {
    if (!existsSync(this.tokensPath)) return { tokens: [], nodes: [] };
    return JSON.parse(readFileSync(this.tokensPath, 'utf8')) as TokenFile;
  }

  private writeTokens(f: TokenFile): void {
    // Mode 0600 même si un temporaire préexiste, fsync avant renommage (revue zone 1 m-13, m-5).
    writePrivateFileDurable(this.tokensPath, JSON.stringify({ v: TOKEN_FILE_VERSION, ...f }, null, 2));
  }

  /**
   * Migration idempotente (CH-97) : marque `v: 2` sur un fichier existant qui ne la porte pas. Les entrées déjà
   * présentes restent sans `expiresAt` ; depuis la décision 1B du 2026-10-15, une **date limite commune** leur est
   * posée une fois (`grandfatherUntil` = premier démarrage qui en trouve encore + 90 jours) — jamais reculée ensuite.
   */
  private migrateTokenFile(): void {
    if (!existsSync(this.tokensPath)) return;
    const f = this.readTokens();
    const deadlineMissing = f.grandfatherUntil === undefined && f.tokens.some((t) => t.expiresAt === undefined && t.revokedAt === null);
    if (f.v === TOKEN_FILE_VERSION && !deadlineMissing) return;
    if (deadlineMissing) f.grandfatherUntil = new Date(this.now() + GRANDFATHER_GRACE_MS).toISOString();
    this.writeTokens(f);
  }

  private get db() {
    return this.app.requireSession().db;
  }

  private account(accountId: string): AuthorityAccount & { active: boolean } {
    const r = this.db.get<{ id: string; name: string; active: number }>('SELECT id, name, active FROM access_accounts WHERE id = ?', accountId);
    if (!r) throw new PosError('NOT_FOUND', 'Le point ne connaît pas encore ce compte (créé après son état initial) : dans « Point de synchronisation », cliquez sur « Synchroniser maintenant » depuis un poste inscrit, puis émettez de nouveau le jeton.');
    return { accountId: r.id, accountName: r.name, active: !!r.active };
  }

  /**
   * État d'un jeton à l'horloge du point `now` (CH-97) : `revoked` — révocation posée et échue (révocation
   * programmée de la grâce de rotation comprise : elle borne la vie du jeton sortant, jamais au-delà ; une valeur
   * illisible ferme, jamais elle ne rouvre) ; `expired` — échéance passée de plus que la tolérance bornée
   * (`TOKEN_CLOCK_TOLERANCE_MS`, écart poste ↔ point admis — absent ou illisible : fermeture prudente, le jeton
   * n'a plus cours ou n'en a jamais eu) ; `ok` — valable.
   */
  private tokenEntryState(t: TokenEntry, now: number, grandfatherUntil?: string): 'ok' | 'expired' | 'revoked' {
    if (t.revokedAt !== null) {
      const r = Date.parse(t.revokedAt);
      if (!Number.isFinite(r) || r <= now) return 'revoked';
    }
    // Jeton sans échéance : la date limite commune du fichier (décision 1B) en tient lieu quand elle est posée.
    const expiresAt = t.expiresAt ?? grandfatherUntil;
    if (expiresAt !== undefined) {
      const e = Date.parse(expiresAt);
      if (!Number.isFinite(e) || e + TOKEN_CLOCK_TOLERANCE_MS <= now) return 'expired';
    }
    return 'ok';
  }

  /**
   * Compte d'un jeton valable, lu dans l'espace du point à chaque requête : nom actuel du compte (M3-K-4) et état
   * actif (M3-K-3 : un compte désactivé, même synchronisé après l'émission du jeton, est refusé sur toutes les routes).
   * Compte absent de l'espace du point : aucun compte. Emission et échéance du jeton sont rendues avec le compte
   * (en-têtes d'inscription et de tirage, CH-97).
   */
  accountOfToken(token: string): AuthorityAccount | null {
    const h = Buffer.from(digest(token), 'hex');
    const now = this.now();
    const file = this.readTokens();
    for (const t of file.tokens) {
      if (this.tokenEntryState(t, now, file.grandfatherUntil) !== 'ok') continue;
      const other = Buffer.from(t.hash, 'hex');
      if (other.length === h.length && timingSafeEqual(other, h)) {
        if (t.successorOf !== undefined && t.confirmedAt === undefined) this.confirmSuccessor(t.hash, now);
        const r = this.db.get<{ name: string; active: number }>('SELECT name, active FROM access_accounts WHERE id = ?', t.accountId);
        return r ? { accountId: t.accountId, accountName: r.name, active: !!r.active, tokenIssuedAt: t.issuedAt, tokenExpiresAt: t.expiresAt ?? null } : null;
      }
    }
    return null;
  }

  /**
   * Première présentation d'un successeur de rotation : il est confirmé, son prédécesseur reçoit la révocation bornée
   * par la grâce (requêtes en vol absorbées) et tout autre successeur jamais employé de ce prédécesseur est révoqué
   * aussitôt (un seul jeton par compte, décision « mono-poste »). Écriture synchrone, comme toutes celles du fichier.
   */
  private confirmSuccessor(hash: string, nowMs: number): void {
    const f = this.readTokens();
    const entry = f.tokens.find((t) => t.hash === hash);
    if (!entry || entry.successorOf === undefined || entry.confirmedAt !== undefined) return;
    entry.confirmedAt = new Date(nowMs).toISOString();
    const graceEnd = nowMs + this.rotateGraceMs;
    for (const t of f.tokens) {
      if (t.hash === entry.successorOf) {
        if (t.revokedAt === null || !(Date.parse(t.revokedAt) <= graceEnd)) t.revokedAt = new Date(graceEnd).toISOString();
      } else if (t !== entry && t.successorOf === entry.successorOf && t.confirmedAt === undefined && t.revokedAt === null) {
        t.revokedAt = new Date(nowMs).toISOString();
      }
    }
    this.writeTokens(f);
  }

  /**
   * Motif du refus d'un jeton par `accountOfToken` (en-tête `x-pos-reason`, CH-97) : la comparaison de l'empreinte
   * est la même que l'identification — `expired` pour un jeton connu arrivé à échéance, `revoked` pour un jeton
   * connu refusé par révocation (programmée échue comprise), `unknown` pour une empreinte inconnue, `ok` pour un
   * jeton encore valable (le motif n'est demandé que pour un refus).
   */
  tokenDeniedReason(token: string): 'ok' | 'expired' | 'revoked' | 'unknown' {
    const h = Buffer.from(digest(token), 'hex');
    const now = this.now();
    const file = this.readTokens();
    for (const t of file.tokens) {
      const other = Buffer.from(t.hash, 'hex');
      if (other.length !== h.length || !timingSafeEqual(other, h)) continue;
      return this.tokenEntryState(t, now, file.grandfatherUntil);
    }
    return 'unknown';
  }

  /** Dernier événement de contenu de l'espace du point (hors événements propres au poste). */
  private lastContentEventId(): string | null {
    const kinds = new Set(stationDataOf(this.app.modules).eventKinds);
    for (const e of this.db.all<{ id: string; action: string; entity_kind: string }>('SELECT id, action, entity_kind FROM events ORDER BY seq DESC LIMIT 500')) {
      if (!isStationHistory(e, kinds)) return e.id;
    }
    return null;
  }

  private lastSeq(): number {
    return this.db.get<{ n: number | null }>(`SELECT MAX(seq) AS n FROM sync_authority_log WHERE status = 'applied'`)?.n ?? 0;
  }

  register(account: AuthorityAccount, body: unknown = {}): Promise<RegisterResponse> {
    return this.exclusive(() => {
      const req = registerRequestSchema.parse(body ?? {});
      const a = this.account(account.accountId);
      if (!a.active) throw new PosError('FORBIDDEN', 'Compte désactivé : inscription refusée.');
      // Compte choisi sur le poste ≠ titulaire du jeton : refus avant toute attribution de nœud (LK4-8).
      if (req.expectedAccountId && req.expectedAccountId !== a.accountId) {
        const other = this.db.get<{ name: string }>('SELECT name FROM access_accounts WHERE id = ?', req.expectedAccountId)?.name ?? 'inconnu du point';
        throw new PosError('FORBIDDEN', `Le jeton de ce poste appartient au compte « ${a.accountName} » ; le compte choisi sur ce poste est « ${other} » : seul le titulaire du jeton inscrit ce poste. Choisissez ce compte, ou saisissez votre propre jeton.`);
      }
      const f = this.readTokens();
      // Plafond de nœuds par compte (SEC-F-2) : un poste par appareil plus marge — au-delà l'inscription est
      // refusée lisiblement plutôt que de laisser grossir le fichier des jetons sans borne. Un nœud détaché
      // (`leave`) ne compte plus : la place libérée sert une nouvelle inscription.
      const registered = f.nodes.filter((n) => n.accountId === a.accountId).length;
      if (registered >= MAX_NODES_PER_ACCOUNT) {
        throw new PosError('FORBIDDEN', `Ce compte a déjà ${MAX_NODES_PER_ACCOUNT} postes inscrits auprès du point (un poste par appareil, marge comprise) : inscription refusée. Détachez un ancien poste (sortie du poste) ou faites retirer les inscriptions abandonnées avant d’en inscrire un nouveau.`);
      }
      const node = newId();
      f.nodes.push({ node, accountId: a.accountId, registeredAt: new Date().toISOString() });
      this.writeTokens(f);
      // Portée servie à ce nœud (protocole 2, §B.1) : le dernier état initial servi au compte si la jonction vient de
      // l'enregistrer (`snap_scope:<compte>`), la portée complète sinon (inscription de l'espace d'origine, qui tient
      // tout). Le tirage v2 la compare à la portée courante (`scopeChanged`) ; un réalignement la réécrira (L2-c).
      const snap = this.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `snap_scope:${a.accountId}`);
      // Consommée à l'inscription : une portée de jonction n'est jamais réattribuée à un nœud inscrit plus tard sans
      // nouvel état initial (il aurait la portée complète de l'espace dont il vient, pas celle d'une ancienne copie).
      if (snap) this.db.run(`DELETE FROM sync_state WHERE key = ?`, `snap_scope:${a.accountId}`);
      let projects: string[] | null = null;
      // Extrémités posées dans l'état servi à la jonction (lot L5-2) : notées servies à ce nœud dès l'inscription —
      // jamais re-servies au premier tirage, et un retrait ultérieur est connu (mémoire liée au compte).
      let snapEnds: { linkId: string; fingerprint: string }[] = [];
      if (snap) {
        try {
          const v = JSON.parse(snap.value) as { projects?: unknown; linkEnds?: unknown };
          if (Array.isArray(v.projects) && v.projects.every((p) => typeof p === 'string')) projects = v.projects as string[];
          if (Array.isArray(v.linkEnds)) {
            for (const e of v.linkEnds as unknown[]) {
              const o = e as { linkId?: unknown; fingerprint?: unknown } | null;
              if (o && typeof o.linkId === 'string' && typeof o.fingerprint === 'string') snapEnds.push({ linkId: o.linkId, fingerprint: o.fingerprint });
            }
          }
        } catch {
          /* valeur inattendue : portée complète ci-dessous */
        }
      }
      this.writeServedScope(node, { accountId: a.accountId, projects: projects ?? this.allProjectIds() });
      this.writeLinkEndMemory(node, a.accountId, new Map(snapEnds.map((e) => [e.linkId, e.fingerprint])));
      return { node, seq: this.lastSeq(), accountId: a.accountId, accountName: a.accountName, lastEventId: this.lastContentEventId(), replicated: replicatedFingerprints(this.db, this.app.modules), pointId: this.pointId };
    });
  }

  /**
   * État initial d'un poste : archive de sauvegarde de l'espace du point (mêmes contrôles que `backup.restore`).
   * `reduced` (R-48, ADR-K11 v4 §B.1 ; lot L1) : l'état est réduit à la portée du compte du jeton — la sauvegarde
   * complète est restaurée dans une copie de préparation jamais ouverte, les données propres au poste retirées
   * (contexte `initial-state`, comme le point à son premier démarrage), les lignes hors de la portée du compte
   * retirées (`reduceToScope`), puis l'archive refaite par les mêmes contrôles que `backup.create`. Le point garde
   * toujours toutes les lignes ; un échec ne sert rien (le demandeur peut reprendre l'état complet, comportement
   * d'avant cette option). Tirage par compte (`pull`) : même portée, fait ici ; réalignement réduit : lot L2.
   */
  snapshot(account: AuthorityAccount, opts?: { reduced?: boolean; node?: string }): Promise<SnapshotFile> {
    return this.exclusive(async () => {
      const seq = this.lastSeq();
      // Temporaire du dossier du point (SEC-F-3 : fichier servi en flux, jamais un tampon en mémoire) ; retiré par
      // le serveur après envoi, ou ici-même si la fabrication échoue — rien n'est laissé dans le dossier du point.
      const file = join(this.dataDir, `.etat-${newId()}.zip`);
      try {
        // Nœud déclaré par le poste et attribué à ce compte (réalignement L2-c) : la portée servie est réécrite
        // directement pour lui ; à la jonction (sans nœud) elle attend l'inscription (`snap_scope:<compte>`).
        const node = typeof opts?.node === 'string' && this.readTokens().nodes.some((n) => n.node === opts.node && n.accountId === account.accountId) ? opts.node : null;
        // Portée réellement lue par le compte du jeton (mêmes règles que `pull`) : l'état complet n'est servi
        // qu'à un compte qui lit entièrement **tous** les projets — le drapeau `?reduced` ne lève jamais une
        // réduction (audit 2026-10-09 : sans lui, un compte à portée partielle recevait l'archive complète).
        const readable = this.readableProjectsOf(account);
        if (!opts?.reduced && readable.size === this.allProjectIds().length && !this.versionFilesAbsent()) {
          await this.app.call('backup.create', { destination: file });
          this.noteServedSnapshot(account, this.allProjectIds(), node, []);
          return { file, size: statSync(file).size, seq };
        }
        const workDir = mkdtempSync(join(tmpdir(), 'pos-point-etat-'));
        try {
          const full = join(workDir, 'etat-complet.zip');
          await this.app.call('backup.create', { destination: full });
          const reduced = await this.reducedArchive(full, workDir, file, account, readable);
          // Portée de l'état réellement servi, enregistrée seulement après sa fabrication (un échec ne sert
          // rien) ; les extrémités posées dedans sont notées servies au nœud (L5-2 : jamais re-servies ni
          // retirées à tort).
          this.noteServedSnapshot(account, [...readable].sort(), node, reduced.linkEnds);
          return { file, size: statSync(file).size, seq, ...(opts?.reduced || readable.size !== this.allProjectIds().length ? { reduced: true } : {}) };
        } finally {
          // Retrait sans `rmSync` (audit B3) : sous Windows, le point lancé par Electron en mode Node (`rmSync` lié à
          // libc++) refuse un fichier en lecture seule, or `workDir/espace` est une restauration complète dont les
          // contenus sont en 0o400 — l'état réduit, pourtant fabriqué, était jeté. `removeWorkDirectory` ne lève jamais :
          // le résultat (ou l'erreur d'origine) garde la priorité ; un échec est consigné, dossier nommé (il contient une
          // copie des données de l'équipe ; il n'est jamais servi).
          const removal = await removeWorkDirectory(workDir);
          if (!removal.removed) console.error(`[point] Dossier de travail de l’état réduit non retiré (${removal.code}) : ${workDir} — il contient une copie des données de l’équipe ; supprimez-le.`);
        }
      } catch (e) {
        try {
          unlinkSync(file);
        } catch {
          /* archive jamais écrite ou déjà retirée */
        }
        throw e;
      }
    });
  }

  /**
   * Projets lus par le compte au moment de la demande (mêmes règles d'accès que l'API : `accountReadsProject` du
   * module `access`) — la même vue sert l'état réduit (`snapshot?reduced=1`) et le tirage filtré (`pull`, lot L1).
   */
  private readableProjectsOf(account: AuthorityAccount): ReadonlySet<string> {
    const access = accessService(this.app.requireSession());
    return new Set(
      this.db
        .all<{ id: string }>('SELECT id FROM projects')
        .map((r) => r.id)
        .filter((id) => access.accountReadsProject(account.accountId, id)),
    );
  }

  /**
   * Historique du point servi au compte du jeton (`GET /v1/history`, REP-20261009-2230 §2) : les événements du
   * projet (et de l'objet, si demandé) filtrés **pour le compte** par la même règle que `filterResult` du poste —
   * événement par événement, jamais un projet entier servi à une permission partielle. Plafond 500 autorisés par
   * page (§2) ; au-delà, `before` reprend la suite : `nextBefore` rend le dernier seq **brut** balayé quand la
   * page est pleine et que des événements peuvent suivre (CH-56 — repartir du dernier événement autorisé rendu
   * doublerait la page : des événements masqués peuvent le suivre). Lecture seule, jamais enregistrée côté poste
   * (le poste la reçoit, la montre, ne la range pas — §2).
   */
  async history(account: AuthorityAccount, params: { projectId?: string; entityId?: string; limit?: number; before?: number }): Promise<{ events: HistoryEvent[]; fetchedAt: string; nextBefore?: number }> {
    const session = this.app.requireSession();
    const access = accessService(session);
    const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 200)), 500);
    // « Le point lit son historique puis le filtre » (§2) : la borne s'applique aux événements **autorisés** —
    // lire `limit` lignes puis filtrer rendrait moins de `limit` événements pourtant lisibles. Pages de 500 en
    // `beforeSeq` descendant jusqu'à `limit` autorisés ou épuisement de l'historique.
    const events: HistoryEvent[] = [];
    let beforeSeq: number | undefined = params.before;
    let nextBefore: number | undefined;
    for (;;) {
      const batch = session.history.list({ projectId: params.projectId, entityId: params.entityId, limit: 500, beforeSeq });
      if (!batch.length) break;
      events.push(...access.filterHistoryForAccount(account.accountId, batch));
      if (events.length >= limit || batch.length < 500) {
        // Page pleine d'événements autorisés et le lot brut était plein : des événements peuvent suivre —
        // le curseur reprend au dernier seq **brut** balayé (lot entièrement consommé).
        if (events.length >= limit && batch.length === 500) nextBefore = batch[batch.length - 1]!.seq;
        break;
      }
      beforeSeq = batch[batch.length - 1]!.seq;
    }
    const out: { events: HistoryEvent[]; fetchedAt: string; nextBefore?: number } = { events: events.slice(0, limit), fetchedAt: new Date().toISOString() };
    if (nextBefore !== undefined) out.nextBefore = nextBefore;
    return out;
  }

  /**
   * Des versions de documents répliquées n'ont pas leur fichier dans l'espace du point (DOC-1d : leurs contenus sont dans son
   * magasin, `contenus-du-point/`) : un état servi tel quel, sans fichier, ne pourrait pas être restauré par le poste.
   */
  private versionFilesAbsent(): boolean {
    const s = this.app.requireSession();
    // Versions de documents et, depuis DOC-2, versions de modèles (contenus d'espace) : leurs fichiers sont au magasin du point.
    return ['document_versions', 'document_template_versions'].some((table) => s.db.all<{ relative_path: string }>(`SELECT relative_path FROM ${table}`).some((r) => !existsSync(join(s.info.directory, ...r.relative_path.split('/')))));
  }

  /**
   * Fichiers des versions de documents rendus par le magasin du point dans l'espace de travail de l'état à servir (DOC-1d) :
   * seules les lignes **restées dans la portée du compte** (après `reduceToScope`) reçoivent leur fichier, pris au magasin
   * sous le projet de la ligne — jamais un contenu d'un projet que le compte ne lit pas. Un contenu absent du magasin (version
   * « sans contenu » au-delà de 128 Mio, ou perdu) n'est pas inventé : la ligne reste sans fichier, ce que le contrôle de
   * l'archive tolère pour la première et refuse pour le reste. Taille et empreinte sont revérifiées par `createArchive`.
   */
  private placeVersionFiles(prep: string): void {
    const db = new SqliteDb(workspacePaths(prep).db);
    let versions: { relative_path: string; sha256: string; project_id: string | null }[];
    try {
      versions = db.all('SELECT relative_path, sha256, project_id FROM document_versions');
    } finally {
      db.close();
    }
    for (const v of versions) {
      const segments = v.relative_path.split('/');
      if (v.project_id === null || !v.relative_path.startsWith('files/documents/') || segments.some((x) => !x || x === '.' || x === '..' || x.includes('\\') || x.includes('\0'))) continue;
      const target = join(prep, ...segments);
      if (existsSync(target)) continue;
      const stored = this.contents.get(v.sha256, v.project_id);
      if (!stored) continue;
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(stored.file, target);
    }
    // Versions de modèles (DOC-2) : portée espace, donc remises à tout compte ; fichier pris au magasin des contenus d'espace
    // (jamais sous un projet). Absent du magasin (au-delà de 128 Mio, ou perdu) : la ligne reste sans fichier, comme ci-dessus.
    const templates = new SqliteDb(workspacePaths(prep).db);
    let files: { relative_path: string; sha256: string }[];
    try {
      files = templates.all('SELECT relative_path, sha256 FROM document_template_versions');
    } finally {
      templates.close();
    }
    for (const v of files) {
      const segments = v.relative_path.split('/');
      if (!v.relative_path.startsWith('files/documents/') || segments.some((x) => !x || x === '.' || x === '..' || x.includes('\\') || x.includes('\0'))) continue;
      const target = join(prep, ...segments);
      if (existsSync(target)) continue;
      const stored = this.contents.get(v.sha256, null);
      if (!stored) continue;
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(stored.file, target);
    }
  }

  /**
   * Archive réduite à la portée du compte (R-48, lot L1) : la copie réduite n'existe que dans le dossier de
   * travail. `linkEnds` du résultat (lot L5-2) : extrémités de remplacement posées dans l'état, avec l'empreinte
   * du document `link-end` servi — semence de la mémoire de remise du nœud.
   */
  private async reducedArchive(source: string, workDir: string, destination: string, account: AuthorityAccount, readableProjects: ReadonlySet<string>): Promise<{ linkEnds: { linkId: string; fingerprint: string }[] }> {
    const session = this.app.requireSession();
    const prep = join(workDir, 'espace');
    await this.app.call('backup.restore', { path: source, directory: prep });
    await removeStationData(prep, this.app.modules, 'initial-state');
    const removal = await reduceToScope(prep, this.app.modules, { accountId: account.accountId, readableProjects }, (itemId) => linkEndOf(this.app.modules, session, itemId));
    this.placeVersionFiles(prep);
    // « Origine seule » (jonction absente ou nulle, MC86-K-1) : gardées au point, jamais remises — relevées ici.
    if (removal.originOnly.length) {
      const shown = removal.originOnly.slice(0, 5).map((x) => `${x.table}/${String(x.rowId)}`).join(', ');
      console.error(`[point] État réduit : ${plural(removal.originOnly.length, 'ligne « origine seule » non remise', 'lignes « origine seule » non remises')} (jonction absente) : ${shown}`);
    }
    const db = new SqliteDb(workspacePaths(prep).db);
    try {
      await createArchive({ db, directory: prep, destination, appVersion: session.appVersion, createdBy: session.actor, reason: 'manual' });
    } finally {
      db.close();
    }
    return { linkEnds: removal.linkEnds };
  }

  push(account: AuthorityAccount, body: unknown, gone?: AbortSignal): Promise<PushResponse> {
    return this.exclusive(async () => {
      const req = pushRequestSchema.parse(body);
      const port = syncCapturePort(this.app);
      if (!port) throw new PosError('INTERNAL', 'Rejeu indisponible sur le point.');
      const results: PushOutcome[] = [];
      let held = false;
      // Écritures concurrentes des autres nœuds (T6) : lues une fois pour tout l'envoi, à la première opération qui en a besoin.
      const concurrency = new ConcurrencyIndex(this.db, req.node);
      for (const op of req.ops as SyncOperation[]) {
        // Main rendue à la boucle d'événements avant chaque opération (recette Windows, sync-relance-lk3 L20). Le rejeu est
        // synchrone (node:sqlite) et `port.replay` se résout par micro-tâches : sans cette attente, un lot passait d'un
        // bloc, aucun événement réseau n'était lu avant sa fin. Ainsi (a) le départ du poste est vu entre deux opérations
        // et arrête le lot ; (b) les requêtes qui ne passent pas par `exclusive` (santé, identité, tirage, historique) sont
        // servies pendant un long lot. Aucun autre envoi ne s'intercale (`exclusive` inchangé) ; le tirage (copies servies,
        // portée servie, opérations retenues) et le balayage horaire des contenus, hors `exclusive`, peuvent en revanche
        // écrire entre deux opérations d'un même lot, comme entre deux lots plus petits (découpage admis par le protocole) :
        // un lecteur voit l'état validé après une opération.
        await yieldToEventLoop();
        if (gone?.aborted) {
          // Poste parti (connexion fermée avant la réponse, son délai dépassé) : plus personne n'attend ce lot. Arrêt entre
          // deux opérations, jamais au milieu d'une : celles déjà traitées sont au journal du point (rendues en doublons au
          // renvoi, jamais rejouées), les suivantes n'y ont aucune trace et repartent au renvoi.
          console.error(`[point] Envoi abandonné par le poste avant la réponse : ${plural(results.length, 'opération traitée', 'opérations traitées')} sur ${req.ops.length}, les suivantes seront renvoyées.`);
          throw new PosError('INTERNAL', `Envoi abandonné par le poste avant la réponse : ${plural(results.length, 'opération traitée', 'opérations traitées')} sur ${req.ops.length}, nouvel essai possible.`);
        }
        // Idempotence (revue P31-10) : une opération déjà reçue n'est jamais rejouée ; son résultat d'origine est rendu.
        const seen = this.logRow(op.id);
        if (seen) {
          // Réponse d'un refus perdue puis renvoi (revue MC40-K-1) : contenu redéposé avant le renvoi, retiré de même,
          // d'après l'opération gardée au journal du point (jamais d'après les paramètres renvoyés).
          if (seen.status === 'refused') {
            const original = this.loggedOp(op.id);
            if (original) this.removeRefusedPublication(original.method, original.params);
          }
          results.push({
            id: op.id,
            status: 'duplicate',
            seq: seen.status === 'applied' ? seen.seq : null,
            original: seen.status,
            ...refsField(seen.refs),
            ...(seen.status === 'refused' ? { code: seen.code ?? 'CONFLICT', message: seen.message ?? 'Refusée.', ...(seen.conflict ? { conflict: JSON.parse(seen.conflict) as ConflictDetail } : {}) } : {}),
          });
          continue;
        }
        let stored = JSON.stringify({ ...op, accountName: account.accountName });
        let refused: { code: string; message: string } | null = this.refusal(account, req.node, op);
        let conflict: ConflictDetail | null = null;
        // Heure en avance sur le point (horloge du poste) : réponse transitoire, sans trace au point (revue LK3-2).
        // L'ordre du poste est gardé : les opérations suivantes du lot attendent aussi (une modification ne passe jamais
        // avant la création qu'elle suppose).
        const ahead = refused ? 0 : Date.parse(op.at) - Date.now();
        if (held || ahead > MAX_FUTURE_MS) {
          results.push(
            held
              ? { id: op.id, status: 'retry', code: 'CLOCK', message: 'Non traitée : une opération précédente de ce poste attend (heure en avance sur le point).' }
              : { id: op.id, status: 'retry', code: 'CLOCK', message: `Heure de l’opération en avance de ${Math.round(ahead / 60_000)} min sur l’heure du point : non traitée, gardée « à envoyer » sur le poste. Corrigez l’horloge du poste.` },
          );
          held = true;
          continue;
        }
        // Conflits (C4, ADR-K9) : analyse de l'objet visé avant le rejeu ; fusion automatique (opération réduite aux clés
        // changées, rejouée sur la révision actuelle et distribuée ainsi) ou conflit présenté, rien d'appliqué.
        let params = op.params;
        let note: string | null = null;
        if (!refused) {
          const a = this.analyze(op, req.node);
          if (a.kind === 'conflict') {
            conflict = a.detail;
            refused = { code: 'CONFLICT', message: conflictMessage(a.detail) };
          } else {
            params = a.params;
            if (a.merged) note = 'Fusion automatique : modifications de clés différentes appliquées sur l’état actuel.';
            if (params !== op.params) stored = JSON.stringify({ ...op, params, accountName: account.accountName });
          }
        }
        if (!refused) {
          // Journal du point écrit dans la transaction du rejeu (M3-K-2) : l'objet et sa ligne existent ensemble ou pas.
          const entry: PendingReplay = { node: req.node, stored, createdIds: op.createdIds, note, op, conflict: null, superseded: null, index: concurrency };
          this.pending.set(op.id, entry);
          try {
            // Nom de l'auteur imposé par le point : celui du compte du jeton dans l'espace du point (M3-K-4).
            // Source du rejeu (K14L-4, MC34-M-3) : au point, contrôles de l'origine refaits ici (échéance à l'heure du point).
            const r = await port.replay({ id: op.id, method: op.method, params, createdIds: op.createdIds, accountId: account.accountId, accountName: account.accountName, at: op.at, source: 'point' });
            if (entry.conflict) {
              // Écriture concurrente d'une entité qui n'est pas un objet (T6), constatée dans la transaction du rejeu
              // (`journalInReplay`) : transaction annulée, conflit présenté au poste de l'auteur, rien d'appliqué au point.
              // Refus tenu même si le gestionnaire avait rattrapé l'erreur : jamais une opération distribuée sans effet ici.
              conflict = entry.conflict;
              refused = { code: 'CONFLICT', message: conflictMessage(entry.conflict) };
            } else if (entry.superseded) {
              // Écriture égale à la valeur du point, concurrente d'une écriture d'un autre poste sur la même entité (T6,
              // sondes S3, S8, Z3 et Z3b) : refusée sans conflit (rien d'écrasé, même valeur partout), même règle de refus tenu.
              refused = { code: 'CONFLICT', message: entry.superseded };
            } else if (!r.ok) {
              refused = { code: r.error.code, message: r.error.message };
              const dependent = this.dependentRefusal(req.node, op, r.error.code);
              if (dependent) ({ refused, conflict } = dependent);
              else {
                // Décision d'une proposition **réellement** déjà prise au point (refus `CONFLICT`) : message des faits
                // (MC15-K-5) ; tout autre refus (droit retiré, transition bloquée…) garde son code et son message (MC16-K-1).
                const decided = this.decidedProposalConflict(op, r.error.code);
                if (decided) {
                  conflict = decided.conflict;
                  // Message reformulé seulement pour une décision réellement prise au point ; une proposition périmée
                  // encore en attente garde son message (MC16-K-1), son effet est présenté (MC17-K-2).
                  if (decided.decided) refused = { code: 'CONFLICT', message: decisionRefusalMessage(decided.conflict) };
                } else conflict = this.conflictOfRefusal(op, r.error.code);
              }
            }
          } finally {
            this.pending.delete(op.id);
          }
          // Erreur interne du rejeu (panne passagère) : jamais un refus définitif ; aucune trace, réponse 500, nouvel essai
          // possible (revue LK3-8). Les opérations précédentes du lot restent appliquées (doublons au nouvel essai).
          if (refused?.code === 'INTERNAL' && !this.logRow(op.id)) {
            throw new PosError('INTERNAL', `Erreur interne du point au rejeu d’une opération : rien n’est enregistré, nouvel essai possible (${refused.message}).`);
          }
        }
        let row = this.logRow(op.id);
        if (!row) {
          // Aucune transaction validée (refus, ou opération sans écriture) : ligne écrite ici, sans objet à perdre.
          // Issue mémorisée, conflit compris, et rendue à l'identique à une reprise (revue MC10-K-3).
          this.db.run(
            'INSERT INTO sync_authority_log (id, node, op, status, code, message, received_at, refs, conflict) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)',
            op.id,
            req.node,
            stored,
            refused ? 'refused' : 'applied',
            refused?.code ?? null,
            refused?.message ?? note,
            new Date().toISOString(),
            conflict ? JSON.stringify(conflict) : null,
          );
          row = this.logRow(op.id)!;
        }
        if (row.status === 'refused') this.removeRefusedPublication(op.method, op.params);
        // Arrêt ou purge d'un partage appliqué (§9.1 point 3) : contenu retiré du point si plus rien ne le désigne.
        if (row.status === 'applied') {
          const key = shareKeyOfStopOrPurge(this.db, this.app.modules, op.method, params);
          if (key) this.removeIfUnreferenced(key);
        }
        // Une transaction validée puis un refus à la fin (rejeu divergent) : l'objet existe au point, l'opération est
        // distribuée ; le refus reste lisible dans le journal du point.
        results.push(
          row.status === 'applied'
            ? { id: op.id, status: 'applied', seq: row.seq, ...refsField(row.refs) }
            : { id: op.id, status: 'refused', code: row.code ?? 'CONFLICT', message: row.message ?? 'Refusée.', ...(conflict ? { conflict } : {}) },
        );
      }
      return { results, pointTime: new Date().toISOString() };
    });
  }

  private readonly pending = new Map<string, PendingReplay>();

  /** Analyse de conflit d'une opération sur un objet du noyau (C4, ADR-K9). */
  private analyze(op: SyncOperation, node: string): UpdateAnalysis {
    // Proposition de modification ou de transition (revue MC13-K-1) : même référence causale que les écritures directes.
    // Aucune opération d'un autre nœud sur l'objet depuis la base du poste : `baseRev` (révision locale, qui peut différer
    // de celle du point après un refus ou un arbitrage) est réécrite à la révision du point ; sinon, rejouée telle quelle
    // (révision dépassée : refus, présenté au poste).
    if (op.method === 'proposals.create') {
      const q = op.params as { kind?: unknown; itemId?: unknown; baseRev?: unknown } | null;
      if (q && (q.kind === 'update' || q.kind === 'transition') && typeof q.itemId === 'string' && typeof q.baseRev === 'number' && typeof op.baseSeq === 'number') {
        const row = this.db.get<{ rev: number; deleted_at: string | null }>('SELECT rev, deleted_at FROM items WHERE id = ?', q.itemId);
        if (row && !row.deleted_at && row.rev !== q.baseRev && !this.concurrent(op.baseSeq, node, q.itemId)) {
          return { kind: 'apply', params: { ...(op.params as Record<string, unknown>), baseRev: row.rev }, merged: false };
        }
      }
      return { kind: 'apply', params: op.params as Record<string, unknown>, merged: false };
    }
    const p = op.params as { id?: unknown; rev?: unknown } | null;
    const kinds = ['items.update', 'items.transition', 'items.delete', 'items.restore'];
    if (!kinds.includes(op.method) || !p || typeof p.id !== 'string' || typeof p.rev !== 'number') return { kind: 'apply', params: op.params as Record<string, unknown>, merged: false };
    const row = this.db.get<{ rev: number; title: string; phase: string | null; state: string; fields: string; deleted_at: string | null; project_id: string }>(
      'SELECT rev, title, phase, state, fields, deleted_at, project_id FROM items WHERE id = ?',
      p.id,
    );
    if (!row) return { kind: 'apply', params: op.params as Record<string, unknown>, merged: false };
    const item: ItemSnapshot = { rev: row.rev, title: row.title, phase: row.phase, state: row.state, fields: JSON.parse(row.fields) as Record<string, unknown>, deleted: !!row.deleted_at, projectId: row.project_id };
    // Base causale (C4) : concurrente si une opération d'un autre nœud sur cet objet a été appliquée après la base.
    const concurrent = typeof op.baseSeq === 'number' ? this.concurrent(op.baseSeq, node, p.id) : undefined;
    if (op.method === 'items.update') return analyzeUpdate(op.params as Parameters<typeof analyzeUpdate>[0], op.changes, item, concurrent);
    if (op.method === 'items.transition') return analyzeTransition(op.params as Parameters<typeof analyzeTransition>[0], op.changes, item, concurrent);
    if (op.method === 'items.restore') return { kind: 'apply', params: { ...(op.params as object), rev: item.rev }, merged: false };
    return analyzeDelete(op.params as Parameters<typeof analyzeDelete>[0], item, concurrent);
  }

  /** Vrai si une opération d'un autre nœud touchant l'objet a été appliquée après la base causale `baseSeq` du poste. */
  private concurrent(baseSeq: number, node: string, entityId: string): boolean {
    return !!this.db.get(
      `SELECT 1 AS x FROM sync_authority_log
       WHERE status = 'applied' AND seq > ? AND node <> ?
         AND (json_extract(op, '$.params.id') = ? OR EXISTS (SELECT 1 FROM json_each(COALESCE(entities, '[]')) WHERE value = ?))
       LIMIT 1`,
      baseSeq,
      node,
      entityId,
      entityId,
    );
  }

  /**
   * Écritures concurrentes d'une **entité répliquée qui n'est pas un objet** (tranche T6 : capacités de la finance et du
   * portefeuille, et toute entité dont l'historique porte ses changements : date d'un jalon, rôle de projet…), dans la
   * transaction du rejeu au point. Pour chaque entité notifiée par la transaction (genre autre que `item`, jamais créée
   * par l'opération) dont l'événement écrit par ce rejeu porte des changements par clé : opérations **d'autres nœuds**
   * appliquées sur elle après la base causale du poste (`baseSeq`, colonne `entities` du journal) et clés qu'elles ont
   * écrites ; valeurs du point (« avant » et « après » de l'événement de ce rejeu) contre celles de l'auteur (ses
   * `changes`) — règle pure `analyzeEntityWrite` : clé changée et écrite par une opération concurrente (règle 1 ; clés
   * d'une opération concurrente inconnues : jamais tenues pour écrites, comme avant T6, sonde S7), ou valeur relue dans
   * le contexte (clé qui n'est pas un paramètre de l'opération) partie de la même valeur mais écrite par ce rejeu
   * autrement que par l'auteur (règle 2, relecture du tour 2, défaut R7 : unité d'une capacité relue dans une méthode du
   * projet migrée sur un autre poste entre-temps — jamais une capacité réinterprétée en silence ; jamais le texte rendu
   * d'un paramètre, sondes S4 et S6). Les objets du noyau et les propositions gardent leur analyse propre (`analyze`, module des
   * propositions). Sans `baseSeq` (opération d'une version qui ne la portait pas) : aucune analyse, comportement
   * inchangé. Événement sans changements par clé (réunions, par exemple) : rien de comparable, comportement inchangé
   * (limite écrite, audit de la tranche T6). Écriture sans événement (capacité réécrite à l'identique, déclarée par
   * `noteUnrecordedWrite`) : jugée par `supersededEqualWrite`, jamais ici.
   *
   * Limites du mécanisme générique, écrites (relecture du tour 2) :
   * - il tient les changements par clé de l'événement pour la description complète de l'écriture : une colonne écrite
   *   mais absente de ces changements (compte associé à un rôle de projet, sonde R4 ; heure et auteur de la dernière
   *   modification ; colonne JSON réécrite entière quand deux postes y changent deux clés différentes — même contenu,
   *   clés dans un autre ordre selon l'ordre des rejeux, sonde RV1) lui
   *   échappe — deux postes peuvent y diverger sans conflit (correctif dans chaque module, `analyzeEntityWrite`) ;
   * - chaque entité notifiée est analysée et la première en conflit décide, mais aucune méthode captée d'aujourd'hui
   *   n'écrit plus d'une entité qui n'est pas un objet dans une même transaction (mutation MU12, non détectable par un
   *   essai de bout en bout aujourd'hui) ;
   * - seule la première transaction validée de l'opération est analysée (`journalInReplay`) : une écriture d'entité faite
   *   dans une transaction suivante n'est pas vue (aucune méthode du périmètre n'en fait).
   * Coût : lignes concurrentes lues une fois par envoi (`ConcurrencyIndex`, colonnes réduites), jamais une lecture du
   * journal par opération.
   */
  private entityWriteConflict(tx: CaptureTransaction, p: PendingReplay): ConflictDetail | null {
    // Entrée de rejeu sans l'opération reçue (forme antérieure, posée par un appelant qui ne la fournit pas) : rien à
    // analyser, comportement inchangé.
    const op = p.op as SyncOperation | undefined;
    if (!op || typeof op.baseSeq !== 'number' || op.method.startsWith('items.') || op.method.startsWith('proposals.')) return null;
    const created = new Set(tx.createdIds);
    const notified = new Map<string, { kind: string; actions: Set<string> }>();
    for (const n of tx.notices) {
      if (n.entityKind === 'item' || created.has(n.entityId)) continue;
      const e = notified.get(n.entityId) ?? { kind: n.entityKind, actions: new Set<string>() };
      e.actions.add(n.action);
      notified.set(n.entityId, e);
    }
    if (!notified.size) return null;
    // Index de l'envoi (posé par `push`) ; à défaut (appelant qui ne le fournit pas), un index propre à cette opération.
    const index = p.index ?? new ConcurrencyIndex(tx.session.db, p.node);
    // Changements lus par l'auteur : ceux de son unique entité notifiée (règle de capture `changesOf`), donc valables
    // pour la première transaction qui ne notifie qu'elle, ou pour l'objet visé par `params.id`.
    const targetId = (op.params as { id?: unknown } | null)?.id;
    const distinct = new Set(tx.notices.map((n) => n.entityId));
    const authorFor = (entityId: string) => (Array.isArray(op.changes) && (targetId === entityId || (tx.txIndex === 0 && distinct.size === 1)) ? op.changes : undefined);
    for (const [entityId, e] of notified) {
      const { changes: point, projectId } = entityChangesInTx(tx.session.db, entityId, e.actions);
      if (!point.length) continue;
      const concurrent = index.rowsFor(entityId, op.baseSeq).map((r) => concurrentKeys(r, entityId));
      // Paramètres de l'opération : leurs clés ne relèvent jamais de la règle 2 (valeurs saisies, éventuellement rendues
      // d'après d'autres données ; relecture du second tour, sondes S4 et S6).
      const fields = analyzeEntityWrite({ point, author: authorFor(entityId), concurrent, params: op.params });
      if (fields) return { kind: 'same-field', entityKind: e.kind.slice(0, 40), entityId: boundedEntityId(entityId), projectId, fields };
    }
    return null;
  }

  /**
   * Écriture **égale** à la valeur du point (écriture sans événement déclarée par le module, `noteUnrecordedWrite` :
   * capacité dont le rejeu au point ne change rien), dans la transaction du rejeu au point — relectures du second tour
   * (sondes S3, S8) et du troisième tour (sondes Z3, Z3b ; défaut C10). Si une opération **d'un autre nœud** a écrit sur
   * la même entité depuis la base causale de l'auteur, quelle qu'en soit la valeur, l'écriture est refusée **sans
   * conflit** : la valeur est la même partout et rien n'est écrasé. Toute écriture appliquée pose l'heure et l'auteur de
   * son opération ; le poste de l'auteur rejoue ces opérations **après** la sienne, dans l'ordre du point, et garde donc
   * l'heure et l'auteur de la dernière d'entre elles — l'appliquer au point après elles y laisserait les siens (deux
   * postes différents sans rien qui le signale), y compris quand le poste a changé la valeur depuis (B pose 5, égal au
   * point, puis 7 ou un retrait refusés en conflit : sonde Z3). Aucune opération concurrente sur l'entité : appliquée.
   * Message du refus, sinon `null` ; dit du point de vue de l'auteur (sonde Z4 : la saisie a pu changer la valeur sur
   * son poste, elle n'est égale qu'au point) — résumé neutre de la valeur, jamais « identique » ni « inchangée ».
   *
   * Forme P (tranche T6b, critère CA-14 de la fiche `sync-documents` §2.17) : une écriture égale d'une entité dont le
   * genre est déclaré en forme P (`ReplicationDeclaration.writeForms`) n'est jamais jugée ici — ses clés sont écrites
   * par des opérations séparées qui partagent l'heure et l'auteur de la ligne ; la règle d'entité y refuserait une
   * écriture égale d'une clé parce qu'une autre clé de la ligne a été écrite ailleurs, et ce refus ne serait recouvert
   * par rien (§2.2). Elle est appliquée comme toute écriture ; la convergence de l'heure et de l'auteur revient au port
   * au retour du module (T0p). Tout autre genre (non déclaré, forme A ou L) garde la règle d'entité (I-5 A).
   */
  private supersededEqualWrite(tx: CaptureTransaction, p: PendingReplay, silent: readonly UnrecordedWrite[]): string | null {
    const op = p.op as SyncOperation | undefined;
    if (!silent.length || !op || typeof op.baseSeq !== 'number' || op.method.startsWith('items.') || op.method.startsWith('proposals.')) return null;
    const judged = silent.filter((w) => !this.portFormKinds().has(w.entityKind));
    if (!judged.length) return null;
    const index = p.index ?? new ConcurrencyIndex(tx.session.db, p.node);
    for (const w of judged) {
      if (!index.rowsFor(w.entityId, op.baseSeq).length) continue;
      const what = w.summary ? ` (${w.summary})` : '';
      return `Même valeur déjà au point${what} : un autre poste a écrit sur cette donnée depuis votre lecture, et votre saisie y donne la valeur déjà présente. Elle n’est pas rejouée au point (rien n’y est écrasé) ; ce poste reçoit les écritures du point dans leur ordre et s’y aligne, heure et auteur de la dernière saisie compris ; aucun arbitrage n’est nécessaire.`;
    }
    return null;
  }

  /** Genres d'entité déclarés en forme P par les modules de l'application (`portFormKindsOf`), lus une fois. */
  private portKinds: ReadonlySet<string> | null = null;
  private portFormKinds(): ReadonlySet<string> {
    this.portKinds ??= portFormKindsOf(this.app.modules);
    return this.portKinds;
  }

  /**
   * Paramètres de l'opération distribuée, **contexte figé** (tranche T6, quatrième tour ; relecture du troisième tour,
   * défaut majeur, sondes Z2, Z2b et Z2c) : valeurs que ce rejeu a relues dans le contexte (clés de ses changements qui ne
   * sont pas des paramètres : unité et période d'une capacité, relues dans la méthode du projet), ajoutées aux paramètres
   * gardés au journal du point quand le contrat de la méthode les déclare en paramètre (`pinnedContext` ; schéma de la
   * méthode, `API_PARAM_SCHEMAS`). Un poste qui rejoue l'opération après réception les reprend telles quelles, même si
   * son propre contexte a changé avant la réception (méthode du projet migrée sur ce poste, migration envoyée après la
   * saisie) : même écriture partout. Seulement pour une écriture d'**une seule** entité qui n'est pas un objet, jamais
   * créée par l'opération (événement de son rejeu, ou écriture sans événement déclarée) ; paramètres complétés relus par
   * le schéma de la méthode, sinon rien n'est figé (opération distribuée telle quelle, comportement antérieur). Audit
   * (essai C26) : seule `finance.setCapacity` est figée aujourd'hui. `null` : rien à figer.
   */
  private pinnedParams(tx: CaptureTransaction, p: PendingReplay, silent: readonly UnrecordedWrite[]): Record<string, unknown> | null {
    const op = p.op as SyncOperation | undefined;
    if (!op || op.method.startsWith('items.') || op.method.startsWith('proposals.')) return null;
    const schema = API_PARAM_SCHEMAS[op.method] as (typeof API_PARAM_SCHEMAS)[string] & { shape?: Record<string, unknown> };
    const shape = schema?.shape;
    if (!shape || typeof shape !== 'object') return null;
    const ids = new Set([...tx.notices.map((n) => n.entityId), ...silent.map((w) => w.entityId)]);
    if (ids.size !== 1 || tx.notices.some((n) => n.entityKind === 'item') || silent.some((w) => w.entityKind === 'item') || (tx.createdIds ?? []).length) return null;
    const [entityId] = [...ids] as [string];
    const point = tx.notices.length ? entityChangesInTx(tx.session.db, entityId, new Set(tx.notices.map((n) => n.action))).changes : silent.flatMap((w) => w.changes);
    let params: unknown;
    try {
      params = (JSON.parse(p.stored) as { params?: unknown }).params;
    } catch {
      return null;
    }
    const pinned = pinnedContext(params, point, (key) => Object.prototype.hasOwnProperty.call(shape, key));
    return pinned && schema.safeParse(pinned).success ? pinned : null;
  }

  /**
   * Clés écrites par une opération rejouée au point sur chaque entité qui n'est pas un objet (T6), lues dans les
   * événements que ce rejeu vient d'écrire (`changes`), et gardées au point avec elle (`sync_state`, clé
   * `op-keys:<opération>`, propre au point : jamais dans l'état initial servi, `stationTables` du module `sync`). Base de
   * la concurrence (`entityWriteConflict`) : une opération concurrente qui a écrit sur la même entité d'**autres** clés,
   * ou aucune (événement sans changements par clé : référence de base capturée, par exemple), n'est jamais un conflit —
   * sinon le poste de l'auteur, refusé, garderait seul sa valeur. Connues même pour une opération qui touche plusieurs
   * entités, ou venue d'un poste qui n'envoie pas ses changements. Transactions suivantes de la même opération : clés
   * fusionnées. Écriture sans événement déclarée par le module (`silent`, saisie identique) : ses clés aussi
   * (relecture du second tour) — rejouée ailleurs, sur une autre valeur, elle y change la valeur ; une écriture
   * concurrente de la même clé est donc un conflit (essai C16 : sinon B, refusé nulle part, rejouait la saisie de A
   * par-dessus la sienne).
   */
  private rememberEntityKeys(tx: CaptureTransaction, silent: readonly UnrecordedWrite[] = []): void {
    const db = tx.session.db;
    const actions = new Map<string, Set<string>>();
    for (const n of tx.notices) {
      if (n.entityKind === 'item') continue;
      actions.set(n.entityId, (actions.get(n.entityId) ?? new Set<string>()).add(n.action));
    }
    const silentKeys = new Map<string, string[]>();
    for (const w of silent) if (w.entityKind !== 'item') silentKeys.set(w.entityId, [...(silentKeys.get(w.entityId) ?? []), ...w.changes.map((c) => c.key)]);
    if (!actions.size && !silentKeys.size) return;
    const key = `op-keys:${tx.operationId}`;
    let stored: Record<string, string[]> = {};
    try {
      stored = JSON.parse(db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', key)?.value ?? '{}') as Record<string, string[]>;
    } catch {
      stored = {};
    }
    for (const [entityId, acts] of actions) {
      const keys = new Set(stored[entityId] ?? []);
      for (const c of entityChangesInTx(db, entityId, acts).changes) keys.add(c.key);
      stored[entityId] = [...keys].sort();
    }
    for (const [entityId, written] of silentKeys) stored[entityId] = [...new Set([...(stored[entityId] ?? []), ...written])].sort();
    db.run('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(stored));
  }

  /**
   * Refus `CONFLICT` d'une acceptation ou d'un rejet d'une proposition **déjà décidée au point** : conflit de son effet ou
   * de la décision (MC14-K-2, MC15-K-1, MC15-K-2) ; `null` pour tout autre refus (proposition encore en attente, droit
   * retiré, transition bloquée : MC16-K-1).
   */
  private decidedProposalConflict(op: SyncOperation, code: string): { conflict: ConflictDetail; decided: boolean } | null {
    const c = this.proposalEffectConflict(op, code);
    if (!c) return null;
    const status = this.db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', (op.params as { id?: unknown }).id)?.status;
    // Reformulation « déjà décidée » seulement pour un refus `CONFLICT` d'une proposition décidée (MC16-K-1).
    return { conflict: c, decided: code === 'CONFLICT' && status !== undefined && status !== 'pending' };
  }

  /**
   * Effet d'une acceptation refusée `CONFLICT` (proposition déjà décidée, ou périmée au point et encore en attente,
   * MC17-K-2), ou écart de décision.
   */
  private proposalEffectConflict(op: SyncOperation, code: string): ConflictDetail | null {
    const p = (op.params ?? {}) as { id?: unknown };
    // Décision d'une proposition déjà prise au point (revues MC14-K-2, MC15-K-1, MC15-K-2) : jamais un refus muet. Une
    // acceptation refusée présente son **effet** resté sur ce poste : valeurs acceptées ici contre valeurs du point
    // (modification, y compris quand le point l'a acceptée avec un autre contenu), statut (transition), objet créé ici
    // seulement (création, retirable). Sinon, un rejet refusé d'une proposition acceptée au point : écart de décision.
    // Acceptation refusée pour droit retiré (MC19-K-2) : son effet resté sur le poste est présenté de même.
    const forbiddenAccept = code === 'FORBIDDEN' && op.method === 'proposals.accept';
    if ((code === 'CONFLICT' || forbiddenAccept) && (op.method === 'proposals.accept' || op.method === 'proposals.reject') && typeof p.id === 'string') {
      const prop = this.db.get<{ status: string; kind: string; target_item_id: string | null; payload: string; expected: string | null; to_state: string | null; project_id: string }>(
        'SELECT status, kind, target_item_id, payload, expected, to_state, project_id FROM proposals WHERE id = ?',
        p.id,
      );
      const mine = op.method === 'proposals.accept' ? 'accepted' : 'rejected';
      if (prop && (prop.status !== 'pending' || mine === 'accepted')) {
        const item = prop.target_item_id ? this.db.get<{ title: string; state: string; fields: string }>('SELECT title, state, fields FROM items WHERE id = ?', prop.target_item_id) : undefined;
        if (mine === 'accepted' && prop.kind === 'update' && item) {
          const payload = JSON.parse(prop.payload) as { title?: unknown; fields?: Record<string, unknown> };
          const expected = (prop.expected ? JSON.parse(prop.expected) : {}) as { title?: unknown; fields?: Record<string, unknown> };
          const overrides = (op.params as { overrides?: { title?: unknown; fields?: Record<string, unknown> } }).overrides ?? {};
          const here = JSON.parse(item.fields) as Record<string, unknown>;
          const values: Record<string, unknown> = {};
          if (overrides.title !== undefined || expected.title !== undefined) values.title = overrides.title ?? payload.title;
          for (const [k, v] of Object.entries({ ...(payload.fields ?? {}), ...(overrides.fields ?? {}) })) values[`fields.${k}`] = v;
          const theirsOf = (key: string) => (key === 'title' ? item.title : (here[key.slice('fields.'.length)] ?? null));
          const fields = Object.entries(values)
            .filter(([key, v]) => !sameValue(v, theirsOf(key)))
            .map(([key, v]) => ({ key, base: key === 'title' ? (expected.title ?? null) : (expected.fields?.[key.slice('fields.'.length)] ?? null), mine: v ?? null, theirs: theirsOf(key) }));
          if (fields.length) return { kind: 'same-field', entityKind: 'item', entityId: prop.target_item_id!, projectId: prop.project_id, fields };
        }
        if (mine === 'accepted' && prop.kind === 'transition' && item && prop.to_state && prop.to_state !== item.state) {
          return { kind: 'transition-invalid', entityKind: 'item', entityId: prop.target_item_id!, projectId: prop.project_id, fields: [{ key: 'state', base: null, mine: prop.to_state, theirs: item.state }] };
        }
        const created = op.createdIds[0];
        if (mine === 'accepted' && prop.kind === 'create' && created && !this.db.get('SELECT 1 AS x FROM items WHERE id = ?', created)) {
          return { kind: 'deleted-modified', entityKind: 'item', entityId: created, projectId: prop.project_id, fields: [{ key: 'exists', base: null, mine: true, theirs: false }] };
        }
        if (!forbiddenAccept && prop.status !== 'pending' && prop.status !== mine) return { kind: 'proposal-decision', entityKind: 'proposal', entityId: p.id, projectId: prop.project_id, fields: [{ key: 'status', base: 'pending', mine, theirs: prop.status }] };
      }
    }
    return null;
  }

  /** Refus du rejeu classé en conflit présentable (droit retiré, transition refusée, objet supprimé, code en double). */
  private conflictOfRefusal(op: SyncOperation, code: string): ConflictDetail | null {
    const p = (op.params ?? {}) as { id?: unknown; to?: unknown; code?: unknown; projectId?: unknown };
    const id = typeof p.id === 'string' ? p.id : (op.createdIds[0] ?? '');
    const projectOf = (itemId: string) => this.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', itemId)?.project_id ?? (typeof p.projectId === 'string' ? p.projectId : null);
    // Décision d'une proposition (MC17-K-1) : conflit composé depuis la proposition (objet visé, projet, statut visé).
    if ((op.method === 'proposals.accept' || op.method === 'proposals.reject') && typeof p.id === 'string') {
      const prop = this.db.get<{ kind: string; target_item_id: string | null; to_state: string | null; project_id: string }>('SELECT kind, target_item_id, to_state, project_id FROM proposals WHERE id = ?', p.id);
      if (code === 'FORBIDDEN') return { kind: 'right-removed', entityKind: 'proposal', entityId: p.id, projectId: prop?.project_id ?? null, fields: [] };
      if (code === 'TRANSITION_BLOCKED') {
        if (!prop || prop.kind !== 'transition' || !prop.target_item_id) return null;
        const state = this.db.get<{ state: string }>('SELECT state FROM items WHERE id = ?', prop.target_item_id)?.state ?? null;
        return { kind: 'transition-invalid', entityKind: 'item', entityId: prop.target_item_id, projectId: prop.project_id, fields: [{ key: 'state', base: null, mine: prop.to_state, theirs: state }] };
      }
    }
    if (code === 'FORBIDDEN') return { kind: 'right-removed', entityKind: op.method.split('.')[0]!, entityId: id, projectId: projectOf(id), fields: [] };
    if (code === 'TRANSITION_BLOCKED') return { kind: 'transition-invalid', entityKind: 'item', entityId: id, projectId: projectOf(id), fields: [{ key: 'state', base: null, mine: p.to ?? null, theirs: this.db.get<{ state: string }>('SELECT state FROM items WHERE id = ?', id)?.state ?? null }] };
    if (code === 'IMMUTABLE' && op.method.startsWith('items.')) return { kind: 'deleted-modified', entityKind: 'item', entityId: id, projectId: projectOf(id), fields: [] };
    if (code === 'CONFLICT' && op.method === 'projects.create') return { kind: 'project-code', entityKind: 'project', entityId: id, projectId: id, fields: [{ key: 'code', base: null, mine: p.code ?? null, theirs: p.code ?? null }] };
    return null;
  }

  /**
   * Refus causé par une opération précédente **refusée** de ce même poste (revue MC11-K-2) : l'objet visé devait être créé
   * par elle (ex. `proposals.accept` d'une proposition dont la création a été refusée). Motif de l'origine repris :
   * droit retiré → « droit retiré » (MC12-K-1) ; révision dépassée → conflit sur les champs de la proposition acceptée
   * (valeurs acceptées contre valeurs du point) ou sur le statut ; autre → motif réel.
   */
  private dependentRefusal(node: string, op: SyncOperation, code: string): { refused: { code: string; message: string }; conflict: ConflictDetail | null } | null {
    if (code !== 'FORBIDDEN' && code !== 'NOT_FOUND') return null;
    const params = (op.params ?? {}) as Record<string, unknown>;
    const ids = Object.values(params).filter((v): v is string => typeof v === 'string');
    let origin: { op: string; code: string | null; message: string | null } | undefined;
    for (const id of ids) {
      origin = this.db.get<{ op: string; code: string | null; message: string | null }>(
        `SELECT op, code, message FROM sync_authority_log WHERE node = ? AND status = 'refused'
           AND EXISTS (SELECT 1 FROM json_each(json_extract(op, '$.createdIds')) WHERE value = ?) ORDER BY rowid DESC LIMIT 1`,
        node,
        id,
      );
      if (origin) break;
    }
    if (!origin) return null;
    const first = JSON.parse(origin.op) as SyncOperation;
    const created = (first.params ?? {}) as { kind?: unknown; itemId?: unknown; payload?: { title?: unknown; fields?: Record<string, unknown> }; to?: unknown };
    const cause = origin.message ?? 'refusée';
    // Droit retiré à l'origine (revue MC12-K-1) : motif « droit retiré », jamais un conflit de valeurs ; le conflit
    // « droit retiré » de l'opération d'origine se prend en acte.
    if (origin.code === 'FORBIDDEN') {
      return {
        refused: { code: 'FORBIDDEN', message: `Refusée : droit retiré — l’opération « ${first.method} » de ce poste dont elle dépend a été refusée au point (${cause}) ; rien n’est appliqué au point (voir le conflit « droit retiré »).` },
        conflict: null,
      };
    }
    const itemId = typeof created.itemId === 'string' ? created.itemId : null;
    const item = itemId ? this.db.get<{ title: string; phase: string | null; state: string; fields: string; project_id: string }>('SELECT title, phase, state, fields, project_id FROM items WHERE id = ?', itemId) : undefined;
    // Révision dépassée à l'origine : la proposition acceptée est présentée comme un conflit sur ses valeurs (MC11-K-2),
    // avec les faits seulement (MC12-K-4) : valeurs de ce poste non appliquées, valeurs du point.
    if (origin.code === 'CONFLICT' && op.method === 'proposals.accept' && first.method === 'proposals.create' && itemId && item) {
      const overrides = (params.overrides ?? {}) as { title?: unknown; fields?: Record<string, unknown> };
      if (created.kind === 'update') {
        const values: Record<string, unknown> = {};
        const title = overrides.title ?? created.payload?.title;
        if (title !== undefined) values.title = title;
        for (const [k, v] of Object.entries({ ...(created.payload?.fields ?? {}), ...(overrides.fields ?? {}) })) values[`fields.${k}`] = v;
        const current = JSON.parse(item.fields) as Record<string, unknown>;
        const theirsOf = (key: string) => (key === 'title' ? item.title : (current[key.slice('fields.'.length)] ?? null));
        const fields = Object.entries(values)
          .filter(([key, v]) => !sameValue(v, theirsOf(key)))
          .map(([key, v]) => ({ key, base: null, mine: v ?? null, theirs: theirsOf(key) }));
        if (fields.length) {
          const shown = (v: unknown) => (typeof v === 'string' ? `« ${v} »` : JSON.stringify(v));
          return {
            refused: {
              code: 'CONFLICT',
              message: `Conflit : proposition acceptée sur ce poste, non appliquée au point (objet changé au point depuis la proposition : révision dépassée). ${fields.length > 1 ? 'Valeurs de ce poste non appliquées' : 'Valeur de ce poste non appliquée'} : ${fields.map((f) => `${f.key} = ${shown(f.mine)}`).join(', ')} ; ${fields.length > 1 ? 'valeurs' : 'valeur'} du point : ${fields.map((f) => `${f.key} = ${shown(f.theirs)}`).join(', ')}. Arbitrage à faire sur ce poste.`,
            },
            conflict: { kind: 'same-field', entityKind: 'item', entityId: itemId, projectId: item.project_id, fields },
          };
        }
      }
      if (created.kind === 'transition' && typeof created.to === 'string' && created.to !== item.state) {
        return {
          refused: { code: 'CONFLICT', message: `Conflit : changement de statut accepté sur ce poste (${stateLabelOf(this.app.requireSession(), itemId, created.to)}), non appliqué au point (objet changé au point depuis la proposition : révision dépassée) ; statut du point : ${stateLabelOf(this.app.requireSession(), itemId, item.state)}. Arbitrage à faire sur ce poste.` },
          conflict: { kind: 'transition-invalid', entityKind: 'item', entityId: itemId, projectId: item.project_id, fields: [{ key: 'state', base: null, mine: created.to, theirs: item.state }] },
        };
      }
    }
    return { refused: { code, message: `Refusée : l’opération « ${first.method} » de ce poste dont elle dépend a été refusée au point (${cause}).` }, conflict: null };
  }

  /**
   * Publication refusée (revue MC38-K37-1, choix R-42) : son contenu, déposé avant l'envoi, est retiré si aucune ligne
   * `active` ni aucun fichier géré ne le référence (compte des références, §9.1 point 3). Sans effet pour une autre méthode.
   */
  private removeRefusedPublication(method: string, params: unknown): void {
    for (const key of publishKeys(this.app.modules, method, params)) {
      if (!contentReferenced(this.db, this.app.modules, key)) this.contents.remove(key.sha256, key.projectId);
    }
  }

  /** Méthode et paramètres d'une opération gardée au journal du point (`null` si illisible). */
  private loggedOp(id: string): { method: string; params: unknown } | null {
    const r = this.db.get<{ op: string | null }>('SELECT op FROM sync_authority_log WHERE id = ?', id);
    try {
      const v = JSON.parse(r?.op ?? 'null') as { method?: unknown; params?: unknown } | null;
      return v && typeof v.method === 'string' ? { method: v.method, params: v.params } : null;
    } catch {
      return null;
    }
  }

  private logRow(id: string) {
    return this.db.get<{ seq: number; status: 'applied' | 'refused'; code: string | null; message: string | null; refs: string | null; conflict: string | null }>(
      'SELECT seq, status, code, message, refs, conflict FROM sync_authority_log WHERE id = ?',
      id,
    );
  }

  /** Transaction rejouée au point : ligne du journal écrite dans la même transaction, avec les références attribuées. */
  private journalInReplay(tx: CaptureTransaction): void {
    if (!tx.operationId) return;
    const p = this.pending.get(tx.operationId);
    if (!p) return;
    const seen = tx.session.db.get<{ entities: string | null }>('SELECT entities FROM sync_authority_log WHERE id = ?', tx.operationId);
    // Écriture concurrente d'une entité qui n'est pas un objet (T6) : constatée ici, avant toute écriture du journal du
    // point ; l'erreur annule la transaction du rejeu (crochet appelé avant la validation) et le conflit est rendu au poste.
    // Seulement à la première transaction validée de l'opération (aucune ligne du journal encore) : refuser plus tard
    // laisserait au point l'effet des transactions déjà validées d'une opération pourtant refusée. Conflit déjà constaté
    // (gestionnaire qui aurait rattrapé l'erreur et écrit de nouveau) : chaque transaction suivante est annulée de même.
    if (p.conflict) throw new PosError('CONFLICT', conflictMessage(p.conflict), { conflict: p.conflict });
    // Écriture égale déjà refusée (même garde) : chaque transaction suivante est annulée de même.
    if (p.superseded) throw new PosError('CONFLICT', p.superseded);
    // Écritures sans événement déclarées par le module dans cette transaction (T6 : capacité saisie de nouveau à sa
    // valeur actuelle) : leur entité n'est nommée par aucun événement.
    const silent = unrecordedWritesOf(tx.session, tx.operationId).filter((w) => w.entityKind !== 'item');
    const clash = seen ? null : this.entityWriteConflict(tx, p);
    if (clash) {
      p.conflict = clash;
      throw new PosError('CONFLICT', conflictMessage(clash), { conflict: clash });
    }
    const superseded = seen ? null : this.supersededEqualWrite(tx, p, silent);
    if (superseded) {
      p.superseded = superseded;
      throw new PosError('CONFLICT', superseded);
    }
    // Objets touchés par l'opération (toutes méthodes : `proposals.accept` modifie l'objet visé, par exemple), lus dans
    // les événements de sa transaction : base de la détection de concurrence (revue MC10-K-1). Entités des écritures sans
    // événement comprises (T6) : une écriture concurrente suivante de la même entité les voit (essai C16).
    const entities = [...new Set([...tx.notices.map((n) => n.entityId), ...silent.map((w) => w.entityId)])];
    // Portée résolue des objets touchés, gardée par identifiant (`sync_entity_scope`, tirage filtré lot L1) : une ligne
    // retirée franchement dans cette transaction ou une suivante (`DELETE FROM links`, par exemple) ne répondra plus
    // aux sondes du tirage — sa dernière portée connue reste consultable. Rien d'écrit quand aucune ligne à portée ne
    // répond (objet d'espace : sa portée est « servi à tous », jamais besoin de mémoire).
    this.rememberEntityScopes(tx.session.db, [...new Set([...entities, ...(tx.createdIds ?? [])])]);
    // Clés écrites sur les entités qui ne sont pas des objets (T6), gardées pour juger la concurrence des écritures suivantes.
    this.rememberEntityKeys(tx, silent);
    // Contexte figé (T6, quatrième tour, sondes Z2 et Z2b) : valeurs relues par ce rejeu (unité et période d'une
    // capacité) ajoutées à l'opération distribuée, que les postes rejouent telles quelles. Première transaction seulement.
    const pinned = seen ? null : this.pinnedParams(tx, p, silent);
    if (pinned) p.stored = JSON.stringify({ ...(JSON.parse(p.stored) as Record<string, unknown>), params: pinned });
    if (seen) {
      // Transaction suivante de la même opération (revue MC11-K-7) : ses objets touchés s'ajoutent à ceux déjà notés, et
      // les références des objets créés depuis sont lues de nouveau.
      const merged = [...new Set([...(JSON.parse(seen.entities ?? '[]') as string[]), ...entities])];
      tx.session.db.run('UPDATE sync_authority_log SET entities = ?, refs = ? WHERE id = ?', JSON.stringify(merged), JSON.stringify(refsOf(tx.session.db, p.createdIds)), tx.operationId);
      return;
    }
    tx.session.db.run(
      `INSERT INTO sync_authority_log (id, node, op, status, code, message, received_at, refs, entities) VALUES (?, ?, ?, 'applied', NULL, ?, ?, ?, ?)`,
      tx.operationId,
      p.node,
      p.stored,
      p.note,
      new Date().toISOString(),
      JSON.stringify(refsOf(tx.session.db, p.createdIds)),
      JSON.stringify(entities),
    );
  }

  /**
   * Gardes d'une opération reçue, avant tout rejeu : compte du jeton (seul auteur admis), nœud attribué à ce compte par
   * ce point (M3-K-11), même nœud que l'envoi, horodatage logique lisible et du même nœud, heure non future.
   */
  private refusal(account: AuthorityAccount, node: string, op: SyncOperation): { ok: false; code: string; message: string } | null {
    const no = (message: string, code = 'FORBIDDEN') => ({ ok: false as const, code, message });
    if (op.accountId !== account.accountId) return no(`Opération du compte « ${op.accountName} » envoyée avec le jeton du compte « ${account.accountName} » : refusée.`);
    if (op.node !== node) return no('Opération d’un autre nœud : refusée.');
    if (!this.readTokens().nodes.some((n) => n.node === node && n.accountId === account.accountId)) return no('Nœud non attribué à ce compte par ce point : inscrivez ce poste.');
    try {
      if (parseHlc(op.hlc).node !== node) return no('Horodatage d’un autre nœud : refusé.', 'VALIDATION');
    } catch {
      return no('Horodatage illisible : refusé.', 'VALIDATION');
    }
    // Heure illisible : refus ; heure en avance : réponse transitoire, sans trace (`push`, revue LK3-2).
    if (!Number.isFinite(Date.parse(op.at))) return no('Heure de l’opération illisible : refusée.', 'VALIDATION');
    return null;
  }

  /**
   * Opérations appliquées après `after`, bornées en octets (revue LK3-1 : au plus `pullTargetBytes`, au moins une
   * opération quelle que soit sa taille, et 500 opérations servies) et **filtrées à la portée du compte du jeton**
   * (R-48, lot L1) : une opération dont une ligne à portée déclarée est hors de la vue du compte n'est pas servie,
   * son numéro est sauté (admis au tirage, protocole 2 §A). Le balayage est fait par curseur sur tout le journal —
   * une suite d'opérations hors portée n'empêche pas de rendre les opérations servables au-delà ; `last` reste le
   * dernier numéro appliqué du point, que le poste adopte quand tout ce qui le précède lui est refusé.
   *
   * Protocole 2 (`opts.v2`, lot L2) : chaque opération servie porte sa portée (`scopes`, relevée des lignes qu'elle
   * touche ou de la portée gardée au journal pour une ligne disparue) ; `copies` porte les documents de copie de
   * réunion de ce nœud (lot L4.4, `meetingCopies`) et leurs retraits. Avec un
   * nœud **attribué à ce compte** (`opts.node`), le tirage tient de plus l'intersection « portée servie à ce nœud »
   * (`served_scope:<nœud>`, gardée depuis l'inscription) ∩ « portée courante du compte » : un projet retiré au compte
   * n'est plus remis ; un projet qui entre dans la copie par l'opération servie elle-même (`createdIds` : sa
   * création) est remis et étend la portée servie. Servie ≠ courante : `scopeChanged` est rendu — le poste le
   * consigne et pose `needs_realign` (le réalignement est L2-c ; rien n'est réaligné ici). Nœud absent ou non
   * attribué : tirage à la portée courante, sans signal (comportement L1).
   *
   * Capacités (`opts.caps`, lot L5-2 — en-tête `x-pos-caps` du tirage) : un nœud suivi annonçant `link-end` reçoit
   * les documents d'extrémité de remplacement (`linkEndCopies`) après les copies de réunion, dans la même borne
   * de 1000 ; un poste qui ne l'annonce pas reste sur la voie « invisible jusqu'au réalignement » (limite T1).
   *
   * Copies partielles de projets (lot L5-3b, `partialCopies`) : documents `project`/`item` des projets reçus « en
   * partie » par le compte (`accountReach` = `partial`), servis après réunions et extrémités dans la même borne de
   * 1000. Ils arrivent au **premier tirage** après la jonction ou le réalignement : l'état réduit ne les porte pas
   * et `served_scope` n'en fait pas partie (règle B du lot L5-3).
   */
  pull(account: AuthorityAccount, after: number, opts?: { v2?: boolean; node?: string; caps?: readonly string[]; ack?: string }): Promise<PullResponse | PullResponseV2> {
    return Promise.resolve().then(() => {
      const v2 = opts?.v2 === true;
      const node =
        v2 && typeof opts?.node === 'string' && this.readTokens().nodes.some((n) => n.node === opts.node && n.accountId === account.accountId) ? opts.node : null;
      const current = this.readableProjectsOf(account);
      const view: ScopeView = { accountId: account.accountId, readableProjects: current };
      // Portée servie à ce nœud (protocole 2) : lue une fois ; étendue des projets entrés dans la copie par le tirage.
      const served = node ? this.servedScopeOf(node, account.accountId) : null;
      const extended = served ? new Set(served.projects) : null;
      const tables = this.pullScopeTables();
      const cache: ViaCache = new Map();
      const ops: (SyncOperation & { seq: number; refs?: Record<string, string>; scopes?: RowScope[] })[] = [];
      // Opérations mixtes retenues pour ce compte (MC88-U-9, décision 9A) : signalées au poste qui sait réaligner.
      const realignSeqs: number[] = [];
      /** Admission d'une opération v2 : chaque portée servie est remise — espace : à tous ; compte : à ce compte ;
       *  projet : lu par le compte, et (nœud suivi) servi à ce nœud ou entrant par l'opération elle-même. */
      const admit = (scopes: RowScope[] | null, op: SyncOperation): scopes is RowScope[] =>
        scopes !== null &&
        scopes.every((s) =>
          s.kind === 'workspace' ? true : s.kind === 'account' ? s.accountId === account.accountId : extended === null ? current.has(s.projectId) : current.has(s.projectId) && (extended.has(s.projectId) || op.createdIds.includes(s.projectId)),
        );
      const finish = (): PullResponse | PullResponseV2 => {
        if (!v2) return { ops: ops as PullResponse['ops'], last: this.lastSeq() };
        const last = this.lastSeq();
        // Accusé des copies (revue du 2026-10-14, zone 2 M1) : le lot précédent n'est tenu pour remis qu'accusé ;
        // les mémoires écrites par ce tirage sont mises de côté jusqu'à l'accusé de son propre lot.
        const ackMode = node !== null && (opts?.caps ?? []).includes(SYNC_CAP_COPIES_ACK);
        if (ackMode) this.settleCopyBatch(node, account.accountId, opts?.ack);
        this.copyMemoryStage = ackMode ? new Map() : null;
        let copies: CopyDocument[];
        let staged: Map<string, string> | null;
        try {
          const meetings = node ? this.meetingCopies(account, node, last) : [];
          // Extrémités de remplacement (L5-2) : nœud suivi qui annonce la capacité `link-end` ; portée **servie** à
          // ce nœud (la copie du poste — la clé étrangère du lien tient) ∩ portée courante, dans la même borne de
          // 1000 copies, réunions d'abord.
          const linkEnds =
            node && served && (opts?.caps ?? []).includes(SYNC_CAP_LINK_END) && meetings.length < 1000
              ? this.linkEndCopies(account, node, last, new Set(served.projects), current, 1000 - meetings.length)
              : [];
          // Copies partielles de projets (lot L5-3b) : après réunions et extrémités, dans la borne restante.
          // `partial-v2` annoncé (REP-20261009-2230 §1) : les documents `item` portent `state` ; sinon forme L5-3.
          const partials =
            node && meetings.length + linkEnds.length < 1000
              ? this.partialCopies(account, node, last, current, 1000 - meetings.length - linkEnds.length, (opts?.caps ?? []).includes(SYNC_CAP_PARTIAL_V2))
              : [];
          copies = [...meetings, ...linkEnds, ...partials];
        } finally {
          staged = this.copyMemoryStage;
          this.copyMemoryStage = null;
        }
        const out: PullResponseV2 = { ops: ops as PullResponseV2['ops'], copies, last };
        // Lot avec copies : remise notée seulement à son accusé ; sans copie, rien à accuser (mémoires écrites).
        if (ackMode && staged) {
          if (copies.length) out.copiesBatch = this.stageCopyBatch(node, account.accountId, staged);
          else for (const [key, value] of staged) this.putCopyMemory(key, value);
        }
        // Opérations mixtes retenues pour ce compte (MC88-U-9, décision 9A) : réalignement demandé au poste qui le sait.
        if (realignSeqs.length && (opts?.caps ?? []).includes(SYNC_CAP_REALIGN_SIGNAL)) out.realignRequired = { seqs: realignSeqs.slice(0, 100) };
        if (served && extended) {
          const next = [...extended].sort();
          if (next.length !== served.projects.length || next.some((p, i) => p !== served.projects[i])) this.writeServedScope(node!, { accountId: account.accountId, projects: next });
          // §B.1 : servie ≠ courante (perte, ou gain non résorbé par ce tirage) — signalé ; le réalignement (L2-c)
          // suit, jamais fait ici. Le signal est calculé à chaque tirage : idempotent par construction.
          if (next.length !== current.size || !next.every((p) => current.has(p)))
            out.scopeChanged = { served: { accountId: account.accountId, projects: next }, current: { accountId: account.accountId, projects: [...current].sort() } };
        }
        return out;
      };
      let size = 0;
      let cursor = after;
      for (;;) {
        const rows = this.db.all<{ seq: number; op: string; refs: string | null; entities: string | null }>(
          `SELECT seq, op, refs, entities FROM sync_authority_log WHERE status = 'applied' AND seq > ? ORDER BY seq LIMIT 500`,
          cursor,
        );
        if (!rows.length) break;
        for (const r of rows) {
          cursor = r.seq;
          const op = JSON.parse(r.op) as SyncOperation;
          let scopes: RowScope[] | null = null;
          if (v2) {
            scopes = this.opScopes(op, r.entities, tables, cache);
            // Opération retenue à cause d'une ligne « origine seule » qui écrit aussi des lignes d'un projet lu par le
            // compte (MC88-U-9) : écart consigné au point et réalignement demandé au poste (décision 9A).
            if (scopes === null && this.mixedOpReaches(op, r.seq, r.entities, tables, cache, current)) realignSeqs.push(r.seq);
            // Objet disparu dont la portée est introuvable (journal antérieur à `sync.0012`, ni ligne, ni mémoire, ni
            // opération de création) : retenu pour tous, écart consigné ; un poste qui sait se réaligner le fait (décision
            // 8C complétée, 2026-10-15) — son état est reconstruit d'après le point, objet disparu compris. Un poste sans la
            // capacité reçoit l'opération comme avant (il n'a pas d'autre moyen de retirer sa copie de l'objet).
            if (scopes !== null && this.unscopedEntityOf(op, r.seq, r.entities, tables, cache)) {
              this.recordWithheld('unscoped_withheld', r.seq, `Opération n° ${r.seq} (${op.method}) : portée d'un objet disparu introuvable (journal antérieur à sync.0012) — retenue pour les postes qui savent se réaligner, réalignement demandé.`);
              if ((opts?.caps ?? []).includes(SYNC_CAP_REALIGN_SIGNAL)) {
                realignSeqs.push(r.seq);
                continue;
              }
            }
            if (!admit(scopes, op)) continue;
          } else if (!this.opWithinScope(op, r.entities, view, tables, cache)) continue;
          const bytes = Buffer.byteLength(r.op) + (r.refs ? Buffer.byteLength(r.refs) : 0);
          if (ops.length && size + bytes > this.pullTargetBytes) return finish();
          ops.push({ ...op, seq: r.seq, ...refsField(r.refs), ...(v2 ? { scopes: scopes! } : {}) });
          size += bytes;
          // Projet qui entre dans la copie par cette opération servie (sa création) : la portée servie au nœud
          // s'étend — les opérations suivantes sur ce projet passent alors par l'intersection (§B.1).
          if (extended && scopes) for (const s of scopes) if (s.kind === 'project' && current.has(s.projectId) && op.createdIds.includes(s.projectId)) extended.add(s.projectId);
        }
        if (ops.length >= 500 || rows.length < 500) break;
      }
      return finish();
    });
  }

  /**
   * Tables à portée réductible présentes dans l'espace du point, avec la colonne qui y retrouve un objet touché :
   * `id`, ou sa clé primaire quand elle est simple (`meeting_details.meeting_id`, `document_versions.document_id`…).
   * Une clé composée n'identifie pas un objet seul (`import_rows`, `finance_capacities`) : les opérations qui la
   * touchent portent l'identifiant de son parent (`batchId`, `projectId`…), résolu dans la table parente. Cache par
   * connexion ouverte (déclarations des modules et schéma fixes pour la durée d'une session).
   */
  private pullScopeTables(): Map<string, { scope: TableScope; key: string }> {
    const db = this.db;
    if (this.pullScopeCache?.db === db) return this.pullScopeCache.map;
    const map = new Map<string, { scope: TableScope; key: string }>();
    for (const [table, { scope }] of scopedTables(this.app.modules)) {
      if (!IDENT.test(table)) continue;
      const cols = db.all<{ name: string; pk: number }>(`PRAGMA table_info(${quoteIdent(table)})`);
      if (!cols.length) continue;
      const pk = cols.filter((c) => c.pk > 0);
      // Nom de colonne cité (`quoteIdent`, SEC-D-1) : une clé primaire au nom hostile de la base restaurée est lue
      // comme un identifiant inerte — jamais interpolée telle quelle, jamais écartée (elle garderait son verdict).
      const key = cols.some((c) => c.name === 'id') ? 'id' : pk.length === 1 ? pk[0]!.name : null;
      if (key !== null) map.set(table, { scope, key });
    }
    this.pullScopeCache = { db, map };
    return map;
  }

  private pullScopeCache: { db: Db; map: Map<string, { scope: TableScope; key: string }> } | null = null;

  /**
   * Une opération est servie au compte si **toutes** les lignes à portée déclarée qu'elle désigne sont remises
   * (`rowVerdict` — même calcul que l'état réduit) : une ligne hors portée (projet non lu), « origine seule » ou
   * d'un autre compte la retient. Les objets désignés sont les identifiants touchés pendant le rejeu (colonne
   * `entities` du journal), créés (`createdIds`), lus comme base de révision (`baseRevs`) et ceux des paramètres de
   * premier niveau (`params.id`, `params.projectId`, `params.shareId`… ; les objets imbriqués — portée d'une
   * assignation, par exemple — ne sont jamais lus comme des objets touchés).
   *
   * Aucune ligne trouvée : l'identifiant est d'abord cherché dans `sync_entity_scope` — portée apprise au rejeu,
   * qui survit à une suppression franche (`links.delete` retire la ligne : son opération garde la portée des deux
   * extrémités). Toujours rien : objet de portée espace (ou antérieur à ce journal) — servi, comme à l'état réduit
   * où une écriture d'espace est remise à tous.
   */
  private opWithinScope(op: SyncOperation, entitiesJson: string | null, view: ScopeView, tables: Map<string, { scope: TableScope; key: string }>, cache: ViaCache): boolean {
    for (const id of this.candidatesOf(op, entitiesJson)) {
      let found = false;
      for (const [table, { scope, key }] of tables) {
        for (const row of this.db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(table)} WHERE ${quoteIdent(key)} = ? LIMIT 20`, id)) {
          found = true;
          if (rowVerdict(this.db, scope, row, view, cache) !== 'delivered') return false;
        }
      }
      if (!found) {
        const remembered = this.db.get<{ scope: string }>('SELECT scope FROM sync_entity_scope WHERE entity_id = ?', id);
        if (remembered) {
          if (!entityScopeServes(JSON.parse(remembered.scope) as EntityScopeMemory, view)) return false;
          continue;
        }
        // Objet disparu sans mémoire (suppression antérieure à `sync.0012`) : portée de l'opération qui l'a créé.
        const created = this.creationOpScopes(id, tables, cache, new Set());
        if (created === null) return false;
        if (created && !created.every((s) => s.kind === 'workspace' || (s.kind === 'account' ? s.accountId === view.accountId : view.readableProjects.has(s.projectId)))) return false;
      }
    }
    return true;
  }

  /**
   * Opération mixte (MC88-U-9 ; MC87-A-3 ; décision 9A du propriétaire, 2026-10-15) : retenue entière parce qu'une de
   * ses lignes est « origine seule » (ou « sans compte »), elle écrit aussi des lignes de projets — sans elle, les
   * lecteurs de ces projets divergent du point. Rend vrai si l'une de ces lignes appartient à un projet de `readable`.
   * L'écart est consigné une fois par opération (`sync_state.mixed_withheld`, 1000 numéros au plus) et dit au journal du
   * processus du point ; la concordance par portée redevient verte après le réalignement du poste.
   */
  private mixedOpReaches(op: SyncOperation, seq: number, entitiesJson: string | null, tables: Map<string, { scope: TableScope; key: string }>, cache: ViaCache, readable: ReadonlySet<string>): boolean {
    const projects = new Set<string>();
    for (const id of this.candidatesOf(op, entitiesJson)) {
      let found = false;
      for (const [table, { scope, key }] of tables) {
        for (const row of this.db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(table)} WHERE ${quoteIdent(key)} = ? LIMIT 20`, id)) {
          found = true;
          for (const sc of rowScopesOf(this.db, scope, row, cache) ?? []) if (sc.kind === 'project') projects.add(sc.projectId);
        }
      }
      if (found) continue;
      // Ligne supprimée depuis : sa portée mémorisée (`sync.0012`) dit encore les projets qu'elle touchait.
      const remembered = this.db.get<{ scope: string }>('SELECT scope FROM sync_entity_scope WHERE entity_id = ?', id);
      if (remembered) for (const p of (JSON.parse(remembered.scope) as EntityScopeMemory).projects ?? []) projects.add(p);
    }
    if (!projects.size) return false;
    this.recordWithheld('mixed_withheld', seq, `Opération n° ${seq} (${op.method}) retenue : une ligne réservée (origine seule ou sans compte) et des lignes de ${plural(projects.size, 'projet', 'projets')} — remise à personne, réalignement demandé aux postes de leurs lecteurs.`);
    return [...projects].some((p) => readable.has(p));
  }

  /**
   * Écart consigné au point, une fois par opération (`sync_state.<clé>`, tableau de numéros, 1 000 au plus) et dit au
   * journal du processus du point.
   */
  private recordWithheld(key: 'mixed_withheld' | 'unscoped_withheld', seq: number, message: string): void {
    const raw = this.db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', key);
    let known: number[] = [];
    try {
      known = raw ? (JSON.parse(raw.value) as unknown[]).filter((n): n is number => typeof n === 'number') : [];
    } catch {
      /* valeur illisible : réécrite ci-dessous */
    }
    if (known.includes(seq)) return;
    known = [...known, seq].slice(-1000);
    this.db.run(`INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, JSON.stringify(known));
    console.error(`[point] ${message}`);
  }

  /**
   * Objet touché dont la portée ne peut plus être établie (décision 8C complétée du propriétaire, 2026-10-15) : opération
   * **antérieure à `sync.0012`** (avant cette migration, le rejeu ne gardait la portée d'aucun objet disparu) dont un
   * objet touché (`entities`, de forme UUID) n'a ni ligne à portée déclarée, ni mémoire de portée, ni opération de
   * création au journal, ni ligne vivante dans une autre table de l'espace (objet d'espace encore présent : servi à
   * tous, comme à l'état réduit). Reste alors un objet disparu de l'état initial du point, projet ou espace : on ne
   * peut pas savoir qui le lisait. Après `sync.0012`, tout objet à portée déclarée a sa mémoire : un identifiant
   * inconnu est un objet d'espace.
   */
  private unscopedEntityOf(op: SyncOperation, seq: number, entitiesJson: string | null, tables: Map<string, { scope: TableScope; key: string }>, cache: ViaCache): boolean {
    const bound = this.creationSearchBound();
    if (bound === null || bound === 0 || seq > bound || !entitiesJson) return false;
    let ids: unknown;
    try {
      ids = JSON.parse(entitiesJson);
    } catch {
      return false;
    }
    if (!Array.isArray(ids)) return false;
    for (const id of ids) {
      if (typeof id !== 'string' || id.length > ID_MAX_LENGTH || !UUID_PATTERN.test(id)) continue;
      if ((op.createdIds ?? []).includes(id)) continue; // créé par cette opération : sa portée est la sienne
      let live = false;
      for (const [table, { key }] of tables) {
        if (this.db.get(`SELECT 1 AS x FROM ${quoteIdent(table)} WHERE ${quoteIdent(key)} = ? LIMIT 1`, id)) {
          live = true;
          break;
        }
      }
      if (live) continue;
      if (this.db.get('SELECT 1 AS x FROM sync_entity_scope WHERE entity_id = ?', id)) continue;
      if (this.creationOpScopes(id, tables, cache, new Set()) !== undefined) continue;
      if (this.idExistsAnywhere(id)) continue;
      return true;
    }
    return false;
  }

  /** Tables de l'espace à clé `id` (hors journal, historique et mémoires de la synchronisation), par connexion ouverte. */
  private idTablesCache: { db: Db; tables: string[] } | null = null;

  private idExistsAnywhere(id: string): boolean {
    if (this.idTablesCache?.db !== this.db) {
      const names = this.db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sync\\_%' ESCAPE '\\' AND name <> 'events'`);
      const tables = names.map((n) => n.name).filter((name) => IDENT.test(name) && this.db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(name)})`).some((c) => c.name === 'id'));
      this.idTablesCache = { db: this.db, tables };
    }
    return this.idTablesCache.tables.some((t) => this.db.get(`SELECT 1 AS x FROM ${quoteIdent(t)} WHERE id = ? LIMIT 1`, id) !== undefined);
  }

  /** Mémo des portées d'opérations de création, par tirage (`ViaCache` neuf à chaque tirage). */
  private creationScopeMemo = new WeakMap<ViaCache, { bound: number | null; byId: Map<string, RowScope[] | null | undefined> }>();

  /** Borne de la recherche par création, par base et date de `sync.0012` : dernier numéro reçu avant (0 : aucun) ; `null` : migration absente, journal entier. */
  private creationBoundCache: { db: Db; appliedAt: string | null; bound: number | null } | null = null;

  /** Une lecture par clé primaire par tirage ; le maximum n'est recalculé que si la base ou la date de migration change. */
  private creationSearchBound(): number | null {
    const appliedAt = this.db.get<{ applied_at: string }>(`SELECT applied_at FROM _migrations WHERE id = 'sync.0012_entity_scope'`)?.applied_at ?? null;
    if (this.creationBoundCache?.db === this.db && this.creationBoundCache.appliedAt === appliedAt) return this.creationBoundCache.bound;
    const bound = appliedAt === null ? null : (this.db.get<{ n: number | null }>(`SELECT MAX(seq) AS n FROM sync_authority_log WHERE received_at < ?`, appliedAt)?.n ?? 0);
    this.creationBoundCache = { db: this.db, appliedAt, bound };
    return bound;
  }

  /**
   * Portées d'un objet **disparu sans mémoire de portée** (suppression franche antérieure à `sync.0012`), retrouvées
   * par l'opération du journal du point qui l'a créé (`createdIds`) — décision 8C du propriétaire, 2026-10-15 (revue
   * du 2026-10-14 zone 2 m8 : une telle opération partait à tous les comptes). `undefined` : aucune opération de
   * création connue (objet de l'état initial, ou chaîne qui n'est pas un identifiant) — comportement inchangé.
   * Seuls les identifiants de forme UUID sont cherchés ; `visited` coupe les boucles (une création se désigne).
   *
   * Seules les créations **reçues avant `sync.0012`** sont cherchées : depuis cette migration, le rejeu garde la
   * portée de tout objet à portée déclarée (`rememberEntityScopes`) ; un objet créé ensuite et disparu sans mémoire
   * n'était pas un objet de projet (contenus et partages retirés, par exemple), et son opération reste servie à tous
   * — un retrait doit atteindre chaque poste qui détient une copie.
   */
  private creationOpScopes(id: string, tables: Map<string, { scope: TableScope; key: string }>, cache: ViaCache, visited: ReadonlySet<string>): RowScope[] | null | undefined {
    if (!UUID_PATTERN.test(id) || visited.has(id)) return undefined;
    // Partie du journal antérieure à `sync.0012` : fixe une fois la migration passée, bornée par numéro (revue
    // indépendante du 2026-10-15 : sans borne, chaque identifiant d'objet de l'espace relisait tout le journal à chaque
    // tirage). Point né avec `sync.0012` : rien avant, aucune recherche.
    let memo = this.creationScopeMemo.get(cache);
    if (!memo) this.creationScopeMemo.set(cache, (memo = { bound: this.creationSearchBound(), byId: new Map() }));
    const bound = memo.bound;
    if (bound === 0) return undefined;
    if (memo.byId.has(id)) return memo.byId.get(id);
    let result: RowScope[] | null | undefined;
    const upTo = bound === null ? '' : ' AND seq <= ?';
    const args = bound === null ? [id] : [id, bound];
    for (const r of this.db.all<{ op: string; entities: string | null }>(`SELECT op, entities FROM sync_authority_log WHERE status = 'applied' AND instr(op, ?) > 0${upTo} ORDER BY seq LIMIT 50`, ...args)) {
      const op = JSON.parse(r.op) as SyncOperation;
      if (!(op.createdIds ?? []).includes(id)) continue;
      result = this.opScopes(op, r.entities, tables, cache, new Set([...visited, id]));
      break;
    }
    memo.byId.set(id, result);
    return result;
  }

  /**
   * Portées servies d'une opération au protocole 2 (`op.scopes`, R-48 lot L2) : la liste des portées relevées des
   * lignes à portée déclarée qu'elle désigne (`rowScopesOf` — même résolution que `rowVerdict`, sans décider pour un
   * compte), ou de la portée gardée au journal pour une ligne disparue (`sync_entity_scope`). `null` : une ligne
   * n'est remise à personne (« origine seule », « sans compte ») — l'opération entière est retenue. Une opération
   * sans objet à portée déclarée porte `[{ kind: 'workspace' }]` : servie à tous.
   */
  private opScopes(op: SyncOperation, entitiesJson: string | null, tables: Map<string, { scope: TableScope; key: string }>, cache: ViaCache, visited: ReadonlySet<string> = new Set()): RowScope[] | null {
    const out: RowScope[] = [];
    const seen = new Set<string>();
    const push = (s: RowScope): void => {
      const k = s.kind === 'workspace' ? 'w' : s.kind === 'project' ? `p${s.projectId}` : `a${s.accountId}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(s);
      }
    };
    let touched = false;
    for (const id of this.candidatesOf(op, entitiesJson)) {
      let found = false;
      for (const [table, { scope, key }] of tables) {
        for (const row of this.db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(table)} WHERE ${quoteIdent(key)} = ? LIMIT 20`, id)) {
          found = true;
          const rs = rowScopesOf(this.db, scope, row, cache);
          if (rs === null) return null;
          for (const s of rs) push(s);
        }
      }
      if (found) {
        touched = true;
        continue;
      }
      const remembered = this.db.get<{ scope: string }>('SELECT scope FROM sync_entity_scope WHERE entity_id = ?', id);
      if (remembered) {
        const memory = JSON.parse(remembered.scope) as EntityScopeMemory;
        if (memory.origin || memory.noAccount) return null;
        touched = true;
        for (const p of memory.projects ?? []) push({ kind: 'project', projectId: p });
        for (const a of memory.accounts ?? []) push({ kind: 'account', accountId: a });
        continue;
      }
      // Objet disparu sans mémoire (suppression antérieure à `sync.0012`, décision 8C) : portée de sa création.
      const created = this.creationOpScopes(id, tables, cache, visited);
      if (created === null) return null;
      if (created !== undefined) {
        touched = true;
        for (const sc of created) push(sc);
      }
    }
    if (!touched) push({ kind: 'workspace' });
    return out;
  }

  /** Identifiants des objets touchés par l'opération (mêmes sources que `opWithinScope`). */
  private candidatesOf(op: SyncOperation, entitiesJson: string | null): Set<string> {
    const candidates = new Set<string>();
    for (const id of op.createdIds ?? []) candidates.add(id);
    if (entitiesJson) {
      try {
        for (const id of JSON.parse(entitiesJson) as unknown[]) if (typeof id === 'string' && id.length <= ID_MAX_LENGTH) candidates.add(id);
      } catch {
        /* colonne illisible : les autres sources restent */
      }
    }
    if (op.baseRevs && typeof op.baseRevs === 'object') for (const id of Object.keys(op.baseRevs)) if (id.length <= ID_MAX_LENGTH) candidates.add(id);
    if (op.params && typeof op.params === 'object') for (const v of Object.values(op.params)) if (typeof v === 'string' && v.length <= ID_MAX_LENGTH) candidates.add(v);
    return candidates;
  }

  /** Portée servie à un nœud (`sync_state.served_scope:<nœud>`), liée au compte attendu ; `null` : non suivie. */
  private servedScopeOf(node: string, accountId: string): { accountId: string; projects: string[] } | null {
    const raw = this.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `served_scope:${node}`);
    if (!raw) return null;
    try {
      const v = JSON.parse(raw.value) as { accountId?: unknown; projects?: unknown };
      if (v.accountId !== accountId || !Array.isArray(v.projects) || !v.projects.every((p) => typeof p === 'string')) return null;
      return { accountId: v.accountId, projects: v.projects as string[] };
    } catch {
      return null;
    }
  }

  /** Portée servie à un nœud, (ré)écrite — inscription, extension au tirage, état initial de réalignement. */
  private writeServedScope(node: string, scope: { accountId: string; projects: string[] }): void {
    this.db.run(
      `INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      `served_scope:${node}`,
      JSON.stringify({ accountId: scope.accountId, projects: [...scope.projects].sort() }),
    );
  }

  /** Projet supprimé (A5) ? Le point garde la ligne ; seul `deleted_at` change. */
  private projectTrashed(projectId: string): boolean {
    return !!this.db.get('SELECT 1 AS x FROM projects WHERE id = ? AND deleted_at IS NOT NULL', projectId);
  }

  /** Tous les projets de l'espace du point (portée complète — inscription sans jonction réduite). */
  private allProjectIds(): string[] {
    return this.db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id);
  }

  /* ------------------------------------------------------------ Copies de réunion (R-48, lot L4.4) */

  /**
   * Document non émis ce tirage (borne de la réponse) : s'il avait déjà été servi, sa **remise précédente** reste en
   * mémoire — il est réémis au tirage suivant (empreinte différente) et reste retirable ; jamais servi : rien n'est
   * noté (revue du 2026-10-14 zone 2 m2 — l'ancienne voie oubliait la remise, et un droit retiré ensuite ne
   * produisait plus aucun retrait : la copie restait sur le poste).
   */
  private static keepPriorDelivery(served: Map<string, string>, memory: ReadonlyMap<string, string>, id: string): void {
    const prior = memory.get(id);
    if (prior === undefined) served.delete(id);
    else served.set(id, prior);
  }

  /**
   * Copies de réunion servies à un nœud, relevées **à chaque tirage v2 avec nœud attribué** : pour chaque réunion
   * dont le compte du jeton est invité actif (`meetingGuests.guestsOf`, port du module des réunions — repli : la
   * requête équivalente dans la session du point) **sans lire le projet** (`accountReadsProject`, mêmes règles que
   * l'API), le document invité est construit au point (`guestDocument`, heure de service du point) et remis —
   * seulement s'il a changé depuis la dernière remise (empreinte du document **hors `computedAt`**, gardée en
   * mémoire). Un invité qui lit déjà le projet n'a jamais de copie : la réunion lui est distribuée comme objet du
   * projet ; s'il a reçu une copie avant de devenir lecteur, elle est retirée.
   *
   * Retrait (`withdraw`) : une copie **servie** à ce nœud est retirée dès que le compte n'est plus invité actif —
   * participant retiré (`withdrawnAccountId` à l'historique), compte délié ou désactivé, réunion disparue — ou
   * qu'il lit désormais le projet. Le retrait n'est émis que pour une remise connue (mémoire durable du point,
   * `sync_state.meeting_copies:<nœud>` — état propre au serveur de synchronisation, écrit avec la réponse, effacé
   * au `leave` du nœud) : un compte jamais servi ne reçoit jamais de retrait. Numéro `seq` : le dernier numéro
   * appliqué du point, comme le `last` de la réponse (les copies ne portent pas de numéro propre : elles sont le
   * dernier état connu, remplacées entières chez le poste).
   */
  private meetingCopies(account: AuthorityAccount, node: string, seq: number): CopyDocument[] {
    const session = this.app.requireSession();
    if (!this.db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'meeting_details'`)) return [];
    const port = this.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
    const access = accessService(session);
    const memory = this.meetingCopyMemory(node, account.accountId);
    const served = new Map<string, string>();
    const copies: CopyDocument[] = [];
    let missingPort = false;
    for (const row of this.db.all<{ meeting_id: string; project_id: string }>('SELECT meeting_id, project_id FROM meeting_details ORDER BY meeting_id')) {
      const guests = port
        ? port.guestsOf(session, row.meeting_id)
        : this.db
            .all<{ account_id: string }>(
              `SELECT p.account_id FROM meeting_participants p JOIN access_accounts a ON a.id = p.account_id WHERE p.meeting_id = ? AND a.active = 1 ORDER BY p.position, p.id`,
              row.meeting_id,
            )
            .map((r) => r.account_id);
      if (!guests.includes(account.accountId)) continue;
      // Projet supprimé (A5) : aucune réunion servie ; la copie déjà remise est retirée ci-dessous, et revient à la restauration.
      if (this.projectTrashed(row.project_id)) continue;
      // Lecteur du projet : pas de copie — la réunion lui est distribuée comme objet du projet (§B, R-48).
      if (access.accountReadsProject(account.accountId, row.project_id)) continue;
      const built = port?.guestDocument(session, row.meeting_id);
      if (built === undefined) {
        missingPort = true;
        continue;
      }
      // Réunion disparue ou invalide : jamais de document (une copie déjà servie sera retirée ci-dessous).
      if (!built) continue;
      const doc = this.guestProducedFiltered(built, account.accountId, row.project_id, access);
      const fingerprint = digest(JSON.stringify({ ...doc, computedAt: null }));
      served.set(row.meeting_id, fingerprint);
      if (memory.get(row.meeting_id) !== fingerprint) copies.push({ kind: 'meeting', id: row.meeting_id, seq, document: doc });
    }
    if (missingPort) console.error(`[point] Copies de réunion non remises : le port des invités du module des réunions est absent.`);
    for (const id of [...memory.keys()].sort()) {
      if (!served.has(id)) copies.push({ kind: 'withdraw', copyKind: 'meeting', id, seq });
    }
    // Borne du protocole (1000 copies par réponse) : un document non émis garde sa remise précédente, ou rien s'il n'a
    // jamais été servi (réémis au tirage suivant) ; les retraits non émis gardent leur remise en mémoire (réémis aussi).
    let emitted = copies;
    if (copies.length > 1000) {
      emitted = copies.slice(0, 1000);
      for (const c of copies.slice(1000)) {
        if (c.kind === 'meeting') PointAuthority.keepPriorDelivery(served, memory, c.id);
        else served.set(c.id, memory.get(c.id)!);
      }
    }
    this.writeMeetingCopyMemory(node, account.accountId, served);
    return emitted;
  }

  /**
   * Éléments produits par la réunion remis à un invité (décision 10A du propriétaire, 2026-10-15 ; revue du 2026-10-14
   * zone 2 m9) : un invité qui lit déjà une **partie** du projet sous une règle (portée `partial`) ne reçoit que les
   * éléments que cette règle lui laisse lire (`accountReadsItem`, mêmes règles que `items.get`, comme les copies
   * partielles — Q-11) : une invitation ne contourne jamais une règle de masquage. Un invité sans aucun droit sur le
   * projet n'a pas de règle à appliquer : il reçoit les décisions et actions créées par la réunion (Q-14).
   *
   * Le compte rendu (brouillon et versions publiées) **est remis tel quel** à tout invité, y compris à portée `partial`
   * (Q-21 (b) ; décision du propriétaire du 2026-10-15 : « on envoie le compte rendu »). Il reprend les éléments produits
   * — section « Décisions et actions validées » : référence, type, titre, faits clés — et peut donc nommer un élément
   * que la règle de l'invité masque dans la liste `produced` : cette règle ne vaut que pour la liste. Portée
   * incalculable : ni liste d'éléments produits, ni compte rendu (prudence).
   */
  private guestProducedFiltered(doc: GuestMeetingDocument, accountId: string, projectId: string, access: ReturnType<typeof accessService>): GuestMeetingDocument {
    if (!doc.produced.length) return doc;
    let reach: ProjectReach;
    try {
      reach = access.accountReach(accountId, projectId, this.app.modules);
    } catch {
      return { ...doc, produced: [], minutesDraft: null, minutesVersions: [] }; // portée incalculable : prudence
    }
    if (reach !== 'partial') return doc;
    return { ...doc, produced: doc.produced.filter((p) => access.accountReadsItem(accountId, p.id)) };
  }

  /**
   * Mémoires de remise mises de côté pendant un tirage avec accusé (`SYNC_CAP_COPIES_ACK`) : clé `sync_state` →
   * valeur. `null` hors d'un tel tirage : écriture directe (inscription, état initial, poste sans la capacité).
   */
  private copyMemoryStage: Map<string, string> | null = null;

  /** Écriture d'une mémoire de remise : mise de côté pendant un tirage avec accusé, sinon directe. */
  private putCopyMemory(key: string, value: string): void {
    if (this.copyMemoryStage) {
      this.copyMemoryStage.set(key, value);
      return;
    }
    this.db.run(`INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value);
  }

  /** Lot en attente d'accusé gardé pour ce nœud : mémoires de remise qu'il porte, liées au compte. */
  private stageCopyBatch(node: string, accountId: string, staged: Map<string, string>): string {
    const batch = newId();
    this.db.run(
      `INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      `copies_pending:${node}`,
      JSON.stringify({ accountId, batch, entries: Object.fromEntries(staged) }),
    );
    return batch;
  }

  /**
   * Accusé reçu au tirage : le lot en attente de ce nœud devient la mémoire de remise s'il est accusé (même lot, même
   * compte) ; sinon il est oublié — ses copies seront réémises, retraits compris. Un lot n'est réglé qu'une fois.
   */
  private settleCopyBatch(node: string, accountId: string, ack: string | undefined): void {
    const raw = this.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `copies_pending:${node}`);
    if (!raw) return;
    this.db.run(`DELETE FROM sync_state WHERE key = ?`, `copies_pending:${node}`);
    try {
      const v = JSON.parse(raw.value) as { accountId?: unknown; batch?: unknown; entries?: unknown };
      if (ack === undefined || v.accountId !== accountId || v.batch !== ack || !v.entries || typeof v.entries !== 'object') return;
      const allowed = [`meeting_copies:${node}`, `link_ends_served:${node}`, `partial_copies:${node}`];
      for (const [key, value] of Object.entries(v.entries as Record<string, unknown>)) {
        if (allowed.includes(key) && typeof value === 'string') {
          this.db.run(`INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value);
        }
      }
    } catch {
      /* lot illisible : oublié, tout est réémis */
    }
  }

  /** Mémoire de remise des copies de réunion d'un nœud : réunion → empreinte du document servi (hors `computedAt`). */
  private meetingCopyMemory(node: string, accountId: string): Map<string, string> {
    const raw = this.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `meeting_copies:${node}`);
    const out = new Map<string, string>();
    if (!raw) return out;
    try {
      const v = JSON.parse(raw.value) as { accountId?: unknown; meetings?: unknown };
      // Liée au compte attendu (comme `served_scope`) : une valeur d'un autre compte n'est jamais reprise.
      if (v.accountId !== accountId || !v.meetings || typeof v.meetings !== 'object' || Array.isArray(v.meetings)) return out;
      for (const [id, fp] of Object.entries(v.meetings as Record<string, unknown>)) if (typeof fp === 'string') out.set(id, fp);
    } catch {
      /* valeur illisible : mémoire vide, tout est re-servi */
    }
    return out;
  }

  /** Mémoire de remise réécrite : ce que ce tirage sert (réunions triées — valeur stable, durable au point). */
  private writeMeetingCopyMemory(node: string, accountId: string, served: Map<string, string>): void {
    this.putCopyMemory(`meeting_copies:${node}`, JSON.stringify({ accountId, meetings: Object.fromEntries([...served].sort(([a], [b]) => a.localeCompare(b))) }));
  }

  /* ----------------------------------------- Extrémités de remplacement des liens (lot L5-2) */

  /**
   * Documents `link-end` servis à un nœud **annonçant la capacité** (`x-pos-caps: link-end`, gel §D2), relevés à
   * chaque tirage v2 : un lien `links` dont le projet est servi **et** lu par le compte (la copie du poste a le
   * projet — la clé étrangère `links.project_id` est posable) et dont la cible `to_id` n'est pas une ligne de la
   * copie (projet de la cible hors de la portée **servie** au nœud) part avec sa charge D8 — ligne `links`
   * complète et extrémité, calculée au point (`linkEndOf`). Un lien dont la cible est servie au nœud (projet de
   * la cible dans la copie, objet réel détenu) n'est jamais un `link-end` : sa remise antérieure reste notée —
   * jamais de retrait tant que le lien est dans la copie. Une cible absente du point entier (jonction rompue,
   * anomalie) rend le lien non servable : retiré s'il avait été servi.
   *
   * Mémoire (`sync_state.link_ends_served:<nœud>` — même discipline que `meeting_copies`, L4.4) : lien → empreinte
   * du document servi **hors `computedAt`** ; liée au compte ; effacée au `leave` ; semée par l'état réduit
   * (`snap_scope` à la jonction, `noteServedSnapshot` au réalignement). Seule une remise connue est retirée ;
   * borne des copies (`budget` — les réunions d'abord) : les documents non émis ne sont pas notés servis (réémis
   * au tirage suivant), les retraits non émis gardent leur remise (réémis aussi).
   */
  private linkEndCopies(account: AuthorityAccount, node: string, seq: number, copy: ReadonlySet<string>, current: ReadonlySet<string>, budget: number): CopyDocument[] {
    const session = this.app.requireSession();
    if (!this.db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'links'`)) return [];
    const memory = this.linkEndMemory(node, account.accountId);
    const served = new Map<string, string>();
    const copies: CopyDocument[] = [];
    let missingCharge = 0;
    for (const row of this.db.all<{ id: string; project_id: string; from_id: string; to_id: string; kind: string; created_at: string; created_by: string }>('SELECT * FROM links ORDER BY id')) {
      const linkServable = copy.has(row.project_id) && current.has(row.project_id);
      const target = this.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', row.to_id);
      if (linkServable && target !== undefined && !copy.has(target.project_id)) {
        const end = linkEndOf(this.app.modules, session, row.to_id);
        if (end) {
          const document: LinkEndDocument = {
            link: { id: row.id, projectId: row.project_id, fromId: row.from_id, toId: row.to_id, kind: row.kind, createdAt: row.created_at, createdBy: row.created_by },
            end,
          };
          const fingerprint = linkEndFingerprint(document);
          served.set(row.id, fingerprint);
          if (memory.get(row.id) !== fingerprint) copies.push({ kind: 'link-end', id: row.id, seq, document });
          continue;
        }
        // Charge incalculable (anomalie du point) : pas de document ; une remise antérieure est retirée ci-dessous.
        missingCharge += 1;
      } else if (linkServable && target !== undefined && copy.has(target.project_id) && memory.has(row.id)) {
        served.set(row.id, memory.get(row.id)!);
      }
    }
    if (missingCharge) console.error(`[point] Extrémités de remplacement non calculables : ${plural(missingCharge, 'lien non servi', 'liens non servis')} en document « link-end » ce tirage.`);
    for (const id of [...memory.keys()].sort()) {
      if (!served.has(id)) copies.push({ kind: 'withdraw', copyKind: 'link-end', id, seq });
    }
    // Borne des copies de la réponse : les documents non émis ne sont pas notés « servis » (réémis au tirage
    // suivant) ; les retraits non émis gardent leur remise en mémoire (réémis aussi).
    let emitted = copies;
    if (copies.length > budget) {
      emitted = copies.slice(0, Math.max(0, budget));
      for (const c of copies.slice(Math.max(0, budget))) {
        if (c.kind === 'link-end') PointAuthority.keepPriorDelivery(served, memory, c.id);
        else served.set(c.id, memory.get(c.id)!);
      }
    }
    this.writeLinkEndMemory(node, account.accountId, served);
    return emitted;
  }

  /** Mémoire de remise des extrémités d'un nœud : lien → empreinte du document `link-end` servi (hors `computedAt`). */
  private linkEndMemory(node: string, accountId: string): Map<string, string> {
    const raw = this.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `link_ends_served:${node}`);
    const out = new Map<string, string>();
    if (!raw) return out;
    try {
      const v = JSON.parse(raw.value) as { accountId?: unknown; links?: unknown };
      // Liée au compte attendu (comme `served_scope`) : une valeur d'un autre compte n'est jamais reprise.
      if (v.accountId !== accountId || !v.links || typeof v.links !== 'object' || Array.isArray(v.links)) return out;
      for (const [id, fp] of Object.entries(v.links as Record<string, unknown>)) if (typeof fp === 'string') out.set(id, fp);
    } catch {
      /* valeur illisible : mémoire vide, tout est re-servi */
    }
    return out;
  }

  /** Mémoire des extrémités réécrite : ce que ce tirage sert (liens triés — valeur stable, durable au point). */
  private writeLinkEndMemory(node: string, accountId: string, served: Map<string, string>): void {
    this.putCopyMemory(`link_ends_served:${node}`, JSON.stringify({ accountId, links: Object.fromEntries([...served].sort(([a], [b]) => a.localeCompare(b))) }));
  }

  /* ----------------------------------------- Copies partielles de projets (lot L5-3b, M111-1) */

  /**
   * Documents `project`/`item` des projets reçus « en partie » par le compte du jeton (Q-10 (ii), Q-11 :
   * `accountReach` = `partial` — une lecture de portée type/objet, ou une lecture à règle « seulement mes
   * éléments »), relevés à chaque tirage v2 avec nœud attribué. Un projet lu entier n'a jamais de copie (le réel
   * prime, §D4 — il est servi par les opérations) ; `guest`/`none` non plus. Le document `project` (en-tête : nom,
   * référence de méthode `{key, version}` lue au catalogue — `method_versions` est de portée espace) part d'abord,
   * puis les documents `item` des **seuls objets que le compte lit** (`items.get` décidé objet par objet par le
   * service d'accès, mêmes règles que l'API — la règle est évaluée sur les valeurs ; jamais un objet refusé).
   * Un projet en partie dont **aucun** objet n'est lisible ne part pas : son document ne ferait que révéler
   * nom et existence d'un projet dont `projects.get` serait refusé (une remise passée est retirée).
   *
   * Mémoire (`sync_state.partial_copies:<nœud>` — même discipline que `meeting_copies`, L4.4) : projet/objet →
   * empreinte du document servi (les schémas ne portent aucun champ volatil de service — l'empreinte est le
   * document entier) ; liée au compte ; effacée au `leave`. Une copie inchangée n'est pas réémise ; une copie
   * servie dont l'objet sort de la règle, ou dont le projet quitte la portée `partial` (lecture entière gagnée —
   * le réel prime et la copie est retirée — ou lecture perdue), est retirée (`withdraw` du même genre) — seule
   * une remise connue est retirée. Borne des copies (`budget` — réunions et extrémités d'abord) : les documents
   * non émis ne sont pas notés servis (réémis au tirage suivant), les retraits non émis gardent leur remise
   * (réémis aussi). Arrivée : premier tirage après la jonction ou le réalignement — l'état réduit ne les porte
   * pas et `served_scope` n'en fait pas partie (règle B).
   */
  private partialCopies(account: AuthorityAccount, node: string, seq: number, current: ReadonlySet<string>, budget: number, withState: boolean): CopyDocument[] {
    const access = accessService(this.app.requireSession());
    const memory = this.partialCopyMemory(node, account.accountId);
    const projects = new Map<string, string>();
    const items = new Map<string, string>();
    const copies: CopyDocument[] = [];
    for (const projectId of this.allProjectIds()) {
      // Projet lu entier par le compte : jamais de copie — les lignes réelles sont servies par les opérations.
      if (current.has(projectId)) continue;
      // Projet supprimé (A5) : aucun document servi ; une copie déjà remise est retirée ci-dessous, et revient à la restauration.
      if (this.projectTrashed(projectId)) continue;
      let reach: ProjectReach;
      try {
        reach = access.accountReach(account.accountId, projectId, this.app.modules);
      } catch {
        continue; // portée incalculable (donnée du point illisible) : rien de servi ; une remise est retirée.
      }
      if (reach !== 'partial') continue;
      // Le document `project` ne part qu'avec au moins un objet lisible : sans lui, il ne ferait que
      // révéler l'existence et le nom d'un projet dont `projects.get` serait refusé au compte (besoin
      // d'en connaître strict — même borne que la surface arbitrée).
      const idocs: { row: { id: string; ref: string; type_key: string; title: string; state: string | null }; doc: PartialItemDocument }[] = [];
      for (const row of this.db.all<{ id: string; ref: string; type_key: string; title: string; state: string | null; fields: string; rev: number; updated_at: string }>(
        'SELECT id, ref, type_key, title, state, fields, rev, updated_at FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY id',
        projectId,
      )) {
        // Décision par objet, mêmes règles que `items.get` (règle évaluée sur les valeurs) : jamais un refusé.
        if (!access.accountReadsItem(account.accountId, row.id)) continue;
        let fields: Record<string, unknown>;
        try {
          fields = JSON.parse(row.fields) as Record<string, unknown>;
        } catch {
          continue; // ligne illisible (anomalie du point) : jamais servie ; une remise est retirée ci-dessous.
        }
        // `state` n'est servi qu'aux nœuds annonçant `partial-v2` (REP-20261009-2230 §1) : sans la capacité, la
        // forme du document reste celle du lot L5-3 — un poste ancien la lit sans rien perdre.
        idocs.push({ row, doc: { id: row.id, projectId, ref: row.ref, typeKey: row.type_key, title: row.title, fields, rev: Number(row.rev), updatedAt: row.updated_at, ...(withState ? { state: row.state } : {}) } });
      }
      if (!idocs.length) continue;
      const p = this.db.get<{ name: string; method_key: string; method_version: string }>('SELECT name, method_key, method_version FROM projects WHERE id = ?', projectId)!;
      const pdoc: PartialProjectDocument = { projectId, name: p.name, methodPart: { key: p.method_key, version: p.method_version } };
      projects.set(projectId, digest(JSON.stringify(pdoc)));
      if (memory.projects.get(projectId) !== projects.get(projectId)) copies.push({ kind: 'project', id: projectId, seq, document: pdoc });
      for (const { doc: idoc } of idocs) {
        items.set(idoc.id, digest(JSON.stringify(idoc)));
        if (memory.items.get(idoc.id) !== items.get(idoc.id)) copies.push({ kind: 'item', id: idoc.id, seq, document: idoc });
      }
    }
    for (const id of [...memory.projects.keys()].sort()) {
      if (!projects.has(id)) copies.push({ kind: 'withdraw', copyKind: 'project', id, seq });
    }
    for (const id of [...memory.items.keys()].sort()) {
      if (!items.has(id)) copies.push({ kind: 'withdraw', copyKind: 'item', id, seq });
    }
    // Borne des copies de la réponse (réunions et extrémités d'abord) : les documents non émis ne sont pas notés
    // servis (réémis au tirage suivant) ; les retraits non émis gardent leur remise en mémoire (réémis aussi).
    let emitted = copies;
    if (copies.length > budget) {
      emitted = copies.slice(0, Math.max(0, budget));
      for (const c of copies.slice(Math.max(0, budget))) {
        if (c.kind === 'project') PointAuthority.keepPriorDelivery(projects, memory.projects, c.id);
        else if (c.kind === 'item') PointAuthority.keepPriorDelivery(items, memory.items, c.id);
        else if (c.kind === 'withdraw' && c.copyKind === 'project') projects.set(c.id, memory.projects.get(c.id)!);
        else if (c.kind === 'withdraw') items.set(c.id, memory.items.get(c.id)!);
      }
    }
    this.writePartialCopyMemory(node, account.accountId, projects, items);
    return emitted;
  }

  /** Mémoire de remise des copies partielles d'un nœud : projets/objets → empreinte du document servi. */
  private partialCopyMemory(node: string, accountId: string): { projects: Map<string, string>; items: Map<string, string> } {
    const projects = new Map<string, string>();
    const items = new Map<string, string>();
    const raw = this.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `partial_copies:${node}`);
    if (!raw) return { projects, items };
    try {
      const v = JSON.parse(raw.value) as { accountId?: unknown; projects?: unknown; items?: unknown };
      // Liée au compte attendu (comme `served_scope`) : une valeur d'un autre compte n'est jamais reprise.
      if (v.accountId !== accountId) return { projects, items };
      for (const [map, doc] of [
        [projects, v.projects],
        [items, v.items],
      ] as const) {
        if (doc && typeof doc === 'object' && !Array.isArray(doc)) for (const [id, fp] of Object.entries(doc)) if (typeof fp === 'string') map.set(id, fp);
      }
    } catch {
      /* valeur illisible : mémoire vide, tout est re-servi */
    }
    return { projects, items };
  }

  /** Mémoire des copies partielles réécrite : ce que ce tirage sert (identifiants triés — valeur stable, durable). */
  private writePartialCopyMemory(node: string, accountId: string, projects: Map<string, string>, items: Map<string, string>): void {
    this.putCopyMemory(
      `partial_copies:${node}`,
      JSON.stringify({
        accountId,
        projects: Object.fromEntries([...projects].sort(([a], [b]) => a.localeCompare(b))),
        items: Object.fromEntries([...items].sort(([a], [b]) => a.localeCompare(b))),
      }),
    );
  }

  /**
   * Portée du dernier état initial servi au compte (`snap_scope:<compte>`), lue par l'inscription qui suit ; et, pour
   * un nœud lié (réalignement, L2-c), portée servie au nœud réécrite directement — la jonction elle-même n'a pas de
   * nœud : l'inscription qui la suit reprend `snap_scope`. `linkEnds` (lot L5-2) : extrémités de remplacement posées
   * dans l'état servi — notées servies au nœud dès sa connaissance, pour qu'un tirage ne les re-serve pas et qu'un
   * retrait ultérieur soit connu ; un état sans extrémité (complet, ou vue entière) efface la mémoire.
   */
  private noteServedSnapshot(account: AuthorityAccount, projects: string[], node: string | null, linkEnds: { linkId: string; fingerprint: string }[]): void {
    const value = JSON.stringify({ accountId: account.accountId, projects: [...projects].sort(), linkEnds });
    this.db.run(`INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, `snap_scope:${account.accountId}`, value);
    if (node) {
      this.writeServedScope(node, { accountId: account.accountId, projects });
      this.writeLinkEndMemory(node, account.accountId, new Map(linkEnds.map((e) => [e.linkId, e.fingerprint])));
    }
  }

  /**
   * Portée résolue des objets touchés par une transaction de rejeu, gardée par identifiant (tirage filtré lot L1) :
   * une ligne qui disparaît ensuite (suppression franche) laisse sa dernière portée connue au tirage. Relevée **dans
   * la transaction du rejeu**, où les lignes écrites sont visibles ; un objet dont aucune ligne à portée déclarée ne
   * répond (objet d'espace) n'y laisse rien — sa dernière trace gardée, s'il en avait une, reste la bonne.
   */
  private rememberEntityScopes(db: Db, entityIds: readonly string[]): void {
    if (!entityIds.length) return;
    const tables = this.pullScopeTables();
    if (!tables.size) return;
    const cache: ViaCache = new Map();
    const at = new Date().toISOString();
    for (const id of entityIds) {
      if (typeof id !== 'string' || id.length > ID_MAX_LENGTH) continue;
      let memory: EntityScopeMemory | null = null;
      for (const [table, { scope, key }] of tables) {
        for (const row of db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(table)} WHERE ${quoteIdent(key)} = ? LIMIT 20`, id)) {
          memory = mergeEntityScope(memory, entityScopeOfRow(db, scope, row, cache));
        }
      }
      // Aucune ligne à portée sous cet identifiant (objet d'espace, ou ligne déjà retirée dans cette transaction) :
      // la dernière portée connue, s'il en existe une, est conservée.
      if (memory === null) continue;
      db.run(
        `INSERT INTO sync_entity_scope (entity_id, scope, resolved_at) VALUES (?, ?, ?)
         ON CONFLICT (entity_id) DO UPDATE SET scope = excluded.scope, resolved_at = excluded.resolved_at`,
        id,
        JSON.stringify(memory),
        at,
      );
    }
  }

  /**
   * Contenus (C5 partie protocole, ADR-K8 (b3), ADK9-8) : octets adressés par leur empreinte et rattachés à un projet,
   * rangés hors de l'espace du point. Dépôt : compte qui peut écrire dans le projet (`accountWritesInProject`), empreinte et taille vérifiées. Lecture et
   * état : compte qui **lit** le projet au moment de la demande (mêmes règles que l'API) ; chaque remise est tracée.
   *
   * Corps d'un `PUT` (lot transport-flux, REP-20261009-2100) : `{ file, size }` — temporaire du dossier des contenus
   * écrit en flux par le serveur — ou `Uint8Array` d'un appel direct (essais), rangé dans un temporaire de la même
   * façon ; l'empreinte est toujours calculée sur le fichier, en flux. Le fichier est consommé par le magasin au
   * rangement, retiré en cas de refus.
   */
  content(account: AuthorityAccount, method: 'PUT' | 'GET' | 'HEAD', sha256: string, projectId: string | null, body: ContentBody, scope: string | null = null): Promise<ContentReply> {
    return this.exclusive(async () => {
      // Corps en temporaire du dossier des contenus (jamais accumulé en mémoire) : `{file}` vient du serveur et est
      // suivi dès l'entrée — un refus précoce le retire aussi ; un `Uint8Array` d'appel direct y est rangé après
      // les contrôles d'accès. Rangé par renommage atomique au dépôt, retiré sur tout refus ou erreur.
      let file: string | null = body !== null && !(body instanceof Uint8Array) ? body.file : null;
      let consumed = false;
      try {
        if (!contentKeySchema.safeParse(sha256).success) return reply(400, 'invalid_key', 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).');
        const access = accessService(this.app.requireSession());
        // Contenu d'espace (DOC-2) : `?scope=space`, sans projet — clé = empreinte seule, lu par tout compte de l'espace.
        if (scope !== null) {
          if (scope !== CONTENT_SCOPE_SPACE || projectId) return reply(400, 'invalid_scope', 'Portée de contenu inconnue, ou combinée à un projet.');
          if (!access.accounts().some((a) => a.id === account.accountId && a.active)) return reply(403, 'forbidden', 'Compte inconnu ou désactivé : accès au contenu refusé.');
          if (method === 'PUT') {
            if (!this.accountWritesSpaceContent(access, account.accountId)) return reply(403, 'no_write_access', `Le compte « ${account.accountName} » ne peut pas déposer de modèle dans cet espace : dépôt refusé.`);
            if (file === null) file = this.contents.stageBytes(body instanceof Uint8Array ? body : new Uint8Array(), true);
            const announced = body instanceof Uint8Array ? body.length : body === null ? 0 : body.size;
            if (announced > CONTENT_MAX_BYTES) return reply(413, 'too_large', `Contenu trop volumineux (limite : ${CONTENT_MAX_BYTES} octets).`);
            const actual = await ContentStore.fileDigest(file);
            if (actual.size !== announced || actual.sha256 !== sha256) return reply(400, 'sha_mismatch', 'L’empreinte ne correspond pas au contenu reçu : dépôt refusé.');
            const s = this.contents.putFile(sha256, null, account.accountId, file);
            consumed = true;
            return { status: 200, json: { ...s } };
          }
          const stored = this.contents.get(sha256, null);
          if (!stored) return reply(404, 'unknown_content', 'Contenu inconnu du point (jamais déposé, ou retiré).');
          if (method === 'HEAD') {
            const sees = this.contents.depositor(sha256, null) === account.accountId || access.accountManagesWorkspace(account.accountId);
            return { status: 200, headers: { 'x-pos-content-size': String(stored.size), ...(sees ? { [POS_DELIVERIES_HEADER]: String(this.contents.deliveries(sha256, null)) } : {}) } };
          }
          this.contents.recordDelivery(sha256, null, account.accountId);
          return { status: 200, file: stored.file, size: stored.size };
        }
        if (method === 'PUT') {
          if (!projectId) return reply(400, 'project_required', 'Projet du contenu exigé (paramètre « projectId »).');
          if (!this.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId)) return reply(404, 'unknown_project', 'Projet inconnu du point.');
          // Toute écriture qui peut atteindre le projet, règle non évaluée (T3a de `sync-documents`) : le poste garde
          // l'opération qui porte un contenu refusé ; ce refus ne vise que le compte qui n'écrit nulle part dans le projet.
          if (!access.accountWritesInProject(account.accountId, projectId)) return reply(403, 'no_write_access', `Le compte « ${account.accountName} » n’écrit pas dans ce projet : dépôt refusé.`);
          if (file === null) file = this.contents.stageBytes(body instanceof Uint8Array ? body : new Uint8Array());
          // Borne de transport commune (L4.7) : les contenus partagés restent bornés à SHARED_CONTENT_MAX_BYTES par
          // leur module ; les fichiers gérés (pièces jointes, 100 Mio) passent sous CONTENT_MAX_BYTES.
          const announced = body instanceof Uint8Array ? body.length : body === null ? 0 : body.size;
          if (announced > CONTENT_MAX_BYTES) return reply(413, 'too_large', `Contenu trop volumineux (limite : ${CONTENT_MAX_BYTES} octets).`);
          const actual = await ContentStore.fileDigest(file);
          if (actual.size !== announced || actual.sha256 !== sha256) return reply(400, 'sha_mismatch', 'L’empreinte ne correspond pas au contenu reçu : dépôt refusé.');
          const s = this.contents.putFile(sha256, projectId, account.accountId, file);
          consumed = true;
          // Dépôt d'un couple qu'une ligne non active désigne et que plus rien ne référence (revue MC36-KP-7, choix R-42) :
          // retiré aussitôt, comme au balayage ; jamais gardé au point (ni dans ses sauvegardes) le temps qu'il tourne.
          if (goneCode(this.db, this.app.modules, { sha256, projectId })) this.contents.remove(sha256, projectId);
          return { status: 200, json: { ...s } };
        }
        // Projets candidats : ceux du magasin et ceux des lignes de partage (un contenu retiré n'est plus au magasin).
        const modules = this.app.modules;
        const shared = sharedProjectsOf(this.db, modules, sha256);
        const all = [...new Set([...this.contents.projectsOf(sha256), ...shared])];
        const candidates = projectId ? all.filter((p) => p === projectId) : all;
        // Décision de lecture d'abord (§9.1 point 6) : aucun projet lisible → `404`, jamais `410` ni `400` (existence non
        // révélée, MC11-K-6, revue MC38-K36-1).
        const readable = candidates.filter((p) => access.accountReadsProject(account.accountId, p));
        if (!readable.length) {
          // L4.7 : un invité actif d'une réunion dont une pièce jointe désigne l'empreinte lit le contenu sous le
          // projet de la ligne gérée, sans lire le projet (`meetingGuests.guestsOf` — un compte retiré, délié ou
          // désactivé n'y figure plus : `404`, jamais `410`).
          const session = this.app.requireSession();
          const port = this.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
          if (port) {
            for (const r of managedRowsOf(this.db, modules, sha256)) {
              if (r.projectId === null || !candidates.includes(r.projectId)) continue;
              if (port.guestsOf(session, r.id).includes(account.accountId)) readable.push(r.projectId);
            }
          }
        }
        if (!readable.length) return reply(404, 'unknown_content', 'Contenu inconnu du point (jamais déposé, ou retiré).');
        // Contenu partagé lisible : le projet est exigé (la clé du contrat est le couple, revue MC36-KP-6, choix R-42).
        if (!projectId && shared.length) return reply(400, 'project_required', 'Projet du contenu exigé (paramètre « projectId ») : la clé d’un contenu partagé est le couple (empreinte, projet).');
        const served = readable.find((p) => this.contents.get(sha256, p) && !goneCode(this.db, modules, { sha256, projectId: p }));
        if (!served) {
          // Retrait d'après la ligne de partage, seulement si aucune ligne `active` ni aucun fichier géré ne désigne le couple.
          for (const p of readable) {
            const gone = goneCode(this.db, modules, { sha256, projectId: p });
            if (gone) return reply(CONTENT_GONE_STATUS, gone, gone === 'share_stopped' ? 'Partage arrêté : contenu retiré du point.' : 'Partage purgé : contenu retiré du point.');
          }
          return reply(404, 'unknown_content', 'Contenu inconnu du point (jamais déposé, ou retiré).');
        }
        const stored = this.contents.get(sha256, served)!;
        if (method === 'HEAD') {
          // Nombre de remises (K-14) : pour le déposant ou un administrateur de l'espace seulement.
          const sees = this.contents.depositor(sha256, served) === account.accountId || access.accountManagesWorkspace(account.accountId);
          return { status: 200, headers: { 'x-pos-content-size': String(stored.size), 'x-pos-project': served, ...(sees ? { [POS_DELIVERIES_HEADER]: String(this.contents.deliveries(sha256, served)) } : {}) } };
        }
        this.contents.recordDelivery(sha256, served, account.accountId);
        // Octets servis par flux de fichier (lot transport-flux) : le serveur lit `file` morceau par morceau.
        return { status: 200, file: stored.file, size: stored.size, headers: { 'x-pos-project': served } };
      } finally {
        if (!consumed && file !== null) {
          try {
            unlinkSync(file);
          } catch {
            /* temporaire déjà retiré */
          }
        }
      }
    });
  }

  /**
   * Dépôt d'un contenu d'espace (DOC-2) : le compte doit pouvoir écrire un modèle de document — « importer un modèle »,
   * « ajouter depuis la bibliothèque », « copier un modèle » ou « importer une version de modèle » (les gestes que
   * `documents.recordTemplate` et `documents.recordTemplateVersion` remplacent), accordé en tout ou en partie. Le droit exact
   * est revalidé au rejeu de l'opération qui désigne le contenu ; un contenu déposé que rien ne désigne est balayé.
   */
  private accountWritesSpaceContent(access: ReturnType<typeof accessService>, accountId: string): boolean {
    try {
      const writes = new Set(SPACE_CONTENT_WRITE_METHODS);
      return access.effective(accountId).capabilities.some((c) => writes.has(c.method) && c.decision !== 'denied');
    } catch {
      return false;
    }
  }

  /** Temporaire du dossier des contenus pour un corps `PUT` écrit en flux par le serveur (même volume : rangement atomique). */
  contentTempFile(): string {
    return this.contents.tempPath();
  }

  contentDepositRefusal(account: AuthorityAccount, projectId: string | null, scope: string | null): Promise<ContentReply | null> {
    return this.exclusive(async () => {
      const access = accessService(this.app.requireSession());
      if (scope !== null) {
        if (scope !== CONTENT_SCOPE_SPACE || projectId) return reply(400, 'invalid_scope', 'Portée de contenu inconnue, ou combinée à un projet.');
        if (!access.accounts().some((a) => a.id === account.accountId && a.active)) return reply(403, 'forbidden', 'Compte inconnu ou désactivé : accès au contenu refusé.');
        if (!this.accountWritesSpaceContent(access, account.accountId)) return reply(403, 'no_write_access', `Le compte « ${account.accountName} » ne peut pas déposer de modèle dans cet espace : dépôt refusé.`);
        return null;
      }
      if (!projectId) return reply(400, 'project_required', 'Projet du contenu exigé (paramètre « projectId »).');
      if (!this.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId)) return reply(404, 'unknown_project', 'Projet inconnu du point.');
      if (!access.accountWritesInProject(account.accountId, projectId)) return reply(403, 'no_write_access', `Le compte « ${account.accountName} » n’écrit pas dans ce projet : dépôt refusé.`);
      return null;
    });
  }

  /**
   * Retrait au point par compte des références (§9.1 point 3) : couple retiré du magasin si plus rien ne le désigne.
   * Appelé après le rejeu appliqué d'une méthode `stop` ou `purge` déclarée, et par le balayage.
   */
  private removeIfUnreferenced(key: ContentKey): boolean {
    if (contentReferenced(this.db, this.app.modules, key)) return false;
    return this.contents.remove(key.sha256, key.projectId);
  }

  /**
   * Balayage limité (§9.1 point 3) : couples désignés par une ligne non active (partage ou fichier géré), et que
   * plus rien ne référence — retirés du magasin du point. Rend le nombre de couples retirés.
   * Orphelins du magasin (M114-1, lots L5-3b puis L8 — REP-20261009-2100-BALAYAGE-DUREE) : un couple
   * qu'**aucune** déclaration ne désigne (dépôt suivi d'une opération refusée ou jamais poussée, ligne gérée
   * retirée) est **marqué** à sa première observation (horodatage ISO dans `sync_state.sweep_orphans`, format
   * v2) et retiré une fois le délai de grâce réellement écoulé (`maintenant − première observation ≥ délai`,
   * l'expiration exacte retire) — le dépôt d'un contenu précède l'opération qui le déclare, un retrait trop tôt
   * le retirerait sous la ligne. Une marque observée plus de cinq minutes dans le futur (horloge reculée)
   * repart à maintenant : jamais un retrait prématuré. La marque est réécrite à chaque passage : un couple
   * redevenu référencé en est effacé, jamais une marque morte.
   */
  sweepContents(): number {
    let n = 0;
    const now = this.now();
    const marks = this.sweepMarks(now);
    const orphans = new Map<string, number>();
    const expired: ContentKey[] = [];
    for (const key of this.contents.keys()) {
      if (contentReferenced(this.db, this.app.modules, key)) continue;
      const k = markKey(key);
      let first = marks.get(k);
      if (first === undefined || first > now + SWEEP_CLOCK_TOLERANCE_MS) first = now;
      orphans.set(k, first);
      if (now - first >= this.sweepGraceMs) expired.push(key);
    }
    const removed = new Set<string>();
    for (const key of sweepCandidates(this.db, this.app.modules, expired)) {
      if (this.contents.remove(key.sha256, key.projectId)) {
        n += 1;
        removed.add(markKey(key));
      }
    }
    // Marques réécrites hors des couples qui viennent d'être retirés : jamais une marque morte.
    this.writeSweepMarks(orphans, removed);
    return n;
  }

  /**
   * Premières observations des orphelins (`sync_state.sweep_orphans`, mémoire du point seule) : clé → instant
   * (ms). Ancien format (tableau JSON de clés, avant le lot L8) : chaque clé reçoit « maintenant » — le délai
   * part de la reprise. Valeur illisible : aucune marque — rien n'est retiré, les orphelins sont re-marqués.
   */
  private sweepMarks(now: number): Map<string, number> {
    const raw = this.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'sweep_orphans'`);
    const marks = new Map<string, number>();
    if (!raw) return marks;
    try {
      const v = JSON.parse(raw.value) as unknown;
      if (Array.isArray(v)) {
        for (const k of v) if (typeof k === 'string') marks.set(k, now);
      } else if (v !== null && typeof v === 'object' && (v as { v?: unknown }).v === 2) {
        const orphans = (v as { orphans?: unknown }).orphans;
        if (orphans !== null && typeof orphans === 'object') {
          for (const [k, iso] of Object.entries(orphans as Record<string, unknown>)) {
            const t = typeof iso === 'string' ? Date.parse(iso) : NaN;
            marks.set(k, Number.isFinite(t) ? t : now);
          }
        }
      }
    } catch {
      /* valeur illisible : aucune marque — jamais un retrait à tort. */
    }
    return marks;
  }

  /** Marques réécrites (format v2 horodaté) : les orphelins de ce passage (un redevenu référencé est démarqué). */
  private writeSweepMarks(orphans: ReadonlyMap<string, number>, removed: ReadonlySet<string>): void {
    const entries = [...orphans].filter(([k]) => !removed.has(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    if (!entries.length) this.db.run(`DELETE FROM sync_state WHERE key = 'sweep_orphans'`);
    else {
      const kept: Record<string, string> = {};
      for (const [k, t] of entries) kept[k] = new Date(t).toISOString();
      this.db.run(`INSERT INTO sync_state (key, value) VALUES ('sweep_orphans', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, JSON.stringify({ v: 2, orphans: kept }));
    }
  }

  /**
   * Sortie d'un poste (C7 (e), ADR-K10) : son nœud n'est plus attribué (ses opérations suivantes sont refusées « nœud non
   * attribué ») ; seul le compte à qui le nœud est attribué peut le détacher. L'historique reçu de ce poste est gardé.
   */
  leave(account: AuthorityAccount, body: unknown): Promise<{ node: string; left: boolean }> {
    return this.exclusive(() => {
      const { node } = leaveRequestSchema.parse(body);
      const f = this.readTokens();
      const before = f.nodes.length;
      f.nodes = f.nodes.filter((n) => !(n.node === node && n.accountId === account.accountId));
      if (f.nodes.length !== before) {
        this.writeTokens(f);
        // Portée servie à ce nœud (protocole 2) : plus de nœud attribué, plus de portée suivie. Effacée seulement si
        // le détachement a réellement eu lieu — un « leave » désignant le nœud d'un autre compte (refusé ci-dessus)
        // ne doit jamais effacer la portée suivie de ce nœud (revue CTRL nº6, §c).
        this.db.run(`DELETE FROM sync_state WHERE key = ?`, `served_scope:${node}`);
        // Mémoire de remise des copies de réunion (lot L4.4), des extrémités de liens (lot L5-2) et des copies
        // partielles de projets (lot L5-3b) : plus de nœud attribué, plus de remise suivie.
        this.db.run(`DELETE FROM sync_state WHERE key = ?`, `meeting_copies:${node}`);
        this.db.run(`DELETE FROM sync_state WHERE key = ?`, `link_ends_served:${node}`);
        this.db.run(`DELETE FROM sync_state WHERE key = ?`, `partial_copies:${node}`);
        this.db.run(`DELETE FROM sync_state WHERE key = ?`, `copies_pending:${node}`);
      }
      return { node, left: f.nodes.length !== before };
    });
  }

  issueToken(body: unknown): Promise<{ accountId: string; accountName: string; token: string }> {
    return this.exclusive(() => {
      const { accountId } = tokenRequestSchema.parse(body);
      const a = this.account(accountId);
      if (!a.active) throw new PosError('FORBIDDEN', 'Compte désactivé : aucun jeton émis.');
      const token = randomBytes(32).toString('base64url');
      const f = this.readTokens();
      const nowMs = this.now();
      const now = new Date(nowMs).toISOString();
      // Un seul jeton actif par compte : l'ancien est révoqué — y compris un jeton sortant encore dans sa grâce de
      // rotation (une révocation décidée tue tout de suite, jamais une grâce ne la diffère).
      for (const t of f.tokens) if (t.accountId === accountId && this.tokenEntryState(t, nowMs) !== 'revoked') t.revokedAt = now;
      // Échéance posée à l'émission (CH-97) : durée de vie bornée des jetons nouveaux ; les anciens, émis avant
      // cette version, restent valables sans en porter (grand-père).
      f.tokens.push({ hash: digest(token), accountId, accountName: a.accountName, issuedAt: now, revokedAt: null, expiresAt: new Date(nowMs + this.tokenTtlMs).toISOString() });
      this.writeTokens(f);
      return { accountId, accountName: a.accountName, token };
    });
  }

  /**
   * Renouvellement par le titulaire (`POST /v1/tokens/rotate`, CH-97 — décision « mono-poste par compte ») : le
   * **jeton présenté** (jamais un autre du compte) est refusé à l'échéance bornée `now + rotateGraceMs` — les
   * requêtes en vol sont absorbées, la grâce n'est jamais infinie ; une révocation déjà posée plus tôt est gardée.
   * Le jeton neuf porte `expiresAt` ; sa rotation successive refait la même chose. Un jeton déjà refusé (révoqué,
   * échu, inconnu) ne peut plus rien renouveler.
   */
  rotateToken(account: AuthorityAccount, token: string): Promise<RotateTokenResponse> {
    return this.exclusive(() => {
      const a = this.account(account.accountId);
      if (!a.active) throw new PosError('FORBIDDEN', 'Compte désactivé : renouvellement refusé.');
      const f = this.readTokens();
      const h = Buffer.from(digest(token), 'hex');
      const nowMs = this.now();
      const entry = f.tokens.find((t) => {
        if (t.accountId !== a.accountId || this.tokenEntryState(t, nowMs, f.grandfatherUntil) !== 'ok') return false;
        const other = Buffer.from(t.hash, 'hex');
        return other.length === h.length && timingSafeEqual(other, h);
      });
      if (!entry) throw new PosError('FORBIDDEN', 'Jeton refusé : renouvellement impossible, saisissez un nouveau jeton.');
      // Rotation en deux temps : l'ancien jeton n'est pas révoqué ici, mais à la première présentation du neuf
      // (`confirmSuccessor`). Un successeur déjà employé : ce jeton est remplacé, il ne renouvelle plus rien.
      if (f.tokens.some((t) => t.successorOf === entry.hash && t.confirmedAt !== undefined)) {
        throw new PosError('FORBIDDEN', 'Jeton déjà remplacé : renouvellement impossible, employez le jeton le plus récent.');
      }
      // Successeur précédent jamais employé (réponse perdue, coffre en échec) : révoqué, jamais deux en attente.
      for (const t of f.tokens) {
        if (t.successorOf === entry.hash && t.confirmedAt === undefined && t.revokedAt === null) t.revokedAt = new Date(nowMs).toISOString();
      }
      const next = randomBytes(32).toString('base64url');
      const issuedAt = new Date(nowMs).toISOString();
      const expiresAt = new Date(nowMs + this.tokenTtlMs).toISOString();
      f.tokens.push({ hash: digest(next), accountId: a.accountId, accountName: a.accountName, issuedAt, revokedAt: null, expiresAt, successorOf: entry.hash });
      this.writeTokens(f);
      return { accountId: a.accountId, accountName: a.accountName, token: next, issuedAt, expiresAt };
    });
  }

  /**
   * Arrêt du point (revue MC11-K-11) : le magasin des contenus est fermé (fichier jamais laissé verrouillé : retrait ou
   * restauration du dossier du point possibles ensuite, sous Windows compris). Sans effet s'il est refait.
   */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.contents.close();
  }

  private closed = false;

  revokeToken(body: unknown): Promise<{ accountId: string; revoked: boolean }> {
    return this.exclusive(() => {
      const { accountId } = tokenRequestSchema.parse(body);
      const f = this.readTokens();
      let revoked = false;
      const nowMs = this.now();
      const now = new Date(nowMs).toISOString();
      for (const t of f.tokens) {
        // Révocation immédiate (CH-97) : un jeton encore valable — sortant dans sa grâce de rotation comprise —
        // est tué sur-le-champ ; la grâce n'abrite jamais une révocation décidée.
        if (t.accountId === accountId && this.tokenEntryState(t, nowMs) !== 'revoked') {
          t.revokedAt = now;
          revoked = true;
        }
      }
      this.writeTokens(f);
      return { accountId, revoked };
    });
  }
}

/**
 * Ouvre (ou crée depuis l'archive de l'espace du propriétaire, au premier démarrage) l'espace du point dans
 * `dataDir/espace`, puis choisit le premier compte d'équipe (propriétaire, administrateur) pour les sauvegardes de
 * l'état initial. Le rejeu, lui, se fait toujours sous le compte auteur de chaque opération.
 */
export async function openPointWorkspace(app: BackendApp, dataDir: string, archive: string | undefined): Promise<void> {
  const directory = join(dataDir, 'espace');
  if (!existsSync(directory)) {
    if (!archive) throw new PosError('VALIDATION', 'Premier démarrage du point : l’archive de sauvegarde de l’espace d’équipe est exigée (état initial).');
    // Données propres au poste d'origine (tables et dossiers déclarés par tous les modules : audio, transcriptions,
    // journal de synchronisation, choix locaux…) : jamais chargées au point (EC-52, REP-20260929-1545-K-12, LK3-7).
    // Retrait fait avant que `espace` n'existe (préparation puis renommage, LK4-1) : un arrêt entre la restauration et
    // le retrait laisse le point sans espace, et le démarrage suivant recommence.
    await restoreWithoutStationData(app, archive, directory, app.modules, 'initial-state');
  }
  await app.call('workspace.open', { directory });
  const db = app.requireSession().db;
  markPointSpace(db);
  const team = db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
  if (!team) throw new PosError('VALIDATION', 'L’espace du point n’est pas un espace d’équipe : passez l’espace en équipe avant de créer son archive.');
  const owner = db.get<{ id: string }>('SELECT id FROM access_accounts WHERE active = 1 ORDER BY created_at, id LIMIT 1');
  if (!owner) throw new PosError('VALIDATION', 'Aucun compte actif dans l’espace du point.');
  // Chemin interne (UC-36, D-50) : le point prépare son espace sans code ; l'exigence dérivée de l'équipe ne s'y applique
  // pas, et ce chemin n'est pas atteignable par l'API (appel direct du service, jamais `app.call`).
  accessService(app.requireSession()).selectAccount(app.profile(), owner.id, undefined, { internal: true });
}

/**
 * Corps d'un `PUT` de contenus : octets d'un appel direct (compatibilité, rangés en temporaire par l'autorité) ou
 * fichier temporaire du dossier des contenus écrit en flux par le serveur (lot transport-flux, REP-20261009-2100).
 * Dans les deux cas `content()` en prend le relais : rangé au magasin ou retiré.
 */
export type ContentBody = Uint8Array | { file: string; size: number } | null;

/** Réponse d'une route de contenus : JSON, fichier servi en flux (`file` + `size`), octets, ou en-têtes seuls (`HEAD`). */
export interface ContentReply {
  status: number;
  json?: Record<string, unknown>;
  /** Fichier des octets à servir en flux (GET, magasin v2) ; `size` : sa longueur annoncée (`content-length`). */
  file?: string;
  size?: number;
  /** Octets en mémoire (forme historique ; le serveur la sert telle quelle si `file` est absent). */
  bytes?: Buffer;
  headers?: Record<string, string>;
}

const reply = (status: number, error: string, message: string): ContentReply => ({ status, json: { error, message } });

/** Refus d'une décision de proposition déjà prise au point : ce qui reste de son effet sur le poste (MC15-K-5). */
function decisionRefusalMessage(d: ConflictDetail): string {
  const already = 'Proposition déjà décidée au point (une proposition n’est décidée qu’une fois)';
  if (d.kind === 'same-field') return `${already} : ${d.fields.length > 1 ? 'valeurs acceptées sur ce poste non appliquées' : 'valeur acceptée sur ce poste non appliquée'} au point (${d.fields.map((f) => f.key).join(', ')}) ; arbitrage à faire sur ce poste.`;
  if (d.kind === 'transition-invalid') return `${already} : changement de statut accepté sur ce poste non appliqué au point ; arbitrage à faire sur ce poste.`;
  if (d.kind === 'deleted-modified') return `${already} : l’objet créé sur ce poste par son acceptation est absent du point ; « garder celle du point » le retire de ce poste.`;
  return `${already}, en sens contraire : la décision de l’équipe est appliquée sur ce poste à la réception.`;
}

/** Message d'un conflit constaté par le point (C4). */
function conflictMessage(d: ConflictDetail): string {
  const keys = d.fields.map((f) => f.key).join(', ');
  // Rejeu d'un autre sens (T6, règle 2 d'`analyzeEntityWrite`, défaut R7) : la même saisie écrirait au point une autre
  // valeur (unité d'une capacité relue dans une méthode du projet migrée entre-temps, par exemple).
  const context = d.kind === 'same-field' ? d.fields.filter((f) => isContextKey(f.key)) : [];
  if (context.length) {
    const show = (v: unknown) => (v === null || v === undefined ? '(vide)' : typeof v === 'string' ? `« ${v} »` : JSON.stringify(v));
    const what = context.map((f) => `${f.key.slice(CONTEXT_KEY_PREFIX.length)} : ${show(f.mine)} sur votre poste, ${show(f.theirs)} au point`).join(' ; ');
    return `Conflit : rejouée au point, votre saisie y prendrait un autre sens (${what}) — la méthode du projet, ou une autre donnée dont elle dépend, y a changé depuis votre lecture ; rien n’est appliqué au point, arbitrage à faire sur ce poste.`;
  }
  if (d.kind === 'same-field') return `Conflit : ${keys} ${d.fields.length > 1 ? 'modifiés' : 'modifié'} aussi sur un autre poste depuis votre lecture ; rien n’est appliqué au point, arbitrage à faire sur ce poste.`;
  if (d.kind === 'deleted-modified') return 'Conflit : objet supprimé d’un côté, modifié de l’autre ; rien n’est appliqué au point, arbitrage à faire sur ce poste.';
  return `Conflit : ${CONFLICT_KIND_LABELS[d.kind]}.`;
}

/** Opération en cours de rejeu au point : journal écrit dans sa transaction ; conflit constaté par elle (T6). */
interface PendingReplay {
  node: string;
  stored: string;
  createdIds: readonly string[];
  note: string | null;
  /** Opération reçue (base causale `baseSeq`, changements de l'auteur `changes`). */
  op: SyncOperation;
  /** Conflit d'écriture concurrente constaté dans la transaction du rejeu (`entityWriteConflict`), sinon `null`. */
  conflict: ConflictDetail | null;
  /**
   * Message du refus sans conflit d'une écriture égale concurrente (`supersededEqualWrite`, sondes S3, S8, Z3), sinon `null` ;
   * absent : entrée d'une forme antérieure, aucune.
   */
  superseded?: string | null;
  /** Écritures concurrentes des autres nœuds, lues une fois pour tout l'envoi (`push`) ; absent : lues pour l'opération. */
  index?: ConcurrencyIndex;
}

/**
 * Ligne appliquée du journal du point venue d'un autre nœud, telle que la concurrence la lit (T6) : colonnes réduites —
 * objet visé (`params.id`) et changements de l'auteur lus par SQLite dans l'opération gardée, jamais l'opération entière
 * en mémoire (paramètres d'un objet créé, par exemple).
 */
export interface ConcurrentRow {
  seq: number;
  /** `params.id` de l'opération (objet visé), sinon `null`. */
  target: unknown;
  /** `changes` de l'opération (texte JSON), sinon `null`. */
  changes: string | null;
  entities: string | null;
  keys: string | null;
}

/**
 * Écritures concurrentes d'un envoi (T6 ; coût relevé par la relecture du tour 2) : lignes **appliquées** du journal du
 * point venues d'**autres nœuds** que celui de l'envoi, après la plus petite base causale demandée, lues une fois et
 * rangées par entité touchée (objet visé par `params.id`, entités de la colonne `entities`), avec les clés gardées par le
 * point (`op-keys:<opération>`). Jamais une lecture du journal par opération ni par entité : une base plus ancienne que
 * celles déjà lues complète seulement la plage manquante. Valable pour tout l'envoi : `exclusive` sérialise les envois et
 * seul un envoi écrit le journal ; les lignes écrites pendant celui-ci sont de son nœud, hors de la concurrence. Lecture
 * paresseuse : un envoi sans écriture d'une entité qui n'est pas un objet ne lit rien.
 */
export class ConcurrencyIndex {
  private loadedAfter: number | null = null;
  private readonly byEntity = new Map<string, ConcurrentRow[]>();

  constructor(
    private readonly db: Db,
    private readonly node: string,
  ) {}

  /** Opérations d'autres nœuds appliquées sur `entityId` après `baseSeq`, dans l'ordre du point. */
  rowsFor(entityId: string, baseSeq: number): ConcurrentRow[] {
    this.load(baseSeq);
    return (this.byEntity.get(entityId) ?? []).filter((r) => r.seq > baseSeq);
  }

  private load(baseSeq: number): void {
    if (this.loadedAfter !== null && baseSeq >= this.loadedAfter) return;
    const upTo = this.loadedAfter;
    const rows = this.db.all<ConcurrentRow>(
      `SELECT l.seq, json_extract(l.op, '$.params.id') AS target, json_extract(l.op, '$.changes') AS changes, l.entities, k.value AS keys
       FROM sync_authority_log l LEFT JOIN sync_state k ON k.key = 'op-keys:' || l.id
       WHERE l.status = 'applied' AND l.node <> ? AND l.seq > ?${upTo === null ? '' : ' AND l.seq <= ?'} ORDER BY l.seq`,
      ...(upTo === null ? [this.node, baseSeq] : [this.node, baseSeq, upTo]),
    );
    for (const r of rows) {
      const targets = new Set<string>();
      if (typeof r.target === 'string') targets.add(r.target);
      try {
        for (const e of JSON.parse(r.entities ?? '[]') as unknown[]) if (typeof e === 'string') targets.add(e);
      } catch {
        /* entités illisibles : seul l'objet visé compte */
      }
      for (const t of targets) {
        const list = this.byEntity.get(t) ?? [];
        list.push(r);
        this.byEntity.set(t, list);
      }
    }
    // Plage plus ancienne ajoutée après coup : ordre du point rétabli.
    if (upTo !== null) for (const list of this.byEntity.values()) list.sort((x, y) => x.seq - y.seq);
    this.loadedAfter = baseSeq;
  }
}

/**
 * Genres d'entité en forme P (`ReplicationDeclaration.writeForms`, tranche T6b) : genres déclarés `'P'` par au moins un
 * module et par aucun autre sous une autre forme. Jamais deux formes pour une même table (fiche `sync-documents` §2.2) :
 * un genre déclaré sous deux formes différentes n'en a aucune, et la règle d'entité de `supersededEqualWrite` s'y
 * applique (choix prudent : refus sans conflit, rien d'écrasé).
 */
function portFormKindsOf(modules: readonly Pick<BackendModule, 'replication'>[]): ReadonlySet<string> {
  const forms = new Map<string, Set<WriteForm>>();
  for (const m of modules) {
    for (const [kind, form] of Object.entries(m.replication?.writeForms ?? {})) forms.set(kind, (forms.get(kind) ?? new Set<WriteForm>()).add(form));
  }
  return new Set([...forms].filter(([, f]) => f.size === 1 && f.has('P')).map(([kind]) => kind));
}

/**
 * Clés écrites sur `entityId` par une opération concurrente du journal du point (T6) : d'abord celles que le point a
 * lues dans les événements de son rejeu (`op-keys:<opération>`, `rememberEntityKeys` ; liste vide : aucune clé) ;
 * sinon (opération journalisée par une version antérieure du point) ses `changes` quand ils portent sur cette seule
 * entité (objet visé par `params.id`, ou unique entité touchée — règle de capture du poste) ; sinon `null` (inconnues :
 * jamais tenues pour écrites par `analyzeEntityWrite`, l'écriture s'applique comme avant T6 ; relecture du second tour,
 * sonde S7).
 */
function concurrentKeys(row: Pick<ConcurrentRow, 'target' | 'changes' | 'entities' | 'keys'>, entityId: string): string[] | null {
  try {
    const known = row.keys ? (JSON.parse(row.keys) as Record<string, unknown>)[entityId] : undefined;
    if (Array.isArray(known)) return known.filter((k): k is string => typeof k === 'string');
  } catch {
    /* clés gardées illisibles : repli sur l'opération */
  }
  try {
    const changes = row.changes ? (JSON.parse(row.changes) as unknown) : null;
    const entities = JSON.parse(row.entities ?? '[]') as unknown[];
    const about = row.target === entityId || (entities.length === 1 && entities[0] === entityId);
    if (!about || !Array.isArray(changes)) return null;
    return changes.map((c) => (c as { key?: unknown }).key).filter((k): k is string => typeof k === 'string');
  } catch {
    return null;
  }
}

/**
 * Changements par clé d'une entité écrits dans la transaction en cours (dernier événement de chaque action notifiée,
 * historique en ajout seul) et son projet : `before` = valeur avant le rejeu, `after` = valeur écrite.
 */
function entityChangesInTx(db: Db, entityId: string, actions: Iterable<string>): { changes: FieldChange[]; projectId: string | null } {
  const changes: FieldChange[] = [];
  let projectId: string | null = null;
  for (const action of actions) {
    const ev = db.get<{ changes: string; project_id: string | null }>('SELECT changes, project_id FROM events WHERE entity_id = ? AND action = ? ORDER BY seq DESC LIMIT 1', entityId, action);
    if (!ev) continue;
    projectId = ev.project_id;
    try {
      for (const c of JSON.parse(ev.changes) as { field?: unknown; before?: unknown; after?: unknown }[]) {
        if (typeof c.field === 'string') changes.push({ key: c.field, before: c.before ?? null, after: c.after ?? null });
      }
    } catch {
      /* changements illisibles : rien de comparable pour cet événement */
    }
  }
  return { changes, projectId };
}

/** Références lisibles des objets créés (identifiant → référence), lues dans la base donnée. */
export function refsOf(db: Db, ids: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const r = db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', id);
    if (r) out[id] = r.ref;
  }
  return out;
}

function refsField(raw: string | null): { refs?: Record<string, string> } {
  if (!raw) return {};
  const refs = JSON.parse(raw) as Record<string, string>;
  return Object.keys(refs).length ? { refs } : {};
}

/**
 * Portée résolue d'un objet touché, gardée dans `sync_entity_scope` (tirage filtré, lot L1) : projets de ses lignes à
 * portée (`project`/`link`, toutes extrémités), comptes désignés (`account`), et les marques « jamais remise »
 * (`origin` : jonction absente ; `noAccount` : valeur sans compte servable). Un objet espace n'y laisse rien.
 */
interface EntityScopeMemory {
  projects?: string[];
  accounts?: string[];
  origin?: boolean;
  noAccount?: boolean;
}

/**
 * Portée d'une ligne d'une table à portée déclarée, résolue (chemins suivis) sans décider pour un compte — la même
 * résolution que `rowScopesOf` (L2 : une seule lecture des chemins, partagée entre la mémoire et le fil v2).
 */
function entityScopeOfRow(db: Db, scope: TableScope, row: Record<string, unknown>, cache: ViaCache): EntityScopeMemory {
  const rs = rowScopesOf(db, scope, row, cache);
  if (rs === null) return scope.kind === 'account' ? { noAccount: true } : { origin: true };
  const projects = rs.filter((s): s is { kind: 'project'; projectId: string } => s.kind === 'project').map((s) => s.projectId);
  const accounts = rs.filter((s): s is { kind: 'account'; accountId: string } => s.kind === 'account').map((s) => s.accountId);
  return { ...(projects.length ? { projects } : {}), ...(accounts.length ? { accounts } : {}) };
}

/** Union des portées résolues d'un même identifiant (plusieurs tables peuvent y répondre). */
function mergeEntityScope(acc: EntityScopeMemory | null, add: EntityScopeMemory): EntityScopeMemory {
  if (acc === null) return { ...add };
  if (add.projects) acc.projects = [...new Set([...(acc.projects ?? []), ...add.projects])];
  if (add.accounts) acc.accounts = [...new Set([...(acc.accounts ?? []), ...add.accounts])];
  if (add.origin) acc.origin = true;
  if (add.noAccount) acc.noAccount = true;
  return acc;
}

/**
 * Verdict d'une portée gardée en mémoire pour la vue du compte qui tire — mêmes décisions que `rowVerdict` sur la
 * ligne vivante : « origine seule » et « sans compte » jamais remises ; un autre compte ou un projet non lu retient.
 */
function entityScopeServes(memory: EntityScopeMemory, view: ScopeView): boolean {
  if (memory.origin || memory.noAccount) return false;
  if ((memory.accounts ?? []).some((a) => a !== view.accountId)) return false;
  if ((memory.projects ?? []).some((p) => !view.readableProjects.has(p))) return false;
  return true;
}
