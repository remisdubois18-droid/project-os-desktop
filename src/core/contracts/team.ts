/**
 * CONTRAT DU MODE ÉQUIPE (D-531) : ce que s'échangent les ordinateurs d'une équipe, quel que soit le transport (dossier partagé ou
 * petit serveur). Conception : `docs/conception/MODE_EQUIPE.md`. Un seul lot modifie ce fichier : le socle.
 *
 * Un **lot de changements** (`TeamOp`) = les lignes écrites par une transaction, dans une seule portée. Son enveloppe
 * (`TeamEnvelope`) est chiffrée puis signée par l'ordinateur ; un transport ne lit que l'enveloppe.
 */
import { z } from 'zod';
import { canonicalJson } from '../domain/canonical';
import { HLC_PATTERN } from '../team/hlc';
import { TEAM_CELL_RIGHTS, TEAM_RUBRICS } from '../team/profiles';

export const TEAM_ENVELOPE_FORMAT = 'project-os/team-op';
/** Version écrite aujourd'hui. 2 : le corps est réduit avant d'être chiffré (D-683). Les lots de la version 1 se relisent toujours. */
export const TEAM_ENVELOPE_VERSION = 2;

export const TEAM_LIMITS = {
  /** Un geste plus gros part en plusieurs morceaux, appliqués ensemble (`part`). */
  opBytes: 8 * 1024 * 1024,
  parts: 64,
  rows: 50_000,
  columns: 128,
  /** Texte plus long : il part en contenu à part (`large`), pas dans la case. */
  cellChars: 256 * 1024,
  devices: 512,
  acts: 1_000,
  /** Signe passager d'un ordinateur (`TeamPulse`). */
  pulseBytes: 16 * 1024,
} as const;

const uuid = z.uuid().refine((v) => v === v.toLowerCase(), 'Identifiant en minuscules attendu.');
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
/** Base64 canonique d'un nombre exact d'octets. */
const b64 = (bytes: number) => {
  const rest = bytes % 3;
  const body = `[A-Za-z0-9+/]{${Math.floor(bytes / 3) * 4}}`;
  const tail = rest === 0 ? '' : rest === 1 ? '[A-Za-z0-9+/][AQgw]==' : '[A-Za-z0-9+/]{2}[AEIMQUYcgkosw048]=';
  return z.string().regex(new RegExp(`^${body}${tail}$`));
};
/** Nom SQL simple : jamais autre chose n'entre dans une requête. */
const ident = z.string().max(64).regex(/^[a-z_][a-z0-9_]*$/);
const seq = z.int().min(1);
/** Base64 canonique, longueur libre. */
const isBase64 = (v: string): boolean => v.length % 4 === 0 && /^[A-Za-z0-9+/]*(?:[AQgw]==|[AEIMQUYcgkosw048]=)?$/.test(v);

/** Dernier numéro reçu et jugé (accepté ou refusé) de chaque ordinateur, dans une portée. Un ordinateur absent : rien reçu de lui. */
export const teamSeenSchema = z.record(uuid, seq).refine((s) => Object.keys(s).length <= TEAM_LIMITS.devices, 'Trop d’ordinateurs.');
export type TeamSeen = z.infer<typeof teamSeenSchema>;

/** Un lot cité par son numéro et son empreinte : deux lots différents sous le même numéro se voient. */
export const teamHeadSchema = z.strictObject({ seq, sha256 });
export const teamHeadsSchema = z.record(uuid, teamHeadSchema).refine((s) => Object.keys(s).length <= TEAM_LIMITS.devices, 'Trop d’ordinateurs.');
export type TeamHeads = z.infer<typeof teamHeadsSchema>;

/**
 * Portée : ce qui s'échange ensemble, avec sa propre clé. `team` : membres, méthodes, personnes, modèles ; `admins` : ce que seuls les
 * administrateurs lisent ; `project` et `time` : un projet partagé, et ses temps à part. `by` : ordinateur qui a partagé le projet ; personne d'autre
 * ne peut donc prendre la main sur cette portée en partageant le même projet.
 */
