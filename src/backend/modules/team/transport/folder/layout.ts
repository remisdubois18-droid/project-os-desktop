/**
 * Dossier d'équipe (D-534) : noms, fiches et contenants, sans accès au disque. Lu par la partie locale et par le programme à part des
 * dossiers partagés.
 *
 *     .project-os-equipe/
 *       equipe.json                  de quelle équipe est ce dossier ; écrit une fois, jamais remplacé
 *       <ordinateur>/                seul cet ordinateur y écrit ; un autre n'y remet que des lots perdus (D-546)
 *         ou-j-en-suis.json          premier et dernier lots gardés de chaque portée
 *         recu.json                  ce qu'il a reçu des autres
 *         ici.json                   son signe passager : fermé, remplacé, jamais gardé (D-540)
 *         <portée>/lots-<de>-<à>.lots          suite de lots, jamais réécrite ; les petites sont réunies dans une plus large, compressée
 *         <portée>/contenus/c-<nom>.bin        contenu chiffré ; de même dans « instantanes » et « entrees »
 *
 * Rien n'y est lisible : identifiants au hasard, numéros, tailles, empreintes de contenus chiffrés.
 */
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzipSync, gzip } from 'node:zlib';
import { z } from 'zod';
import { TEAM_LIMITS, TEAM_SCOPE_KEY_PATTERN, teamSealSchema, teamSealText, teamSeenSchema, type TeamBlobRef, type TeamSeen } from '../../../../../core/contracts/team';
import { UUID_PATTERN } from '../../../../../core/domain/ids';

export const TEAM_DIR = '.project-os-equipe';
export const TEAM_MARKER = 'equipe.json';
export const HEAD_FILE = 'ou-j-en-suis.json';
export const RECEIVED_FILE = 'recu.json';
export const PULSE_FILE = 'ici.json';
/** Fiches qu'un ordinateur remplace sur place : où il en est, ce qu'il a reçu, son signe passager (D-540). */
export type SheetKind = 'head' | 'received' | 'pulse';
export const BLOB_DIRS: Readonly<Record<TeamBlobRef['kind'], string>> = { file: 'contenus', snapshot: 'instantanes', join: 'entrees' };

export const FOLDER_LIMITS = {
  markerBytes: 4 * 1024,
  headBytes: 1024 * 1024,
  receivedBytes: 4 * 1024 * 1024,
  pulseBytes: 32 * 1024,
  /** Toutes les fiches d'une même sorte, lues d'un coup. */
  sheetsBytes: 64 * 1024 * 1024,
  /** Dossiers d'ordinateurs regardés au plus, avec ou sans fiche. */
  looked: 4_096,
  /** Une enveloppe : corps en base64, en-tête, signature. */
  envelopeBytes: 12 * 1024 * 1024,
  /** Suite de lots : close à cette taille ou à ce nombre ; un lot plus gros a la sienne. */
  runBytes: 8 * 1024 * 1024,
  runLots: 500,
  blobBytes: { file: 512 * 1024 * 1024, snapshot: 512 * 1024 * 1024, join: 8 * 1024 * 1024 },
  /** Rendu au plus par une lecture de lots. */
  readBytes: 64 * 1024 * 1024,
  containerHeaderBytes: 128 * 1024,
  scopes: 4_096,
} as const;

const uuid = z.string().regex(UUID_PATTERN).refine((v) => v === v.toLowerCase());
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const count = z.int().min(0);
const scope = z.string().regex(TEAM_SCOPE_KEY_PATTERN);

export const isDeviceId = (name: string): boolean => uuid.safeParse(name).success;
export const isScope = (name: string): boolean => scope.safeParse(name).success;
/** Nom de contenu : minuscules seulement, car Windows ne distingue pas les majuscules. */
export const isBlobName = (name: string): boolean => /^[a-z0-9_.-]{1,128}$/.test(name);
/** Le préfixe écarte les noms que Windows se réserve (`con`, `nul`…), le suffixe un point final, qu'il retire. */
export const blobFile = (name: string): string => `c-${name}.bin`;
export const blobNameOf = (file: string): string | null => {
  const name = /^c-(.+)\.bin$/.exec(file)?.[1];
  return name !== undefined && isBlobName(name) ? name : null;
};

