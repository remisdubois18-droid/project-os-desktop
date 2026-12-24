/**
 * Demande d'entrée dans une équipe (D-533) : des contenus déposés dans la place de l'équipe, chacun sous un nom et une clé tirés du code
 * d'invitation. Qui n'a pas le code n'y lit rien et ne peut rien y écrire de recevable.
 *
 * 1. `offer`, par l'ordinateur qui invite : l'équipe, son lot d'ouverture, et l'empreinte d'un tirage encore secret ;
 * 2. `request`, par l'invité : la fiche signée de son ordinateur, et son propre tirage ;
 * 3. `reveal`, par l'ordinateur qui invite : son tirage. Les mots de contrôle se calculent alors des deux côtés, sur l'échange entier ;
 * 4. `answer`, signée par l'ordinateur qui invite : les clés de l'équipe, ou un refus.
 *
 * Deux contenus de plus closent l'échange : `leave`, signé par l'invité qui renonce ; `end`, signé par l'ordinateur qui invite, quand le code ne sert plus.
 *
 * L'ordre compte : qui intercepte le code et se place au milieu doit fixer ses propres messages avant de connaître le tirage. Il n'a donc
 * qu'un essai pour tomber sur les mêmes mots, une chance sur huit milliards.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { teamActSchema, teamDeviceSchema, type TeamBlobRef } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import { signBytes, verifyBytes } from '../keys/curves';
import type { DeviceIdentity } from '../keys/identity';
import type { KeyTurn } from '../keys/scope-keys';
import { controlWords, fromCode } from './invitation-code';

const uuid = z.string().regex(UUID_PATTERN);
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const name = z.string().min(1).max(200);
const at = z.iso.datetime();
const keyTurn = teamActSchema.refine((act) => act.kind === 'key-turn' && act.scope.kind === 'team', 'Clé de l’équipe attendue.').transform((act) => act as KeyTurn);

export const offerSchema = z.strictObject({
  v: z.literal(1),
  teamId: uuid,
  teamName: name,
  root: digest,
  /** Ordinateur qui invite, et qui signera la réponse. */
  by: teamDeviceSchema,
  /** Personne qui invite : l'invité sait quel ordinateur doit être ouvert, et de qui. */
  byName: name,
  memberId: uuid,
  memberName: name,
  expiresAt: at,
  commitment: digest,
});
export const requestSchema = z.strictObject({ v: z.literal(1), device: teamDeviceSchema, nonce: digest, askedAt: at });
export const revealSchema = z.strictObject({ v: z.literal(1), nonce: digest, request: digest });
export const answerSchema = z.strictObject({ v: z.literal(1), request: digest, accepted: z.boolean(), keys: z.array(keyTurn).max(1_000), signature: z.string().max(100) });
/** `about` : empreinte de la demande pour `leave`, de l'offre pour `end`. */
const closingSchema = z.strictObject({ v: z.literal(1), about: digest, signature: z.string().max(100) });
const schemas = { offer: offerSchema, request: requestSchema, reveal: revealSchema, answer: answerSchema, leave: closingSchema, end: closingSchema };

export type EntryStep = keyof typeof schemas;
export type EntryContents = { [K in EntryStep]: z.infer<(typeof schemas)[K]> };
export type EntryOffer = EntryContents['offer'];
export type EntryRequest = EntryContents['request'];
export type EntryAnswer = EntryContents['answer'];

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
export const digestOf = (value: unknown): string => sha256(canonicalJson(value));
export const drawNonce = (): string => randomBytes(32).toString('hex');
export const commitmentOf = (nonce: string): string => sha256(`project-os/equipe/tirage/1\n${nonce}`);

export const entryRef = (code: string, step: EntryStep): TeamBlobRef => ({ scope: 'team', kind: 'join', name: fromCode(code, `nom/${step}`, 16).toString('hex') });
const keyOf = (code: string, step: EntryStep): Buffer => fromCode(code, `cle/${step}`);
const aad = (step: EntryStep): Buffer => Buffer.from(`project-os/equipe/entree/1/${step}`);

/** Un contenu plus gros n'est pas même déchiffré. */
const MAX_BYTES = 8 * 1024 * 1024;

export function sealEntry<K extends EntryStep>(code: string, step: K, value: EntryContents[K]): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyOf(code, step), iv);
  cipher.setAAD(aad(step));
  const data = Buffer.concat([cipher.update(canonicalJson(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}

/** `null` : abîmé, ou écrit par quelqu'un qui n'a pas le code. */
export function openEntry<K extends EntryStep>(code: string, step: K, bytes: Uint8Array): EntryContents[K] | null {
  if (bytes.byteLength < 29 || bytes.byteLength > MAX_BYTES) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', keyOf(code, step), bytes.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(aad(step));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const text = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
    return schemas[step].parse(JSON.parse(text)) as EntryContents[K];
  } catch {
    return null;
  }
}

/** Mots à comparer de vive voix : ils dépendent de tout l'échange, clés des deux ordinateurs comprises. */
export const wordsOf = (offer: EntryOffer, request: EntryRequest, nonce: string): string => controlWords(Buffer.from(canonicalJson({ offer, request, nonce })));

const answerText = (offer: EntryOffer, { signature: _signature, ...answer }: EntryAnswer): Buffer => Buffer.from(`project-os/team-welcome/1\n${canonicalJson({ offer: digestOf(offer), ...answer })}`);
export function signAnswer(identity: DeviceIdentity, offer: EntryOffer, answer: Omit<EntryAnswer, 'v' | 'signature'>): EntryAnswer {
  const full: EntryAnswer = { v: 1, ...answer, signature: '' };
  return { ...full, signature: signBytes(identity.signing, answerText(offer, full)) };
}
export const isAnswerOf = (offer: EntryOffer, request: EntryRequest, answer: EntryAnswer): boolean =>
  answer.request === digestOf(request) && verifyBytes(offer.by.signKey, answerText(offer, answer), answer.signature);

type Closing = 'leave' | 'end';
const closingText = (step: Closing, about: string): Buffer => Buffer.from(`project-os/team-${step}/1\n${about}`);
/** L'invité renonce à cette demande, ou l'ordinateur qui invite ferme cette offre. */
export function signClosing(identity: DeviceIdentity, step: Closing, of: EntryRequest | EntryOffer): EntryContents[Closing] {
  const about = digestOf(of);
  return { v: 1, about, signature: signBytes(identity.signing, closingText(step, about)) };
}
export const isLeaveOf = (request: EntryRequest, { about, signature }: EntryContents['leave']): boolean => about === digestOf(request) && verifyBytes(request.device.signKey, closingText('leave', about), signature);
export const isEndOf = (offer: EntryOffer, { about, signature }: EntryContents['end']): boolean => about === digestOf(offer) && verifyBytes(offer.by.signKey, closingText('end', about), signature);