export const teamScopeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('team') }),
  z.strictObject({ kind: z.literal('admins') }),
  z.strictObject({ kind: z.literal('project'), id: uuid, by: uuid }),
  z.strictObject({ kind: z.literal('time'), id: uuid, by: uuid }),
]);
export type TeamScope = z.infer<typeof teamScopeSchema>;
/** Clé texte d'une portée, utilisable comme nom de dossier : `team`, `admins`, `project.<projet>.<ordinateur>`, `time.<projet>.<ordinateur>`. */
export const teamScopeKey = (scope: TeamScope): string => (scope.kind === 'team' || scope.kind === 'admins' ? scope.kind : `${scope.kind}.${scope.id}.${scope.by}`);
const UUID_TEXT = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const TEAM_SCOPE_KEY_PATTERN = new RegExp(`^(?:team|admins|(?:project|time)\\.${UUID_TEXT}\\.${UUID_TEXT})$`);

/** En-tête lisible par le transport : ni nom, ni titre, ni méthode. Tout est couvert par la signature et par le chiffrement. */
export const teamHeaderSchema = z.strictObject({
  format: z.literal(TEAM_ENVELOPE_FORMAT),
  version: z.union([z.literal(1), z.literal(TEAM_ENVELOPE_VERSION)]),
  teamId: uuid,
  scope: teamScopeSchema,
  deviceId: uuid,
  /** Compteur de cet ordinateur dans cette portée, à partir de 1, sans trou. */
  seq,
  /** Empreinte de l'enveloppe `seq - 1` du même ordinateur dans la même portée ; `null` pour la première. */
  previous: sha256.nullable(),
  stamp: z.string().regex(HLC_PATTERN),
  /**
   * Lots de cette portée reçus par l'auteur (hors les siens) **depuis son lot d'avant** : les seuls ordinateurs qui ont avancé. La liste entière se
   * reconstruit avec `extendHeads`.
   */
  seen: teamHeadsSchema,
  /** De même pour la portée « équipe », les siens compris : droits qu'il connaissait. Vide dans un lot de la portée « équipe », où `seen` suffit. */
  teamSeen: teamHeadsSchema,
  /** Clé de la portée qui ferme ce lot. */
  keyId: uuid,
});
export type TeamHeader = z.infer<typeof teamHeaderSchema>;

export const teamEnvelopeSchema = z
  .strictObject({
    header: teamHeaderSchema,
    iv: b64(12),
    tag: b64(16),
    /** Corps chiffré (`TeamOp` en JSON, réduit à partir de la version 2), base64. */
    data: z
      .string()
      .min(4)
      .max(Math.ceil(TEAM_LIMITS.opBytes / 3) * 4)
      .refine(isBase64, 'Base64 mal formé.'),
    /** Ed25519 sur `teamSignedText`. */
    signature: b64(64),
  })
  .refine((e) => (e.header.seq === 1) === (e.header.previous === null), 'Le premier lot d’un ordinateur n’a pas de précédent, les autres en ont un.')
  .refine((e) => e.header.seen[e.header.deviceId] === undefined, 'Ses propres lots ne se comptent pas dans « seen ».')
  .refine((e) => e.header.stamp.endsWith(`:${e.header.deviceId}`), 'La date logique est celle d’un autre ordinateur.');
export type TeamEnvelope = z.infer<typeof teamEnvelopeSchema>;

/** L'enveloppe sans son contenu : de quoi vérifier la signature et recalculer l'empreinte. `data` : empreinte du texte base64. */
export const teamSealSchema = z.strictObject({ header: teamHeaderSchema, iv: b64(12), tag: b64(16), data: sha256, signature: b64(64) });
export type TeamSeal = z.infer<typeof teamSealSchema>;

/*
 * Textes exacts, en UTF-8. Un poste refuse une enveloppe dont les octets reçus diffèrent de `canonicalJson(enveloppe)`.
 * - données associées du chiffrement : `teamAssociatedText(header)` ;
 * - signature : `teamSignedText(seal)` ;
 * - empreinte d'un lot (`previous`, `seen`, `heads`) : SHA-256 de `teamSealText(seal)`.
 */
export const teamAssociatedText = (header: TeamHeader): string => `project-os/team-op/1/corps\n${canonicalJson(header)}`;
export const teamSignedText = ({ header, iv, tag, data }: Omit<TeamSeal, 'signature'>): string => `project-os/team-op/1/signature\n${canonicalJson({ header, iv, tag, data })}`;
export const teamSealText = (seal: TeamSeal): string => `project-os/team-op/1/empreinte\n${canonicalJson(seal)}`;

/** Valeur d'une case : celles de SQLite, sans octets bruts (aucune table échangée n'en porte). */
export const teamValueSchema = z.union([z.string().max(TEAM_LIMITS.cellChars), z.number(), z.null()]);
export type TeamValue = z.infer<typeof teamValueSchema>;

