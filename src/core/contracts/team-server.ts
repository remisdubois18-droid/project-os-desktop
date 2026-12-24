/**
 * CONTRAT DU PETIT SERVEUR D'ÉQUIPE (D-541) : ce que se disent l'application et `src/team-server/`. Le serveur garde les mêmes lots que le dossier
 * partagé, sans pouvoir les lire : il ne voit que des identifiants au hasard, des clés publiques, des dates et des tailles.
 *
 * Entrée : l'ordinateur signe un défi avec sa clé, et reçoit un accès de 24 heures. Le serveur ne sait pas lire qui est membre ; les ordinateurs
 * d'administrateurs le lui disent (`accessListSchema`), et son avis est relu à chaque demande : un retrait coupe tout de suite.
 */
import { z } from 'zod';
import { canonicalJson } from '../domain/canonical';
import { TEAM_BLOB_KINDS, TEAM_LIMITS, TEAM_SCOPE_KEY_PATTERN, teamSeenSchema, type TeamHead, type TeamSeen } from './team';

export const TEAM_SERVER_FORMAT = 'project-os/team-server';
export const TEAM_SERVER_VERSION = 1;
export const TEAM_SERVER_PORT = 8743;

export const TEAM_SERVER_LIMITS = {
  /** Corps JSON d'un ordinateur connu, et de quelqu'un qui ne s'est pas encore présenté. */
  jsonBytes: 4 * 1024 * 1024,
  helloBytes: 16 * 1024,
  /** Une enveloppe, une suite de lots déposée d'un coup, une lecture. */
  envelopeBytes: 12 * 1024 * 1024,
  framesBytes: 20 * 1024 * 1024 + 4 * 500,
  readBytes: 4 * 1024 * 1024,
  lots: 500,
  blobBytes: 512 * 1024 * 1024,
  /** Dépôts d'un invité : sa demande seulement. */
  guestBlobBytes: 64 * 1024,
  guestBlobs: 8,
  /** Dépôts d'invités pour une même invitation, et en tout ; retirés après 30 jours sans suite. */
  doorBlobs: 16,
  allGuestBlobs: 512,
  guestMs: 30 * 24 * 3600_000,
  /** Ordinateurs qu'une liste d'accès peut citer, retirés compris : tous ceux que l'équipe a eus. Un lot, lui, n'en cite que `TEAM_LIMITS.devices`. */
  listed: 4_096,
  /** Pour une même personne, tous ses ordinateurs ensemble : suites de lots et contenus. `allScopes` : la liste des lots reste lisible d'un coup. */
  scopes: 4_096,
  allScopes: 100_000,
  blobs: 50_000,
  /** Contenus en tout : la liste de leurs noms reste lisible d'un coup. */
  allBlobs: 200_000,
  /** Ce que tous les ordinateurs d'une personne disent avoir reçu : tous ensemble, ils ne remplissent pas le disque. */
  personReceived: 8 * 1024 * 1024,
  /** Grosses réponses en route, et envois en route, pour une même personne. */
  personAnswers: 4,
  /** Une connexion où plus rien ne passe pendant une demande est coupée. C'est elle qui veille : un gros contenu peut passer des heures sur une ligne lente. */
  stallMs: 60_000,
  requestMs: 6 * 3600_000,
  /** Avant de s'être présenté : temps pour envoyer toute sa demande, et connexions en tout. */
  strangerMs: 30_000,
  strangers: 1_000,
  /** Connexions d'une même personne, tous ses ordinateurs ensemble. */
  personConnections: 100,
  /** Un signe passager plus vieux n'est plus rendu. */
  pulseMs: 5 * 60_000,
  /** Connexions ouvertes par une même machine. */
  peerConnections: 500,
  sessionMs: 24 * 3600_000,
  challengeMs: 60_000,
  /** Une écoute rend la main au bout de ce délai, même sans nouveauté. */
  listenMs: 25_000,
} as const;

const uuid = z.uuid().refine((v) => v === v.toLowerCase());
const key32 = z.string().regex(/^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/);
const signature = z.string().regex(/^[A-Za-z0-9+/]{85}[AQgw]==$/);

