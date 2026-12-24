/**
 * CONTRAT DU MODE ÉQUIPE (D-531) : ce que s'échangent les ordinateurs d'une équipe, quel que soit le transport (dossier partagé ou
 * petit serveur). Conception : `docs/conception/MODE_EQUIPE.md`. Un seul lot modifie ce fichier : le socle.
 *
 * Un **lot de changements** (`TeamOp`) = les lignes écrites par une transaction, dans une seule portée. Son enveloppe
 * (`TeamEnvelope`) est chiffrée puis signée par l'ordinateur ; un transport ne lit que l'enveloppe.
 */
import { z } from 'zod';
import { HLC_PATTERN } from '../team/hlc';
import { TEAM_CELL_RIGHTS, TEAM_RUBRICS } from '../team/profiles';

export const TEAM_ENVELOPE_FORMAT = 'project-os/team-op';
export const TEAM_ENVELOPE_VERSION = 1;

export const TEAM_LIMITS = {
  /** Un geste plus gros part en plusieurs morceaux, appliqués ensemble (`part`). */
  opBytes: 8 * 1024 * 1024,
  parts: 64,
  rows: 50_000,
  columns: 128,
  devices: 512,
  members: 256,
  acts: 1_000,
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

/** Dernier numéro appliqué de chaque ordinateur, dans une portée. Un ordinateur absent : rien reçu de lui. */
export const teamSeenSchema = z.record(uuid, seq).refine((s) => Object.keys(s).length <= TEAM_LIMITS.devices, 'Trop d’ordinateurs.');
export type TeamSeen = z.infer<typeof teamSeenSchema>;

/** Portée : l'équipe (membres, méthodes, personnes, modèles) ou un projet partagé. */
export const teamScopeSchema = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('team') }), z.strictObject({ kind: z.literal('project'), id: uuid })]);
export type TeamScope = z.infer<typeof teamScopeSchema>;
/** Clé texte d'une portée : `team` ou l'identifiant du projet. */
export const teamScopeKey = (scope: TeamScope): string => (scope.kind === 'team' ? 'team' : scope.id);

/** En-tête lisible par le transport : ni nom, ni titre, ni méthode. Tout est couvert par la signature et par le chiffrement. */
export const teamHeaderSchema = z.strictObject({
  format: z.literal(TEAM_ENVELOPE_FORMAT),
  version: z.literal(TEAM_ENVELOPE_VERSION),
  teamId: uuid,
  scope: teamScopeSchema,
  deviceId: uuid,
  /** Compteur de cet ordinateur dans cette portée, à partir de 1, sans trou. */
  seq,
  /** Empreinte de l'enveloppe `seq - 1` du même ordinateur dans la même portée ; `null` pour la première. */
  previous: sha256.nullable(),
  stamp: z.string().regex(HLC_PATTERN),
  /** Lots de cette portée déjà appliqués par l'auteur (hors les siens). */
  seen: teamSeenSchema,
  /** Lots de la portée « équipe » déjà appliqués par l'auteur, les siens compris : droits et méthodes qu'il connaissait. */
  teamSeen: teamSeenSchema,
  /** Clé de la portée qui ferme ce lot. */
  keyId: uuid,
});
export type TeamHeader = z.infer<typeof teamHeaderSchema>;

export const teamEnvelopeSchema = z
  .strictObject({
    header: teamHeaderSchema,
    iv: b64(12),
    tag: b64(16),
    /** Corps chiffré (`TeamOp` en JSON), base64. */
    data: z.string().min(4).max(Math.ceil(TEAM_LIMITS.opBytes / 3) * 4).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    /** Ed25519 sur l'en-tête canonique, `iv`, `tag` et l'empreinte de `data`. */
    signature: b64(64),
  })
  .refine((e) => (e.header.seq === 1) === (e.header.previous === null), 'Le premier lot d’un ordinateur n’a pas de précédent, les autres en ont un.')
  .refine((e) => e.header.seen[e.header.deviceId] === undefined, 'Ses propres lots ne se comptent pas dans « seen ».')
  .refine((e) => e.header.stamp.endsWith(`:${e.header.deviceId}`), 'La date logique est celle d’un autre ordinateur.');
export type TeamEnvelope = z.infer<typeof teamEnvelopeSchema>;

/** Valeur d'une case : celles de SQLite, sans octets bruts (aucune table échangée n'en porte). */
export const teamValueSchema = z.union([z.string(), z.number(), z.null()]);
export type TeamValue = z.infer<typeof teamValueSchema>;

/**
 * Une case : colonne, et clé de premier niveau pour un champ JSON découpé (`{ column: 'fields', key: 'priorite' }`). `value` d'une clé JSON :
 * texte JSON de la valeur ; `null` : clé retirée.
 */
export const teamCellSchema = z.strictObject({ column: ident, key: z.string().min(1).max(200).optional(), value: teamValueSchema });
export type TeamCell = z.infer<typeof teamCellSchema>;

export const TEAM_ROW_KINDS = ['insert', 'update', 'delete', 'purge'] as const;
export const teamRowSchema = z
  .strictObject({
    table: ident,
    /** Valeurs de la clé primaire, dans l'ordre du schéma. */
    key: z.array(z.union([z.string().max(512), z.number()])).min(1).max(8),
    /** `purge` : suppression définitive, l'emporte toujours. */
    kind: z.enum(TEAM_ROW_KINDS),
    /** `insert` : toutes les colonnes échangées ; `update` : les seules changées ; `delete`, `purge` : aucune. */
    cells: z.array(teamCellSchema).max(TEAM_LIMITS.columns * 4),
  })
  .refine((r) => (r.kind === 'delete' || r.kind === 'purge' ? r.cells.length === 0 : r.kind === 'insert' || r.cells.length > 0), 'Cases inattendues pour ce genre d’écriture.')
  .refine((r) => new Set(r.cells.map((c) => JSON.stringify([c.column, c.key ?? null]))).size === r.cells.length, 'Une case est écrite deux fois.');