/**
 * Une case : colonne, et clé de premier niveau pour un champ JSON découpé (`{ column: 'fields', key: 'priorite' }`). `value` d'une clé JSON :
 * texte JSON de la valeur ; `null` : clé retirée. `large` : texte trop long pour la case, cité par son empreinte et présent dans `files`.
 */
const cellPlace = { column: ident, key: z.string().min(1).max(200).optional() };
export const teamCellSchema = z.union([z.strictObject({ ...cellPlace, value: teamValueSchema }), z.strictObject({ ...cellPlace, large: sha256 })]);
export type TeamCell = z.infer<typeof teamCellSchema>;

export const TEAM_ROW_KINDS = ['insert', 'update', 'delete', 'purge'] as const;
export const teamRowSchema = z
  .strictObject({
    table: ident,
    /**
     * Valeurs de la clé d'échange : la clé primaire, sauf si elle est un numéro propre au poste (`events` : `id`, pas `seq`). Un tel numéro ne part
     * jamais, ni comme clé, ni dans une colonne qui le cite : le module de la table déclare la traduction.
     */
    key: z.array(z.union([z.string().max(512), z.number()])).min(1).max(8),
    /** `purge` : suppression définitive, l'emporte toujours. */
    kind: z.enum(TEAM_ROW_KINDS),
    /** `insert` : toutes les colonnes échangées ; `update` : les seules changées ; `delete`, `purge` : aucune. */
    cells: z.array(teamCellSchema).max(TEAM_LIMITS.columns * 4),
  })
  .refine((r) => (r.kind === 'delete' || r.kind === 'purge' ? r.cells.length === 0 : r.kind === 'insert' || r.cells.length > 0), 'Cases inattendues pour ce genre d’écriture.')
  .refine((r) => new Set(r.cells.map((c) => JSON.stringify([c.column, c.key ?? null]))).size === r.cells.length, 'Une case est écrite deux fois.')
  .refine((r) => r.cells.every((c) => c.key === undefined || !r.cells.some((o) => o.column === c.column && o.key === undefined)), 'Une colonne est écrite entière et par clé.');
export type TeamRow = z.infer<typeof teamRowSchema>;

/** Contenu de fichier cité par les lignes : voyage à part, chiffré, par son empreinte en clair. */
export const teamFileSchema = z.strictObject({ sha256, size: z.int().min(0) });

/* ------------------------------------------------------------------ Actes de l'équipe (portée « équipe » seulement) */

const label = z.string().trim().min(1).max(200);
/**
 * Coupure : par portée, dernier lot de chaque ordinateur jugé selon la règle **d'avant** l'acte ; la suite l'est selon l'acte. L'empreinte dit quelle
 * version vaut si l'ordinateur en a écrit deux. Un ordinateur absent d'une portée citée y vaut 0. La portée « équipe » ne se cite pas : sa coupure
 * est ce que l'auteur de l'acte avait reçu.
 *
 * Une portée non citée laisse un trou : l'acte n'y vaut que pour les lots dont l'auteur dit le connaître. Un retrait cite donc toutes les portées
 * (`project` et `time` à part), d'après les `heads` du transport ; `TeamState.openCuts` dit ce qu'il reste à compléter.
 */
export const teamCutSchema = z.record(z.string().regex(TEAM_SCOPE_KEY_PATTERN).refine((k) => k !== 'team', 'La portée « équipe » ne se cite pas.'), teamHeadsSchema);
export type TeamCut = z.infer<typeof teamCutSchema>;

export const teamProfileSchema = z.strictObject({ id: uuid, name: label, cells: z.partialRecord(z.enum(TEAM_RUBRICS), z.enum(TEAM_CELL_RIGHTS)) });
/** Ce qu'une personne peut dans un projet : responsable (tout, partage compris), un profil, ou plus rien. */
export const teamAccessSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('owner') }),
  z.strictObject({ kind: z.literal('profile'), profileId: uuid }),
  z.strictObject({ kind: z.literal('none') }),
]);
export type TeamAccess = z.infer<typeof teamAccessSchema>;