export const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** Empreinte d'un lot telle que le contrat la définit (`teamSealText`) ; `null` : ce n'est pas une enveloppe. */
export function sealDigest(envelope: Uint8Array): string | null {
  const { data, ...rest } = (jsonOf(Buffer.from(envelope).toString('utf8')) ?? {}) as { data?: unknown };
  if (typeof data !== 'string') return null;
  const seal = teamSealSchema.safeParse({ ...rest, data: digest(Buffer.from(data)) });
  return seal.success ? digest(Buffer.from(teamSealText(seal.data))) : null;
}

/* ------------------------------------------------------------------ Suites de lots */

export interface Run {
  name: string;
  from: number;
  to: number;
}
export const runName = (from: number, to: number): string => `lots-${String(from).padStart(10, '0')}-${String(to).padStart(10, '0')}.lots`;
export function parseRunName(name: string): Run | null {
  const [, a, b] = /^lots-(\d{10})-(\d{10})\.lots$/.exec(name) ?? [];
  const [from, to] = [Number(a), Number(b)];
  // Plus large qu'une suite ne peut l'être : ce nom n'a pas été donné par un ordinateur de l'équipe.
  return from >= 1 && to >= from && to - from < FOLDER_LIMITS.runLots ? { name, from, to } : null;
}
export const runsOf = (names: readonly string[]): Run[] => names.map(parseRunName).filter((r) => r !== null).sort((a, b) => a.from - b.from || a.to - b.to);

/** Dernière suite sans trou : du premier lot encore là au dernier déposé ; `null` : aucun lot. */
export function lastStretch(runs: readonly Run[]): { first: number; last: number } | null {
  let at: { first: number; last: number } | null = null;
  for (const run of runs) at = at === null || run.from > at.last + 1 ? { first: run.from, last: run.to } : { first: at.first, last: Math.max(at.last, run.to) };
  return at;
}

/** Suite sans trou à partir de `first`, premier lot que l'ordinateur sait avoir gardé ; `last` vaut `first - 1` si ce lot manque. */
export function stretchFrom(runs: readonly Run[], first: number): { first: number; last: number } {
  let last = first - 1;
  for (const run of runs) if (run.from <= last + 1) last = Math.max(last, run.to);
  return { first, last };
}

/**
 * Lots de cet ordinateur sans trou. La portée « équipe » se garde depuis le premier ; ailleurs, `first` est ce que sa fiche dit avoir gardé. Une
 * fiche qui dit plus loin que ses fichiers est fausse.
 */
export function stretchOf(scope: string, runs: readonly Run[], first: number): { first: number; last: number } {
  const there = lastStretch(runs);
  if (scope === 'team') return stretchFrom(runs, 1);
  return first >= 1 && (there === null || first <= there.last) ? stretchFrom(runs, first) : (there ?? { first: 1, last: 0 });
}

/** Des suites se réunissent dès qu'elles font ensemble autant de lots. Un lot n'est ainsi réécrit que deux ou trois fois, et le résultat tient dans `runLots`. */
export const GROUP_LOTS: readonly number[] = [50, 250];
export const lengthOf = (run: { from: number; to: number }): number => run.to - run.from + 1;
/** Suites qu'aucune autre ne contient, et chacune des autres avec celle qui la contient. */
export function coveredRuns(runs: readonly Run[]): { kept: Run[]; covered: { by: Run; run: Run }[] } {
  const kept: Run[] = [];
  const covered: { by: Run; run: Run }[] = [];
  for (const run of [...runs].sort((a, b) => a.from - b.from || b.to - a.to)) {
    const by = kept.at(-1);
    if (by !== undefined && run.to <= by.to) covered.push({ by, run });
    else kept.push(run);
  }
  return { kept, covered };
}
/**
 * Première série de petites suites, l'une derrière l'autre, à réunir dans un même fichier ; `null` : rien à réunir. La dernière suite reste à part : abîmée,
 * elle ne doit pas cacher les précédentes. `isApart` : à laisser telle quelle.
 */
export function toGroup(runs: readonly Run[], isApart: (run: Run) => boolean): Run[] | null {
  const kept = coveredRuns(runs).kept.slice(0, -1);
  for (const enough of GROUP_LOTS) {
    let series: Run[] = [];
    let lots = 0;
    for (const run of kept) {
      const isSmall = lengthOf(run) < enough && !isApart(run);
      if (!isSmall || (series.length > 0 && series.at(-1)!.to + 1 !== run.from)) [series, lots] = [[], 0];
      if (!isSmall) continue;
      series.push(run);
      lots += lengthOf(run);
      if (lots >= enough) return series;
    }
  }
  return null;
}