export type TeamRow = z.infer<typeof teamRowSchema>;

/** Contenu de fichier cité par les lignes : voyage à part, chiffré, par son empreinte en clair. */
export const teamFileSchema = z.strictObject({ sha256, size: z.int().min(0) });

/* ------------------------------------------------------------------ Actes de l'équipe (portée « équipe » seulement) */

const label = z.string().trim().min(1).max(200);
/** Coupure : dernier lot retenu de chaque ordinateur visé, par portée. Ce qui vient après est refusé par tous les postes. */
export const teamCutSchema = z.record(z.union([z.literal('team'), uuid]), teamSeenSchema);
export type TeamCut = z.infer<typeof teamCutSchema>;

export const teamProfileSchema = z.strictObject({ id: uuid, name: label, cells: z.partialRecord(z.enum(TEAM_RUBRICS), z.enum(TEAM_CELL_RIGHTS)) });
/** Ce qu'une personne peut dans un projet : responsable (tout, partage compris), un profil, ou plus rien. */
export const teamAccessSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('owner') }),
  z.strictObject({ kind: z.literal('profile'), profileId: uuid }),
  z.strictObject({ kind: z.literal('none') }),
]);
export type TeamAccess = z.infer<typeof teamAccessSchema>;

const deviceSchema = z.strictObject({
  id: uuid,
  memberId: uuid,
  label,
  /** Clés publiques brutes : signature (Ed25519), échange (X25519). */
  signKey: b64(32),
  exchangeKey: b64(32),
});
const memberSchema = z.strictObject({ id: uuid, name: label, personId: uuid.nullable(), admin: z.boolean() });
/** Clé d'une portée, enfermée pour un ordinateur : X25519 éphémère, HKDF-SHA-256, AES-256-GCM. */
const keyForDeviceSchema = z.strictObject({ deviceId: uuid, ephemeral: b64(32), iv: b64(12), data: b64(32), tag: b64(16) });

export const teamActSchema = z.discriminatedUnion('kind', [
  /** Premier acte, une seule fois : le créateur et son ordinateur. */
  z.strictObject({ kind: z.literal('open'), name: label, member: memberSchema, device: deviceSchema }),
  z.strictObject({ kind: z.literal('member-add'), member: memberSchema }),
  z.strictObject({ kind: z.literal('member-admin'), memberId: uuid, admin: z.boolean(), cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('member-remove'), memberId: uuid, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('device-add'), device: deviceSchema }),
  z.strictObject({ kind: z.literal('device-remove'), deviceId: uuid, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('profile-set'), profile: teamProfileSchema, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('profile-remove'), profileId: uuid, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('project-share'), projectId: uuid, ownerId: uuid }),
  z.strictObject({ kind: z.literal('project-unshare'), projectId: uuid, cut: teamCutSchema }),
  z.strictObject({ kind: z.literal('access-set'), projectId: uuid, memberId: uuid, access: teamAccessSchema, cut: teamCutSchema }),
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
  rows: z.array(teamRowSchema).max(TEAM_LIMITS.rows),
  files: z.array(teamFileSchema).max(TEAM_LIMITS.rows),
  acts: z.array(teamActSchema).max(TEAM_LIMITS.acts),
});
export type TeamOp = z.infer<typeof teamOpSchema>;

/* ------------------------------------------------------------------ Transport */

/** Où en est un ordinateur dans une portée : son dernier lot déposé et l'empreinte de son enveloppe. */
export interface TeamHead {
  scope: string;
  deviceId: string;
  seq: number;
  sha256: string;
}

/** Contenu chiffré d'un fichier, ou instantané d'une portée, tel que le transport le garde : un nom opaque et des octets. */
export interface TeamBlobRef {
  scope: string;
  name: string;
}

/**
 * Transport d'une équipe. Il garde et rend, sans rien lire ni juger : signature, suite des numéros, droits et déchiffrement sont contrôlés par le
 * poste qui reçoit. Ne répond pas ou répond faux : les gestes de la personne n'en dépendent jamais.
 */
export interface TeamTransport {
  heads(signal: AbortSignal): Promise<TeamHead[]>;
  /** Enveloppes `from` à `to` comprises, dans l'ordre ; moins si le transport ne les a pas toutes. */
  read(range: { scope: string; deviceId: string; from: number; to: number }, signal: AbortSignal): Promise<Uint8Array[]>;
  /** Dépose la suite des lots de **cet** ordinateur. Rejouer un dépôt identique est sans effet ; un numéro déjà pris par un autre contenu est refusé. */
  append(scope: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal): Promise<void>;
  putBlob(ref: TeamBlobRef, bytes: Uint8Array, signal: AbortSignal): Promise<void>;
  /** `null` : le transport ne l'a pas (encore). */
  getBlob(ref: TeamBlobRef, signal: AbortSignal): Promise<Uint8Array | null>;
  /** Prévient qu'il y a peut-être du neuf ; rend l'arrêt de l'écoute. */
  watch(onNews: () => void): () => void;
}
