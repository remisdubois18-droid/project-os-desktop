/**
 * Le même message à plusieurs personnes, une par une (D-1113) : chacune ne voit que son adresse. Aperçus et accords sont ceux d'un envoi
 * ordinaire (`consent.ts`) : un aperçu exact par personne, une seule case d'accord pour tous, une empreinte par envoi. Sans écran, pour être
 * essayé seul.
 */
import { OUTCOME_UNKNOWN, readableCalendar, readableMessage } from '../../../core/connectors/send-choice';
import { isAddress } from '../../../core/domain/mail-lines';
import type { ApiError } from '../../api/client';
import { askPreview, attemptSend, inputKeyOf, withConsent, type SendInput, type SendState, type Shown } from './consent';

/** Personnes au plus par envoi : l'accord dure dix minutes. */
export const SEND_EACH_MAX = 100;
/** Échecs de suite après lesquels l'envoi s'arrête : la messagerie ne répond plus. */
const FAILURES_MAX = 2;

export interface EachPerson {
  id: string;
  name: string;
  email: string;
}
/** Une adresse et les personnes qu'elle joint : une adresse commune ne reçoit qu'un message. */
export interface EachTarget {
  email: string;
  ids: string[];
  names: string[];
}

export function targetsOf(people: readonly EachPerson[]): EachTarget[] {
  const out = new Map<string, EachTarget>();
  for (const p of people) {
    const email = p.email.trim();
    const had = out.get(email.toLowerCase());
    if (had) {
      had.ids.push(p.id);
      had.names.push(p.name);
    } else out.set(email.toLowerCase(), { email, ids: [p.id], names: [p.name] });
  }
  return [...out.values()];
}

/** Une personne de la fenêtre. `note` : déjà prévenue (« convoquée le 12/03/2027 »). */
export type ListedPerson = EachPerson & { note?: string | null };
/**
 * Personnes du prochain envoi (D-1501) : les premières qui ont une adresse et que rien ne dit déjà prévenues, sans passer `SEND_EACH_MAX` adresses.
 * `again` : s'il n'en reste aucune, celles déjà prévenues. Une fenêtre qui avait des personnes à prévenir ne le demande jamais.
 * `refused` : décochées exprès, elles ne reviennent pas.
 */
export function nextBatch(people: readonly ListedPerson[], done: ReadonlyMap<string, string>, again: boolean, refused: ReadonlySet<string> = new Set()): Set<string> {
  const able = people.filter((p) => !done.has(p.id) && !refused.has(p.id) && isAddress(p.email.trim()));
  const fresh = able.filter((p) => !p.note);
  const batch = targetsOf(fresh.length > 0 || !again ? fresh : able).slice(0, SEND_EACH_MAX);
  return new Set(batch.flatMap((t) => t.ids));
}

/** À l'ouverture, tout le monde est déjà prévenu : c'est une relance. Une personne sans adresse ne l'est pas. */
export const allTold = (people: readonly ListedPerson[]): boolean => people.every((p) => p.note);

/** Aperçus d'un même message pour chaque personne ; `key` : tout ce qui sera envoyé, à qui. */
export interface EachPreview {
  key: string;
  parts: { target: EachTarget; what: SendInput; state: SendState }[];
}

export const eachKey = (whats: readonly { what: SendInput }[]): string => JSON.stringify(whats.map((w) => inputKeyOf(w.what)));
const shownOf = (state: SendState): Shown => state.shown!;

/** Un aperçu exact par personne ; refusé si l'un d'eux ne dit pas la même chose que le premier, qui est celui que l'écran montre. */
export async function previewEach(parts: readonly { target: EachTarget; what: SendInput }[]): Promise<EachPreview> {
  const out: EachPreview = { key: eachKey(parts), parts: [] };
  for (const p of parts) out.parts.push({ ...p, state: await askPreview(inputKeyOf(p.what), p.what) });
  const said = (s: SendState) => {
    const { data } = shownOf(s);
    // Le rendez-vous aussi, sauf ce qui change d'un message à l'autre : la personne invitée, l'identifiant, la révision et l'heure de fabrication.
    const event = readableCalendar(data.message)?.split('\n').filter((l) => !/^(ATTENDEE|UID|DTSTAMP|SEQUENCE)[;:]/.test(l));
    return JSON.stringify([data.from, data.destination, readableMessage(data.message), event]);
  };
  const first = out.parts[0];
  for (const p of out.parts) {
    if (said(p.state) !== said(first!.state)) throw new Error('Les messages préparés ne sont pas tous les mêmes : revoyez l’aperçu. Rien n’a été envoyé.');
    const { to } = shownOf(p.state).data;
    if (to.length !== 1 || to[0]!.toLowerCase() !== p.target.email.toLowerCase()) throw new Error(`Le message préparé pour ${p.target.email} ne lui est pas adressé : rien n’a été envoyé.`);
  }
  return out;
}

export interface EachResult {
  sent: EachTarget[];
  failed: { target: EachTarget; error: ApiError }[];
  /** Sans réponse du serveur : le message a pu partir. */
  unsure: EachTarget[];
  /** Pas essayés : l'envoi s'est arrêté avant. */
  left: EachTarget[];
  /** Message parti, mais la date n'a pas pu être notée. */
  unmarked: EachTarget[];
}

/** Envoie chaque message montré, l'un après l'autre. `mark` note l'envoi dès qu'il est fait ; son échec n'arrête pas les autres. */
export async function sendEach(preview: EachPreview, mark: (target: EachTarget) => Promise<void>, onStep: (done: number) => void = () => undefined): Promise<EachResult> {
  const out: EachResult = { sent: [], failed: [], unsure: [], left: [], unmarked: [] };
  let failures = 0;
  for (const [i, p] of preview.parts.entries()) {
    if (failures >= FAILURES_MAX) {
      out.left.push(p.target);
      continue;
    }
    onStep(i + 1);
    const key = inputKeyOf(p.what);
    const attempt = await attemptSend(withConsent(p.state, key, true), key, p.what);
    if (attempt.error) {
      failures += 1;
      if (attempt.error.message.startsWith(OUTCOME_UNKNOWN)) out.unsure.push(p.target);
      else out.failed.push({ target: p.target, error: attempt.error });
    } else if (attempt.sent) {
      failures = 0;
      out.sent.push(p.target);
      await mark(p.target).catch(() => void out.unmarked.push(p.target));
    } else out.left.push(p.target);
  }
  return out;
}
