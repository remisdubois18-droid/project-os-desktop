/**
 * Signe passager d'un ordinateur (D-540), fermé et signé. Il dit seulement, à qui tient la clé de l'équipe, que quelqu'un est là ; et, à qui tient
 * celle d'un projet, ce qui y est ouvert. Le dossier partagé ou le serveur n'y lit que l'ordinateur et l'heure.
 *
 * - La signature Ed25519 couvre l'équipe, l'ordinateur, l'heure et toutes les cases : rien ne se refait, ni ne passe d'un ordinateur ou d'une équipe à l'autre.
 * - Chaque case est fermée par la clé d'une portée (AES-256-GCM). La portée est écrite dedans, jamais dehors, et chaque signe a au moins deux cases,
 *   de tailles arrondies : on ne voit pas de dehors quel projet est ouvert.
 * - L'heure ne recule jamais chez un même ordinateur : `presence.ts` refuse un signe plus ancien que le dernier lu.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { TEAM_LIMITS } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import { signBytes, verifyBytes, type Pair } from '../keys/curves';

const FORMAT = 'project-os/team-pulse-content';
const ROUND = 512;
const LEAST_BOXES = 2;
const MOST_BOXES = 12;
const IV = 12;
const TAG = 16;

/** Ce que ferme une case : `scope` est `teamScopeKey` de la portée dont la clé la ferme. */
const boxSchema = z.strictObject({
  scope: z.string().max(200),
  opened: z.array(z.strictObject({
    projectId: z.string().regex(UUID_PATTERN),
    itemId: z.string().regex(UUID_PATTERN),
    kind: z.enum(['item', 'document']),
    editing: z.boolean(),
    since: z.iso.datetime(),
  })).max(20),
});
export type PulseBox = z.infer<typeof boxSchema>;
export type PulseOpened = PulseBox['opened'][number];

const pulseSchema = z.strictObject({
  format: z.literal(FORMAT),
  version: z.literal(1),
  teamId: z.string(),
  deviceId: z.string(),
  at: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  boxes: z.array(z.base64()).max(MOST_BOXES),
  signature: z.string().max(200),
});

export interface PulseAt {
  teamId: string;
  deviceId: string;
  /** Heure de l'ordinateur qui l'écrit, en millisecondes. */
  at: number;
}

const boundTo = ({ teamId, deviceId, at }: PulseAt): Buffer => Buffer.from(`project-os/team-pulse-box/1\n${canonicalJson({ teamId, deviceId, at })}`, 'utf8');
const signedText = ({ teamId, deviceId, at }: PulseAt, boxes: readonly string[]): Buffer => Buffer.from(`${FORMAT}/1\n${canonicalJson({ teamId, deviceId, at, boxes: [...boxes] })}`, 'utf8');

function closeBox(at: PulseAt, key: Uint8Array, box: PulseBox): string {
  const text = Buffer.from(JSON.stringify(box), 'utf8');
  // Les espaces de la fin ne changent pas le JSON.
  const padded = Buffer.concat([text, Buffer.alloc(Math.ceil(text.length / ROUND) * ROUND - text.length, 0x20)]);
  const iv = randomBytes(IV);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(boundTo(at));
  const data = Buffer.concat([cipher.update(padded), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

/** Les cases qui ne tiendraient pas dans la taille permise sont laissées, en partant de la dernière. */
export function closePulse(at: PulseAt, signing: Pair, boxes: readonly { key: Uint8Array; box: PulseBox }[]): Buffer {
  for (let count = Math.min(boxes.length, MOST_BOXES); ; count -= 1) {
    const closed = boxes.slice(0, count).map(({ key, box }) => closeBox(at, key, box));
    while (closed.length < LEAST_BOXES) closed.push(randomBytes(IV + TAG + ROUND).toString('base64'));
    const bytes = Buffer.from(JSON.stringify({ format: FORMAT, version: 1, ...at, boxes: closed, signature: signBytes(signing, signedText(at, closed)) }), 'utf8');
    if (bytes.length <= TEAM_LIMITS.pulseBytes || count === 0) return bytes;
  }
}

export interface SignedPulse {
  at: number;
  boxes: readonly string[];
}
/** `null` : mal formé, trop gros, d'une autre équipe ou d'un autre ordinateur, ou mal signé. */
export function readPulse(bytes: Uint8Array, from: { teamId: string; deviceId: string; signKey: string }): SignedPulse | null {
  if (bytes.byteLength > TEAM_LIMITS.pulseBytes) return null;
  let found: unknown;
  try {
    found = JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch {
    return null;
  }
  const { data } = pulseSchema.safeParse(found);
  if (!data || data.teamId !== from.teamId || data.deviceId !== from.deviceId) return null;
  return verifyBytes(from.signKey, signedText(data, data.boxes), data.signature) ? { at: data.at, boxes: data.boxes } : null;
}

/** `null` : fermée pour une autre portée que `scope`, ou abîmée. */
export function openBox(closed: string, at: PulseAt, scope: string, key: Uint8Array): PulseBox | null {
  const bytes = Buffer.from(closed, 'base64');
  if (bytes.length <= IV + TAG) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, IV), { authTagLength: TAG });
    decipher.setAAD(boundTo(at));
    decipher.setAuthTag(bytes.subarray(IV, IV + TAG));
    const { data } = boxSchema.safeParse(JSON.parse(Buffer.concat([decipher.update(bytes.subarray(IV + TAG)), decipher.final()]).toString('utf8')));
    return data?.scope === scope ? data : null;
  } catch {
    return null;
  }
}