export const scopeKeySchema = z.string().regex(TEAM_SCOPE_KEY_PATTERN);
export const blobKindSchema = z.enum(TEAM_BLOB_KINDS);
export const deviceKeySchema = z.strictObject({ id: uuid, signKey: key32 });
export type DeviceKey = z.infer<typeof deviceKeySchema>;

/** Ordinateur admis. `memberId` : identifiant au hasard ; le nom de la personne et celui de l'ordinateur ne sont jamais envoyés. */
export const accessDeviceSchema = z.strictObject({ id: uuid, memberId: uuid, signKey: key32, admin: z.boolean() });
export type AccessDevice = z.infer<typeof accessDeviceSchema>;
/** Dernier lot d'équipe de chaque ordinateur, retirés compris. */
export const accessSeenSchema = z.record(uuid, z.int().min(1)).refine((s) => Object.keys(s).length <= TEAM_SERVER_LIMITS.listed);
/**
 * Ordinateurs admis, d'après les lots `seen` de la portée « équipe » (les siens compris). `out` : ordinateurs déjà sortis de l'équipe. Le serveur n'en a
 * peut-être jamais connu certains, et c'est lui qui doit leur apprendre leur sortie.
 */
export const accessListSchema = z.strictObject({ seen: accessSeenSchema, devices: z.array(accessDeviceSchema).min(1).max(TEAM_SERVER_LIMITS.listed), out: z.array(accessDeviceSchema).max(TEAM_SERVER_LIMITS.listed).optional() });
export type AccessList = z.infer<typeof accessListSchema>;
/** Un membre inscrit lui-même un autre de ses ordinateurs. `seq` : son dernier lot d'équipe, qui le dit ; une liste d'avant ne l'efface pas. */
export const accessAddSchema = z.strictObject({ seq: z.int().min(1), devices: z.array(deviceKeySchema).min(1).max(16) });
/** Texte dont l'empreinte dit si deux listes admettent les mêmes ordinateurs. */
export const accessText = (devices: readonly AccessDevice[]): string => canonicalJson([...devices].sort((a, b) => (a.id < b.id ? -1 : 1)));

/** `code` : code d'installation, pour ouvrir l'équipe sur un serveur neuf ou y reprendre la main. */
export const helloSchema = z.strictObject({ teamId: uuid, device: deviceKeySchema, nonce: z.string().max(200), signature, code: z.string().max(100).optional() });
/**
 * Texte signé pour entrer. `audience` : le serveur que l'ordinateur croit joindre (empreinte de son certificat, ou son nom) ; une signature obtenue par
 * un faux serveur n'ouvre donc pas le vrai.
 */
export const helloText = (at: { audience: string; teamId: string; deviceId: string; nonce: string }): string => `project-os/team-server/1/entree\n${canonicalJson(at)}`;
export const pinnedAudience = (pin: string): string => `sha256:${pin}`;

/** `guest` : ordinateur inconnu du serveur, qui ne peut que demander à entrer ; `gone` : écarté, il ne peut que lire jusqu'à son retrait. */
export type ServerRole = 'admin' | 'member' | 'guest' | 'gone';
export interface ServerState {
  format: typeof TEAM_SERVER_FORMAT;
  version: number;
  teamId: string | null;
}
export interface ServerWelcome {
  token: string;
  role: ServerRole;
}
export interface ServerHeads {
  role: ServerRole;
  heads: TeamHead[];
  /** Pour un membre : empreinte de `accessText`, et ordinateurs de sa personne admis (`mine`) et écartés (`out`). */
  access: { sha256: string; mine: string[]; out: string[] } | null;
  /** Repère à redonner (`depuis`) ; `partial` : seules les suites changées depuis celui de la demande sont là. */
  at?: string | undefined;
  partial?: boolean | undefined;
}
export interface ServerSign {
  deviceId: string;
  at: string;
  received: Record<string, TeamSeen>;
}
export const serverHeadsSchema = z.object({
  role: z.enum(['admin', 'member', 'guest', 'gone']),
  heads: z.array(z.object({ scope: scopeKeySchema, deviceId: uuid, first: z.int().min(1), seq: z.int().min(1), sha256: z.string().regex(/^[0-9a-f]{64}$/) })),
  access: z.object({ sha256: z.string(), mine: z.array(z.string()), out: z.array(z.string()) }).nullable(),
  at: z.string().max(200).optional(),
  partial: z.boolean().optional(),
});
export const serverStateSchema = z.object({ format: z.literal(TEAM_SERVER_FORMAT), version: z.int(), teamId: uuid.nullable() });
export const serverWelcomeSchema = z.object({ token: z.string().min(20).max(200), role: z.enum(['admin', 'member', 'guest', 'gone']) });
export const serverSignsSchema = z.array(z.object({ deviceId: uuid, at: z.iso.datetime(), received: z.record(scopeKeySchema, teamSeenSchema) }));
/** Signes passagers (D-540) : `data` en base64. Le serveur les tient en mémoire seulement, `TEAM_SERVER_LIMITS.pulseMs` au plus. */
export const serverPulsesSchema = z.array(z.object({ deviceId: uuid, at: z.iso.datetime(), data: z.base64().max(Math.ceil(TEAM_LIMITS.pulseBytes / 3) * 4) })).max(TEAM_LIMITS.devices);