/** Répartit des lots en suites. */
export function cut(from: number, envelopes: readonly Uint8Array[]): { from: number; to: number; envelopes: Uint8Array[] }[] {
  const out: { from: number; to: number; envelopes: Uint8Array[] }[] = [];
  let size = 0;
  envelopes.forEach((bytes, i) => {
    const last = out.at(-1);
    if (last === undefined || size + bytes.length > FOLDER_LIMITS.runBytes || last.envelopes.length >= FOLDER_LIMITS.runLots) {
      out.push({ from: from + i, to: from + i, envelopes: [bytes] });
      size = bytes.length;
    } else {
      last.envelopes.push(bytes);
      last.to = from + i;
      size += bytes.length;
    }
  });
  return out;
}

/* ------------------------------------------------------------------ Contenant : une ligne qui dit tailles et empreintes, puis les octets */

/** Un contenant, sans sa compression, ne dépasse pas cette taille : ce qui en ferait plus n'est pas développé. */
export const UNPACKED_BYTES = FOLDER_LIMITS.runBytes + FOLDER_LIMITS.envelopeBytes + FOLDER_LIMITS.containerHeaderBytes;
/** Première ligne d'un contenant compressé ; le contenant entier suit. */
const PACKED = Buffer.from(`${JSON.stringify({ format: 'project-os/team-container', version: 2 })}\n`);
const zip = promisify(gzip);

const containerSchema = z.strictObject({
  format: z.literal('project-os/team-container'),
  version: z.literal(1),
  teamId: uuid,
  deviceId: uuid,
  scope,
  /** Nom du fichier : un contenant changé de nom ou de dossier ne passe pas pour un autre. */
  name: z.string().max(200),
  parts: z.array(z.tuple([count, sha256])).min(1).max(FOLDER_LIMITS.runLots),
});
export interface ContainerOf {
  teamId: string;
  deviceId: string;
  scope: string;
  name: string;
}

const containerHead = ({ teamId, deviceId, scope: at, name }: ContainerOf, parts: readonly (readonly [number, string])[]): Buffer =>
  Buffer.from(`${JSON.stringify({ format: 'project-os/team-container', version: 1, teamId, deviceId, scope: at, name, parts })}\n`);
export const packContainer = (of: ContainerOf, parts: readonly Uint8Array[]): Uint8Array[] => [containerHead(of, parts.map((p) => [p.length, digest(p)] as const)), ...parts];

/** Le même, compressé : les lots, chiffrés puis écrits en lettres, prennent un tiers de place en moins. Rouverts, ils sont les mêmes, octet pour octet. */
export const packSmaller = async (of: ContainerOf, parts: readonly Uint8Array[]): Promise<Uint8Array[]> => [PACKED, await zip(Buffer.concat(packContainer(of, parts)))];
function unpacked(bytes: Uint8Array): Uint8Array | null {
  if (!PACKED.equals(bytes.subarray(0, PACKED.length))) return bytes;
  try {
    return gunzipSync(bytes.subarray(PACKED.length), { maxOutputLength: UNPACKED_BYTES });
  } catch {
    return null;
  }
}

/** Taille du contenu d'un contenant d'un seul morceau, d'après celle du fichier ; `null` : trop petit pour en être un. */
export function payloadSize(of: ContainerOf, fileSize: number): number | null {
  const bare = containerHead(of, [[0, digest(new Uint8Array())]]).length - 1;
  for (let digits = 1; digits <= 12; digits++) {
    const size = fileSize - bare - digits;
    if (size >= 0 && String(size).length === digits) return size;
  }
  return null;
}

/** Morceaux d'un contenant, `null` à la place de chacun de ceux qui sont abîmés ; `null` : ce n'est pas le contenant attendu. */
export function openContainer(of: ContainerOf, file: Uint8Array): (Uint8Array | null)[] | null {
  const bytes = unpacked(file);
  if (bytes === null) return null;
  const end = bytes.subarray(0, FOLDER_LIMITS.containerHeaderBytes).indexOf(0x0a);
  if (end < 0) return null;
  const { data } = containerSchema.safeParse(jsonOf(Buffer.from(bytes.subarray(0, end)).toString('utf8')));
  if (data === undefined || data.teamId !== of.teamId || data.deviceId !== of.deviceId || data.scope !== of.scope || data.name !== of.name) return null;
  let at = end + 1;
  return data.parts.map(([size, expected]) => {
    const part = bytes.subarray(at, at + size);
    at += size;
    return part.length === size && digest(part) === expected ? part : null;
  });
}