/** `id` : tiré de l'empreinte de `signKey` (`teamIdOfKey`), donc jamais celui d'une autre clé. */
export const teamDeviceSchema = z.strictObject({
  id: uuid,
  memberId: uuid,
  label,
  /** Clés publiques brutes : signature (Ed25519), échange (X25519). */
  signKey: b64(32),
  exchangeKey: b64(32),
  /** Signature de `teamDeviceText` par `signKey` : personne n'inscrit l'ordinateur d'un autre sous son propre nom. */
  proof: b64(64),
  /** Feuille de secours imprimée (D-547) : ses clés viennent des mots de la feuille. Personne ne l'attend, et elle ne lit que la portée « équipe ». */
  rescue: z.literal(true).optional(),
});
export type TeamDevice = z.infer<typeof teamDeviceSchema>;
export const teamDeviceText = (teamId: string, { proof: _proof, ...device }: TeamDevice): string => `project-os/team-device/1\n${canonicalJson({ teamId, ...device })}`;
/** `personId` relie à la fiche de personne : quelqu'un qui revient reçoit un nouveau membre, avec la même fiche. */
const memberSchema = z.strictObject({ id: uuid, name: label, personId: uuid.nullable(), admin: z.boolean() });
/** Clé d'une portée, enfermée pour un ordinateur : X25519 éphémère, HKDF-SHA-256, AES-256-GCM, données associées `teamKeyText`. */
export const teamKeyText = (at: { teamId: string; scope: TeamScope; keyId: string; deviceId: string; ephemeral: string }): string => `project-os/team-key/1\n${canonicalJson(at)}`;
const keyForDeviceSchema = z.strictObject({ deviceId: uuid, ephemeral: b64(32), iv: b64(12), data: b64(32), tag: b64(16) });

const projectScopeSchema = z.strictObject({ kind: z.literal('project'), id: uuid, by: uuid });
export type TeamProjectScope = z.infer<typeof projectScopeSchema>;

/** Qui peut signer quoi, et ce qui en résulte : `src/core/team/acts.ts`. */
export const teamActSchema = z.discriminatedUnion('kind', [
  /** Premier acte du premier lot : le créateur et son ordinateur. L'invitation porte l'empreinte de ce lot, seul départ reconnu. */
  z.strictObject({ kind: z.literal('open'), name: label, member: memberSchema, device: teamDeviceSchema }),
  z.strictObject({ kind: z.literal('member-add'), member: memberSchema }),
  /** Retrait et fin de nomination : toujours par quelqu'un de rang supérieur. Partir, c'est retirer ses propres ordinateurs. */
  z.strictObject({ kind: z.literal('member-admin'), memberId: uuid, admin: z.boolean(), cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('member-remove'), memberId: uuid, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('device-add'), device: teamDeviceSchema }),
  /**
   * `notStolen` : retrait déjà fait par un autre ordinateur de la personne ; un administrateur, qui n'est pas elle, répond que cet ordinateur n'a été ni perdu
   * ni volé. `cut` cite alors tout ce qu'il a reçu. De la personne elle-même, l'acte est refusé.
   */
  z.strictObject({ kind: z.literal('device-remove'), deviceId: uuid, cut: teamCutSchema, notStolen: z.literal(true).optional() }),
  /**
   * D-549. Un administrateur nomme l'équipe ou un membre, chacun ses propres ordinateurs. Ce qu'a signé l'ordinateur ne change pas : ce nom s'affiche
   * à la place du premier. Un membre garde tous ses noms, et ne prend pas celui, d'hier ou d'aujourd'hui, d'un autre.
   */
  z.strictObject({
    kind: z.literal('rename'),
    target: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('team') }), z.strictObject({ kind: z.literal('member'), id: uuid }), z.strictObject({ kind: z.literal('device'), id: uuid })]),
    name: label,
  }),
  z.strictObject({ kind: z.literal('profile-set'), profile: teamProfileSchema, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('profile-remove'), profileId: uuid, cut: teamCutSchema }),
  /** Même ordinateur, même portée, même numéro, deux contenus : la preuve suffit, tout membre peut la déposer. */
  z.strictObject({ kind: z.literal('device-forked'), first: teamSealSchema, second: teamSealSchema }),
  /** `project` : la portée `project` ; elle vaut aussi pour sa portée `time`. Signé par l'ordinateur `by`, dont le membre est responsable du projet. */
  z.strictObject({ kind: z.literal('project-share'), project: projectScopeSchema }),
  z.strictObject({ kind: z.literal('project-unshare'), project: projectScopeSchema, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('access-set'), project: projectScopeSchema, memberId: uuid, access: teamAccessSchema, cut: teamCutSchema }),
  /** `keyId` : tiré de l'empreinte de la clé (`teamIdOfKey`). Un `keyId` déjà connu : la même clé remise à d'autres ordinateurs. */
  z.strictObject({ kind: z.literal('key-turn'), scope: teamScopeSchema, keyId: uuid, for: z.array(keyForDeviceSchema).min(1).max(TEAM_LIMITS.devices) }),
]);
export type TeamAct = z.infer<typeof teamActSchema>;