/**
 * Raisons d'un refus, dites avec le statut HTTP. `retired`, `gap`, `taken`, `damaged` : celles du contrat des transports, avec `last` ; `session` : se
 * présenter de nouveau ; `denied` : ce geste n'est pas ouvert à cet ordinateur ; `stale` : liste d'accès plus ancienne que celle du serveur.
 */
export const SERVER_REFUSALS = {
  bad: 400, session: 401, denied: 403, code: 403, noTeam: 404, absent: 404, retired: 409, gap: 409, taken: 409, damaged: 409, otherTeam: 409, stale: 409, tooBig: 413, busy: 503, full: 507, broken: 500,
} as const;
export type ServerRefusal = keyof typeof SERVER_REFUSALS;
export const serverRefusalSchema = z.object({ reason: z.enum(Object.keys(SERVER_REFUSALS) as [ServerRefusal, ...ServerRefusal[]]), last: z.int().min(0).optional() });

/* ------------------------------------------------------------------ Suite d'enveloppes dans un corps : longueur sur quatre octets, puis les octets */

export function packFrames(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + 4 + p.length, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const part of parts) {
    view.setUint32(at, part.length);
    out.set(part, at + 4);
    at += 4 + part.length;
  }
  return out;
}
/** `null` : corps coupé ou mal formé. */
export function openFrames(bytes: Uint8Array): Uint8Array[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Uint8Array[] = [];
  for (let at = 0; at < bytes.length; ) {
    if (at + 4 > bytes.length) return null;
    const size = view.getUint32(at);
    at += 4;
    if (size === 0 || at + size > bytes.length) return null;
    out.push(bytes.subarray(at, at + size));
    at += size;
  }
  return out;
}

/* ------------------------------------------------------------------ Adresse que l'on se transmet */

/** `pin` : empreinte SHA-256 du certificat, en hexadécimal ; `null` : certificat ordinaire, contrôlé par les autorités habituelles. */
export interface ServerAddress {
  origin: string;
  pin: string | null;
  code: string | null;
}
export function parseServerAddress(text: string): ServerAddress | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.pathname !== '/' || url.search !== '') return null;
  const parts = new URLSearchParams(url.hash.slice(1));
  const pin = parts.get('empreinte');
  if (pin !== null && !/^[0-9a-f]{64}$/.test(pin)) return null;
  const code = parts.get('code');
  if ([...parts.keys()].some((k) => k !== 'empreinte' && k !== 'code') || (code !== null && !/^[0-9A-Z-]{1,100}$/.test(code))) return null;
  return { origin: url.origin, pin, code };
}
/** Sans `code` : l'adresse à garder et à donner aux membres. */
export function serverAddressText({ origin, pin, code }: Omit<ServerAddress, 'code'> & { code?: string | null }): string {
  const parts = [...(pin === null ? [] : [`empreinte=${pin}`]), ...(code ? [`code=${code}`] : [])];
  return parts.length === 0 ? origin : `${origin}/#${parts.join('&')}`;
}
export const audienceOf = ({ origin, pin }: Pick<ServerAddress, 'origin' | 'pin'>): string => (pin === null ? origin : pinnedAudience(pin));