function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------------ Fiches */

const markerSchema = z.object({ format: z.literal('project-os/team-folder'), version: z.int().min(1), teamId: uuid });
export const markerText = (teamId: string): string => `${JSON.stringify({ format: 'project-os/team-folder', version: 1, teamId })}\n`;
export function parseMarker(text: string): { teamId: string } | 'markerNewer' | 'markerDamaged' {
  const { data } = markerSchema.safeParse(jsonOf(text));
  if (data === undefined) return 'markerDamaged';
  return data.version > 1 ? 'markerNewer' : { teamId: data.teamId };
}

const headSchema = z.strictObject({
  format: z.literal('project-os/team-head'),
  version: z.literal(1),
  teamId: uuid,
  deviceId: uuid,
  /** Numéro de cette fiche : une écriture restée en suspens sur un serveur muet peut en remettre une ancienne. */
  n: z.int().min(1),
  /** `first` : premier lot encore là ; `seq` : le dernier, `sha256` son empreinte (`null` : il est abîmé) ; 0 : aucun lot. */
  scopes: z.record(scope, z.strictObject({ first: count, seq: count, sha256: sha256.nullable() })),
});
export type Head = z.infer<typeof headSchema>;
export type HeadScope = Head['scopes'][string];

const receivedSchema = z.strictObject({ format: z.literal('project-os/team-received'), version: z.literal(1), teamId: uuid, deviceId: uuid, scopes: z.record(scope, teamSeenSchema) });
export type Received = Record<string, TeamSeen>;

const fewScopes = (scopes: object): boolean => Object.keys(scopes).length <= FOLDER_LIMITS.scopes;

export function parseHead(text: string, teamId: string, deviceId: string): Head | null {
  const { data } = headSchema.safeParse(jsonOf(text));
  return data !== undefined && data.teamId === teamId && data.deviceId === deviceId && fewScopes(data.scopes) ? data : null;
}
export function parseReceived(text: string, teamId: string, deviceId: string): Received | null {
  const { data } = receivedSchema.safeParse(jsonOf(text));
  return data !== undefined && data.teamId === teamId && data.deviceId === deviceId && fewScopes(data.scopes) ? data.scopes : null;
}

/**
 * Texte d'une fiche remplacée sur place. Sa taille change à chaque numéro : un poste Linux garde en mémoire un fichier remplacé par un autre de
 * même taille (`DOSSIER_RESEAU_ESSAIS.md`, « Retard entre deux postes »).
 */
const sized = (value: unknown, n: number): string => `${JSON.stringify(value)}${' '.repeat(n % 61)}\n`;
export const headText = (head: Omit<Head, 'format' | 'version'>): string => sized({ format: 'project-os/team-head', version: 1, ...head }, head.n);
export const receivedText = (teamId: string, deviceId: string, scopes: Received, n: number): string => sized({ format: 'project-os/team-received', version: 1, teamId, deviceId, scopes }, n);

const pulseSchema = z.strictObject({ format: z.literal('project-os/team-pulse'), version: z.literal(1), teamId: uuid, deviceId: uuid, data: z.base64().max(Math.ceil(TEAM_LIMITS.pulseBytes / 3) * 4) });
export const pulseText = (teamId: string, deviceId: string, bytes: Uint8Array | null, n: number): string =>
  sized({ format: 'project-os/team-pulse', version: 1, teamId, deviceId, data: Buffer.from(bytes ?? []).toString('base64') }, n);
/** `null` : retiré, mal formé ou trop gros. */
export function parsePulse(text: string, teamId: string, deviceId: string): Uint8Array | null {
  const { data } = pulseSchema.safeParse(jsonOf(text));
  const bytes = data !== undefined && data.teamId === teamId && data.deviceId === deviceId ? Buffer.from(data.data, 'base64') : null;
  return bytes !== null && bytes.length > 0 && bytes.length <= TEAM_LIMITS.pulseBytes ? bytes : null;
}

export const MAX_DEVICES = TEAM_LIMITS.devices;
