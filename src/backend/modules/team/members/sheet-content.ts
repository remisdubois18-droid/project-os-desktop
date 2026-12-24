/**
 * Feuille de secours (D-547) : ce que ses mots donnent, et le contenu fermé qui l'attend dans la place de l'équipe.
 *
 * La feuille est un ordinateur de plus de son administrateur : ses deux clés privées viennent des mots imprimés, et ne sont gardées nulle part. Le contenu dit
 * dans quelle équipe elle entre, et lui remet les clés qui ouvrent les premiers lots. Il est fermé avec une clé tirée des mots, puis signé par la feuille :
 * chaque ordinateur de l'équipe peut en garder une copie et la remettre en place, sans rien pouvoir y lire ni y changer.
 *
 * Les usages (`info`) diffèrent de ceux de la clé de secours d'un Espace de travail : les mots de l'une n'ouvrent jamais l'autre.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { teamActSchema, type TeamBlobRef } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import { fromWords } from '../../../workspace/recovery-key';
import { pairFrom, signBytes, verifyBytes, type Pair } from '../keys/curves';
import { deviceIdOf, isSheetId } from '../keys/envelope';
import type { KeyTurn } from '../keys/scope-keys';

const USE = 'project-os/equipe/feuille';
const uuid = z.string().regex(UUID_PATTERN);
const name = z.string().min(1).max(200);
const keyTurn = teamActSchema.refine((act) => act.kind === 'key-turn' && act.scope.kind === 'team', 'Clé de l’équipe attendue.').transform((act) => act as KeyTurn);

const contentSchema = z.strictObject({
  v: z.literal(1),
  teamId: uuid,
  teamName: name,
  /** Empreinte du lot d'ouverture : seul départ reconnu. */
  root: z.string().regex(/^[0-9a-f]{64}$/),
  memberId: uuid,
  memberName: name,
  printedAt: z.iso.datetime(),
  /** Clés de l'équipe, enfermées pour la feuille. Celles d'après lui sont remises dans les lots. */
  keys: z.array(keyTurn).max(1_000),
});
export type SheetContent = z.infer<typeof contentSchema>;

/** Ce que les mots donnent. `deviceId` : l'ordinateur que la feuille est pour l'équipe. */
export interface SheetSecret {
  deviceId: string;
  signing: Pair;
  exchange: Pair;
  sealing: Buffer;
}

/** `drawn` : rang des mots de la feuille, sans celui de contrôle (`drawSheetWords`, `readSheetWords`). */
export function sheetSecret(drawn: readonly number[]): SheetSecret {
  const pairAt = (turn: number): Pair => pairFrom('ed25519', fromWords(drawn, `${USE}/signature/1/${turn}`).toString('base64'));
  // Première clé dont l'identifiant est celui d'une feuille : 256 essais en moyenne, toujours les mêmes pour les mêmes mots.
  let turn = 0;
  let signing = pairAt(turn);
  while (!isSheetId(deviceIdOf(signing.publicKey))) signing = pairAt((turn += 1));
  return { deviceId: deviceIdOf(signing.publicKey), signing, exchange: pairFrom('x25519', fromWords(drawn, `${USE}/echange/1`).toString('base64')), sealing: fromWords(drawn, `${USE}/contenu/1`) };
}

/** Nom du contenu, le même pour tous : il ne dit que de quelle feuille il s'agit, comme la liste des ordinateurs. */
export const sheetRef = (deviceId: string): TeamBlobRef => ({ scope: 'team', kind: 'join', name: createHash('sha256').update(`${USE}/nom/1\n${deviceId}`).digest('hex').slice(0, 32) });

const SIGNATURE = 64;
const IV = 12;
const TAG = 16;
/** Un contenu plus gros n'est pas même contrôlé. */
const MAX_BYTES = 1024 * 1024;
const signedText = (teamId: string, deviceId: string, closed: Uint8Array): Buffer => Buffer.from(`${USE}/preuve/1\n${teamId}\n${deviceId}\n${createHash('sha256').update(closed).digest('hex')}`);
const aad = (deviceId: string): Buffer => Buffer.from(`${USE}/contenu/1/${deviceId}`);

export function sealSheet({ deviceId, signing, sealing }: SheetSecret, content: SheetContent): Buffer {
  const iv = randomBytes(IV);
  const cipher = createCipheriv('aes-256-gcm', sealing, iv);
  cipher.setAAD(aad(deviceId));
  const data = Buffer.concat([cipher.update(canonicalJson(content), 'utf8'), cipher.final()]);
  const closed = Buffer.concat([iv, cipher.getAuthTag(), data]);
  return Buffer.concat([Buffer.from(signBytes(signing, signedText(content.teamId, deviceId, closed)), 'base64'), closed]);
}

/** Contenu de cette feuille, tel qu'elle l'a signé : de quoi en garder une copie sans pouvoir la lire. */
export function isSheetContent(bytes: Uint8Array, at: { teamId: string; deviceId: string; signKey: string }): boolean {
  if (bytes.byteLength <= SIGNATURE + IV + TAG || bytes.byteLength > MAX_BYTES) return false;
  return verifyBytes(at.signKey, signedText(at.teamId, at.deviceId, bytes.subarray(SIGNATURE)), Buffer.from(bytes.subarray(0, SIGNATURE)).toString('base64'));
}

/** `null` : abîmé, ou écrit par quelqu'un qui n'a pas les mots. */
export function openSheet({ deviceId, signing, sealing }: SheetSecret, bytes: Uint8Array): SheetContent | null {
  if (bytes.byteLength <= SIGNATURE + IV + TAG || bytes.byteLength > MAX_BYTES) return null;
  const closed = bytes.subarray(SIGNATURE);
  try {
    const decipher = createDecipheriv('aes-256-gcm', sealing, closed.subarray(0, IV), { authTagLength: TAG });
    decipher.setAAD(aad(deviceId));
    decipher.setAuthTag(closed.subarray(IV, IV + TAG));
    const content = contentSchema.parse(JSON.parse(Buffer.concat([decipher.update(closed.subarray(IV + TAG)), decipher.final()]).toString('utf8')));
    return isSheetContent(bytes, { teamId: content.teamId, deviceId, signKey: signing.publicKey }) ? content : null;
  } catch {
    return null;
  }
}