/* ------------------------------------------------------------------ Corps d'un lot */

export const teamOpSchema = z.strictObject({
  id: uuid,
  /** Geste de la personne : les lots d'une même transaction, dans plusieurs portées, portent le même. */
  gestureId: uuid,
  memberId: uuid,
  /** Méthode d'API du geste, pour l'historique et l'affichage ; ne donne aucun droit. */
  method: z.string().min(1).max(120),
  /** Heure du poste de l'auteur (ISO, temps universel), pour l'affichage. */
  at: z.iso.datetime(),
  /** Empreinte de la liste ordonnée des migrations appliquées chez l'auteur. */
  schema: sha256,
  part: z.strictObject({ n: z.int().min(1), of: z.int().min(1).max(TEAM_LIMITS.parts) }).refine((p) => p.n <= p.of, 'Morceau hors du compte.'),
  /** Effet **net** du geste : une ligne au plus par clé (retirée puis recréée = une seule écriture). */
  rows: z
    .array(teamRowSchema)
    .max(TEAM_LIMITS.rows)
    .refine((rows) => new Set(rows.map((r) => JSON.stringify([r.table, r.key]))).size === rows.length, 'Une ligne est écrite deux fois.'),
  files: z.array(teamFileSchema).max(TEAM_LIMITS.rows),
  acts: z.array(teamActSchema).max(TEAM_LIMITS.acts),
});
export type TeamOp = z.infer<typeof teamOpSchema>;

/** Ce que l'en-tête et le corps doivent dire ensemble ; `null` : rien à redire. Un lot fautif est refusé, et compte comme reçu. */
export function teamOpProblem(header: TeamHeader, op: TeamOp): string | null {
  const team = header.scope.kind === 'team';
  if (op.acts.length > 0 && !team) return 'Des actes hors de la portée « équipe ».';
  if (team && Object.keys(header.teamSeen).length > 0) return '« teamSeen » ne sert pas dans la portée « équipe ».';
  if (op.acts.some((act, i) => act.kind === 'open' && (i > 0 || header.seq > 1))) return 'Une ouverture ailleurs qu’au départ.';
  const files = new Set(op.files.map((f) => f.sha256));
  if (op.rows.some((r) => r.cells.some((c) => 'large' in c && !files.has(c.large)))) return 'Un texte long manque à la liste des contenus.';
  return null;
}

/* ------------------------------------------------------------------ Instantané et demande d'entrée */

/**
 * État complet d'une portée à un moment, pour faire entrer un ordinateur et retirer les vieux lots. Ne vaut que signé par un administrateur ou un
 * responsable du projet : un lecteur ne doit pas pouvoir fabriquer un état. La portée « équipe » n'en a pas : ses lots se gardent tous.
 */
export const teamSnapshotSchema = z.strictObject({
  format: z.literal('project-os/team-snapshot'),
  version: z.literal(1),
  teamId: uuid,
  scope: teamScopeSchema.refine((s) => s.kind !== 'team', 'La portée « équipe » se rejoue depuis son ouverture.'),
  deviceId: uuid,
  stamp: z.string().regex(HLC_PATTERN),
  /** Liste entière, l'ordinateur auteur compris. */
  heads: teamHeadsSchema,
  teamHeads: teamHeadsSchema,
  schema: sha256,
  keyId: uuid,
  /** Morceaux chiffrés, dans l'ordre. */
  parts: z.array(z.strictObject({ sha256, size: z.int().min(1) })).min(1).max(100_000),
  /** Ed25519 sur `teamSnapshotText`. */
  signature: b64(64),
});
export type TeamSnapshot = z.infer<typeof teamSnapshotSchema>;
export const teamSnapshotText = ({ signature: _signature, ...rest }: TeamSnapshot): string => `project-os/team-snapshot/1\n${canonicalJson(rest)}`;

/* ------------------------------------------------------------------ Transport */

/** Où en est un ordinateur dans une portée. */
export interface TeamHead {
  scope: string;
  deviceId: string;
  /** Premier lot encore gardé : avant lui, il faut un instantané. */
  first: number;
  /** Dernier lot déposé, et son empreinte annoncée. */
  seq: number;
  sha256: string;
}

/** `file` : contenu chiffré ; `snapshot` : manifeste et morceaux d'un instantané ; `join` : demande d'entrée et réponses, portée `team`. */
export const TEAM_BLOB_KINDS = ['file', 'snapshot', 'join'] as const;
/** Octets opaques que le transport garde sous un nom : minuscules, chiffres, `-`, `_` et `.`. */
export interface TeamBlobRef {
  scope: string;
  kind: (typeof TEAM_BLOB_KINDS)[number];
  name: string;
}

/**
 * Refus d'un transport, reconnu par `reason` : `retired` (lots retirés par le ménage : prendre un instantané), `gap` (trou dans la suite : renvoyer
 * depuis `last + 1`), `taken` (ce numéro porte déjà un autre contenu : identité copiée ou base restaurée), `damaged` (lot
 * illisible chez le transport : un autre ordinateur peut le redéposer), `away` (injoignable).
 */
export class TeamTransportError extends Error {
  constructor(
    readonly reason: 'retired' | 'gap' | 'taken' | 'damaged' | 'away',
    message: string,
    readonly last?: number,
  ) {
    super(message);
    this.name = 'TeamTransportError';
  }
}

/** Dernier signe d'un ordinateur : ce qu'il dit avoir reçu, par portée. */
export interface TeamSign {
  deviceId: string;
  at: string;
  received: Record<string, TeamSeen>;
}

/**
 * Signe passager d'un ordinateur (D-540) : « je suis là, cette fiche est ouverte ». Le dernier remplace le précédent, rien n'est gardé, et il n'annonce
 * aucun lot. Fermé et signé par son auteur (`modules/team/life/pulse.ts`) : le transport n'en lit rien.
 */
export interface TeamPulse {
  deviceId: string;
  /** À l'horloge de la place, comme `TeamSign`. */
  at: string;
  bytes: Uint8Array;
}

/**
 * Transport d'une équipe. Il garde et rend, sans rien lire ni juger : signature, suite des numéros, droits et déchiffrement sont contrôlés par le
 * poste qui reçoit. Ne répond pas ou répond faux : les gestes de la personne n'en dépendent jamais.
 */
export interface TeamTransport {
  heads(signal: AbortSignal): Promise<TeamHead[]>;
  /** Enveloppes à partir de `from`, dans l'ordre, jusqu'à `to` au plus ; peut en rendre moins : redemander la suite jusqu'à une réponse vide. */
  read(range: { scope: string; deviceId: string; from: number; to: number }, signal: AbortSignal): Promise<Uint8Array[]>;
  /** Dépose la suite des lots de **cet** ordinateur. Rejouer un dépôt identique est sans effet. L'auteur garde ses enveloppes jusqu'à leur retrait. */
  append(scope: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal): Promise<void>;
  /** Dit ce que cet ordinateur a reçu, même s'il n'écrit jamais. */
  acknowledge(received: Record<string, TeamSeen>, signal: AbortSignal): Promise<void>;
  signs(signal: AbortSignal): Promise<TeamSign[]>;
  /** Remplace le signe passager de cet ordinateur, `TEAM_LIMITS.pulseBytes` au plus ; `null` : le retire. Ne réveille pas les autres (`watch`). */
  pulse(bytes: Uint8Array | null, signal: AbortSignal): Promise<void>;
  /** Le dernier signe de chacun, celui d'ici compris ; un signe trop gros ou illisible n'y est pas. */
  pulses(signal: AbortSignal): Promise<TeamPulse[]>;
  /** Retire ses **propres** lots jusqu'à `upTo` compris, jamais le dernier, jamais dans la portée « équipe ». */
  retire(scope: string, upTo: number, signal: AbortSignal): Promise<void>;
  putBlob(ref: TeamBlobRef, bytes: Uint8Array, signal: AbortSignal): Promise<void>;
  /**
   * `null` : le transport ne l'a pas (encore). Plusieurs ordinateurs peuvent déposer le même nom : `fits` dit si un exemplaire est le bon, sinon le
   * transport essaie le suivant. Sans lui, un faux exemplaire masquerait le vrai.
   */
  getBlob(ref: TeamBlobRef, signal: AbortSignal, fits?: (bytes: Uint8Array) => boolean): Promise<Uint8Array | null>;
  listBlobs(scope: string, kind: TeamBlobRef['kind'], signal: AbortSignal): Promise<{ name: string; size: number }[]>;
  removeBlob(ref: TeamBlobRef, signal: AbortSignal): Promise<void>;
  /** Prévient qu'il y a peut-être du neuf ; rend l'arrêt de l'écoute. */
  watch(onNews: () => void): () => void;
}
